import { WORKER_BASE_TICK_MS } from '../config/constants';
/// <reference lib="webworker" />
import { DiscreteSimEngine, SimWorldSyncPayload } from './discreteClock';
import { TrafficFlowSpec } from '../engine/types';
import { ObservedPacketSummary } from '../engine/scenario/triggerEngine';

export type SimWorkerCommand =
  | { type: 'SYNC_WORLD'; payload: SimWorldSyncPayload; resetClock?: boolean }
  | { type: 'SYNC_STATS'; stats: Pick<SimWorldSyncPayload, 'scores' | 'packetCount'> }
  | { type: 'SET_RUNNING'; running: boolean }
  | { type: 'SET_SPEED'; speed: number }
  | { type: 'STEP_ONCE' }
  | { type: 'UPSERT_FLOW'; flow: TrafficFlowSpec }
  | { type: 'REMOVE_FLOW'; flowId: string }
  | { type: 'NOTIFY_PACKET'; packet: ObservedPacketSummary }
  | { type: 'RESET_DVR' };

const engine = new DiscreteSimEngine();
let speed = 1;
let timerId: ReturnType<typeof setInterval> | null = null;

let previousFingerprint = '';
function emitStep(force = true) {
  const res = engine.stepTick();
  const {
    linkLoads,
    assertionResults,
    recentDvrEvents,
    dvrTotalEvents,
    firedTriggerIds,
    slaDeliveryRate,
    activeFlows,
  } = res.digest;
  const replayMeta = [dvrTotalEvents, recentDvrEvents.length, firedTriggerIds];
  const fingerprint = JSON.stringify([
    Object.values(linkLoads).map((l) => [
      l.linkId,
      l.loadMbps,
      l.capacityMbps,
      l.utilization,
      l.queueDropRate,
      l.extraLatencyMs,
    ]),
    assertionResults.map((a) => [a.assertionId, a.label, a.passed, a.detail]),
    replayMeta,
    slaDeliveryRate,
  ]);
  const unchanged = previousFingerprint === fingerprint;
  previousFingerprint = fingerprint;
  if (
    !force &&
    !engine.running &&
    unchanged &&
    !activeFlows.some((f) => f.active) &&
    !res.callouts.length &&
    !res.linkStateChanges.length &&
    !res.revokedCertNodeIds.length &&
    !res.bgpUpdatedNodes?.length
  )
    return;
  self.postMessage({ type: 'TICK_TELEMETRY', ...res });
}

function restartTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
  if (!engine.running) return;
  // Base discrete clock: 100ms/tick (10 Hz telemetry), scaled smoothly by speed
  const intervalMs = Math.max(30, Math.round(WORKER_BASE_TICK_MS / Math.max(0.25, speed)));
  timerId = setInterval(() => emitStep(false), intervalMs);
}

self.onmessage = (evt: MessageEvent<SimWorkerCommand>) => {
  const msg = evt.data;
  if (!msg) return;
  if (msg.type === 'SYNC_WORLD') {
    previousFingerprint = '';
    engine.syncWorld(msg.payload, Boolean(msg.resetClock));
    self.postMessage({
      type: 'TICK_TELEMETRY',
      digest: {
        tick: engine.tick,
        running: engine.running,
        linkLoads: engine.linkLoads,
        nodeCpuOverrides: {},
        assertionResults: engine.assertionResults,
        activeFlows: engine.flows,
        firedTriggerIds: engine.triggers.filter((t) => t.fired).map((t) => t.id),
        recentDvrEvents: engine.recorder.getRecent(80),
        dvrTotalEvents: engine.recorder.getAll().length,
        slaDeliveryRate: engine.computeSlaDeliveryRate(),
      },
      linkStateChanges: [],
      revokedCertNodeIds: [],
      callouts: [],
    });
  } else if (msg.type === 'SYNC_STATS') {
    Object.assign(engine, msg.stats);
  } else if (msg.type === 'SET_RUNNING') {
    engine.running = msg.running;
    restartTimer();
  } else if (msg.type === 'SET_SPEED') {
    speed = msg.speed;
    restartTimer();
  } else if (msg.type === 'STEP_ONCE') {
    emitStep();
  } else if (msg.type === 'UPSERT_FLOW') {
    engine.upsertFlow(msg.flow);
    emitStep();
  } else if (msg.type === 'REMOVE_FLOW') {
    engine.removeFlow(msg.flowId);
    emitStep();
  } else if (msg.type === 'NOTIFY_PACKET') {
    engine.observePacket(msg.packet);
  } else if (msg.type === 'RESET_DVR') {
    engine.tick = 0;
    engine.recorder.clear();
    emitStep();
  }
};

restartTimer();
