import {
  HostNode,
  LinkLoadTelemetry,
  MitmSession,
  NetworkLink,
  RfWall,
  TrafficFlowSpec,
  VpnTunnel,
} from '../engine/types';
import { planPacketRoute, RoutePlan } from '../engine/routerEngine';

export interface FlowEvaluationContext {
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  vpnTunnels: VpnTunnel[];
  mitmSessions: MitmSession[];
  flows: TrafficFlowSpec[];
  linkLoads: Record<string, LinkLoadTelemetry>;
}

/**
 * Computes weighted end-to-end SLA delivery rate across all active traffic flows,
 * accounting for route reachability and worst-hop tail-drop congestion.
 */
export function computeWorldSlaDeliveryRate(
  ctx: FlowEvaluationContext,
  routeCache?: Map<string, RoutePlan>
): number {
  const activeFlows = ctx.flows.filter((f) => f.active);
  if (activeFlows.length > 0 && ctx.nodes.length > 0) {
    const nodeMap = new Map(ctx.nodes.map((n) => [n.id, n]));
    let totalWeight = 0;
    let deliveredWeight = 0;
    for (const f of activeFlows) {
      const dst = nodeMap.get(f.targetId);
      const w = Math.max(1, f.rateMbps) / Math.max(1, f.sourceIds.length);
      for (const sid of f.sourceIds) {
        totalWeight += w;
        const src = nodeMap.get(sid);
        if (!src || !dst) continue;
        const cacheKey = `${sid}->${f.targetId}:${f.protocol}:${f.dstPort ?? ''}:0`;
        const plan =
          (ctx.mitmSessions.length === 0 ? routeCache?.get(cacheKey) : undefined) ??
          planPacketRoute({
            source: src,
            target: dst,
            nodes: ctx.nodes,
            links: ctx.links,
            walls: ctx.walls,
            vpnTunnels: ctx.vpnTunnels,
            mitmSessions: ctx.mitmSessions,
            protocol: f.protocol,
            dstPort: f.dstPort,
          });
        if (!plan.reachable || plan.blockedBy) continue;
        const maxDrop = plan.pathLinkIds.reduce(
          (m, lid) => Math.max(m, ctx.linkLoads[lid]?.queueDropRate ?? 0),
          0
        );
        deliveredWeight += w * Math.max(0, 1 - maxDrop);
      }
    }
    if (totalWeight > 0) {
      return Number(Math.max(0, Math.min(1, deliveredWeight / totalWeight)).toFixed(3));
    }
  }
  const loads = Object.values(ctx.linkLoads);
  if (loads.length === 0) return 1;
  const maxDrop = loads.reduce((m, l) => Math.max(m, l.queueDropRate), 0);
  return Number(Math.max(0, 1 - maxDrop).toFixed(3));
}

/**
 * Computes live CPU pressure overrides on target hosts reachable by active traffic flows.
 */
export function computeTargetNodeCpuOverrides(ctx: FlowEvaluationContext): Record<string, number> {
  const nodeCpuOverrides: Record<string, number> = {};
  const nodeMap = new Map(ctx.nodes.map((n) => [n.id, n]));
  for (const f of ctx.flows) {
    if (!f.active) continue;
    const dst = nodeMap.get(f.targetId);
    if (!dst) continue;
    const reachable = f.sourceIds.some((sid) => {
      const src = nodeMap.get(sid);
      if (!src) return false;
      const p = planPacketRoute({
        source: src,
        target: dst,
        nodes: ctx.nodes,
        links: ctx.links,
        walls: ctx.walls,
        vpnTunnels: ctx.vpnTunnels,
        mitmSessions: ctx.mitmSessions,
        protocol: f.protocol,
        dstPort: f.dstPort,
      });
      return p.reachable && !p.blockedBy;
    });
    if (!reachable) continue;
    const bump = Math.min(82, Math.round(f.rateMbps * 0.12));
    nodeCpuOverrides[f.targetId] = Math.min(99, (nodeCpuOverrides[f.targetId] || 15) + bump);
  }
  return nodeCpuOverrides;
}
