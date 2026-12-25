import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { CustomIdsRule } from '../types';

function matchRuleText(rule: CustomIdsRule, ctx: PacketContext): boolean {
  const pat = rule.pattern.trim();
  if (!pat) return false;
  const http = ctx.wirePacket?.l7?.http;
  const headerStr = http?.headers
    ? Object.entries(http.headers)
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n')
    : '';
  const uriStr = http?.path || '';
  const target =
    rule.matchPhase === 'header'
      ? headerStr
      : rule.matchPhase === 'uri'
        ? uriStr || ctx.payload
        : rule.matchPhase === 'payload'
          ? http?.body || ctx.payload
          : `${uriStr}\n${headerStr}\n${http?.body || ''}\n${ctx.payload}`;

  if (pat.length > 128 || /[+*}]\s*\)\s*[+*{]/.test(pat)) return false;
  try {
    return new RegExp(pat, 'i').test(target.slice(0, 4096));
  } catch {
    return target.toLowerCase().includes(pat.toLowerCase());
  }
}

/**
 * Stage 7 (IPS Auto-Block, Custom L7 WAF/IDS Rules & SPAN Mirror Port):
 * - Copies traffic to designated SPAN mirror probe node (`spanMirrorToNodeId`)
 * - Evaluates user-authored `customIdsRules` (alert / drop / quarantine_src / redirect_honeypot)
 * - Automatically writes DENY ACL rule when ipsAutoBlock node inspects an active attack
 */
export const ipsSpanStage: PipelineStage = {
  id: 'ips_span',
  phase: 'ips_span',
  priority: 70,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node || node.id === ctx.sourceId) return 'continue';

    // 1. SPAN Port Mirroring (non-intrusive copy to monitoring probe)
    if (node.spanMirrorToNodeId) {
      world.spanMirroredPackets.push({
        mirrorNodeId: node.spanMirrorToNodeId,
        srcIp: ctx.srcIp,
        dstIp: ctx.dstIp,
        protocol: ctx.protocol,
        tick: world.tick,
      });
      if (world.spanMirroredPackets.length > 200) world.spanMirroredPackets.shift();
      ctx.trace.push(`SPAN:${node.name}->${node.spanMirrorToNodeId}`);
    }

    // 2. Programmable Custom L7 WAF / IDS Rules
    if (node.customIdsRules && node.customIdsRules.length > 0 && !ctx.isReply) {
      for (const rule of node.customIdsRules) {
        if (!rule.enabled) continue;
        if (!matchRuleText(rule, ctx)) continue;

        if (rule.action === 'alert') {
          ctx.trace.push(`WAF_ALERT:${node.name}[${rule.name}]`);
          continue;
        }
        if (rule.action === 'redirect_honeypot') {
          const hp =
            (rule.honeypotNodeId ? world.nodes.find((x) => x.id === rule.honeypotNodeId) : undefined) ||
            world.nodes.find((x) => x.honeypot && x.id !== node.id);
          if (hp) {
            ctx.redirectedTargetId = hp.id;
            ctx.targetId = hp.id;
            ctx.dstIp = hp.ip;
            ctx.trace.push(`WAF_HONEYPOT_REDIRECT:${node.name}[${rule.name}]->${hp.name}`);
            return 'redirect';
          }
        }
        if (rule.action === 'quarantine_src') {
          ctx.quarantineSrcIp = ctx.srcIp;
          ctx.dropReason = `WAF_QUARANTINE: ${node.name} matched rule "${rule.name}" and quarantined ${ctx.srcIp}`;
          ctx.droppedByNodeId = node.id;
          ctx.trace.push(`WAF_QUARANTINE:${node.name}[${rule.name}]`);
          return 'drop';
        }
        // default 'drop'
        ctx.dropReason = `WAF_DROP: ${node.name} matched custom WAF/IDS rule "${rule.name}"`;
        ctx.droppedByNodeId = node.id;
        ctx.trace.push(`WAF_DROP:${node.name}[${rule.name}]`);
        return 'drop';
      }
    }

    // 3. Real IPS Auto-Block Enforcement
    if (node.ipsAutoBlock && ctx.attackKind !== 'none' && ctx.attackKind !== 'sniff') {
      const exists = node.firewallRules.some(
        (r) => r.enabled && r.action === 'DENY' && r.sourceIp === ctx.srcIp
      );
      if (!exists) {
        node.firewallRules.push({
          id: `ips-${world.tick}-${Math.random().toString(36).slice(2, 6)}`,
          action: 'DENY',
          sourceIp: ctx.srcIp,
          protocol: 'ANY',
          port: 'ANY',
          enabled: true,
          comment: `IPS auto-block ${ctx.attackKind}`,
        });
      }
      ctx.dropReason = `IPS_AUTOBLOCK: ${node.name} auto-blocked ${ctx.attackKind} and banned ${ctx.srcIp}`;
      ctx.droppedByNodeId = node.id;
      ctx.trace.push(`IPS_BLOCK:${node.name}`);
      return 'drop';
    }

    return 'continue';
  },
};
