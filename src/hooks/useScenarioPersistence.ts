import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BgpHijackEvent,
  HostNode,
  NetworkLink,
  RfWall,
  SavedScenarioSlot,
  SubnetZone,
} from '../engine/types';
import {
  deleteScenarioSlot,
  listSavedScenarios,
  loadAutosaveSnapshot,
  persistAutosave,
  saveScenarioSlot,
} from '../engine/saveStorage';
import { validateTopologyPayload } from '../engine/topologyValidation';
import { registerExtensionPack } from '../engine/extensionPack';
import { clearSealedChallengeRuntime } from '../engine/arena/sealedVaultRuntime';
import { clearDpiRuntimeState } from '../engine/dpi/gfwUsenixEngine';
import { AUTOSAVE_DEBOUNCE_MS } from '../config/constants';
import { useTopologyStore } from '../store/topologyStore';
import { INITIAL_SCORES, useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { useNodeRuntimeStore } from '../store/nodeRuntimeStore';
import { bi } from '../i18n';
import {
  applyImportedTopologyJson,
  exportCurrentTopologyJson,
  restoreTopologyData,
} from './scenarioImportExport';

export interface UseScenarioPersistenceOptions {
  defaultPresetId: string;
  disablePersistence?: boolean;
  convergeAllRouting: (
    rawNodes: HostNode[],
    rawLinks: NetworkLink[],
    rawWalls: RfWall[],
    rawSubnets: SubnetZone[],
    hijack: BgpHijackEvent | null
  ) => { nodes: HostNode[] };
}

/**
 * Manages autosave (triggered strictly by topologyRevision), named save slots,
 * JSON import/export, and read-only extension pack discovery.
 */
export function useScenarioPersistence({
  defaultPresetId,
  disablePersistence = false,
  convergeAllRouting,
}: UseScenarioPersistenceOptions) {
  const activePresetId = useTopologyStore((s) => s.activePresetId);
  const topologyRevision = useTopologyStore((s) => s.topologyRevision);
  const customMissions = useTopologyStore((s) => s.customMissions);

  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioSlot[]>([]);
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null);
  const [autosaveMeta, setAutosaveMeta] = useState<{ kind: 'ready' | 'restored' | 'saved'; time?: string }>({
    kind: 'ready',
  });
  const [hydrated, setHydrated] = useState(false);
  const locale = useUiStore((s) => s.locale);
  const autosaveLabel =
    autosaveMeta.kind === 'restored'
      ? locale === 'en-US'
        ? `Restored autosave (${autosaveMeta.time ?? ''})`
        : `已自动恢复上次存档 (${autosaveMeta.time ?? ''})`
      : autosaveMeta.kind === 'saved'
        ? locale === 'en-US'
          ? `Autosaved ${autosaveMeta.time ?? ''} · Ctrl+S to save`
          : `已自动暂存 ${autosaveMeta.time ?? ''} · Ctrl+S 存档`
        : locale === 'en-US'
          ? 'Autosave ready'
          : '自动保存就绪';

  const bootRef = useRef({ defaultPresetId, convergeAllRouting });
  useEffect(() => {
    bootRef.current = { defaultPresetId, convergeAllRouting };
  }, [defaultPresetId, convergeAllRouting]);

  useEffect(() => {
    if (disablePersistence) {
      setHydrated(true);
      return;
    }
    let cancelled = false;
    (async () => {
      const { defaultPresetId: defId, convergeAllRouting: converge } = bootRef.current;
      const [slots, autosave, rawPacks] = await Promise.all([
        listSavedScenarios(),
        loadAutosaveSnapshot(),
        window.netSketchBridge?.listPluginPacks
          ? window.netSketchBridge.listPluginPacks().catch(() => [])
          : Promise.resolve([]),
      ]);
      if (cancelled) return;
      setSavedScenarios(slots);

      const session = useSessionStore.getState();
      if (Array.isArray(rawPacks) && rawPacks.length > 0) {
        let loaded = 0;
        for (const item of rawPacks) {
          const res = registerExtensionPack(item.raw);
          if (res.ok) {
            useTopologyStore.getState().addExtensionPack(res.pack);
            loaded += 1;
          }
        }
        if (loaded > 0) {
          session.pushEvent(
            'system',
            'success',
            bi(`Loaded ${loaded} local extension pack(s)`, `已载入 ${loaded} 个本地扩展包`),
            bi('From read-only plugins/ directory', '来自只读 plugins/ 目录')
          );
        }
      }

      const topo = useTopologyStore.getState();
      const ui = useUiStore.getState();
      if (autosave) {
        const validated = validateTopologyPayload(autosave);
        if (validated.ok) {
          const { subnets: s, nodes: n, links: l, walls: w } = validated.data;
          const res = converge(n, l, w, s, null);
          topo.setActivePresetId(autosave.activePresetId || defId);
          setActiveSaveId(autosave.activeSaveId || null);
          restoreTopologyData(validated.data, res.nodes);
          session.setMitmSessions(autosave.mitmSessions || []);
          if (autosave.scores) session.setScores({ ...INITIAL_SCORES, ...autosave.scores });
          ui.setActiveSubnetId(s[0]?.id || '');
          ui.setSelectedNodeId(n[0]?.id || null);
          topo.bumpScenarioLoadKey();
          const when = new Date(autosave.savedAt).toLocaleTimeString(ui.locale === 'en-US' ? 'en-US' : 'zh-CN');
          setAutosaveMeta({ kind: 'restored', time: when });
        } else {
          const res = converge(topo.nodes, topo.manualLinks, topo.walls, topo.subnets, null);
          topo.setNodes(res.nodes);
        }
      } else {
        const res = converge(topo.nodes, topo.manualLinks, topo.walls, topo.subnets, null);
        topo.setNodes(res.nodes);
      }
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [disablePersistence]);

  // Debounced autosave driven solely by topologyRevision edits.
  useEffect(() => {
    if (disablePersistence || !hydrated || topologyRevision === 0) return;
    const timer = setTimeout(() => {
      const topo = useTopologyStore.getState();
      const session = useSessionStore.getState();
      void persistAutosave({
        version: 5, savedAt: Date.now(), activePresetId: topo.activePresetId, activeSaveId,
        subnets: topo.subnets, nodes: topo.nodes, links: topo.manualLinks, walls: topo.walls,
        mitmSessions: session.mitmSessions, scores: session.scores, customMissions: topo.customMissions,
        triggers: topo.triggers, assertions: topo.assertions, flows: topo.flows,
        nodePrograms: useNodeRuntimeStore.getState().programs,
      }).then(() => {
        const t = new Date().toLocaleTimeString('en-GB', { hour12: false });
        setAutosaveMeta({ kind: 'saved', time: t });
      });
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [disablePersistence, hydrated, topologyRevision, activePresetId, activeSaveId, customMissions]);

  const handleLoadSavedSlot = useCallback(
    (slot: SavedScenarioSlot) => {
      const session = useSessionStore.getState();
      const validated = validateTopologyPayload(slot);
      if (!validated.ok) {
        session.pushEvent(
          'system',
          'warning',
          bi(`Save "${slot.name}" validation failed`, `存档 ${slot.name} 校验失败`),
          validated.error
        );
        session.showToast(
          bi(`Save validation failed: ${validated.error}`, `存档校验失败: ${validated.error}`),
          'error'
        );
        return;
      }
      const { subnets: s, nodes: n, links: l, walls: w } = validated.data;
      const res = convergeAllRouting(n, l, w, s, null);
      const topo = useTopologyStore.getState();
      const ui = useUiStore.getState();
      clearSealedChallengeRuntime();
      clearDpiRuntimeState();
      setActiveSaveId(slot.id);
      restoreTopologyData(validated.data, res.nodes);
      topo.clearHistory();
      session.resetSession();
      session.setMitmSessions(slot.mitmSessions || []);
      session.setScores(slot.scores ? { ...INITIAL_SCORES, ...slot.scores } : { ...INITIAL_SCORES });
      ui.setActiveSubnetId(s[0]?.id || '');
      ui.setSelectedNodeId(n[0]?.id || null);
      ui.setSelectedNodeIds([]);
      ui.setSelectedLinkId(null);
      ui.setSelectedWallId(null);
      ui.setAutoBattle(false);
      ui.setCanvasViewMode('flat');
      ui.setDrillDownSubnetId(null);
      topo.bumpScenarioLoadKey();
      topo.markDirty();
      session.pushEvent(
        'system',
        'success',
        bi(`Loaded custom save: ${slot.name}`, `已载入自定义存档：${slot.name}`),
        bi(`${n.length} hosts · ${s.length} subnets`, `${n.length} 台主机 · ${s.length} 个子网`)
      );
      session.showToast(bi(`Loaded save: ${slot.name}`, `已载入存档：${slot.name}`), 'success');
    },
    [convergeAllRouting]
  );

  const handleSaveAsNew = useCallback(async (name: string, description: string) => {
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
    try {
      const saved = await saveScenarioSlot({
        id: `save-${Date.now()}`,
        name,
        description,
        updatedAt: Date.now(),
        subnets: topo.subnets,
        nodes: topo.nodes,
        links: topo.manualLinks,
        walls: topo.walls,
        mitmSessions: session.mitmSessions,
        scores: session.scores,
        customMissions: topo.customMissions,
        triggers: topo.triggers,
        assertions: topo.assertions,
        flows: topo.flows,
        nodePrograms: useNodeRuntimeStore.getState().programs,
      });
      setSavedScenarios(await listSavedScenarios());
      setActiveSaveId(saved.id);
      topo.markDirty();
      session.pushEvent(
        'system',
        'success',
        bi(`Saved new slot: ${saved.name}`, `已保存新存档：${saved.name}`),
        bi(
          `${topo.triggers.length} triggers · ${topo.assertions.length} assertions`,
          `含 ${topo.triggers.length} 条触发器 · ${topo.assertions.length} 条断言`
        )
      );
      session.showToast(bi(`Saved: ${saved.name}`, `已保存存档：${saved.name}`), 'success');
    } catch (err) {
      session.showToast(bi(`Save failed: ${err instanceof Error ? err.message : String(err)}`, `保存失败：${err instanceof Error ? err.message : String(err)}`), 'error');
    }
  }, []);

  const handleOverwriteSave = useCallback(async (slot: SavedScenarioSlot) => {
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
    try {
      await saveScenarioSlot({
        ...slot,
        updatedAt: Date.now(),
        subnets: topo.subnets,
        nodes: topo.nodes,
        links: topo.manualLinks,
        walls: topo.walls,
        mitmSessions: session.mitmSessions,
        scores: session.scores,
        customMissions: topo.customMissions,
        triggers: topo.triggers,
        assertions: topo.assertions,
        flows: topo.flows,
        nodePrograms: useNodeRuntimeStore.getState().programs,
      });
      setSavedScenarios(await listSavedScenarios());
      setActiveSaveId(slot.id);
      topo.markDirty();
      session.pushEvent(
        'system',
        'success',
        bi(`Overwrote save: ${slot.name}`, `已覆盖更新存档：${slot.name}`),
        bi(`${topo.nodes.length} hosts`, `${topo.nodes.length} 台主机`)
      );
      session.showToast(bi(`Updated save: ${slot.name}`, `已更新存档：${slot.name}`), 'success');
    } catch (err) {
      session.showToast(bi(`Overwrite failed: ${err instanceof Error ? err.message : String(err)}`, `覆盖存档失败：${err instanceof Error ? err.message : String(err)}`), 'error');
    }
  }, []);

  const handleDeleteSave = useCallback(
    async (id: string) => {
      try {
        await deleteScenarioSlot(id);
        setSavedScenarios(await listSavedScenarios());
        if (activeSaveId === id) setActiveSaveId(null);
        useSessionStore.getState().pushEvent('system', 'info', bi('Deleted local save', '已删除本地存档'), id);
      } catch (err) {
        useSessionStore.getState().showToast(bi(`Delete failed: ${err instanceof Error ? err.message : String(err)}`, `删除存档失败：${err instanceof Error ? err.message : String(err)}`), 'error');
      }
    },
    [activeSaveId]
  );

  const handleExportJson = useCallback(() => exportCurrentTopologyJson(), []);

  const handleImportJson = useCallback(async () => {
    const applyJson = (text: string) =>
      applyImportedTopologyJson(text, convergeAllRouting, () => setActiveSaveId(null));
    if (window.netSketchBridge?.isElectron) {
      const res = await window.netSketchBridge.openTopologyJson();
      if (!res.canceled && res.content) applyJson(res.content);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (f) applyJson(await f.text());
    };
    input.click();
  }, [convergeAllRouting]);

  return {
    savedScenarios,
    activeSaveId,
    setActiveSaveId,
    autosaveLabel,
    handleLoadSavedSlot,
    handleSaveAsNew,
    handleOverwriteSave,
    handleDeleteSave,
    handleExportJson,
    handleImportJson,
  };
}
