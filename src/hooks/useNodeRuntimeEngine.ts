import { useCallback, useEffect, useRef } from 'react';
import {
  CONTEST_JUDGE_PROGRAM,
  generateDesChallengeProblem,
  NodeInboundPacket,
  NodeRuntimeAction,
} from '../engine/nodeRuntime';
import { convergeBgpInternet } from '../engine/bgpEngine';
import { parseCidr } from '../engine/subnet';
import { PacketDispatchOutcome, SendPacketRequest } from '../engine/dispatch/packetDispatchCore';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useNodeRuntimeStore } from '../store/nodeRuntimeStore';
import { bi } from '../i18n';
import { handleLanBridgeRequest } from './lanBridgeHandler';
import type { LanNodeBridgeRequest } from '../types/electronApi';
import type { NodeWorkerCommand, NodeWorkerReply } from '../worker/nodeComputeWorker';

const PUMP_INTERVAL_MS = 140;
const NODE_EXEC_TIMEOUT_MS = 2500;

function resolveTargetNodeId(target: string): string | null {
  const nodes = useTopologyStore.getState().nodes;
  const byId = nodes.find((n) => n.id === target);
  if (byId) return byId.id;
  const byIp = nodes.find((n) => n.ip === target || n.anycastIp === target);
  if (byIp) return byIp.id;
  const byName = nodes.find((n) => n.name.toLowerCase() === target.toLowerCase());
  return byName?.id ?? null;
}

/**
 * Global runtime coordinator for user-authored programmable node scripts (virtual Web Worker + LAN devices).
 * Routes all script host.send() calls through NetSketch Arena's real 9-stage L1-L7 packet pipeline.
 */
export function useNodeRuntimeEngine(params: {
  sendPacketCore: (req: SendPacketRequest) => Promise<PacketDispatchOutcome>;
}) {
  const sendPacketRef = useRef(params.sendPacketCore);
  useEffect(() => {
    sendPacketRef.current = params.sendPacketCore;
  }, [params.sendPacketCore]);

  const workerRef = useRef<Worker | null>(null);
  const deployedSpecRef = useRef<Map<string, import('../engine/nodeRuntime/types').NodeProgramSpec>>(new Map());
  const inFlightRef = useRef<Set<string>>(new Set());
  const pendingTimersRef = useRef<Map<string, { nodeId: string; timer: ReturnType<typeof setTimeout> }>>(new Map());
  const lastTickRef = useRef<Map<string, number>>(new Map());
  const lanInboxRef = useRef<Map<string, NodeInboundPacket[]>>(new Map());
  const reqSeqRef = useRef(0);

  const activePresetId = useTopologyStore((s) => s.activePresetId);
  const scenarioLoadKey = useTopologyStore((s) => s.scenarioLoadKey);
  const resetCounter = useNodeRuntimeStore((s) => s.resetCounter);

  const handleActions = useCallback((sourceNodeId: string, actions: NodeRuntimeAction[]) => {
    const session = useSessionStore.getState();
    const topo = useTopologyStore.getState();
    let triggerBgpReconverge = false;

    for (const act of actions) {
      if (act.type === 'callout') {
        session.pushCallout(sourceNodeId, act.text, act.tone ?? 'blue');
      } else if (act.type === 'send') {
        const targetId = resolveTargetNodeId(act.target);
        if (!targetId || targetId === sourceNodeId) continue;
        const protocol = act.protocol ?? 'HTTPS';
        const crypto = act.crypto ?? (protocol === 'HTTP' ? 'none' : 'tls13-aes-256-gcm');
        const dstPort = act.dstPort ?? (protocol === 'HTTP' ? 80 : protocol === 'HTTPS' ? 443 : 8080);
        void sendPacketRef.current({
          sourceId: sourceNodeId,
          targetId,
          protocol,
          dstPort,
          payload: act.payload,
          crypto,
          signatureMode: act.signatureMode ?? (crypto === 'none' ? 'none' : 'ed25519'),
          skipAutoReply: true,
          quietLog: true,
        });
      } else if (act.type === 'net_add_acl') {
        topo.setNodes((prev) =>
          prev.map((n) =>
            n.id === sourceNodeId
              ? {
                  ...n,
                  firewallRules: [
                    ...n.firewallRules,
                    {
                      id: `sdn-acl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                      action: act.action,
                      direction: act.direction,
                      sourceIp: act.sourceIp,
                      dstIp: act.dstIp,
                      protocol: act.protocol,
                      port: act.port,
                      connState: 'ANY',
                      enabled: true,
                      comment: act.comment,
                    },
                  ],
                }
              : n
          )
        );
        topo.markDirty();
      } else if (act.type === 'net_remove_acl') {
        topo.setNodes((prev) =>
          prev.map((n) =>
            n.id === sourceNodeId
              ? {
                  ...n,
                  firewallRules: n.firewallRules.filter(
                    (r) => r.sourceIp !== act.match && r.comment !== act.match && r.id !== act.match
                  ),
                }
              : n
          )
        );
        topo.markDirty();
      } else if (act.type === 'net_add_route' && parseCidr(act.destinationCidr)) {
        topo.setNodes((prev) =>
          prev.map((n) =>
            n.id === sourceNodeId
              ? {
                  ...n,
                  routes: [
                    ...n.routes.filter((r) => !(r.proto === 'S' && r.destinationCidr === act.destinationCidr)),
                    {
                      destinationCidr: act.destinationCidr,
                      nextHop: act.nextHop,
                      interfaceName: 'eth0',
                      metric: act.metric,
                      proto: 'S',
                    },
                  ],
                }
              : n
          )
        );
        topo.markDirty();
      } else if (act.type === 'net_remove_route') {
        topo.setNodes((prev) =>
          prev.map((n) =>
            n.id === sourceNodeId
              ? { ...n, routes: n.routes.filter((r) => r.destinationCidr !== act.destinationCidr) }
              : n
          )
        );
        topo.markDirty();
      } else if (act.type === 'net_announce_bgp' && parseCidr(act.prefix)) {
        topo.setNodes((prev) =>
          prev.map((n) => {
            if (n.id !== sourceNodeId) return n;
            const asNum = n.asNumber ?? 65001;
            const nextTable = [
              ...(n.bgpTable ?? []).filter((b) => b.prefix !== act.prefix),
              {
                prefix: act.prefix,
                originAs: asNum,
                asPath: [asNum],
                nextHopIp: '0.0.0.0',
                nextHopNodeId: n.id,
                localPref: act.localPref ?? 200,
                rpkiStatus: 'VALID' as const,
                communities: act.blackhole ? ['65535:666'] : undefined,
                blackholed: act.blackhole,
              },
            ];
            return { ...n, asNumber: asNum, bgpEnabled: true, bgpTable: nextTable };
          })
        );
        triggerBgpReconverge = true;
        topo.markDirty();
      } else if (act.type === 'net_set_quarantine') {
        const targetId = resolveTargetNodeId(act.target);
        const srcNode = topo.nodes.find((n) => n.id === sourceNodeId);
        const dstNode = targetId ? topo.nodes.find((n) => n.id === targetId) : undefined;
        // Enforce ownership: Red scripts may never quarantine Blue/neutral infrastructure.
        const allowed = Boolean(srcNode && dstNode && (srcNode.team !== 'red' || dstNode.team === 'red'));
        if (targetId && allowed) {
          topo.setNodes((prev) =>
            prev.map((n) => (n.id === targetId ? { ...n, status: act.quarantined ? 'quarantined' : 'online' } : n))
          );
          topo.markDirty();
        }
      }
    }

    if (triggerBgpReconverge) {
      const latest = useTopologyStore.getState();
      const res = convergeBgpInternet(latest.nodes, useSessionStore.getState().effectiveLinks, null, latest.subnets);
      latest.setNodes(res.updatedNodes);
    }
  }, []);

  // Initialize neutral Judge service ONLY when the open DES challenge preset is freshly loaded (never overwrite imported saves).
  useEffect(() => {
    const store = useNodeRuntimeStore.getState();
    deployedSpecRef.current.clear();
    inFlightRef.current.clear();
    lastTickRef.current.clear();
    lanInboxRef.current.clear();

    if (store.restoredFromPersistence) {
      store.clearPersistenceFlag();
      return;
    }

    if (activePresetId === 'des-distributed-crack') {
      const { problem } = generateDesChallengeProblem({ mode: 'CBC', unknownBits: 16 });
      store.setProgramsBulk({
        'contest-judge': {
          name: 'Contest Judge (Neutral Verifier)',
          code: CONTEST_JUDGE_PROGRAM,
          enabled: true,
          tickMs: 0,
          env: { ...problem },
        },
      });
    } else {
      store.setProgramsBulk({});
    }
    store.setComputeRunning(false);
  }, [activePresetId, scenarioLoadKey]);

  // Spawn dedicated Web Worker with execution timeout watchdog (terminates & respawns on infinite loops).
  const spawnWorker = useCallback(() => {
    const prev = workerRef.current;
    if (prev) prev.terminate();
    for (const entry of pendingTimersRef.current.values()) clearTimeout(entry.timer);
    pendingTimersRef.current.clear();
    inFlightRef.current.clear();
    deployedSpecRef.current.clear();

    let w: Worker | null = null;
    try {
      const nextWorker = new Worker(new URL('../worker/nodeComputeWorker.ts', import.meta.url), { type: 'module' });
      nextWorker.onmessage = (evt: MessageEvent<NodeWorkerReply>) => {
        const msg = evt.data;
        if (!msg || msg.type !== 'EXEC_RESULT') return;
        const pending = pendingTimersRef.current.get(msg.requestId);
        if (pending) {
          clearTimeout(pending.timer);
          pendingTimersRef.current.delete(msg.requestId);
        }
        inFlightRef.current.delete(msg.nodeId);
        useNodeRuntimeStore
          .getState()
          .applyExecOutcome(msg.nodeId, msg.outcome.kv, msg.outcome.actions, msg.outcome.error);
        if (msg.outcome.actions.length > 0) {
          handleActions(msg.nodeId, msg.outcome.actions);
        }
      };
      w = nextWorker;
    } catch {
      // Worker unavailable in non-browser unit test environments.
    }
    workerRef.current = w;
    return w;
  }, [handleActions]);

  const dispatchWorkerCommand = useCallback(
    (cmd: Exclude<NodeWorkerCommand, { type: 'REMOVE' }>) => {
      const w = workerRef.current;
      if (!w) return;
      const timer = setTimeout(() => {
        pendingTimersRef.current.delete(cmd.requestId);
        const rt = useNodeRuntimeStore.getState();
        const spec = rt.programs[cmd.nodeId];
        if (spec) {
          rt.setProgram(cmd.nodeId, { ...spec, enabled: false });
        }
        const prevKv = rt.states[cmd.nodeId]?.kv ?? {};
        const errText = bi(
          `Execution timed out (>${NODE_EXEC_TIMEOUT_MS}ms); node script paused and worker recycled.`,
          `脚本执行超时（>${NODE_EXEC_TIMEOUT_MS}ms），已暂停该节点并自动重建沙盒 Worker。`
        );
        rt.applyExecOutcome(cmd.nodeId, prevKv, [], errText);
        useSessionStore.getState().showToast(errText, 'error');
        spawnWorker();
      }, NODE_EXEC_TIMEOUT_MS);
      pendingTimersRef.current.set(cmd.requestId, { nodeId: cmd.nodeId, timer });
      w.postMessage(cmd);
    },
    [spawnWorker]
  );

  useEffect(() => {
    const w = spawnWorker();
    const inFlight = inFlightRef.current;
    const deployed = deployedSpecRef.current;
    const timers = pendingTimersRef.current;
    return () => {
      w?.terminate();
      workerRef.current?.terminate();
      workerRef.current = null;
      for (const entry of timers.values()) clearTimeout(entry.timer);
      timers.clear();
      inFlight.clear();
      deployed.clear();
    };
  }, [spawnWorker, resetCounter]);

  // Main runtime pump: deploy modified scripts, deliver inbound packets, run periodic onTick.
  useEffect(() => {
    const timer = setInterval(() => {
      const w = workerRef.current;
      const rt = useNodeRuntimeStore.getState();
      const topo = useTopologyStore.getState();
      const nodeMap = new Map(topo.nodes.map((n) => [n.id, n]));
      const now = Date.now();

      // 1. Sync enabled virtual node scripts into the Web Worker using O(1) reference equality.
      if (w) {
        for (const [nodeId, spec] of Object.entries(rt.programs)) {
          if (rt.lanDevices[nodeId]) continue;
          const hostNode = nodeMap.get(nodeId);
          if (!spec.enabled || !hostNode || hostNode.status !== 'online') continue;
          if (deployedSpecRef.current.get(nodeId) !== spec && !inFlightRef.current.has(nodeId)) {
            deployedSpecRef.current.set(nodeId, spec);
            inFlightRef.current.add(nodeId);
            const existingKv = rt.states[nodeId]?.kv;
            dispatchWorkerCommand({
              type: 'DEPLOY',
              requestId: `d-${++reqSeqRef.current}`,
              nodeId,
              name: hostNode.name,
              ip: hostNode.ip,
              code: spec.code,
              env: spec.env,
              preserveKv: Boolean(existingKv && Object.keys(existingKv).length > 0),
            });
          }
        }
      }

      // 2. Deliver packets that traversed the real L1-L7 pipeline to scripted virtual or LAN nodes.
      const inbound = rt.drainInboundQueue();
      for (const pkt of inbound) {
        if (rt.lanDevices[pkt.toId]) {
          const q = lanInboxRef.current.get(pkt.toId) ?? [];
          if (q.length < 32) q.push(pkt);
          lanInboxRef.current.set(pkt.toId, q);
          continue;
        }
        const spec = rt.programs[pkt.toId];
        const hostNode = nodeMap.get(pkt.toId);
        if (!w || !spec?.enabled || !hostNode || hostNode.status !== 'online') continue;
        if (!deployedSpecRef.current.has(pkt.toId)) {
          // Re-enqueue until initial deploy finishes on next pump tick.
          rt.enqueueInboundPacket(pkt);
          continue;
        }
        dispatchWorkerCommand({
          type: 'PACKET',
          requestId: `p-${++reqSeqRef.current}`,
          nodeId: pkt.toId,
          packet: pkt,
          nowMs: now,
        });
      }

      // 3. Fire periodic onTick(host) when global compute runtime is active.
      if (!rt.computeRunning || !w) return;
      for (const [nodeId, spec] of Object.entries(rt.programs)) {
        if (rt.lanDevices[nodeId] || !spec.enabled || spec.tickMs <= 0) continue;
        const hostNode = nodeMap.get(nodeId);
        if (!hostNode || hostNode.status !== 'online') continue;
        if (!deployedSpecRef.current.has(nodeId) || inFlightRef.current.has(nodeId)) continue;
        const prevTick = lastTickRef.current.get(nodeId) ?? 0;
        if (now - prevTick < Math.max(120, spec.tickMs)) continue;
        lastTickRef.current.set(nodeId, now);
        inFlightRef.current.add(nodeId);
        dispatchWorkerCommand({
          type: 'TICK',
          requestId: `t-${++reqSeqRef.current}`,
          nodeId,
          nowMs: now,
        });
      }
    }, PUMP_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [dispatchWorkerCommand]);

  // Generic Electron LAN Programmable Node Bridge IPC handler.
  useEffect(() => {
    const bridge = window.netSketchBridge;
    if (!bridge?.onLanNodeRequest || !bridge.replyLanNodeRequest) return;

    const unsub = bridge.onLanNodeRequest((req: LanNodeBridgeRequest) => {
      handleLanBridgeRequest(req, {
        lanInboxRef,
        handleActions,
        reply: (reqId, body) => bridge.replyLanNodeRequest?.(reqId, body),
      });
    });

    return unsub;
  }, [handleActions]);
}
