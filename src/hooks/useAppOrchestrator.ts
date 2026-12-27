import { useCallback, useEffect, useMemo, useRef } from 'react';
import { SCENARIO_PRESETS } from '../engine/presets';
import { computeEffectiveLinks } from '../engine/routerEngine';
import { discoverVpnTunnels } from '../engine/cloudInfraEngine';
import { ObservedPacketSummary } from '../engine/scenario/triggerEngine';
import { ArchitecturePrefab } from '../engine/types';
import { TOAST_TTL_MS } from '../config/constants';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { useArenaStore } from '../store/arenaStore';
import { useAppStores, useAppActions, useStructuralNodes } from './useAppStores';
import { useScenarioPersistence } from './useScenarioPersistence';
import { usePacketDispatcher } from './usePacketDispatcher';
import { useNodeRuntimeEngine } from './useNodeRuntimeEngine';
import { useWorkerBridge } from './useWorkerBridge';
import { useTopologyEditing } from './useTopologyEditing';
import { useKeyboardShortcuts } from './useKeyboardShortcuts';
import { useAttackDefenseOps } from './useAttackDefenseOps';
import { useAuditReportExport } from './useAuditReportExport';
import { useArenaActionRouter } from './useArenaActionRouter';
import { usePaneResize } from './usePaneResize';
import { SettledPacketUpdate } from '../components/canvas/PacketFlightLayer';

/**
 * Central application orchestrator hook: wires derived links/STP/VPN, packet dispatcher,
 * Worker bridge, scenario persistence, Red/Blue warfare ops, LAN Arena router, and shortcuts.
 */
export function useAppOrchestrator(opts?: { disablePersistence?: boolean }) {
  const defaultPreset = SCENARIO_PRESETS[0]!;
  const { topo, ui, session, running, speed, setSpeed } = useAppStores();
  const structuralNodes = useStructuralNodes(topo.nodes);

  const { links: effectiveLinks, stp } = useMemo(
    () => computeEffectiveLinks(structuralNodes, topo.manualLinks, topo.walls),
    [structuralNodes, topo.manualLinks, topo.walls]
  );
  const vpnTunnels = useMemo(() => discoverVpnTunnels(structuralNodes), [structuralNodes]);

  useEffect(() => {
    useSessionStore.getState().setDerivedLinks(effectiveLinks, stp, vpnTunnels);
  }, [effectiveLinks, stp, vpnTunnels]);

  useEffect(() => {
    if (!session.toast) return;
    const tid = setTimeout(() => useSessionStore.getState().clearToast(), TOAST_TTL_MS);
    return () => clearTimeout(tid);
  }, [session.toast]);

  const workerNotifyRef = useRef<(p: ObservedPacketSummary) => void>(() => {});
  const { sendPacketCore, handleRunHandshakeSequence, handleRunDhcpDora, handleRunDnsQuery } =
    usePacketDispatcher({
      onPacketObserved: (summary) => workerNotifyRef.current(summary),
    });

  useNodeRuntimeEngine({ sendPacketCore });

  const worker = useWorkerBridge({
    scenarioLoadKey: topo.scenarioLoadKey,
    nodes: topo.nodes,
    effectiveLinks,
    walls: topo.walls,
    subnets: topo.subnets,
    vpnTunnels,
    mitmSessions: session.mitmSessions,
    triggers: topo.triggers,
    assertions: topo.assertions,
    flows: topo.flows,
    scores: session.scores,
    packetCount: session.packets.length,
    running,
    speed,
    pushCallout: session.pushCallout,
  });
  useEffect(() => {
    workerNotifyRef.current = worker.notifyPacket;
  }, [worker.notifyPacket]);

  const clearSaveSlotRef = useRef<() => void>(() => {});
  const edit = useTopologyEditing({
    onPresetLoaded: () => clearSaveSlotRef.current(),
  });

  const persist = useScenarioPersistence({
    defaultPresetId: defaultPreset.id,
    disablePersistence: opts?.disablePersistence,
    convergeAllRouting: edit.convergeAllRouting,
  });
  const { setActiveSaveId } = persist;
  useEffect(() => {
    clearSaveSlotRef.current = () => setActiveSaveId(null);
  }, [setActiveSaveId]);

  const warfare = useAttackDefenseOps({ sendPacketCore });
  const exportsOps = useAuditReportExport();
  const handleTriggerBgpNoArgs = useCallback(() => warfare.handleTriggerBgpConverge(), [warfare]);
  const { arena, routed } = useArenaActionRouter({
    sendPacketCore,
    loadPreset: edit.loadPreset,
    onRunDnsQuery: handleRunDnsQuery,
    ...warfare,
    handleTriggerBgpConverge: handleTriggerBgpNoArgs,
    handleDeleteNodeById: edit.handleDeleteNodeById,
    handleConnectNodes: edit.handleConnectNodes,
    handleAddWall: edit.handleAddWall,
    handlePlaceNodeAt: edit.handlePlaceNodeAt,
    handleQuickAddDevice: edit.handleQuickAddDevice,
    addDeviceNode: edit.addDeviceNode,
  });

  useKeyboardShortcuts({
    onSaveShortcut: () => {
      const currentSlot = persist.savedScenarios.find((s) => s.id === persist.activeSaveId);
      if (currentSlot) void persist.handleOverwriteSave(currentSlot);
      else useUiStore.getState().setSaveModalOpen(true);
    },
    onDuplicateSelected: edit.handleDuplicateNode,
    onDeleteSelected: edit.handleDeleteSelected,
  });

  const handlePacketsSettled = useCallback((updates: SettledPacketUpdate[]) => {
    if (updates.length === 0) return;
    const statusMap = new Map(updates.map((u) => [u.id, u.status]));
    useSessionStore
      .getState()
      .setPackets((prev) =>
        prev.map((p) => (statusMap.has(p.id) ? { ...p, progress: 1, status: statusMap.get(p.id)! } : p))
      );
  }, []);

  const actions = useAppActions(edit);
  const handleNodeQuickAction = useCallback(
    (action: 'compose' | 'host' | 'warfare' | 'packets', nodeId: string) => {
      const u = useUiStore.getState();
      u.setSelectedNodeId(nodeId);
      if (action === 'packets') {
        u.requestExpandDrawer();
        return;
      }
      if (u.rightCollapsed) u.toggleRight();
      if (action === 'host') u.setHostSubTab('security');
      u.setDockTab(action);
    },
    []
  );

  const handleOpenRoomModal = useCallback(() => useArenaStore.getState().setModalOpen(true), []);
  const handleOpenDvr = useCallback(() => useUiStore.getState().setDvrBarOpen(true), []);
  const handleCloseDvr = useCallback(() => useUiStore.getState().setDvrBarOpen(false), []);
  const handleReplayLatest = useCallback(() => {
    const latest = useSessionStore.getState().packets[0];
    if (latest) warfare.handleReplayPacket(latest);
  }, [warfare]);
  const handleInstantiatePalettePrefab = useCallback(
    (pf: ArchitecturePrefab) => edit.handleInstantiatePrefab(pf, 540, 290),
    [edit]
  );

  const { draggingPane, startResizeLeft, startResizeRight } = usePaneResize();
  const selectedNode = topo.nodes.find((n) => n.id === ui.selectedNodeId) || null;
  const selectedLink =
    effectiveLinks.find((l) => l.id === ui.selectedLinkId) ||
    topo.manualLinks.find((l) => l.id === ui.selectedLinkId) ||
    null;

  return {
    topo,
    ui,
    session,
    running,
    speed,
    setSpeed,
    effectiveLinks,
    stp,
    vpnTunnels,
    handleRunHandshakeSequence,
    handleRunDhcpDora,
    handleRunDnsQuery,
    worker,
    edit,
    persist,
    warfare,
    exportsOps,
    arena,
    routed,
    actions,
    handlePacketsSettled,
    handleNodeQuickAction,
    handleOpenRoomModal,
    handleOpenDvr,
    handleCloseDvr,
    handleReplayLatest,
    handleInstantiatePalettePrefab,
    draggingPane,
    startResizeLeft,
    startResizeRight,
    selectedNode,
    selectedLink,
  };
}
