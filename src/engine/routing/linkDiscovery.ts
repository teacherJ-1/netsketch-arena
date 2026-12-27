import { AppProtocol, HostNode, MediumType, NetworkLink, RfWall, StpSummary } from '../types';
import { MEDIUM_CATALOG } from '../catalog';
import { isIpInCidr, sameSubnet } from '../subnet';
import { evaluateRfPropagation, hasChannelConflict } from '../rfPhysicsEngine';
import { computeStpTopology } from '../routingProtocolEngine';

export function distanceBetween(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function isL3Forwarder(n: HostNode): boolean {
  return (
    n.type === 'router' ||
    n.type === 'blue_firewall' ||
    n.type === 'cellular_5g' ||
    n.type === 'iot_hub' ||
    n.type === 'vpn_gateway' ||
    n.type === 'load_balancer' ||
    n.type === 'cdn_edge'
  );
}

export function isL2Forwarder(n: HostNode): boolean {
  return n.type === 'switch' || n.type === 'wifi_ap';
}

export function linkPermitsVlan(link: NetworkLink, a: HostNode, b: HostNode, frameVlan: number): boolean {
  if (link.portMode === 'trunk') {
    if (link.allowedVlans && link.allowedVlans.length > 0) {
      return link.allowedVlans.includes(frameVlan);
    }
    return true;
  }
  if (link.medium !== 'ethernet') return true;
  if (isL3Forwarder(a) || isL3Forwarder(b)) {
    if (link.vlanId !== undefined) return link.vlanId === frameVlan;
    return true;
  }

  if (a.type === 'switch' && b.type === 'switch') {
    if (link.vlanId !== undefined) return link.vlanId === frameVlan;
    return a.vlanId === frameVlan && b.vlanId === frameVlan;
  }

  // Access port VLAN derives from link.vlanId ?? switch.vlanId so endpoint VLAN never shadows switch isolation.
  if (a.type === 'switch' || b.type === 'switch') {
    const sw = a.type === 'switch' ? a : b;
    const endpoint = a.type === 'switch' ? b : a;
    const accessVlan = link.vlanId ?? sw.vlanId;
    return accessVlan === frameVlan && endpoint.vlanId === frameVlan;
  }

  if (link.vlanId !== undefined) {
    return link.vlanId === frameVlan && a.vlanId === frameVlan && b.vlanId === frameVlan;
  }
  return a.vlanId === frameVlan && b.vlanId === frameVlan;
}

/**
 * Computes active topology links with RF wall attenuation, red-team wireless jamming,
 * auto-discovered wireless links, and bandwidth-weighted IEEE 802.1D STP loop blocking.
 */
export function computeEffectiveLinks(
  nodes: HostNode[],
  manualLinks: NetworkLink[],
  walls: RfWall[] = []
): { links: NetworkLink[]; stp: StpSummary } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const activeJammers = nodes.filter(
    (n) => n.jammingActive && n.status !== 'offline' && n.status !== 'quarantined'
  );
  const existingPairs = new Set<string>();

  const isJammedByAttacker = (a: HostNode, b: HostNode, medium: MediumType): boolean => {
    if (!MEDIUM_CATALOG[medium].wireless) return false;
    for (const j of activeJammers) {
      const r = Math.max(j.wirelessRadius, 240);
      if (distanceBetween(j, a) <= r || distanceBetween(j, b) <= r) return true;
    }
    return false;
  };

  const enrichedManual: NetworkLink[] = [];
  for (const l of manualLinks) {
    if (!l.active) continue;
    existingPairs.add(`${l.sourceId}::${l.targetId}`);
    existingPairs.add(`${l.targetId}::${l.sourceId}`);
    const a = nodeMap.get(l.sourceId);
    const b = nodeMap.get(l.targetId);
    if (a && b && MEDIUM_CATALOG[l.medium].wireless) {
      const conflict = hasChannelConflict(a, nodes) || hasChannelConflict(b, nodes);
      const rf = evaluateRfPropagation(a, b, l.medium, walls, conflict);
      enrichedManual.push({
        ...l,
        bandwidthMbps: rf.effectiveBandwidthMbps,
        lossRate: rf.effectiveLossRate,
        rssiDbm: rf.rssiDbm,
        wallLossDb: rf.wallLossDb,
        channelConflict: rf.channelConflict,
        jammed: l.jammed || !rf.reachable || isJammedByAttacker(a, b, l.medium),
      });
    } else {
      enrichedManual.push({ ...l });
    }
  }

  const autoLinks: NetworkLink[] = [];
  const radioTransmitters = nodes.filter(
    (n) =>
      n.status !== 'offline' &&
      n.status !== 'quarantined' &&
      n.wirelessRadius > 0 &&
      (n.type === 'wifi_ap' || n.type === 'cellular_5g' || n.type === 'iot_hub')
  );

  for (const tx of radioTransmitters) {
    const medium: MediumType =
      tx.wirelessMedium ||
      (tx.type === 'wifi_ap' ? 'wifi_6' : tx.type === 'cellular_5g' ? 'cellular_5g' : 'zigbee');
    const meta = MEDIUM_CATALOG[medium];
    const conflict = hasChannelConflict(tx, nodes);

    for (const peer of nodes) {
      if (peer.id === tx.id || peer.status === 'offline' || peer.status === 'quarantined') continue;
      if (existingPairs.has(`${tx.id}::${peer.id}`)) continue;
      const compatible =
        (tx.type === 'wifi_ap' &&
          (peer.type === 'pc' || peer.type === 'iot_hub' || peer.type === 'red_attacker')) ||
        (tx.type === 'cellular_5g' &&
          (peer.type === 'pc' ||
            peer.type === 'iot_hub' ||
            peer.type === 'router' ||
            peer.type === 'red_attacker')) ||
        (tx.type === 'iot_hub' && (peer.type === 'iot_hub' || peer.type === 'pc'));
      if (!compatible) continue;

      const dist = distanceBetween(tx, peer);
      if (dist <= tx.wirelessRadius) {
        const rf = evaluateRfPropagation(tx, peer, medium, walls, conflict);
        if (!rf.reachable) continue;
        const distRatio = dist / Math.max(1, tx.wirelessRadius);
        const jammed = isJammedByAttacker(tx, peer, medium);
        autoLinks.push({
          id: `auto-${tx.id}-${peer.id}`,
          sourceId: tx.id,
          targetId: peer.id,
          medium,
          bandwidthMbps: rf.effectiveBandwidthMbps,
          latencyMs: Number((meta.latencyMs * (1 + 0.5 * distRatio) + rf.wallLossDb * 0.25).toFixed(1)),
          lossRate: rf.effectiveLossRate,
          linkSecurity: tx.defaultCrypto || meta.defaultSecurity,
          active: true,
          jammed,
          autoWireless: true,
          rssiDbm: rf.rssiDbm,
          wallLossDb: rf.wallLossDb,
          channelConflict: rf.channelConflict,
        });
        existingPairs.add(`${tx.id}::${peer.id}`);
        existingPairs.add(`${peer.id}::${tx.id}`);
      }
    }
  }

  const combined = [...enrichedManual, ...autoLinks];
  const stpResult = computeStpTopology(nodes, combined);
  return { links: stpResult.links, stp: stpResult.summary };
}

export function checkNodeFirewall(
  node: HostNode,
  srcIp: string,
  protocol: AppProtocol,
  dstPort: number
): { blocked: boolean; reason?: string } {
  for (const rule of node.firewallRules) {
    if (!rule.enabled) continue;
    const ipMatch =
      rule.sourceIp === 'ANY' ||
      rule.sourceIp === srcIp ||
      (rule.sourceIp.includes('/') && isIpInCidr(srcIp, rule.sourceIp));
    const protoMatch = rule.protocol === 'ANY' || rule.protocol === protocol;
    const portMatch = rule.port === 'ANY' || rule.port === dstPort;
    if (ipMatch && protoMatch && portMatch) {
      if (rule.action === 'DENY') {
        return { blocked: true, reason: `${node.name} ACL blocked (${rule.comment || rule.sourceIp})` };
      }
      return { blocked: false };
    }
  }
  return { blocked: false };
}

export function findL2SegmentPath(
  startId: string,
  goalId: string,
  frameVlan: number,
  nodeMap: Map<string, HostNode>,
  adj: Map<string, { to: string; link: NetworkLink }[]>,
  preferredMedium?: MediumType
): { nodeIds: string[]; links: NetworkLink[] } | null {
  if (startId === goalId) return { nodeIds: [startId], links: [] };
  const visited = new Set<string>([startId]);
  const prev = new Map<string, { from: string; link: NetworkLink }>();
  const q: string[] = [startId];

  const goalNode = nodeMap.get(goalId);
  while (q.length > 0) {
    const cur = q.shift()!;
    const curNode = nodeMap.get(cur)!;
    const rawEdges = adj.get(cur) || [];
    const edges = preferredMedium
      ? [...rawEdges].sort((x, y) => Number(y.link.medium === preferredMedium) - Number(x.link.medium === preferredMedium))
      : rawEdges;
    for (const e of edges) {
      if (visited.has(e.to)) continue;
      const nextNode = nodeMap.get(e.to);
      if (!nextNode) continue;
      if (!linkPermitsVlan(e.link, curNode, nextNode, frameVlan)) continue;
      const isIntraSubnetProxy =
        (nextNode.type === 'load_balancer' || nextNode.type === 'cdn_edge') &&
        Boolean(goalNode && sameSubnet(nextNode.ip, nextNode.cidr, goalNode.ip));
      if (e.to !== goalId && !isL2Forwarder(nextNode) && !isIntraSubnetProxy) continue;
      visited.add(e.to);
      prev.set(e.to, { from: cur, link: e.link });
      if (e.to === goalId) {
        const nodeIds: string[] = [goalId];
        const links: NetworkLink[] = [];
        let p = goalId;
        while (p !== startId) {
          const step = prev.get(p)!;
          links.unshift(step.link);
          nodeIds.unshift(step.from);
          p = step.from;
        }
        return { nodeIds, links };
      }
      q.push(e.to);
    }
  }
  return null;
}
