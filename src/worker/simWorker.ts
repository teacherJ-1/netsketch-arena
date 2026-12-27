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

function postSnapshotOnly() {
  const digest = engine.recomputeSnapshot();
  self.postMessage({
    type: 'TICK_TELEMETRY',
    digest,
    linkStateChanges: [],
    revokedCertNodeIds: [],
    callouts: [],
  });
}

let previousFingerprint = '';
let skippedTicks = 0;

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
    dvrTotalEvents,
    recentDvrEvents.length,
    firedTriggerIds,
    slaDeliveryRate,
  ]);
  const unchanged = previousFingerprint === fingerprint;
  previousFingerprint = fingerprint;

  // Throttle idle unchanged ticks (post heartbeat every 5 ticks) instead of spamming main thread at 10 Hz.
  if (
    !force &&
    unchanged &&
    skippedTicks < 4 &&
    !activeFlows.some((f) => f.active) &&
    !res.callouts.length &&
    !res.linkStateChanges.length &&
    !res.revokedCertNodeIds.length &&
    !res.bgpUpdatedNodes?.length
  ) {
    skippedTicks += 1;
    return;
  }
  skippedTicks = 0;
  self.postMessage({ type: 'TICK_TELEMETRY', ...res });
}

function restartTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
  if (!engine.running) return;
  const intervalMs = Math.max(30, Math.round(WORKER_BASE_TICK_MS / Math.max(0.25, speed)));
  timerId = setInterval(() => emitStep(false), intervalMs);
}

self.onmessage = (evt: MessageEvent<SimWorkerCommand>) => {
  const msg = evt.data;
  if (!msg) return;
  if (msg.type === 'SYNC_WORLD') {
    previousFingerprint = '';
    skippedTicks = 0;
    engine.syncWorld(msg.payload, Boolean(msg.resetClock));
    postSnapshotOnly();
  } else if (msg.type === 'SYNC_STATS') {
    Object.assign(engine, msg.stats);
  } else if (msg.type === 'SET_RUNNING') {
    engine.running = msg.running;
    restartTimer();
    postSnapshotOnly();
  } else if (msg.type === 'SET_SPEED') {
    speed = msg.speed;
    restartTimer();
  } else if (msg.type === 'STEP_ONCE') {
    emitStep(true);
  } else if (msg.type === 'UPSERT_FLOW') {
    engine.upsertFlow(msg.flow);
    previousFingerprint = '';
    postSnapshotOnly();
  } else if (msg.type === 'REMOVE_FLOW') {
    engine.removeFlow(msg.flowId);
    previousFingerprint = '';
    postSnapshotOnly();
  } else if (msg.type === 'NOTIFY_PACKET') {
    engine.observePacket(msg.packet);
  } else if (msg.type === 'RESET_DVR') {
    previousFingerprint = '';
    skippedTicks = 0;
    engine.resetDvr();
    postSnapshotOnly();
  }
};

restartTimer();
