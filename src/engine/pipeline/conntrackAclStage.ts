import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { isIpInCidr } from '../subnet';

function makeFiveTuple(
  srcIp: string,
  srcPort: number,
  dstIp: string,
  dstPort: number,
  proto: string
): string {
  return `${srcIp}:${srcPort}->${dstIp}:${dstPort}/${proto}`;
}

function ipMatchesRule(ip: string, pattern?: string): boolean {
  if (!pattern || pattern === 'ANY' || pattern === '*') return true;
  if (pattern === ip) return true;
  return pattern.includes('/') ? isIpInCidr(ip, pattern) : false;
}

/**
 * Stage 2 (Stateful Firewall & Conntrack):
 * - Automatically allows established return flows matching an active ConntrackEntry.
 * - Enforces per-interface directional ACLs (`IN`/`OUT`/`BOTH`), Src/Dst CIDR, Port, ConnState (`NEW`/`ESTABLISHED`)
 * - Supports ALLOW / DENY / RATE_LIMIT / MIRROR_SPAN actions + SYN Cookie defense
 */
export const conntrackAclStage: PipelineStage = {
  id: 'conntrack_acl',
  phase: 'conntrack_acl',
  priority: 20,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node || node.id === ctx.sourceId) return 'continue';

    if (ctx.ingressIf?.status === 'DOWN') {
      ctx.dropReason = `INTERFACE_DOWN: ${node.name}/${ctx.ingressIf.id} interface is DOWN`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }

    if (!node.conntrack) node.conntrack = [];
    // Prune expired conntrack entries lazily
    const beforeLen = node.conntrack.length;
    node.conntrack = node.conntrack.filter((c) => c.expiresAtTick >= world.tick);
    if (node.conntrack.length !== beforeLen) {
      world.conntrackDirtyNodeIds?.add(node.id);
    }

    const forwardTuple = makeFiveTuple(ctx.srcIp, ctx.srcPort, ctx.dstIp, ctx.dstPort, ctx.protocol);
    const reverseTuple = makeFiveTuple(ctx.dstIp, ctx.dstPort, ctx.srcIp, ctx.srcPort, ctx.protocol);

    // 1. Stateful Return-Traffic Fast Path: if reverse 5-tuple is ESTABLISHED/SYN_SENT, promote & allow.
    const existingRev = node.conntrack.find((c) => c.fiveTuple === reverseTuple);
    const isEstablished = Boolean(
      existingRev || node.conntrack.some((c) => c.fiveTuple === forwardTuple && c.state === 'ESTABLISHED')
    );
    if (existingRev) {
      existingRev.state = 'ESTABLISHED';
      existingRev.expiresAtTick = world.tick + 300;
      world.conntrackDirtyNodeIds?.add(node.id);
      ctx.trace.push(`CONNTRACK_ESTABLISHED:${node.name}`);
      return 'continue';
    }

    // 2. SYN Cookie protection against SYN Flood
    if (ctx.attackKind === 'syn_flood' && node.synCookieEnabled) {
      ctx.dropReason = `SYN_COOKIE_MITIGATED: ${node.name} SYN Cookie mitigated spoofed half-open flood`;
      ctx.droppedByNodeId = node.id;
      ctx.trace.push(`SYN_COOKIE_DROP:${node.name}`);
      return 'drop';
    }

    // 3. Directional & Stateful ACL filter
    const inbound = ctx.ingressIf?.inboundAclIds;
    const outbound = ctx.egressIf?.outboundAclIds;
    for (const direction of ['IN', 'OUT'] as const) {
      if (direction === 'IN' ? node.id === ctx.sourceId : node.id === ctx.targetId) continue;
      const ids = direction === 'IN' ? inbound : outbound;
      for (const rule of node.firewallRules) {
      if (rule.direction && rule.direction !== 'BOTH' && rule.direction !== direction) continue;
      if (ids?.length ? !ids.includes(rule.id) : (inbound?.includes(rule.id) || outbound?.includes(rule.id))) continue;
      if (!ids?.length && direction === 'OUT' && node.id !== ctx.sourceId && (!rule.direction || rule.direction === 'BOTH')) continue;
      if (!rule.enabled) continue;
      if (rule.connState === 'ESTABLISHED' && !isEstablished) continue;
      if (rule.connState === 'NEW' && isEstablished) continue;
      const srcMatch = ipMatchesRule(ctx.srcIp, rule.sourceIp);
      const dstMatch = ipMatchesRule(ctx.dstIp, rule.dstIp);
      const protoMatch = rule.protocol === 'ANY' || rule.protocol === ctx.protocol;
      const portMatch = rule.port === 'ANY' || rule.port === ctx.dstPort;
      if (srcMatch && dstMatch && protoMatch && portMatch) {
        if (rule.action === 'DENY') {
          ctx.dropReason = `ACL_DENY: ${node.name}${ctx.ingressIf ? `/${ctx.ingressIf.id}` : ''} rule blocked (${rule.comment || rule.sourceIp})`;
          ctx.droppedByNodeId = node.id;
          ctx.trace.push(`ACL_DENY:${node.name}`);
          return 'drop';
        }
        if (
          rule.action === 'RATE_LIMIT' &&
          (ctx.attackKind === 'syn_flood' || ctx.attackKind === 'port_scan')
        ) {
          ctx.dropReason = `ACL_RATE_LIMIT: ${node.name} rate-limit drop (${rule.comment || rule.sourceIp})`;
          ctx.droppedByNodeId = node.id;
          ctx.trace.push(`ACL_RATELIMIT:${node.name}`);
          return 'drop';
        }
        if (rule.action === 'MIRROR_SPAN') {
          const mirrorTarget = node.spanMirrorToNodeId || 'ids-probe';
          world.spanMirroredPackets.push({
            mirrorNodeId: mirrorTarget,
            srcIp: ctx.srcIp,
            dstIp: ctx.dstIp,
            protocol: ctx.protocol,
            tick: world.tick,
          });
          ctx.trace.push(`ACL_MIRROR_SPAN:${node.name}->${mirrorTarget}`);
          continue;
        }
        ctx.trace.push(`ACL_ALLOW:${node.name}`);
        break; // Explicit ALLOW
      }
    }

    }
    // 4. Record new stateful Conntrack entry (bounded to 256 entries per firewall/router)
    if (!node.conntrack.some((c) => c.fiveTuple === forwardTuple)) {
      if (node.conntrack.length >= 256) node.conntrack.shift();
      const flags = String(ctx.tcpFlags || '').toUpperCase();
      node.conntrack.push({
        fiveTuple: forwardTuple,
        state: flags.includes('SYN') && !flags.includes('ACK') ? 'SYN_SENT' : 'ESTABLISHED',
        expiresAtTick: world.tick + 300,
      });
      world.conntrackDirtyNodeIds?.add(node.id);
    }

    return 'continue';
  },
};
