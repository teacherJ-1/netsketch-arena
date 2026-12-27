import { WORKER_BASE_TICK_MS } from '../config/constants';
import { useCallback, useEffect, useRef } from 'react';
import {
  HostNode,
  MitmSession,
  NetworkLink,
  RfWall,
  ScenarioTrigger,
  ScoreState,
  SubnetZone,
  TopologyAssertion,
  TrafficFlowSpec,
  VpnTunnel,
  WorkerTelemetryDigest,
} from '../engine/types';
import { DiscreteSimEngine, SimWorldSyncPayload, TickStepResult } from '../worker/discreteClock';
import { SimWorkerCommand } from '../worker/simWorker';
import { ObservedPacketSummary } from '../engine/scenario/triggerEngine';
import { useSimRuntimeStore } from '../store/simRuntimeStore';
import { useTopologyStore } from '../store/topologyStore';
import { NodeCallout } from '../store/sessionStore';

interface WorkerMessage {
  type: 'TICK_TELEMETRY';
  digest: WorkerTelemetryDigest;
  linkStateChanges: Array<{ linkId: string; active: boolean }>;
  revokedCertNodeIds: string[];
  bgpUpdatedNodes?: HostNode[];
  callouts: Array<{ nodeId: string; text: string; tone: NodeCallout['tone'] }>;
}

export interface UseWorkerBridgeOptions {
  scenarioLoadKey: number;
  nodes: HostNode[];
  effectiveLinks: NetworkLink[];
  walls: RfWall[];
  subnets: SubnetZone[];
  vpnTunnels: VpnTunnel[];
  mitmSessions: MitmSession[];
  triggers: ScenarioTrigger[];
  assertions: TopologyAssertion[];
  flows: TrafficFlowSpec[];
  scores: ScoreState;
  packetCount: number;
  running: boolean;
  speed: number;
  pushCallout: (nodeId: string, text: string, tone: NodeCallout['tone']) => void;
}

function worldPayload(opts: UseWorkerBridgeOptions): SimWorldSyncPayload {
  return {
    nodes: opts.nodes,
    links: opts.effectiveLinks,
    walls: opts.walls,
    subnets: opts.subnets,
    vpnTunnels: opts.vpnTunnels,
    mitmSessions: opts.mitmSessions,
    triggers: opts.triggers,
    assertions: opts.assertions,
    flows: opts.flows,
    scores: opts.scores,
    packetCount: opts.packetCount,
  };
}

export function useWorkerBridge(opts: UseWorkerBridgeOptions) {
  const current = useRef(opts);
  const workerRef = useRef<Worker | null>(null);
  const fallbackEngineRef = useRef<DiscreteSimEngine | null>(null);
  const fallbackTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const speedRef = useRef<number>(opts.speed);
  const lastScenarioKeyRef = useRef<number>(opts.scenarioLoadKey);
  const pushCalloutRef = useRef(opts.pushCallout);
  const topologyRevision = useTopologyStore((s) => s.topologyRevision);

  useEffect(() => {
    current.current = opts;
    speedRef.current = opts.speed;
    pushCalloutRef.current = opts.pushCallout;
  }, [opts]);

  const handleTickResult = useCallback((res: TickStepResult | WorkerMessage) => {
    useSimRuntimeStore.getState().applyWorkerDigest(res.digest);

    if (res.linkStateChanges && res.linkStateChanges.length > 0) {
      const changeMap = new Map(res.linkStateChanges.map((c) => [c.linkId, c.active]));
      useTopologyStore
        .getState()
        .setManualLinks((prev) =>
          prev.map((l) => (changeMap.has(l.id) ? { ...l, active: changeMap.get(l.id)! } : l))
        );
    }

    if (res.revokedCertNodeIds && res.revokedCertNodeIds.length > 0) {
      const revSet = new Set(res.revokedCertNodeIds);
      useTopologyStore
        .getState()
        .setNodes((prev) =>
          prev.map((n) =>
            revSet.has(n.id) && n.tlsCert ? { ...n, tlsCert: { ...n.tlsCert, revoked: true } } : n
          )
        );
    }

    if (res.bgpUpdatedNodes && res.bgpUpdatedNodes.length > 0) {
      const bgpMap = new Map(res.bgpUpdatedNodes.map((n) => [n.id, n]));
      useTopologyStore.getState().setNodes((prev) =>
        prev.map((n) => {
          const updated = bgpMap.get(n.id);
          return updated ? { ...n, bgpTable: updated.bgpTable, routes: updated.routes } : n;
        })
      );
    }

    if (res.callouts && res.callouts.length > 0) {
      for (const co of res.callouts) {
        pushCalloutRef.current(co.nodeId, co.text, co.tone);
      }
    }
  }, []);

  const rescheduleFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current) {
      clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    const eng = fallbackEngineRef.current;
    if (!eng || !eng.running) return;
    const intervalMs = Math.max(30, Math.round(WORKER_BASE_TICK_MS / Math.max(0.25, speedRef.current)));
    fallbackTimerRef.current = setInterval(() => {
      if (!eng.running) return;
      handleTickResult(eng.stepTick());
    }, intervalMs);
  }, [handleTickResult]);

  const postCmd = useCallback(
    (cmd: SimWorkerCommand) => {
      if (workerRef.current) {
        workerRef.current.postMessage(cmd);
        return;
      }
      const eng = fallbackEngineRef.current;
      if (!eng) return;
      if (cmd.type === 'SYNC_WORLD') {
        eng.syncWorld(cmd.payload, Boolean(cmd.resetClock));
      } else if (cmd.type === 'SYNC_STATS') {
        Object.assign(eng, cmd.stats);
      } else if (cmd.type === 'SET_RUNNING') {
        eng.running = cmd.running;
        rescheduleFallbackTimer();
      } else if (cmd.type === 'SET_SPEED') {
        speedRef.current = cmd.speed;
        rescheduleFallbackTimer();
      } else if (cmd.type === 'STEP_ONCE') {
        handleTickResult(eng.stepTick());
      } else if (cmd.type === 'UPSERT_FLOW') {
        eng.upsertFlow(cmd.flow);
        useSimRuntimeStore.getState().applyWorkerDigest(eng.recomputeSnapshot());
      } else if (cmd.type === 'REMOVE_FLOW') {
        eng.removeFlow(cmd.flowId);
        useSimRuntimeStore.getState().applyWorkerDigest(eng.recomputeSnapshot());
      } else if (cmd.type === 'NOTIFY_PACKET') {
        eng.observePacket(cmd.packet);
      } else if (cmd.type === 'RESET_DVR') {
        eng.resetDvr();
        useSimRuntimeStore.getState().applyWorkerDigest(eng.recomputeSnapshot());
      }
    },
    [handleTickResult, rescheduleFallbackTimer]
  );

  // Boot Web Worker (with automatic fallback to direct DiscreteSimEngine supporting speed scaling.)
  useEffect(() => {
    let terminated = false;

    const startFallback = () => {
      if (terminated || fallbackEngineRef.current) return;
      const eng = new DiscreteSimEngine();
      fallbackEngineRef.current = eng;
      const latest = current.current;
      postCmd({ type: 'SYNC_WORLD', payload: worldPayload(latest) });
      postCmd({ type: 'SET_RUNNING', running: latest.running });
      postCmd({ type: 'SET_SPEED', speed: latest.speed });
    };

    try {
      if (typeof Worker !== 'undefined') {
        const w = new Worker(new URL('../worker/simWorker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (evt: MessageEvent<WorkerMessage>) => {
          if (terminated || !evt.data || evt.data.type !== 'TICK_TELEMETRY') return;
          handleTickResult(evt.data);
        };
        w.onerror = () => {
          if (workerRef.current === w) {
            workerRef.current.terminate();
            workerRef.current = null;
          }
          startFallback();
        };
        workerRef.current = w;
      } else {
        startFallback();
      }
    } catch {
      startFallback();
    }

    return () => {
      terminated = true;
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
      if (fallbackTimerRef.current) {
        clearInterval(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      fallbackEngineRef.current = null;
    };
  }, [handleTickResult, postCmd]);

  // Sync world payload into Worker only on structural changes (not periodic CPU cooldown ticks).
  useEffect(() => {
    const resetClock = lastScenarioKeyRef.current !== opts.scenarioLoadKey;
    lastScenarioKeyRef.current = opts.scenarioLoadKey;
    if (resetClock) {
      useSimRuntimeStore.getState().resetRuntime();
    }
    const payload = worldPayload(current.current);
    postCmd({ type: 'SYNC_WORLD', payload, resetClock });
  }, [
    topologyRevision,
    opts.assertions,
    opts.effectiveLinks,
    opts.flows,
    opts.mitmSessions,
    opts.nodes.length,
    opts.scenarioLoadKey,
    opts.subnets,
    opts.triggers,
    opts.vpnTunnels,
    opts.walls,
    postCmd,
  ]);

  useEffect(() => {
    postCmd({ type: 'SYNC_STATS', stats: { scores: opts.scores, packetCount: opts.packetCount } });
  }, [opts.scores, opts.packetCount, postCmd]);

  // Sync running & speed state
  useEffect(() => {
    postCmd({ type: 'SET_RUNNING', running: opts.running });
  }, [opts.running, postCmd]);

  useEffect(() => {
    postCmd({ type: 'SET_SPEED', speed: opts.speed });
  }, [opts.speed, postCmd]);

  const stepOnce = useCallback(() => postCmd({ type: 'STEP_ONCE' }), [postCmd]);
  const upsertFlow = useCallback(
    (flow: TrafficFlowSpec) => postCmd({ type: 'UPSERT_FLOW', flow }),
    [postCmd]
  );
  const removeFlow = useCallback((flowId: string) => postCmd({ type: 'REMOVE_FLOW', flowId }), [postCmd]);
  const notifyPacket = useCallback(
    (packet: ObservedPacketSummary) => postCmd({ type: 'NOTIFY_PACKET', packet }),
    [postCmd]
  );
  const resetDvr = useCallback(() => postCmd({ type: 'RESET_DVR' }), [postCmd]);

  return {
    stepOnce,
    upsertFlow,
    removeFlow,
    notifyPacket,
    resetDvr,
  };
}
