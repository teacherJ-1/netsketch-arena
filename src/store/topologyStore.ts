import { create } from 'zustand';
import {
  ArchitecturePrefab,
  CustomMissionSpec,
  ExtensionPack,
  HostNode,
  NetworkLink,
  RfWall,
  ScenarioPreset,
  ScenarioTrigger,
  SubnetZone,
  TopologyAssertion,
  TrafficFlowSpec,
} from '../engine/types';
import { BUILTIN_PREFABS } from '../engine/prefab';
import { SCENARIO_PRESETS } from '../engine/presets';
import { ensureNodeInterfaces } from '../engine/migrations';

interface TopologySnapshot {
  nodes: HostNode[];
  links: NetworkLink[];
  subnets: SubnetZone[];
  walls: RfWall[];
}

export type StateUpdater<T> = T | ((prev: T) => T);

function resolveUpdater<T>(val: StateUpdater<T>, prev: T): T {
  return typeof val === 'function' ? (val as (p: T) => T)(prev) : val;
}

export function cloneData<T>(v: T): T {
  return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
}

const initialPreset = SCENARIO_PRESETS[0]!;

export interface TopologyStoreState {
  activePresetId: string;
  topologyRevision: number;
  scenarioLoadKey: number;
  subnets: SubnetZone[];
  nodes: HostNode[];
  manualLinks: NetworkLink[];
  walls: RfWall[];
  customMissions: CustomMissionSpec[];
  triggers: ScenarioTrigger[];
  assertions: TopologyAssertion[];
  flows: TrafficFlowSpec[];
  prefabs: ArchitecturePrefab[];
  extensionPacks: ExtensionPack[];
  extraPresets: ScenarioPreset[];
  undoStack: TopologySnapshot[];
  redoStack: TopologySnapshot[];

  setActivePresetId: (v: StateUpdater<string>) => void;
  setSubnets: (v: StateUpdater<SubnetZone[]>) => void;
  setNodes: (v: StateUpdater<HostNode[]>) => void;
  setManualLinks: (v: StateUpdater<NetworkLink[]>) => void;
  setWalls: (v: StateUpdater<RfWall[]>) => void;
  setCustomMissions: (v: StateUpdater<CustomMissionSpec[]>) => void;
  setTriggers: (v: StateUpdater<ScenarioTrigger[]>) => void;
  setAssertions: (v: StateUpdater<TopologyAssertion[]>) => void;
  setFlows: (v: StateUpdater<TrafficFlowSpec[]>) => void;
  setScenarioLoadKey: (v: StateUpdater<number>) => void;
  markDirty: () => void;
  bumpScenarioLoadKey: () => void;
  pushHistory: () => void;
  clearHistory: () => void;
  undo: () => void;
  redo: () => void;
  addPrefab: (prefab: ArchitecturePrefab) => void;
  addExtensionPack: (pack: ExtensionPack) => void;
  removeExtensionPack: (packId: string) => void;
}

export const useTopologyStore = create<TopologyStoreState>((set, get) => ({
  activePresetId: initialPreset.id,
  topologyRevision: 0,
  scenarioLoadKey: 1,
  subnets: cloneData(initialPreset.subnets),
  nodes: cloneData(initialPreset.nodes).map(ensureNodeInterfaces),
  manualLinks: cloneData(initialPreset.links),
  walls: cloneData(initialPreset.walls || []),
  customMissions: cloneData(initialPreset.customMissions || []),
  triggers: cloneData(initialPreset.triggers || []),
  assertions: cloneData(initialPreset.assertions || []),
  flows: cloneData(initialPreset.flows || []),
  prefabs: [...BUILTIN_PREFABS],
  extensionPacks: [],
  extraPresets: [],
  undoStack: [],
  redoStack: [],

  setActivePresetId: (v) => set((s) => ({ activePresetId: resolveUpdater(v, s.activePresetId) })),
  setSubnets: (v) => set((s) => ({ subnets: resolveUpdater(v, s.subnets) })),
  setNodes: (v) => set((s) => ({ nodes: resolveUpdater(v, s.nodes) })),
  setManualLinks: (v) => set((s) => ({ manualLinks: resolveUpdater(v, s.manualLinks) })),
  setWalls: (v) => set((s) => ({ walls: resolveUpdater(v, s.walls) })),
  setCustomMissions: (v) => set((s) => ({ customMissions: resolveUpdater(v, s.customMissions) })),
  setTriggers: (v) =>
    set((s) => ({
      triggers: resolveUpdater(v, s.triggers),
      topologyRevision: s.topologyRevision + 1,
    })),
  setAssertions: (v) =>
    set((s) => ({
      assertions: resolveUpdater(v, s.assertions),
      topologyRevision: s.topologyRevision + 1,
    })),
  setFlows: (v) =>
    set((s) => ({
      flows: resolveUpdater(v, s.flows),
      topologyRevision: s.topologyRevision + 1,
    })),
  setScenarioLoadKey: (v) => set((s) => ({ scenarioLoadKey: resolveUpdater(v, s.scenarioLoadKey) })),

  markDirty: () => set((s) => ({ topologyRevision: s.topologyRevision + 1 })),
  bumpScenarioLoadKey: () => set((s) => ({ scenarioLoadKey: s.scenarioLoadKey + 1 })),

  pushHistory: () =>
    set((s) => ({
      undoStack: [
        ...s.undoStack.slice(-29),
        cloneData({ nodes: s.nodes, links: s.manualLinks, subnets: s.subnets, walls: s.walls }),
      ],
      redoStack: [],
    })),

  clearHistory: () => set({ undoStack: [], redoStack: [] }),

  undo: () => {
    const s = get();
    const prev = s.undoStack[s.undoStack.length - 1];
    if (!prev) return;
    const currentSnap = cloneData({
      nodes: s.nodes,
      links: s.manualLinks,
      subnets: s.subnets,
      walls: s.walls,
    });
    set({
      nodes: prev.nodes,
      manualLinks: prev.links,
      subnets: prev.subnets,
      walls: prev.walls,
      undoStack: s.undoStack.slice(0, -1),
      redoStack: [...s.redoStack.slice(-29), currentSnap],
      topologyRevision: s.topologyRevision + 1,
    });
  },

  redo: () => {
    const s = get();
    const next = s.redoStack[s.redoStack.length - 1];
    if (!next) return;
    const currentSnap = cloneData({
      nodes: s.nodes,
      links: s.manualLinks,
      subnets: s.subnets,
      walls: s.walls,
    });
    set({
      nodes: next.nodes,
      manualLinks: next.links,
      subnets: next.subnets,
      walls: next.walls,
      redoStack: s.redoStack.slice(0, -1),
      undoStack: [...s.undoStack.slice(-29), currentSnap],
      topologyRevision: s.topologyRevision + 1,
    });
  },

  addPrefab: (prefab) =>
    set((s) => ({
      prefabs: [prefab, ...s.prefabs.filter((p) => p.id !== prefab.id)],
    })),

  addExtensionPack: (pack) =>
    set((s) => ({
      extensionPacks: [pack, ...s.extensionPacks.filter((p) => p.id !== pack.id)],
      prefabs: pack.prefabs
        ? [...pack.prefabs, ...s.prefabs.filter((p) => !pack.prefabs!.some((np) => np.id === p.id))]
        : s.prefabs,
      extraPresets: pack.scenarios
        ? [...pack.scenarios, ...s.extraPresets.filter((p) => !pack.scenarios!.some((np) => np.id === p.id))]
        : s.extraPresets,
    })),

  removeExtensionPack: (packId) =>
    set((s) => {
      const target = s.extensionPacks.find((p) => p.id === packId);
      const removedPrefabIds = new Set((target?.prefabs ?? []).map((p) => p.id));
      const removedScenarioIds = new Set((target?.scenarios ?? []).map((sc) => sc.id));
      return {
        extensionPacks: s.extensionPacks.filter((p) => p.id !== packId),
        prefabs: s.prefabs.filter((p) => !removedPrefabIds.has(p.id)),
        extraPresets: s.extraPresets.filter((sc) => !removedScenarioIds.has(sc.id)),
      };
    }),
}));
