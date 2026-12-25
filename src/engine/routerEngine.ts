import {
  AppProtocol,
  HostNode,
  MediumType,
  MitmSession,
  NetworkLink,
  RfWall,
  RouteEntry,
  VpnTunnel,
} from './types';
import { computeEcmpFiveTupleHash, isIpInCidr, longestPrefixMatch, parseCidr, sameSubnet } from './subnet';
import { DEFAULT_L3_TTL_HOPS } from '../config/constants';
import { findL2SegmentPath, isL3Forwarder } from './routing/linkDiscovery';
import { evaluatePathSecurityAndInterceptions, HopInterception } from './routing/interceptionEngine';

export { computeEffectiveLinks, distanceBetween } from './routing/linkDiscovery';
export { isAttackerAbleToRead, type HopInterception } from './routing/interceptionEngine';

export interface RoutePlan {
  reachable: boolean;
  pathNodeIds: string[];
  pathLinkIds: string[];
  usedMedia: MediumType[];
  totalLatencyMs: number;
  maxLinkLossRate: number;
  minRssiDbm?: number;
  crossSubnet: boolean;
  blockedBy?: string;
  blockReason?: string;
  mitmHijackedBy?: string;
  tamperText?: string;
  interceptedBy: string[];
  interceptions: HopInterception[];
  vpnRanges: Array<[number, number]>;
  wallBlockedSniffers: string[];
  reason?: string;
  ecmpGroupSize?: number;
  ecmpSelectedIndex?: number;
}

function buildUnifiedL3Routes(node: HostNode): RouteEntry[] {
  const routes: RouteEntry[] = [...node.routes];
  for (const nic of node.interfaces ?? []) {
    if (nic.status !== 'DOWN' && nic.cidr && nic.ip !== node.ip && !routes.some(r => r.proto === 'C' && r.destinationCidr === nic.cidr)) {
      routes.push({ destinationCidr: nic.cidr, nextHop: '0.0.0.0', interfaceName: nic.id, metric: 0, proto: 'C' });
    }
  }
  if (node.bgpTable) {
    for (const b of node.bgpTable) {
      if (b.hijacked && b.nextHopNodeId === node.id) continue;
      routes.push({
        destinationCidr: b.prefix,
        nextHop: b.nextHopIp,
        interfaceName: 'bgp0',
        metric: b.asPath.length,
        proto: 'B',
      });
    }
  }
  return routes;
}

/**
 * Control-plane-driven hop-by-hop LPM routing engine supporting L2 802.1Q/STP,
 * L3 Connected/Static/OSPF/BGP forwarding, 5-tuple ECMP, RTBH 65535:666, and per-hop interceptions.
 */
export function planPacketRoute(params: {
  source: HostNode;
  target: HostNode;
  nodes: HostNode[];
  links: NetworkLink[];
  walls?: RfWall[];
  vpnTunnels?: VpnTunnel[];
  mitmSessions: MitmSession[];
  protocol: AppProtocol;
  dstPort: number;
  srcPort?: number;
  ecmpHashSeed?: number;
  preferredMedium?: MediumType;
}): RoutePlan {
  const {
    source,
    target,
    nodes,
    links,
    walls = [],
    vpnTunnels = [],
    mitmSessions,
    protocol,
    dstPort,
    srcPort = 50000,
    ecmpHashSeed,
  } = params;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const fail = (reason: string, crossSubnet = false): RoutePlan => ({
    reachable: false,
    pathNodeIds: [source.id],
    pathLinkIds: [],
    usedMedia: [],
    totalLatencyMs: 0,
    maxLinkLossRate: 1,
    crossSubnet,
    interceptedBy: [],
    interceptions: [],
    vpnRanges: [],
    wallBlockedSniffers: [],
    reason,
  });

  if (source.status === 'offline' || source.status === 'quarantined') {
    return fail(`Source host ${source.name} is offline or quarantined`);
  }
  if (target.status === 'offline' || target.status === 'quarantined') {
    return fail(`Target host ${target.name} is offline or quarantined`);
  }

  const adj = new Map<string, { to: string; link: NetworkLink }[]>();
  for (const l of links) {
    if (!l.active || l.jammed || l.stpState === 'blocking') continue;
    const a = nodeMap.get(l.sourceId);
    const b = nodeMap.get(l.targetId);
    if (!a || !b) continue;
    if (
      a.status === 'offline' ||
      a.status === 'quarantined' ||
      b.status === 'offline' ||
      b.status === 'quarantined'
    )
      continue;
    if (!adj.has(l.sourceId)) adj.set(l.sourceId, []);
    if (!adj.has(l.targetId)) adj.set(l.targetId, []);
    adj.get(l.sourceId)!.push({ to: l.targetId, link: l });
    adj.get(l.targetId)!.push({ to: l.sourceId, link: l });
  }

  const crossSubnet = !sameSubnet(source.ip, source.cidr, target.ip);
  const pathNodeIds: string[] = [source.id];
  const pathLinks: NetworkLink[] = [];
  let maxEcmpGroupSize = 1;
  let lastEcmpIdx = 0;

  if (!crossSubnet) {
    if (source.vlanId !== target.vlanId && !isL3Forwarder(source) && !isL3Forwarder(target)) {
      return fail(
        `L2 VLAN isolation: ${source.name} (VLAN ${source.vlanId}) cannot reach ${target.name} (VLAN ${target.vlanId}) directly`,
        false
      );
    }
    const seg = findL2SegmentPath(source.id, target.id, source.vlanId, nodeMap, adj);
    if (!seg) {
      return fail('Same-subnet L2 unreachable (link down, out of wireless range, blocked by wall, or VLAN port mismatch)', false);
    }
    pathNodeIds.push(...seg.nodeIds.slice(1));
    pathLinks.push(...seg.links);
  } else {
    let current = source;
    const visitedL3 = new Set<string>([source.id]);
    let ttl = DEFAULT_L3_TTL_HOPS;

    while (current.id !== target.id) {
      if (ttl-- <= 0) {
        return fail(
          `TTL_EXCEEDED: L3 routing loop detected (via ${pathNodeIds.map((id) => nodeMap.get(id)?.name).join(' → ')})`,
          true
        );
      }

      if (
        current.bgpTable?.some(
          (b) => b.blackholed && isIpInCidr(target.ip, b.prefix)
        )
      ) {
        return fail(
          `RTBH_BLACKHOLED: ${current.name} matched BGP 65535:666 blackhole scrubbing policy; dropped traffic to ${target.ip}`,
          true
        );
      }

      // Run LPM before any L2 delivery shortcut so blackhole routes and BGP /25 hijacks are never bypassed.
      const unifiedRoutes = buildUnifiedL3Routes(current);
      let matched = longestPrefixMatch(target.ip, unifiedRoutes);
      if (!matched) {
        return fail(`NO_ROUTE_TO_HOST: ${current.name} has no matching route for ${target.ip}`, true);
      }

      const baseMatched = matched;
      const matchedPrefix = parseCidr(baseMatched.destinationCidr)?.prefix ?? 0;
      const ecmpGroup = unifiedRoutes.filter(
        (r) =>
          isIpInCidr(target.ip, r.destinationCidr) &&
          (parseCidr(r.destinationCidr)?.prefix ?? 0) === matchedPrefix &&
          r.proto === baseMatched.proto &&
          r.metric === baseMatched.metric
      );
      const uniqueEcmp = ecmpGroup.filter(
        (r, idx, arr) => arr.findIndex((x) => x.nextHop === r.nextHop) === idx
      );
      if (uniqueEcmp.length > 1) {
        const tupleHash =
          ecmpHashSeed !== undefined
            ? Math.abs(ecmpHashSeed) >>> 0
            : computeEcmpFiveTupleHash(source.ip, target.ip, srcPort, dstPort, protocol);
        const pickIdx = tupleHash % uniqueEcmp.length;
        matched = uniqueEcmp[pickIdx] ?? matched;
        if (uniqueEcmp.length > maxEcmpGroupSize) {
          maxEcmpGroupSize = uniqueEcmp.length;
          lastEcmpIdx = pickIdx;
        }
      }

      let nextHopNode: HostNode | undefined;
      if (matched.proto === 'C' || matched.nextHop === '0.0.0.0') {
        const directSeg = findL2SegmentPath(current.id, target.id, target.vlanId, nodeMap, adj);
        if (directSeg) {
          pathNodeIds.push(...directSeg.nodeIds.slice(1));
          pathLinks.push(...directSeg.links);
          break;
        }
        if (isL3Forwarder(current)) {
          return fail(
            `HOST_UNREACHABLE: ${current.name} matched connected route (${matched.destinationCidr}) but cannot reach ${target.name} (${target.ip}) at L2; check link or VLAN`,
            true
          );
        }
        nextHopNode = nodes.find(n => n.id !== current.id && n.ip === current.gateway) ?? nodes.find(n => n.id !== current.id && n.interfaces?.some(i => i.status !== 'DOWN' && i.ip === current.gateway));
      } else {
        nextHopNode = nodes.find(n => n.id !== current.id && n.ip === matched.nextHop) ?? nodes.find(n => n.id !== current.id && n.interfaces?.some(i => i.status !== 'DOWN' && i.ip === matched.nextHop));
      }

      if (!nextHopNode) {
        return fail(`GATEWAY_UNREACHABLE: ${current.name} next hop ${matched.nextHop} does not exist or is offline`, true);
      }

      const hopSeg =
        findL2SegmentPath(current.id, nextHopNode.id, current.vlanId, nodeMap, adj) ||
        findL2SegmentPath(current.id, nextHopNode.id, nextHopNode.vlanId, nodeMap, adj);
      if (!hopSeg) {
        return fail(
          `NEXT_HOP_UNREACHABLE: ${current.name} cannot reach next hop ${nextHopNode.name} (${matched.nextHop})`,
          true
        );
      }

      if (visitedL3.has(nextHopNode.id)) {
        return fail(`TTL_EXCEEDED: routing loop between ${current.name} ↔ ${nextHopNode.name}`, true);
      }
      visitedL3.add(nextHopNode.id);
      pathNodeIds.push(...hopSeg.nodeIds.slice(1));
      pathLinks.push(...hopSeg.links);
      current = nextHopNode;
    }
  }

  const sec = evaluatePathSecurityAndInterceptions({
    source,
    target,
    crossSubnet,
    pathNodeIds,
    pathLinks,
    nodes,
    links,
    walls,
    vpnTunnels,
    mitmSessions,
    nodeMap,
    protocol,
    dstPort,
  });

  const totalLatencyMs = pathLinks.reduce((acc, l) => acc + l.latencyMs, 0);
  const maxLinkLossRate = pathLinks.reduce((acc, l) => Math.max(acc, l.lossRate), 0);
  let minRssiDbm: number | undefined;
  for (const l of pathLinks) {
    if (l.rssiDbm !== undefined) {
      minRssiDbm = minRssiDbm === undefined ? l.rssiDbm : Math.min(minRssiDbm, l.rssiDbm);
    }
  }

  return {
    reachable: true,
    pathNodeIds,
    pathLinkIds: pathLinks.map((l) => l.id),
    usedMedia: pathLinks.map((l) => l.medium),
    totalLatencyMs: Number(totalLatencyMs.toFixed(1)),
    maxLinkLossRate,
    minRssiDbm,
    crossSubnet,
    blockedBy: sec.blockedBy,
    blockReason: sec.blockReason,
    mitmHijackedBy: sec.mitmHijackedBy,
    tamperText: sec.tamperText,
    interceptedBy: sec.interceptedBy,
    interceptions: sec.interceptions,
    vpnRanges: sec.vpnRanges,
    wallBlockedSniffers: sec.wallBlockedSniffers,
    ecmpGroupSize: maxEcmpGroupSize > 1 ? maxEcmpGroupSize : undefined,
    ecmpSelectedIndex: maxEcmpGroupSize > 1 ? lastEcmpIdx : undefined,
  };
}

/** Global BGP Anycast resolver selecting the nearest healthy PoP by hop count and latency. */
export function resolveAnycastTarget(params: {
  source: HostNode;
  anycastIp: string;
  nodes: HostNode[];
  links: NetworkLink[];
  walls?: RfWall[];
  vpnTunnels?: VpnTunnel[];
  mitmSessions: MitmSession[];
  protocol: AppProtocol;
  dstPort: number;
}): {
  selectedTarget: HostNode | null;
  selectedPlan: RoutePlan | null;
  candidateIds: string[];
  reachableCount: number;
} {
  const candidates = params.nodes.filter(
    (n) =>
      n.anycastIp === params.anycastIp &&
      n.status !== 'offline' &&
      n.status !== 'quarantined' &&
      n.id !== params.source.id
  );
  let bestNode: HostNode | null = null;
  let bestPlan: RoutePlan | null = null;
  let reachableCount = 0;

  for (const cand of candidates) {
    const plan = planPacketRoute({
      source: params.source,
      target: cand,
      nodes: params.nodes,
      links: params.links,
      walls: params.walls,
      vpnTunnels: params.vpnTunnels,
      mitmSessions: params.mitmSessions,
      protocol: params.protocol,
      dstPort: params.dstPort,
    });
    if (!plan.reachable || plan.blockedBy) continue;
    reachableCount += 1;
    if (
      !bestPlan ||
      plan.pathNodeIds.length < bestPlan.pathNodeIds.length ||
      (plan.pathNodeIds.length === bestPlan.pathNodeIds.length &&
        plan.totalLatencyMs < bestPlan.totalLatencyMs)
    ) {
      bestNode = cand;
      bestPlan = plan;
    }
  }

  return {
    selectedTarget: bestNode,
    selectedPlan: bestPlan,
    candidateIds: candidates.map((c) => c.id),
    reachableCount,
  };
}
