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
          detail: `端点不存在 (${a.fromId} -> ${a.toId})`,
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
        ? `可达 · ${totalLat} ms (${plan.pathNodeIds.length - 1} 跳)`
        : plan.blockReason || plan.reason || '不可达';

      if (passed && a.maxLatencyMs !== undefined && totalLat > a.maxLatencyMs) {
        passed = false;
        detail = `时延超标 (${totalLat} ms > 上限 ${a.maxLatencyMs} ms)`;
      }
      if (passed && a.mustTraverse && a.mustTraverse.length > 0) {
        const missing = a.mustTraverse.filter((id) => !plan.pathNodeIds.includes(id));
        if (missing.length > 0) {
          passed = false;
          detail = `未经过必经节点: ${missing.join(', ')}`;
        }
      }
      if (passed && a.mustAvoid && a.mustAvoid.length > 0) {
        const hit = a.mustAvoid.filter((id) => plan.pathNodeIds.includes(id));
        if (hit.length > 0) {
          passed = false;
          detail = `流量违规经过了禁区节点: ${hit.join(', ')}`;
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
          detail: '节点已隔离/不存在',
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
          ? `已隔离 (${plan.blockReason || plan.reason || '不可达'})`
          : `⚠️ 违规连通 (${plan.pathNodeIds.length - 1} 跳可达)`,
        checkedAtTick: ctx.tick,
      });
    } else if (a.kind === 'sla_delivery_rate') {
      const passed = ctx.slaDeliveryRate >= a.minRatio;
      results.push({
        assertionId: a.id,
        label: a.label,
        passed,
        detail: `当前 SLA 交付率 ${(ctx.slaDeliveryRate * 100).toFixed(1)}% (要求 ≥ ${(a.minRatio * 100).toFixed(0)}%)`,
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
        detail: `链路 ${a.linkId} 利用率 ${(util * 100).toFixed(0)}% (上限 ${(a.maxRatio * 100).toFixed(0)}%)`,
        checkedAtTick: ctx.tick,
      });
    } else if (a.kind === 'zero_plaintext_leak') {
      const passed = ctx.scores.plaintextLeaked === 0;
      results.push({
        assertionId: a.id,
        label: a.label,
        passed,
        detail: passed ? '零明文泄露' : `已泄露 ${ctx.scores.plaintextLeaked} 条明文载荷`,
        checkedAtTick: ctx.tick,
      });
    }
  }

  return results;
}
