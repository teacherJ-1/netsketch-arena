import { create } from 'zustand';
import {
  AssertionEvalResult,
  DvrEvent,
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
      slaDeliveryRate: 1,
      isReplaying: false,
      dvrCursorTick: 0,
    }),
}));
