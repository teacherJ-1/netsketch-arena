import { create } from 'zustand';
import {
  AssertionEvalResult,
  DvrEvent,
  DvrKeyframe,
  LinkLoadTelemetry,
  TrafficFlowSpec,
  WorkerTelemetryDigest,
} from '../engine/types';

export interface SimRuntimeStoreState {
  tick: number;
  running: boolean;
  speed: number;
  linkLoads: Record<string, LinkLoadTelemetry>;
  nodeCpuOverrides: Record<string, number>;
  assertionResults: AssertionEvalResult[];
  activeFlows: TrafficFlowSpec[];
  firedTriggerIds: string[];
  dvrEvents: DvrEvent[];
  dvrTotalEvents: number;
  dvrKeyframes: DvrKeyframe[];
  slaDeliveryRate: number;
  // DVR Replay mode state
  isReplaying: boolean;
  dvrCursorTick: number;

  applyWorkerDigest: (digest: WorkerTelemetryDigest) => void;
  setRunning: (running: boolean) => void;
  setSpeed: (speed: number) => void;
  setReplayMode: (replaying: boolean, cursorTick?: number) => void;
  setDvrCursorTick: (tick: number) => void;
  resetRuntime: () => void;
}

export const useSimRuntimeStore = create<SimRuntimeStoreState>((set) => ({
  tick: 0,
  running: true,
  speed: 1,
  linkLoads: {},
  nodeCpuOverrides: {},
  assertionResults: [],
  activeFlows: [],
  firedTriggerIds: [],
  dvrEvents: [],
  dvrTotalEvents: 0,
  dvrKeyframes: [],
  slaDeliveryRate: 1,
  isReplaying: false,
  dvrCursorTick: 0,

  applyWorkerDigest: (digest) =>
    set((s) => ({
      tick: digest.tick,
      linkLoads: digest.linkLoads,
      nodeCpuOverrides: digest.nodeCpuOverrides,
      assertionResults: digest.assertionResults,
      activeFlows: digest.activeFlows,
      firedTriggerIds: digest.firedTriggerIds,
      dvrEvents: digest.recentDvrEvents,
      dvrTotalEvents: digest.dvrTotalEvents,
      dvrKeyframes: digest.dvrKeyframes ?? s.dvrKeyframes,
      slaDeliveryRate: digest.slaDeliveryRate,
      dvrCursorTick: s.isReplaying ? s.dvrCursorTick : digest.tick,
    })),

  setRunning: (running) => set({ running }),
  setSpeed: (speed) => set({ speed }),
  setReplayMode: (isReplaying, cursorTick) =>
    set((s) => ({
      isReplaying,
      dvrCursorTick: cursorTick !== undefined ? cursorTick : s.tick,
    })),
  setDvrCursorTick: (dvrCursorTick) => set({ dvrCursorTick }),
  resetRuntime: () =>
    set({
      tick: 0,
      linkLoads: {},
      nodeCpuOverrides: {},
      assertionResults: [],
      firedTriggerIds: [],
      dvrEvents: [],
      dvrTotalEvents: 0,
      dvrKeyframes: [],
      slaDeliveryRate: 1,
      isReplaying: false,
      dvrCursorTick: 0,
    }),
}));

/** Returns the closest historical DVR keyframe at or before dvrCursorTick while replaying. */
export function selectActiveDvrKeyframe(s: SimRuntimeStoreState): DvrKeyframe | null {
  if (!s.isReplaying || s.dvrKeyframes.length === 0) return null;
  let best: DvrKeyframe | null = null;
  for (const kf of s.dvrKeyframes) {
    if (kf.tick <= s.dvrCursorTick) best = kf;
    else break;
  }
  return best;
}

/**
 * Returns historical keyframe linkLoads when scrubbing DVR replay,
 * or live Worker telemetry during normal execution.
 */
export function selectEffectiveLinkLoads(s: SimRuntimeStoreState): Record<string, LinkLoadTelemetry> {
  const kf = selectActiveDvrKeyframe(s);
  return kf ? kf.linkLoads : s.linkLoads;
}
