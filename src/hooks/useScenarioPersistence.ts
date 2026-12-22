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
import { validateTopologyPayload, ValidatedTopologyPayload } from '../engine/topologyValidation';
import { registerExtensionPack } from '../engine/extensionPack';
import { AUTOSAVE_DEBOUNCE_MS } from '../config/constants';
import { useTopologyStore } from '../store/topologyStore';
import { INITIAL_SCORES, useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';

function restoreTopology(data: ValidatedTopologyPayload, nodes: HostNode[]) {
  const { links, subnets, walls, customMissions, triggers, assertions, flows } = data;
  useTopologyStore.setState({
    nodes,
    manualLinks: links,
    subnets,
    walls,
    customMissions,
    triggers,
    assertions,
    flows,
  });
}

export interface UseScenarioPersistenceOptions {
  defaultPresetId: string;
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
  convergeAllRouting,
}: UseScenarioPersistenceOptions) {
  const activePresetId = useTopologyStore((s) => s.activePresetId);
  const topologyRevision = useTopologyStore((s) => s.topologyRevision);
  const customMissions = useTopologyStore((s) => s.customMissions);

  const [savedScenarios, setSavedScenarios] = useState<SavedScenarioSlot[]>([]);
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null);
  const [autosaveLabel, setAutosaveLabel] = useState<string>('自动保存就绪');
  const [hydrated, setHydrated] = useState(false);

  const bootRef = useRef({ defaultPresetId, convergeAllRouting });
  bootRef.current = { defaultPresetId, convergeAllRouting };

  useEffect(() => {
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
          session.pushEvent('system', 'success', `已载入 ${loaded} 个本地扩展包`, '来自只读 plugins/ 目录');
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
          restoreTopology(validated.data, res.nodes);
          session.setMitmSessions(autosave.mitmSessions || []);
          if (autosave.scores) session.setScores({ ...INITIAL_SCORES, ...autosave.scores });
          ui.setActiveSubnetId(s[0]?.id || '');
          ui.setSelectedNodeId(n[0]?.id || null);
          topo.bumpScenarioLoadKey();
          const when = new Date(autosave.savedAt).toLocaleTimeString('zh-CN');
          setAutosaveLabel(`已自动恢复上次存档 (${when})`);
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
  }, []);

  // Debounced autosave driven solely by topologyRevision edits.
  useEffect(() => {
    if (!hydrated || topologyRevision === 0) return;
    const timer = setTimeout(() => {
      const topo = useTopologyStore.getState();
      const session = useSessionStore.getState();
      void persistAutosave({
        version: 5,
        savedAt: Date.now(),
        activePresetId: topo.activePresetId,
        activeSaveId,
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
      }).then(() => {
        const t = new Date().toLocaleTimeString('zh-CN', { hour12: false });
        setAutosaveLabel(`已自动暂存 ${t} · Ctrl+S 存档`);
      });
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [hydrated, topologyRevision, activePresetId, activeSaveId, customMissions]);

  const handleLoadSavedSlot = useCallback(
    (slot: SavedScenarioSlot) => {
      const session = useSessionStore.getState();
      const validated = validateTopologyPayload(slot);
      if (!validated.ok) {
        session.pushEvent('system', 'warning', `存档 ${slot.name} 校验失败`, validated.error);
        session.showToast(`存档校验失败: ${validated.error}`, 'error');
        return;
      }
      const { subnets: s, nodes: n, links: l, walls: w } = validated.data;
      const res = convergeAllRouting(n, l, w, s, null);
      const topo = useTopologyStore.getState();
      const ui = useUiStore.getState();
      setActiveSaveId(slot.id);
      restoreTopology(validated.data, res.nodes);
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
      topo.bumpScenarioLoadKey();
      topo.markDirty();
      session.pushEvent(
        'system',
        'success',
        `已载入自定义存档：${slot.name}`,
        `${n.length} 台主机 · ${s.length} 个子网`
      );
      session.showToast(`已载入存档：${slot.name}`, 'success');
    },
    [convergeAllRouting]
  );

  const handleSaveAsNew = useCallback(async (name: string, description: string) => {
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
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
    });
    setSavedScenarios(await listSavedScenarios());
    setActiveSaveId(saved.id);
    topo.markDirty();
    session.pushEvent(
      'system',
      'success',
      `已保存新存档：${saved.name}`,
      `含 ${topo.triggers.length} 条触发器 · ${topo.assertions.length} 条断言`
    );
    session.showToast(`已保存存档：${saved.name}`, 'success');
  }, []);

  const handleOverwriteSave = useCallback(async (slot: SavedScenarioSlot) => {
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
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
    });
    setSavedScenarios(await listSavedScenarios());
    setActiveSaveId(slot.id);
    topo.markDirty();
    session.pushEvent('system', 'success', `已覆盖更新存档：${slot.name}`, `${topo.nodes.length} 台主机`);
    session.showToast(`已更新存档：${slot.name}`, 'success');
  }, []);

  const handleDeleteSave = useCallback(
    async (id: string) => {
      await deleteScenarioSlot(id);
      setSavedScenarios(await listSavedScenarios());
      if (activeSaveId === id) setActiveSaveId(null);
      useSessionStore.getState().pushEvent('system', 'info', '已删除本地存档', id);
    },
    [activeSaveId]
  );

  const handleExportJson = useCallback(async () => {
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
    const payload = JSON.stringify(
      {
        version: 5,
        activePresetId: topo.activePresetId,
        subnets: topo.subnets,
        nodes: topo.nodes,
        links: topo.manualLinks,
        walls: topo.walls,
        customMissions: topo.customMissions,
        triggers: topo.triggers,
        assertions: topo.assertions,
        flows: topo.flows,
      },
      null,
      2
    );
    if (window.netSketchBridge?.isElectron) {
      const res = await window.netSketchBridge.saveTopologyJson(
        `netsketch-${topo.activePresetId}.json`,
        payload
      );
      if (!res.canceled) {
        session.pushEvent('system', 'success', '拓扑已导出 (JSON)', res.filePath || '');
        session.showToast('拓扑 JSON 已导出', 'success');
      }
      return;
    }
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `netsketch-${topo.activePresetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    session.showToast('拓扑 JSON 已下载', 'success');
  }, []);

  const handleImportJson = useCallback(async () => {
    const applyJson = (text: string) => {
      const session = useSessionStore.getState();
      try {
        const parsed = JSON.parse(text);
        const validated = validateTopologyPayload(parsed);
        if (!validated.ok) {
          session.pushEvent('system', 'warning', '导入失败（Schema 校验未通过）', validated.error);
          session.showToast(`导入失败: ${validated.error}`, 'error');
          return;
        }
        const { subnets: s, nodes: n, links: l, walls: w } = validated.data;
        const res = convergeAllRouting(n, l, w, s, null);
        const topo = useTopologyStore.getState();
        const ui = useUiStore.getState();
        topo.pushHistory();
        setActiveSaveId(null);
        restoreTopology(validated.data, res.nodes);
        session.resetSession();
        ui.setActiveSubnetId(s[0]?.id || '');
        ui.setSelectedNodeId(n[0]?.id || null);
        ui.setSelectedNodeIds([]);
        ui.setSelectedLinkId(null);
        ui.setSelectedWallId(null);
        ui.setAutoBattle(false);
        topo.bumpScenarioLoadKey();
        topo.markDirty();
        session.pushEvent(
          'system',
          'success',
          '拓扑导入成功',
          `加载 ${n.length} 台设备 · ${s.length} 个子网`
        );
        session.showToast(`已导入 ${n.length} 台设备`, 'success');
      } catch {
        session.pushEvent('system', 'warning', '导入失败', 'JSON 语法解析失败');
        session.showToast('JSON 语法解析失败', 'error');
      }
    };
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
