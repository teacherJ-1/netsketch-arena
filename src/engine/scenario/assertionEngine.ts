import { conntrackAclStage } from '../pipeline/conntrackAclStage';
import { resolveBoundInterface } from '../pipeline/registry';
import type { PacketContext, SimWorld } from '../pipeline/types';
import {
  AssertionEvalResult,
  HostNode,
  LinkLoadTelemetry,
  MitmSession,
  NetworkLink,
  RfWall,
  ScoreState,
  TopologyAssertion,
  VpnTunnel,
} from '../types';
import { planPacketRoute } from '../routerEngine';

export interface AssertionProbeContext {
  tick: number;
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  vpnTunnels: VpnTunnel[];
  mitmSessions: MitmSession[];
  linkLoads: Record<string, LinkLoadTelemetry>;
  scores: ScoreState;
  slaDeliveryRate: number;
}

/**
 * Universal Side-Effect-Free Dry-Run Topology Assertion Engine.
 * Replaces rigid hardcoded mission rules so scenario authors can assert ANY architectural property:
 * reachability with latency/path constraints, isolation, SLA delivery rate, link utilization caps, or zero plaintext leaks.
 */
export function evaluateTopologyAssertions(
  assertions: TopologyAssertion[],
  ctx: AssertionProbeContext
): AssertionEvalResult[] {
  const nodeMap = new Map(ctx.nodes.map((n) => [n.id, n]));
  const results: AssertionEvalResult[] = [];

  for (const a of assertions) {
    if (a.kind === 'reachable') {
      const src = nodeMap.get(a.fromId);
      const dst = nodeMap.get(a.toId);
      if (!src || !dst) {
        results.push({
          assertionId: a.id,
          label: a.label,
          passed: false,
          detail: `Endpoint not found (${a.fromId} -> ${a.toId})`,
          checkedAtTick: ctx.tick,
        });
        continue;
      }
      const plan = planPacketRoute({
        source: src,
        target: dst,
        nodes: ctx.nodes,
        links: ctx.links,
        walls: ctx.walls,
        vpnTunnels: ctx.vpnTunnels,
        mitmSessions: ctx.mitmSessions,
        protocol: a.protocol,
        dstPort: a.port ?? (a.protocol === 'HTTPS' ? 443 : a.protocol === 'HTTP' ? 80 : 0),
      });
      const world: SimWorld = { ...ctx, subnets: [], spanMirroredPackets: [],
        nodes: ctx.nodes.map(n => ({ ...n, conntrack: n.conntrack?.map(c => ({ ...c })) })) };
      for (const [i, id] of plan.pathNodeIds.entries()) {
        const hop = world.nodes.find(n => n.id === id);
        if (!hop) continue;
        const packet: PacketContext = {
          id: a.id, sourceId: src.id, targetId: dst.id, currentNodeId: id,
          ingressIf: resolveBoundInterface(hop, plan.pathLinkIds[i - 1], world),
          egressIf: resolveBoundInterface(hop, plan.pathLinkIds[i], world),
          srcIp: src.ip, dstIp: dst.ip, srcPort: 40000, dstPort: a.port ?? (a.protocol === 'HTTPS' ? 443 : a.protocol === 'HTTP' ? 80 : 0),
          protocol: a.protocol, vlanId: src.vlanId, ttl: 64, sizeBytes: 54, crypto: 'none', attackKind: 'none',
          payload: '', extraLatencyMs: 0, trace: [],
        };
        if (conntrackAclStage.process(packet, world) === 'drop') {
          plan.blockedBy = id;
          plan.blockReason = packet.dropReason;
          break;
        }
      }

      const extraQueueLatency = plan.pathLinkIds.reduce(
        (sum, lid) => sum + (ctx.linkLoads[lid]?.extraLatencyMs || 0),
        0
      );
      const totalLat = Number((plan.totalLatencyMs + extraQueueLatency).toFixed(1));

      let passed = plan.reachable && !plan.blockedBy;
      let detail = passed
        ? `Reachable · ${totalLat} ms (${plan.pathNodeIds.length - 1} hops)`
        : plan.blockReason || plan.reason || 'Unreachable';

      if (passed && a.maxLatencyMs !== undefined && totalLat > a.maxLatencyMs) {
        passed = false;
        detail = `Latency exceeded (${totalLat} ms > limit ${a.maxLatencyMs} ms)`;
      }
      if (passed && a.mustTraverse && a.mustTraverse.length > 0) {
        const missing = a.mustTraverse.filter((id) => !plan.pathNodeIds.includes(id));
        if (missing.length > 0) {
          passed = false;
          detail = `Missed required nodes: ${missing.join(', ')}`;
        }
      }
      if (passed && a.mustAvoid && a.mustAvoid.length > 0) {
        const hit = a.mustAvoid.filter((id) => plan.pathNodeIds.includes(id));
        if (hit.length > 0) {
          passed = false;
          detail = `Traffic traversed forbidden nodes: ${hit.join(', ')}`;
        }
      }
      results.push({ assertionId: a.id, label: a.label, passed, detail, checkedAtTick: ctx.tick });
    } else if (a.kind === 'unreachable') {
      const src = nodeMap.get(a.fromId);
      const dst = nodeMap.get(a.toId);
      if (!src || !dst) {
        results.push({
          assertionId: a.id,
          label: a.label,
          passed: true,
          detail: 'Node isolated / not found',
          checkedAtTick: ctx.tick,
        });
        continue;
      }
      const plan = planPacketRoute({
        source: src,
        target: dst,
        nodes: ctx.nodes,
        links: ctx.links,
        walls: ctx.walls,
        vpnTunnels: ctx.vpnTunnels,
        mitmSessions: ctx.mitmSessions,
        protocol: a.protocol,
        dstPort: a.port ?? (a.protocol === 'HTTPS' ? 443 : a.protocol === 'HTTP' ? 80 : 0),
      });
      const world: SimWorld = { ...ctx, subnets: [], spanMirroredPackets: [],
        nodes: ctx.nodes.map(n => ({ ...n, conntrack: n.conntrack?.map(c => ({ ...c })) })) };
      for (const [i, id] of plan.pathNodeIds.entries()) {
        const hop = world.nodes.find(n => n.id === id);
        if (!hop) continue;
        const packet: PacketContext = {
          id: a.id, sourceId: src.id, targetId: dst.id, currentNodeId: id,
          ingressIf: resolveBoundInterface(hop, plan.pathLinkIds[i - 1], world),
          egressIf: resolveBoundInterface(hop, plan.pathLinkIds[i], world),
          srcIp: src.ip, dstIp: dst.ip, srcPort: 40000, dstPort: a.port ?? (a.protocol === 'HTTPS' ? 443 : a.protocol === 'HTTP' ? 80 : 0),
          protocol: a.protocol, vlanId: src.vlanId, ttl: 64, sizeBytes: 54, crypto: 'none', attackKind: 'none',
          payload: '', extraLatencyMs: 0, trace: [],
        };
        if (conntrackAclStage.process(packet, world) === 'drop') {
          plan.blockedBy = id;
          plan.blockReason = packet.dropReason;
          break;
        }
      }
      const isolated = !plan.reachable || Boolean(plan.blockedBy);
      results.push({
        assertionId: a.id,
        label: a.label,
        passed: isolated,
        detail: isolated
          ? `Isolated (${plan.blockReason || plan.reason || 'Unreachable'})`
          : `⚠️ Unauthorized reachability (${plan.pathNodeIds.length - 1} hops)`,
        checkedAtTick: ctx.tick,
      });
    } else if (a.kind === 'sla_delivery_rate') {
      const passed = ctx.slaDeliveryRate >= a.minRatio;
      results.push({
        assertionId: a.id,
        label: a.label,
        passed,
        detail: `Current SLA delivery rate ${(ctx.slaDeliveryRate * 100).toFixed(1)}% (required ≥ ${(a.minRatio * 100).toFixed(0)}%)`,
        checkedAtTick: ctx.tick,
      });
    } else if (a.kind === 'link_util_below') {
      const load = ctx.linkLoads[a.linkId];
      const util = load ? load.utilization : 0;
      const passed = util <= a.maxRatio;
      results.push({
        assertionId: a.id,
        label: a.label,
        passed,
        detail: `Link ${a.linkId} utilization ${(util * 100).toFixed(0)}% (limit ${(a.maxRatio * 100).toFixed(0)}%)`,
        checkedAtTick: ctx.tick,
      });
    } else if (a.kind === 'zero_plaintext_leak') {
      const passed = ctx.scores.plaintextLeaked === 0;
      results.push({
        assertionId: a.id,
        label: a.label,
        passed,
        detail: passed ? 'Zero plaintext leaks' : `${ctx.scores.plaintextLeaked} plaintext payload(s) leaked`,
        checkedAtTick: ctx.tick,
      });
    }
  }

  return results;
}
