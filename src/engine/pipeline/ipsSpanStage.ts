import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { CustomIdsRule } from '../types';
import { safeRegexTest } from '../dpi/dpiScriptVm';

function matchRuleText(rule: CustomIdsRule, ctx: PacketContext): boolean {
  const pat = rule.pattern.trim();
  if (!pat) return false;
  const http = ctx.wirePacket?.l7?.http;
  let headerStr = http?.headers
    ? Object.entries(http.headers)
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n')
    : '';
  if (!headerStr && ctx.payload) {
    const splitIdx = ctx.payload.indexOf('\n\n');
    const headBlock = splitIdx >= 0 ? ctx.payload.slice(0, splitIdx) : ctx.payload;
    headerStr = headBlock
      .split(/\r?\n/)
      .filter((line) => /^[A-Za-z0-9-]+:\s*/.test(line))
      .join('\n');
  }
  const uriStr = http?.path || '';
  const target =
    rule.matchPhase === 'header'
      ? headerStr
      : rule.matchPhase === 'uri'
        ? uriStr || ctx.payload
        : rule.matchPhase === 'payload'
          ? http?.body || ctx.payload
          : `${uriStr}\n${headerStr}\n${http?.body || ''}\n${ctx.payload}`;

  return safeRegexTest(pat, target, true);
}

/**
 * Stage 5b (IPS Auto-Block, Custom L7 WAF/IDS Rules & SPAN Mirror Port):
 * Runs BEFORE app_service (priority 52 < 60) so WAF-dropped requests never mint sessions.
 * Respects encryption boundaries (non-terminating L2/transit nodes cannot inspect encrypted L7 bodies).
 */
export const ipsSpanStage: PipelineStage = {
  id: 'ips_span',
  phase: 'ips_span',
  priority: 52,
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
    // Transit L2 switches cannot inspect end-to-end TLS/VPN ciphertext unless plaintext or TLS-terminating node.
    const canInspectL7 =
      ctx.crypto === 'none' ||
      (!ctx.insideVpn &&
        (node.id === ctx.targetId ||
          node.type === 'blue_firewall' ||
          node.type === 'cdn_edge' ||
          node.type === 'load_balancer'));

    if (canInspectL7 && node.customIdsRules && node.customIdsRules.length > 0 && !ctx.isReply) {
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
        ctx.dropReason = `WAF_DROP: ${node.name} matched custom WAF/IDS rule "${rule.name}"`;
        ctx.droppedByNodeId = node.id;
        ctx.trace.push(`WAF_DROP:${node.name}[${rule.name}]`);
        return 'drop';
      }
    }

    // 2b. Active IDS Sensor Telemetry (wires node.idsEnabled toggle cleanly)
    if (node.idsEnabled && ctx.attackKind !== 'none' && !node.ipsAutoBlock) {
      ctx.trace.push(`IDS_ALERT:${node.name}(${ctx.attackKind})`);
    }

    // 3. Real IPS Auto-Block Enforcement
    if (node.ipsAutoBlock && ctx.attackKind !== 'none' && ctx.attackKind !== 'sniff') {
      const exists = node.firewallRules.some(
        (r) => r.enabled && r.action === 'DENY' && r.sourceIp === ctx.srcIp
      );
      if (!exists) {
        // Prepend IPS auto-block rule ahead of ALLOW rules so banned attackers cannot bypass via permissive rules
        node.firewallRules.unshift({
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
