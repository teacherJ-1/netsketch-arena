/// <reference lib="webworker" />
import { NodeSandboxHost } from '../engine/nodeRuntime/sandboxExecutor';
import { NodeExecOutcome, NodeInboundPacket } from '../engine/nodeRuntime/types';

export type NodeWorkerCommand =
  | {
      type: 'DEPLOY';
      requestId: string;
      nodeId: string;
      name: string;
      ip: string;
      code: string;
      env?: Record<string, unknown>;
      preserveKv?: boolean;
    }
  | { type: 'REMOVE'; nodeId: string }
  | { type: 'TICK'; requestId: string; nodeId: string; nowMs: number }
  | { type: 'PACKET'; requestId: string; nodeId: string; packet: NodeInboundPacket; nowMs: number };

export interface NodeWorkerReply {
  type: 'EXEC_RESULT';
  requestId: string;
  nodeId: string;
  outcome: NodeExecOutcome;
}

const host = new NodeSandboxHost();
const ctx = self as unknown as DedicatedWorkerGlobalScope;
const nativePostMessage = ctx.postMessage.bind(ctx);

const LOCKED_WORKER_GLOBALS = [
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'BroadcastChannel',
  'importScripts',
  'indexedDB',
  'caches',
  'postMessage',
  'close',
  'Worker',
  'SharedWorker',
  'WebTransport',
  'RTCPeerConnection',
  'navigator',
  'addEventListener',
  'removeEventListener',
  'dispatchEvent',
  'setTimeout',
  'setInterval',
  'queueMicrotask',
  'WebAssembly',
  'MessageChannel',
] as const;

// Lock down both own properties on globalThis AND prototype-chain methods before user code runs.
function lockDownTarget(target: object | null): void {
  if (!target) return;
  for (const prop of LOCKED_WORKER_GLOBALS) {
    try {
      Object.defineProperty(target, prop, {
        value: undefined,
        writable: false,
        configurable: false,
      });
    } catch {
      // Specific browser runtimes may mark some worker globals non-configurable.
    }
  }
}

ctx.onmessage = (event: MessageEvent<NodeWorkerCommand>) => {
  const msg = event.data;
  if (!msg) return;
  if (msg.type === 'REMOVE') {
    host.remove(msg.nodeId);
    return;
  }
  let outcome: NodeExecOutcome;
  if (msg.type === 'DEPLOY') {
    outcome = host.deploy({
      nodeId: msg.nodeId,
      name: msg.name,
      ip: msg.ip,
      code: msg.code,
      env: msg.env,
      preserveKv: msg.preserveKv,
    });
  } else if (msg.type === 'TICK') {
    outcome = host.tick(msg.nodeId, msg.nowMs);
  } else {
    outcome = host.deliverPacket(msg.nodeId, msg.packet, msg.nowMs);
  }
  const reply: NodeWorkerReply = {
    type: 'EXEC_RESULT',
    requestId: msg.requestId,
    nodeId: msg.nodeId,
    outcome,
  };
  try {
    nativePostMessage(reply);
  } catch (err) {
    nativePostMessage({
      type: 'EXEC_RESULT',
      requestId: msg.requestId,
      nodeId: msg.nodeId,
      outcome: {
        ok: false,
        error: `Worker serialization failed: ${err instanceof Error ? err.message : String(err)}`,
        actions: [],
        kv: {},
        elapsedMs: outcome.elapsedMs,
      },
    });
  }
};

// Freeze handler slot and walk worker prototype chain to neutralize prototype escapes.
try {
  Object.defineProperty(globalThis, 'onmessage', {
    value: ctx.onmessage,
    writable: false,
    configurable: false,
  });
} catch {
  // best-effort lock
}
// Lock down Function/Async/Generator constructors and freeze core primordials against prototype pollution
const fnProtos: object[] = [
  Function.prototype,
  Object.getPrototypeOf(async function () {}),
  Object.getPrototypeOf(function* () {}),
  Object.getPrototypeOf(async function* () {}),
];
for (const fp of fnProtos) {
  try {
    Object.defineProperty(fp, 'constructor', { value: undefined, writable: false, configurable: false });
  } catch { /* best-effort lock */ }
}
for (const primordial of [Object.prototype, Array.prototype, String.prototype, Uint8Array.prototype]) {
  try { Object.freeze(primordial); } catch { /* best-effort freeze */ }
}
let proto: object | null = globalThis;
for (let depth = 0; depth < 4 && proto && proto !== Object.prototype; depth++) {
  lockDownTarget(proto);
  proto = Object.getPrototypeOf(proto) as object | null;
}
