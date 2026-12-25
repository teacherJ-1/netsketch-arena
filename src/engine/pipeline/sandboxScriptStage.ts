import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { runSandboxedMicroScript } from '../sandboxScriptEngine';

/**
 * Stage 7.5 (Strictly Sandboxed Custom Micro-Script Engine):
 * Executes user-authored custom protocol parsers or congestion algorithms on ANY node
 * with ZERO eval/Function/DOM/Node/network access and a strict step budget.
 */
export const sandboxScriptStage: PipelineStage = {
  id: 'custom_script',
  phase: 'custom_script',
  priority: 65,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node || !node.microScript || !node.microScript.trim() || ctx.isReply) return 'continue';

    if (!node.scriptState) node.scriptState = {};
    const res = runSandboxedMicroScript(node.microScript, ctx, node.scriptState);
    if (!res.ok) {
      ctx.trace.push(`SCRIPT_ERR:${node.name}(${res.error})`);
      return 'continue';
    }

    if (res.stateMutated) {
      world.scriptStateDirtyNodeIds?.add(node.id);
    }
    if (res.addedLatencyMs > 0) {
      ctx.extraLatencyMs += res.addedLatencyMs;
    }
    for (const t of res.traces) {
      ctx.trace.push(`SCRIPT:${node.name}[${t}]`);
    }
    if (res.customReplyPayload) {
      ctx.generatedResponse = {
        protocol: ctx.protocol,
        srcPort: ctx.dstPort,
        dstPort: ctx.srcPort,
        payload: res.customReplyPayload,
        phaseLabel: 'SCRIPT REPLY',
      };
      ctx.trace.push(`SCRIPT_REPLY:${node.name}`);
    }
    if (res.outcome === 'redirect' && res.redirectTargetId) {
      ctx.redirectedTargetId = res.redirectTargetId;
      ctx.trace.push(`SCRIPT_REDIRECT:${node.name}->${res.redirectTargetId}`);
      return 'redirect';
    }
    if (res.outcome === 'drop') {
      ctx.dropReason = res.dropReason || `SCRIPT_DROP: ${node.name} custom micro-script dropped packet`;
      ctx.droppedByNodeId = node.id;
      ctx.trace.push(`SCRIPT_DROP:${node.name}`);
      return 'drop';
    }
    return 'continue';
  },
};
