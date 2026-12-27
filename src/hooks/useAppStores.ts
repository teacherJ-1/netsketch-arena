import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { HostNode } from '../engine/types';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { useSimRuntimeStore } from '../store/simRuntimeStore';
import type { useTopologyEditing } from './useTopologyEditing';

export function useStructuralNodes(nodes: HostNode[]): HostNode[] {
  const key = useMemo(
    () =>
      nodes
        .map(
          (n) =>
            `${n.id}:${Math.round(n.x)},${Math.round(n.y)}:${n.status}:${n.name}:${n.type}:${n.vlanId}:${n.wirelessRadius}:${n.wirelessMedium ?? ''}:${n.wifiChannel ?? ''}:${n.jammingActive ? 1 : 0}:${n.defaultCrypto}:${n.bridgePriority ?? ''}:${n.stpDisabled ? 1 : 0}:${n.vpnPeerNodeId ?? ''}:${n.vpnCipher ?? ''}:${(n.interfaces ?? []).map((i) => `${i.id}:${i.status}:${i.vlanId}:${i.portMode}`).join(',')}`
        )
        .join('|'),
    [nodes]
  );
  const cacheRef = useRef<{ key: string; nodes: HostNode[] }>({ key, nodes });
  useEffect(() => {
    if (cacheRef.current.key !== key) cacheRef.current = { key, nodes };
  }, [key, nodes]);
  return useMemo(
    () => (cacheRef.current.key === key ? cacheRef.current.nodes : nodes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );
}

export function useAppStores() {
  const running = useSimRuntimeStore((s) => s.running);
  const speed = useSimRuntimeStore((s) => s.speed);
  const setSpeed = useSimRuntimeStore((s) => s.setSpeed);

  const topo = useTopologyStore(
    useShallow((s) => ({
      activePresetId: s.activePresetId,
      assertions: s.assertions,
      extraPresets: s.extraPresets,
      flows: s.flows,
      manualLinks: s.manualLinks,
      nodes: s.nodes,
      pushHistory: s.pushHistory,
      redo: s.redo,
      redoStack: s.redoStack,
      scenarioLoadKey: s.scenarioLoadKey,
      subnets: s.subnets,
      triggers: s.triggers,
      undo: s.undo,
      undoStack: s.undoStack,
      walls: s.walls,
    }))
  );
  const session = useSessionStore(
    useShallow((s) => ({
      callouts: s.callouts,
      clearPackets: s.clearPackets,
      events: s.events,
      mitmSessions: s.mitmSessions,
      packets: s.packets,
      pushCallout: s.pushCallout,
      scores: s.scores,
      tcpSessions: s.tcpSessions,
      toast: s.toast,
    }))
  );
  const ui = useUiStore(
    useShallow((s) => ({
      activeSubnetId: s.activeSubnetId,
      autoBattle: s.autoBattle,
      canvasViewMode: s.canvasViewMode,
      connectMedium: s.connectMedium,
      dvrBarOpen: s.dvrBarOpen,
      leftCollapsed: s.leftCollapsed,
      placeDeviceType: s.placeDeviceType,
      rightCollapsed: s.rightCollapsed,
      selectedLinkId: s.selectedLinkId,
      selectedNodeId: s.selectedNodeId,
      selectedNodeIds: s.selectedNodeIds,
      selectedWallId: s.selectedWallId,
      setActiveSubnetId: s.setActiveSubnetId,
      setConnectMedium: s.setConnectMedium,
      setDvrBarOpen: s.setDvrBarOpen,
      setLeftRailWidth: s.setLeftRailWidth,
      setPlaceDeviceType: s.setPlaceDeviceType,
      setRightDockWidth: s.setRightDockWidth,
      setSelectedNodeIds: s.setSelectedNodeIds,
      setTool: s.setTool,
      setWallMaterial: s.setWallMaterial,
      showLinkLabels: s.showLinkLabels,
      showMinimap: s.showMinimap,
      showRadios: s.showRadios,
      showSubnets: s.showSubnets,
      toggleLeft: s.toggleLeft,
      toggleLinkLabels: s.toggleLinkLabels,
      toggleMinimap: s.toggleMinimap,
      toggleRadios: s.toggleRadios,
      toggleRight: s.toggleRight,
      toggleSubnets: s.toggleSubnets,
      toggleUiMode: s.toggleUiMode,
      toggleZen: s.toggleZen,
      tool: s.tool,
      uiMode: s.uiMode,
      wallMaterial: s.wallMaterial,
    }))
  );
  return { topo, session, ui, running, speed, setSpeed };
}

export function useAppActions(edit: ReturnType<typeof useTopologyEditing>) {
  const handleToggleRunning = useCallback(() => {
    const sim = useSimRuntimeStore.getState();
    sim.setRunning(!sim.running);
  }, []);
  const handleToggleAutoBattle = useCallback(() => {
    const ui = useUiStore.getState();
    ui.setAutoBattle(!ui.autoBattle);
  }, []);
  const handleToggleDvr = useCallback(() => {
    const ui = useUiStore.getState();
    ui.setDvrBarOpen(!ui.dvrBarOpen);
  }, []);
  const handleOpenStudio = useCallback(() => {
    const ui = useUiStore.getState();
    ui.setStudioOpen(true);
  }, []);
  const handleOpenSave = useCallback(() => {
    const ui = useUiStore.getState();
    ui.setSaveModalOpen(true);
  }, []);
  const handleOpenWelcome = useCallback(() => {
    const ui = useUiStore.getState();
    ui.setWelcomeOpen(true);
  }, []);
  const handleOpenDiagnostics = useCallback(() => {
    const ui = useUiStore.getState();
    ui.setDiagnosticsOpen(true);
  }, []);
  const handleOpenCommandPalette = useCallback(() => {
    const ui = useUiStore.getState();
    ui.setCommandPaletteOpen(true);
  }, []);
  const handleToggleCanvasViewMode = useCallback(() => {
    const ui = useUiStore.getState();
    ui.setCanvasViewMode(ui.canvasViewMode === 'as_macro' ? 'flat' : 'as_macro');
  }, []);
  const { handleCreatePrefabFromSelection, handleInstantiatePrefab } = edit;
  const handleQuickPrefab = useCallback(
    () => handleCreatePrefabFromSelection(),
    [handleCreatePrefabFromSelection]
  );
  const handleDropPrefabAt = useCallback(
    (prefabId: string, x: number, y: number) => {
      const pf = useTopologyStore.getState().prefabs.find((p) => p.id === prefabId);
      if (pf) handleInstantiatePrefab(pf, x, y);
    },
    [handleInstantiatePrefab]
  );
  return {
    handleToggleRunning,
    handleToggleAutoBattle,
    handleToggleDvr,
    handleOpenStudio,
    handleOpenSave,
    handleOpenWelcome,
    handleOpenDiagnostics,
    handleOpenCommandPalette,
    handleToggleCanvasViewMode,
    handleQuickPrefab,
    handleDropPrefabAt,
  };
}
