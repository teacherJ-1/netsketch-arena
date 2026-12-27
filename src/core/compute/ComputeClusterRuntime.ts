import { IDisposableRuntime } from '../lifecycle';
import { NodeSandboxHost } from '../../engine/nodeRuntime/sandboxExecutor';
import { validateNodeProgramCode } from '../../engine/nodeRuntime/sandboxValidator';
import type {
  NodeExecOutcome,
  NodeExecutionState,
  NodeInboundPacket,
  NodeProgramSpec,
} from '../../engine/nodeRuntime/types';

/**
 * Encapsulated OOP Programmable Node Compute Cluster Runtime.
 * Manages per-node script deployment, sandbox validation, isolated execution states,
 * clean KV reset, and explicit node removal without leaking across scenarios.
 */
export class ComputeClusterRuntime implements IDisposableRuntime {
  public readonly runtimeId: string;
  private disposed = false;
  private readonly sandbox = new NodeSandboxHost();
  private readonly programs = new Map<string, NodeProgramSpec>();
  private readonly states = new Map<string, NodeExecutionState>();

  constructor(runtimeId = `compute-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`) {
    this.runtimeId = runtimeId;
  }

  private ensureActive(): void {
    if (this.disposed) throw new Error(`ComputeClusterRuntime(${this.runtimeId}) has been disposed`);
  }

  validateCode(code: string): { ok: boolean; error?: string } {
    this.ensureActive();
    return validateNodeProgramCode(code);
  }

  deploy(
    nodeId: string,
    meta: { name: string; ip: string },
    spec: NodeProgramSpec,
    preserveKv = false
  ): NodeExecOutcome {
    this.ensureActive();
    const check = this.validateCode(spec.code);
    if (!check.ok) {
      return { ok: false, error: check.error || 'Validation failed', actions: [], kv: {}, elapsedMs: 0 };
    }
    this.programs.set(nodeId, structuredClone(spec));
    const outcome = this.sandbox.deploy({
      nodeId,
      name: meta.name,
      ip: meta.ip,
      code: spec.code,
      env: spec.env,
      preserveKv,
    });
    this.applyOutcome(nodeId, outcome);
    return outcome;
  }

  tick(nodeId: string, nowMs = Date.now()): NodeExecOutcome {
    this.ensureActive();
    const spec = this.programs.get(nodeId);
    if (!spec || !spec.enabled) {
      return { ok: true, error: null, actions: [], kv: this.states.get(nodeId)?.kv ?? {}, elapsedMs: 0 };
    }
    const outcome = this.sandbox.tick(nodeId, nowMs);
    this.applyOutcome(nodeId, outcome);
    return outcome;
  }

  deliverPacket(nodeId: string, packet: NodeInboundPacket, nowMs = Date.now()): NodeExecOutcome {
    this.ensureActive();
    const outcome = this.sandbox.deliverPacket(nodeId, packet, nowMs);
    this.applyOutcome(nodeId, outcome);
    return outcome;
  }

  removeNode(nodeId: string): void {
    this.ensureActive();
    this.sandbox.remove(nodeId);
    this.programs.delete(nodeId);
    this.states.delete(nodeId);
  }

  /** Resets runtime KV cleanly in BOTH state cache AND sandbox execution host. */
  resetKv(nodeId?: string): void {
    this.ensureActive();
    if (nodeId) {
      this.sandbox.remove(nodeId);
      this.states.delete(nodeId);
      return;
    }
    for (const id of Array.from(this.programs.keys())) {
      this.sandbox.remove(id);
    }
    this.states.clear();
  }

  getState(nodeId: string): NodeExecutionState | undefined {
    return this.states.get(nodeId);
  }

  listProgramNodeIds(): string[] {
    return Array.from(this.programs.keys());
  }

  private applyOutcome(nodeId: string, outcome: NodeExecOutcome): void {
    const prev = this.states.get(nodeId) ?? {
      nodeId,
      kv: {},
      metrics: {},
      artifacts: {},
      logs: [],
      lastError: null,
      execCount: 0,
    };
    const nextMetrics = { ...prev.metrics };
    const nextArtifacts = { ...prev.artifacts };
    const nextLogs = [...prev.logs];
    for (const act of outcome.actions) {
      if (act.type === 'metric') nextMetrics[act.key] = act.value;
      else if (act.type === 'artifact') nextArtifacts[act.key] = act.value;
      else if (act.type === 'log') nextLogs.push({ ts: Date.now(), level: act.level, text: act.text });
    }
    this.states.set(nodeId, {
      nodeId,
      kv: structuredClone(outcome.kv),
      metrics: nextMetrics,
      artifacts: nextArtifacts,
      logs: nextLogs.slice(-120),
      lastError: outcome.error,
      execCount: prev.execCount + 1,
    });
  }

  reset(): void {
    this.resetKv();
    this.programs.clear();
  }

  dispose(): void {
    this.reset();
    this.disposed = true;
  }
}
