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

function portMatchesRule(dstPort: number, rulePort: number | string): boolean {
  if (rulePort === 'ANY' || rulePort === '*') return true;
  if (typeof rulePort === 'number') return rulePort === dstPort;
  const trimmed = rulePort.trim();
  if (trimmed.includes('-')) {
    const [loStr, hiStr] = trimmed.split('-', 2);
    const lo = Number(loStr);
    const hi = Number(hiStr);
    return Number.isFinite(lo) && Number.isFinite(hi) && dstPort >= lo && dstPort <= hi;
  }
  return Number(trimmed) === dstPort;
}

const RATE_LIMIT_WINDOW_TICKS = 20;
const RATE_LIMIT_THRESHOLD = 5;
const rateCounters = new Map<string, { windowStart: number; count: number }>();

function hitRateLimitCounter(key: string, tick: number): boolean {
  if (rateCounters.size > 512) rateCounters.clear();
  const entry = rateCounters.get(key);
  if (!entry || tick - entry.windowStart >= RATE_LIMIT_WINDOW_TICKS) {
    rateCounters.set(key, { windowStart: tick, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_THRESHOLD;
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
    if (!node) return 'continue';

    if (ctx.ingressIf?.status === 'DOWN' && node.id !== ctx.sourceId) {
      ctx.dropReason = `INTERFACE_DOWN: ${node.name}/${ctx.ingressIf.id} interface is DOWN`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }
    if (ctx.egressIf?.status === 'DOWN' && node.id !== ctx.targetId) {
      ctx.dropReason = `INTERFACE_DOWN: ${node.name}/${ctx.egressIf.id} egress interface is DOWN`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }

    if (!node.conntrack) node.conntrack = [];
    const beforeLen = node.conntrack.length;
    node.conntrack = node.conntrack.filter((c) => c.expiresAtTick >= world.tick);
    if (node.conntrack.length !== beforeLen) {
      world.conntrackDirtyNodeIds?.add(node.id);
    }

    const forwardTuple = makeFiveTuple(ctx.srcIp, ctx.srcPort, ctx.dstIp, ctx.dstPort, ctx.protocol);
    const reverseTuple = makeFiveTuple(ctx.dstIp, ctx.dstPort, ctx.srcIp, ctx.srcPort, ctx.protocol);
    const flags = String(ctx.tcpFlags || '').toUpperCase();
    const isSynOnly = flags.includes('SYN') && !flags.includes('ACK');
    const isRst = flags.includes('RST');

    // 1. Stateful Return-Traffic Fast Path + Port-Restricted Reverse De-NAT via ct.natMapped
    let existingRev = node.conntrack.find((c) => c.fiveTuple === reverseTuple);
    if (!existingRev && node.natEnabled) {
      existingRev = node.conntrack.find((c) => {
        if (!c.natMapped || c.natMapped.ip !== ctx.dstIp || c.natMapped.port !== ctx.dstPort) return false;
        const [origSrc = '', rest = ''] = c.fiveTuple.split('->');
        const slashIdx = rest.lastIndexOf('/');
        const origDstPart = slashIdx >= 0 ? rest.slice(0, slashIdx) : rest;
        const origProto = slashIdx >= 0 ? rest.slice(slashIdx + 1) : '';
        const dstSep = origDstPart.lastIndexOf(':');
        const origDstIp = dstSep > 0 ? origDstPart.slice(0, dstSep) : origDstPart;
        return origSrc.length > 0 && origDstIp === ctx.srcIp && (!origProto || origProto === ctx.protocol);
      });
      if (existingRev) {
        const origPart = existingRev.fiveTuple.split('->')[0] || '';
        const sep = origPart.lastIndexOf(':');
        if (sep > 0) {
          ctx.dstIp = origPart.slice(0, sep);
          ctx.dstPort = parseInt(origPart.slice(sep + 1), 10) || ctx.dstPort;
          ctx.trace.push(`DENAT:${node.name}(→${ctx.dstIp}:${ctx.dstPort})`);
        }
      }
    }
    const isEstablished = Boolean(
      existingRev || node.conntrack.some((c) => c.fiveTuple === forwardTuple && c.state === 'ESTABLISHED')
    );
    if (existingRev && node.id !== ctx.sourceId) {
      // Explicit ESTABLISHED DENY rules still take precedence over established return flows (enables emergency Blue blocks).
      const deniedByExplicitAcl = node.firewallRules.some((rule) => {
        if (!rule.enabled || rule.action !== 'DENY' || rule.connState !== 'ESTABLISHED') return false;
        if (rule.direction && rule.direction !== 'BOTH' && rule.direction !== 'IN') return false;
        return (
          ipMatchesRule(ctx.srcIp, rule.sourceIp) &&
          ipMatchesRule(ctx.dstIp, rule.dstIp) &&
          (rule.protocol === 'ANY' || rule.protocol === ctx.protocol) &&
          portMatchesRule(ctx.dstPort, rule.port)
        );
      });
      if (!deniedByExplicitAcl) {
        if (!isRst) {
          existingRev.state = 'ESTABLISHED';
          existingRev.expiresAtTick = world.tick + 300;
          world.conntrackDirtyNodeIds?.add(node.id);
        }
        ctx.trace.push(`CONNTRACK_ESTABLISHED:${node.name}`);
        return 'continue';
      }
    }

    // 2. SYN Cookie & SYN Rate-Limit protection against SYN Flood
    const isSynFlood = ctx.attackKind === 'syn_flood' || (isSynOnly && (node.synRateLimitMbps ?? 0) > 0 && (world.linkLoads[ctx.currentLink?.id ?? '']?.loadMbps ?? 0) > (node.synRateLimitMbps ?? Infinity));
    if (isSynFlood && (node.synCookieEnabled || (node.synRateLimitMbps ?? 0) > 0)) {
      ctx.dropReason = `SYN_COOKIE_MITIGATED: ${node.name} SYN Cookie / rate-limit mitigated half-open flood`;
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
      const portMatch = portMatchesRule(ctx.dstPort, rule.port);
      if (srcMatch && dstMatch && protoMatch && portMatch) {
        if (rule.action === 'DENY') {
          ctx.dropReason = `ACL_DENY: ${node.name}${ctx.ingressIf ? `/${ctx.ingressIf.id}` : ''} rule blocked (${rule.comment || rule.sourceIp})`;
          ctx.droppedByNodeId = node.id;
          ctx.trace.push(`ACL_DENY:${node.name}`);
          return 'drop';
        }
        if (rule.action === 'RATE_LIMIT') {
          const exceeded = hitRateLimitCounter(`${node.id}:${rule.id}:${ctx.srcIp}`, world.tick);
          if (ctx.attackKind === 'syn_flood' || ctx.attackKind === 'port_scan' || exceeded) {
            ctx.dropReason = `ACL_RATE_LIMIT: ${node.name} rate-limit drop (${rule.comment || rule.sourceIp})`;
            ctx.droppedByNodeId = node.id;
            ctx.trace.push(`ACL_RATELIMIT:${node.name}`);
            return 'drop';
          }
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
    if (node.id !== ctx.sourceId && !isRst && !node.conntrack.some((c) => c.fiveTuple === forwardTuple)) {
      if (node.conntrack.length >= 256) node.conntrack.shift();
      const isTcpProto = ctx.protocol === 'TCP' || ctx.protocol === 'HTTP' || ctx.protocol === 'HTTPS' || ctx.protocol === 'SSH';
      const initialState = isTcpProto && flags ? (isSynOnly ? 'SYN_SENT' : 'ESTABLISHED') : 'ESTABLISHED';
      if (!(isTcpProto && flags && !isSynOnly && !flags.includes('PSH') && !ctx.isReply && (flags === 'ACK' || flags === 'FIN'))) {
        node.conntrack.push({
          fiveTuple: forwardTuple,
          state: initialState,
          expiresAtTick: world.tick + 300,
        });
        world.conntrackDirtyNodeIds?.add(node.id);
      }
    }

    return 'continue';
  },
};
