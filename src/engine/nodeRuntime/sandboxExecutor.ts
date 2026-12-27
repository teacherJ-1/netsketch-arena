import { AppProtocol, CryptoAlgorithm, SignatureMode } from '../types';
import { createNodeCryptoToolkit, NodeCryptoToolkit } from './cryptoToolkit';
import { NodeExecOutcome, NodeInboundPacket, NodeRuntimeAction } from './types';
import {
  MAX_ACTIONS_PER_EVENT,
  MAX_KV_KEYS,
  MAX_KV_VALUE_BYTES,
  MAX_SEND_PAYLOAD_BYTES,
  MAX_SENDS_PER_EVENT,
  RESERVED_KV_KEYS,
  sanitizeCloneableValue,
  stripStringsAndComments,
  validateNodeProgramCode,
} from './sandboxValidator';

export { stripStringsAndComments, validateNodeProgramCode };

interface CompiledHandlers {
  onInit?: (host: SandboxHostApi) => void;
  onTick?: (host: SandboxHostApi) => void;
  onPacket?: (host: SandboxHostApi, pkt: NodeInboundPacket) => void;
}

export interface SandboxHostApi {
  readonly id: string;
  readonly name: string;
  readonly ip: string;
  readonly now: number;
  readonly env: Readonly<Record<string, unknown>>;
  readonly kv: {
    get: (key: string) => unknown;
    set: (key: string, value: unknown) => void;
    del: (key: string) => void;
    keys: () => string[];
  };
  readonly crypto: NodeCryptoToolkit;
  send: (
    target: string,
    payload: unknown,
    opts?: {
      protocol?: AppProtocol;
      dstPort?: number;
      crypto?: CryptoAlgorithm;
      signatureMode?: SignatureMode;
    }
  ) => void;
  log: (text: string, level?: 'info' | 'warn' | 'success' | 'error') => void;
  callout: (text: string, tone?: 'blue' | 'teal' | 'red' | 'amber') => void;
  metric: (key: string, value: number) => void;
  artifact: (key: string, value: string) => void;
  readonly net: {
    addAcl: (rule: {
      action?: 'DENY' | 'ALLOW' | 'RATE_LIMIT';
      direction?: 'IN' | 'OUT';
      sourceIp?: string;
      dstIp?: string;
      protocol?: AppProtocol | 'ANY';
      port?: number | 'ANY';
      comment?: string;
    }) => void;
    removeAcl: (match: string) => void;
    addRoute: (route: { destinationCidr: string; nextHop: string; metric?: number }) => void;
    removeRoute: (destinationCidr: string) => void;
    announceBgp: (opts: { prefix: string; blackhole?: boolean; localPref?: number }) => void;
    setQuarantine: (targetNodeIdOrIp: string, quarantined: boolean) => void;
  };
}

interface NodeInstance {
  code: string;
  handlers: CompiledHandlers;
  kv: Record<string, unknown>;
  env: Record<string, unknown>;
  meta: { id: string; name: string; ip: string };
}

function compileHandlers(code: string): CompiledHandlers {
  const check = validateNodeProgramCode(code);
  if (!check.ok) throw new Error(check.error);

  const factorySource = `
    "use strict";
    ${code}
    return {
      onInit: typeof onInit === 'function' ? onInit : undefined,
      onTick: typeof onTick === 'function' ? onTick : undefined,
      onPacket: typeof onPacket === 'function' ? onPacket : undefined,
    };
  `;

  // Shadow host/browser/worker globals inside the sandbox closure (strict mode forbids naming a param "eval").
  const factory = new Function(
    'window',
    'document',
    'self',
    'globalThis',
    'postMessage',
    'onmessage',
    'close',
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'BroadcastChannel',
    'importScripts',
    'localStorage',
    'sessionStorage',
    'indexedDB',
    'caches',
    'navigator',
    'location',
    'Reflect',
    'Proxy',
    'Function',
    factorySource
  );
  return factory() as CompiledHandlers;
}

export class NodeSandboxHost {
  private instances = new Map<string, NodeInstance>();
  private toolkit: NodeCryptoToolkit = createNodeCryptoToolkit();

  deploy(params: {
    nodeId: string;
    name: string;
    ip: string;
    code: string;
    env?: Record<string, unknown>;
    preserveKv?: boolean;
  }): NodeExecOutcome {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const handlers = compileHandlers(params.code);
      const prev = this.instances.get(params.nodeId);
      const kv: Record<string, unknown> = Object.assign(Object.create(null), params.preserveKv && prev ? prev.kv : {});
      const inst: NodeInstance = {
        code: params.code,
        handlers,
        kv,
        env: params.env ? { ...params.env } : {},
        meta: { id: params.nodeId, name: params.name, ip: params.ip },
      };
      this.instances.set(params.nodeId, inst);
      if (handlers.onInit) {
        return this.runHandler(inst, (host) => handlers.onInit!(host));
      }
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return { ok: true, error: null, actions: [], kv: { ...inst.kv }, elapsedMs: Math.max(0, t1 - t0) };
    } catch (err) {
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        actions: [],
        kv: {},
        elapsedMs: Math.max(0, t1 - t0),
      };
    }
  }

  remove(nodeId: string): void {
    this.instances.delete(nodeId);
  }

  has(nodeId: string): boolean {
    return this.instances.has(nodeId);
  }

  tick(nodeId: string, nowMs = Date.now()): NodeExecOutcome {
    const inst = this.instances.get(nodeId);
    if (!inst || !inst.handlers.onTick) {
      return { ok: true, error: null, actions: [], kv: inst ? { ...inst.kv } : {}, elapsedMs: 0 };
    }
    return this.runHandler(inst, (host) => inst.handlers.onTick!(host), nowMs);
  }

  deliverPacket(nodeId: string, pkt: NodeInboundPacket, nowMs = Date.now()): NodeExecOutcome {
    const inst = this.instances.get(nodeId);
    if (!inst || !inst.handlers.onPacket) {
      return { ok: true, error: null, actions: [], kv: inst ? { ...inst.kv } : {}, elapsedMs: 0 };
    }
    return this.runHandler(inst, (host) => inst.handlers.onPacket!(host, Object.freeze({ ...pkt })), nowMs);
  }

  private runHandler(inst: NodeInstance, invoke: (host: SandboxHostApi) => void, nowMs = Date.now()): NodeExecOutcome {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const actions: NodeRuntimeAction[] = [];
    let sendCount = 0;

    const pushAction = (a: NodeRuntimeAction) => {
      if (actions.length >= MAX_ACTIONS_PER_EVENT) return;
      actions.push(a);
    };

    const hostObj: SandboxHostApi = {
      id: inst.meta.id,
      name: inst.meta.name,
      ip: inst.meta.ip,
      now: nowMs,
      env: Object.freeze({ ...inst.env }),
      crypto: this.toolkit,
      kv: Object.freeze({
        get: (key: string) => {
          const k = String(key);
          if (RESERVED_KV_KEYS.has(k) || !Object.prototype.hasOwnProperty.call(inst.kv, k)) return undefined;
          return inst.kv[k];
        },
        set: (key: string, value: unknown) => {
          const k = String(key).slice(0, 64);
          if (!k || RESERVED_KV_KEYS.has(k)) return;
          if (!Object.prototype.hasOwnProperty.call(inst.kv, k) && Object.keys(inst.kv).length >= MAX_KV_KEYS) return;
          const clean = sanitizeCloneableValue(value);
          if (!clean.ok) return;
          try {
            if (JSON.stringify(clean.value)?.length > MAX_KV_VALUE_BYTES) return;
          } catch {
            return;
          }
          inst.kv[k] = clean.value;
        },
        del: (key: string) => {
          const k = String(key);
          if (Object.prototype.hasOwnProperty.call(inst.kv, k)) delete inst.kv[k];
        },
        keys: () => Object.keys(inst.kv),
      }),
      send: (target, payload, opts) => {
        if (sendCount >= MAX_SENDS_PER_EVENT) return;
        sendCount++;
        const rawSerialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
        const serialized = rawSerialized.length > MAX_SEND_PAYLOAD_BYTES ? rawSerialized.slice(0, MAX_SEND_PAYLOAD_BYTES) : rawSerialized;
        pushAction({
          type: 'send',
          target: String(target),
          payload: serialized,
          protocol: opts?.protocol,
          dstPort: opts?.dstPort,
          crypto: opts?.crypto,
          signatureMode: opts?.signatureMode,
        });
      },
      log: (text, level = 'info') => pushAction({ type: 'log', level, text: String(text).slice(0, 400) }),
      callout: (text, tone = 'blue') => pushAction({ type: 'callout', text: String(text).slice(0, 80), tone }),
      metric: (key, value) => {
        if (Number.isFinite(value)) pushAction({ type: 'metric', key: String(key).slice(0, 40), value });
      },
      artifact: (key, value) => pushAction({ type: 'artifact', key: String(key).slice(0, 48), value: String(value).slice(0, 512) }),
      net: Object.freeze({
        addAcl: (rule) =>
          pushAction({
            type: 'net_add_acl',
            action: rule.action ?? 'DENY',
            direction: rule.direction ?? 'IN',
            sourceIp: String(rule.sourceIp ?? 'ANY'),
            dstIp: String(rule.dstIp ?? 'ANY'),
            protocol: rule.protocol ?? 'ANY',
            port: rule.port ?? 'ANY',
            comment: String(rule.comment ?? 'SDN script rule').slice(0, 80),
          }),
        removeAcl: (match) => pushAction({ type: 'net_remove_acl', match: String(match).slice(0, 80) }),
        addRoute: (route) =>
          pushAction({
            type: 'net_add_route',
            destinationCidr: String(route.destinationCidr),
            nextHop: String(route.nextHop),
            metric: Math.max(1, Math.min(255, Number(route.metric ?? 10) || 10)),
          }),
        removeRoute: (destinationCidr) =>
          pushAction({ type: 'net_remove_route', destinationCidr: String(destinationCidr) }),
        announceBgp: (opts) =>
          pushAction({
            type: 'net_announce_bgp',
            prefix: String(opts.prefix),
            blackhole: Boolean(opts.blackhole),
            localPref: opts.localPref !== undefined ? Number(opts.localPref) : undefined,
          }),
        setQuarantine: (target, quarantined) =>
          pushAction({ type: 'net_set_quarantine', target: String(target), quarantined: Boolean(quarantined) }),
      }),
    };
    const host: SandboxHostApi = Object.freeze(hostObj);

    try {
      invoke(host);
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        ok: true,
        error: null,
        actions,
        kv: { ...inst.kv },
        elapsedMs: Math.max(0, t1 - t0),
      };
    } catch (err) {
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        actions,
        kv: { ...inst.kv },
        elapsedMs: Math.max(0, t1 - t0),
      };
    }
  }
}
