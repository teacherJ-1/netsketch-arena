import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { HostNode, LinkLoadTelemetry, NetworkLink, RfWall, TrafficFlowSpec, VpnTunnel } from '../types';
import { planPacketRoute } from '../routerEngine';
import { evaluatePmtuDiscovery } from '../tcpCongestion';

/**
 * Pure Token-Bucket / Queueing Congestion Calculator:
 * Given a link's offered load (Mbps) and capacity (Mbps), computes:
 * - utilization = load / capacity
 * - queueing delay curve (rises sharply near saturation)
 * - tail-drop probability when load exceeds link capacity.
 */
export function evaluateLinkCongestion(
  linkId: string,
  loadMbps: number,
  capacityMbps: number
): LinkLoadTelemetry {
  const cap = Math.max(1, capacityMbps);
  const load = Math.max(0, loadMbps);
  const utilization = load / cap;

  let queueDropRate = 0;
  let extraLatencyMs: number;

  if (utilization <= 0.5) {
    extraLatencyMs = Number((utilization * 2).toFixed(1));
  } else if (utilization <= 1.0) {
    // M/M/1-like knee as queue fills toward 100%
    const pressure = (utilization - 0.5) / 0.5;
    extraLatencyMs = Number((1 + pressure * pressure * 24).toFixed(1));
    queueDropRate = utilization > 0.88 ? Number((((utilization - 0.88) / 0.12) * 0.12).toFixed(3)) : 0;
  } else {
    // Smooth monotonic tail-drop continuation above 100% saturation (no discontinuity at u = 1.0).
    const excessRatio = (load - cap) / load;
    queueDropRate = Number(Math.min(0.95, 0.12 + excessRatio * 0.88).toFixed(3));
    extraLatencyMs = Number((25 + Math.min(180, (utilization - 1) * 90)).toFixed(1));
  }

  return {
    linkId,
    loadMbps: Number(load.toFixed(1)),
    capacityMbps: cap,
    utilization: Number(utilization.toFixed(3)),
    queueDropRate,
    extraLatencyMs,
  };
}

/**
 * Aggregates all active continuous traffic flows (normal & DDoS floods) onto traversed links
 * using real control-plane routing (`planPacketRoute`), producing per-link congestion telemetry.
 */
export function computeWorldLinkLoads(params: {
  nodes: HostNode[];
  links: NetworkLink[];
  flows: TrafficFlowSpec[];
  walls?: RfWall[];
  vpnTunnels?: VpnTunnel[];
  routeCache?: Map<string, ReturnType<typeof planPacketRoute>>;
}): Record<string, LinkLoadTelemetry> {
  const { nodes, links, flows, walls = [], vpnTunnels = [], routeCache } = params;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const loadAcc = new Map<string, number>();

  for (const flow of flows) {
    if (!flow.active || flow.rateMbps <= 0) continue;
    const target = nodeMap.get(flow.targetId);
    if (!target || target.status === 'offline' || target.status === 'quarantined') continue;
    const perSourceRate = flow.rateMbps / Math.max(1, flow.sourceIds.length);

    for (const sid of flow.sourceIds) {
      const src = nodeMap.get(sid);
      if (!src || src.status === 'offline' || src.status === 'quarantined') continue;
      // Split flow across ECMP equal-cost buckets (4 hash seeds -> balances dual/quad-active trunks naturally.)
      const ecmpBuckets = 4;
      const bucketRate = perSourceRate / ecmpBuckets;
      for (let b = 0; b < ecmpBuckets; b++) {
        const cacheKey = `${sid}->${flow.targetId}:${flow.protocol}:${flow.dstPort ?? ''}:${b}`;
        let plan = routeCache?.get(cacheKey);
        if (!plan) {
          plan = planPacketRoute({
            source: src,
            target,
            nodes,
            links,
            walls,
            vpnTunnels,
            mitmSessions: [],
            protocol: flow.protocol,
            dstPort: flow.dstPort,
            ecmpHashSeed: b,
          });
          routeCache?.set(cacheKey, plan);
        }
        if (!plan.reachable || plan.blockedBy) continue;
        for (const lid of plan.pathLinkIds) {
          loadAcc.set(lid, (loadAcc.get(lid) || 0) + bucketRate);
        }
      }
    }
  }

  const out: Record<string, LinkLoadTelemetry> = {};
  for (const l of links) {
    const cap = l.capacityMbps || l.bandwidthMbps || 100;
    const load = loadAcc.get(l.id) || 0;
    out[l.id] = evaluateLinkCongestion(l.id, load, cap);
  }
  return out;
}

/**
 * Stage 8 (Egress Link Queue & Congestion Tail-Drop):
 * Adds queueing latency and performs TAIL_DROP when egress link queue is saturated.
 */
export const linkQueueStage: PipelineStage = {
  id: 'link_queue',
  phase: 'egress_queue',
  priority: 80,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const lnk = ctx.currentLink;
    if (!lnk) return 'continue';

    // RFC 1191 Path MTU Discovery enforcement against egress NIC MTU.
    const egressNode = world.nodes.find((n) => n.id === ctx.currentNodeId);
    const ifaceId = lnk.sourceId === ctx.currentNodeId ? lnk.sourceIfId : lnk.targetIfId;
    const egressNic = egressNode?.interfaces?.find((nic) => nic.id === ifaceId) ?? egressNode?.interfaces?.[0];
    const hopMtu = egressNic?.mtu;
    if (hopMtu && hopMtu > 0 && ctx.sizeBytes > hopMtu) {
      const dfBit = ctx.protocol !== 'ICMP' && ctx.protocol !== 'UDP';
      const pmtu = evaluatePmtuDiscovery(ctx.sizeBytes, [hopMtu], dfBit);
      if (!pmtu.allowed) {
        ctx.dropReason = pmtu.reason ?? `PMTU_EXCEEDED: ${ctx.sizeBytes}B > ${hopMtu}B`;
        ctx.droppedByNodeId = ctx.currentNodeId;
        return 'drop';
      }
      ctx.trace.push(`PMTU(${egressNode?.name ?? ctx.currentNodeId}): ${pmtu.reason ?? `fragmented @ ${hopMtu}B`}`);
    }

    const telemetry = world.linkLoads[lnk.id];
    if (!telemetry) return 'continue';

    ctx.extraLatencyMs += telemetry.extraLatencyMs;

    if (telemetry.queueDropRate > 0) {
      const r = ctx.deterministicRand !== undefined ? ctx.deterministicRand : Math.random();
      if (r < telemetry.queueDropRate) {
        ctx.dropReason = `TAIL_DROP: Link ${lnk.id} congested (${telemetry.loadMbps}/${telemetry.capacityMbps} Mbps, drop rate ${Math.round(telemetry.queueDropRate * 100)}%)`;
        ctx.droppedByNodeId = ctx.currentNodeId;
        return 'drop';
      }
    }
    return 'continue';
  },
};
