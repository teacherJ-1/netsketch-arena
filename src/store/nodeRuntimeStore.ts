import { create } from 'zustand';
import {
  NodeExecutionState,
  NodeInboundPacket,
  NodeProgramSpec,
  NodeRuntimeAction,
} from '../engine/nodeRuntime/types';

export interface LanConnectedDevice {
  nodeId: string;
  name: string;
  ip: string;
  connectedAt: number;
  lastSeenAt: number;
  deployedProgramName: string | null;
}

interface NodeRuntimeStoreState {
  computeRunning: boolean;
  restoredFromPersistence: boolean;
  resetCounter: number;
  programs: Record<string, NodeProgramSpec>;
  states: Record<string, NodeExecutionState>;
  lanDevices: Record<string, LanConnectedDevice>;
  /** Pending packets emitted by the network pipeline waiting for the compute engine to deliver to scripted nodes. */
  inboundQueue: NodeInboundPacket[];

  setComputeRunning: (running: boolean) => void;
  setProgram: (nodeId: string, spec: NodeProgramSpec) => void;
  setProgramsBulk: (specs: Record<string, NodeProgramSpec>, fromPersistence?: boolean) => void;
  clearPersistenceFlag: () => void;
  removeProgram: (nodeId: string) => void;
  applyExecOutcome: (nodeId: string, kv: Record<string, unknown>, actions: NodeRuntimeAction[], error: string | null) => void;
  enqueueInboundPacket: (pkt: NodeInboundPacket) => void;
  drainInboundQueue: () => NodeInboundPacket[];
  upsertLanDevice: (dev: LanConnectedDevice) => void;
  removeLanDevice: (nodeId: string) => void;
  resetAllRuntime: () => void;
}

const MAX_NODE_LOGS = 60;
const MAX_INBOUND_QUEUE = 128;

function emptyState(nodeId: string): NodeExecutionState {
  return {
    nodeId,
    kv: {},
    metrics: {},
    artifacts: {},
    logs: [],
    lastError: null,
    execCount: 0,
  };
}

export const useNodeRuntimeStore = create<NodeRuntimeStoreState>((set, get) => ({
  computeRunning: false,
  restoredFromPersistence: false,
  resetCounter: 0,
  programs: {},
  states: {},
  lanDevices: {},
  inboundQueue: [],

  setComputeRunning: (computeRunning) => set({ computeRunning }),

  setProgram: (nodeId, spec) =>
    set((s) => ({
      programs: { ...s.programs, [nodeId]: spec },
      states: s.states[nodeId] ? s.states : { ...s.states, [nodeId]: emptyState(nodeId) },
    })),

  setProgramsBulk: (specs, fromPersistence = false) =>
    set(() => {
      const nextStates: Record<string, NodeExecutionState> = {};
      for (const id of Object.keys(specs)) {
        nextStates[id] = emptyState(id);
      }
      return { programs: { ...specs }, states: nextStates, inboundQueue: [], restoredFromPersistence: fromPersistence };
    }),

  clearPersistenceFlag: () => set({ restoredFromPersistence: false }),

  removeProgram: (nodeId) =>
    set((s) => {
      const nextP = { ...s.programs };
      const nextS = { ...s.states };
      delete nextP[nodeId];
      delete nextS[nodeId];
      return { programs: nextP, states: nextS };
    }),

  applyExecOutcome: (nodeId, kv, actions, error) =>
    set((s) => {
      const prev = s.states[nodeId] ?? emptyState(nodeId);
      const metrics = { ...prev.metrics };
      const artifacts = { ...prev.artifacts };
      const nextLogs = [...prev.logs];
      const now = Date.now();
      for (const act of actions) {
        if (act.type === 'metric') metrics[act.key] = act.value;
        else if (act.type === 'artifact') artifacts[act.key] = act.value;
        else if (act.type === 'log') nextLogs.unshift({ ts: now, level: act.level, text: act.text });
      }
      if (error) {
        nextLogs.unshift({ ts: now, level: 'error', text: `Runtime Error: ${error}` });
      }
      if (nextLogs.length > MAX_NODE_LOGS) nextLogs.length = MAX_NODE_LOGS;

      return {
        states: {
          ...s.states,
          [nodeId]: {
            nodeId,
            kv,
            metrics,
            artifacts,
            logs: nextLogs,
            lastError: error,
            execCount: prev.execCount + 1,
          },
        },
      };
    }),

  enqueueInboundPacket: (pkt) =>
    set((s) => {
      if (!s.programs[pkt.toId]?.enabled && !s.lanDevices[pkt.toId]) return s;
      const next = [...s.inboundQueue, pkt];
      if (next.length > MAX_INBOUND_QUEUE) next.splice(0, next.length - MAX_INBOUND_QUEUE);
      return { inboundQueue: next };
    }),

  drainInboundQueue: () => {
    const items = get().inboundQueue;
    if (items.length === 0) return [];
    set({ inboundQueue: [] });
    return items;
  },

  upsertLanDevice: (dev) =>
    set((s) => ({
      lanDevices: { ...s.lanDevices, [dev.nodeId]: dev },
    })),

  removeLanDevice: (nodeId) =>
    set((s) => {
      const next = { ...s.lanDevices };
      delete next[nodeId];
      return { lanDevices: next };
    }),

  resetAllRuntime: () =>
    set((s) => {
      const nextStates: Record<string, NodeExecutionState> = {};
      for (const id of Object.keys(s.programs)) {
        nextStates[id] = emptyState(id);
      }
      return { computeRunning: false, resetCounter: s.resetCounter + 1, states: nextStates, inboundQueue: [] };
    }),
}));
