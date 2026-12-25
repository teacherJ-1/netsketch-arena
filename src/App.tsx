import { usePaneResize } from './hooks/usePaneResize';
import { useAppStores, useAppActions } from './hooks/useAppStores';
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { SCENARIO_PRESETS } from './engine/presets';
import { computeEffectiveLinks } from './engine/routerEngine';
import { discoverVpnTunnels } from './engine/cloudInfraEngine';
import { ObservedPacketSummary } from './engine/scenario/triggerEngine';
import { LAYOUT_BOUNDS, TOAST_TTL_MS } from './config/constants';
import { useSessionStore } from './store/sessionStore';
import { useUiStore } from './store/uiStore';
import { useScenarioPersistence } from './hooks/useScenarioPersistence';
import { usePacketDispatcher } from './hooks/usePacketDispatcher';
import { useWorkerBridge } from './hooks/useWorkerBridge';
import { useTopologyEditing } from './hooks/useTopologyEditing';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useAttackDefenseOps } from './hooks/useAttackDefenseOps';
import { useAuditReportExport } from './hooks/useAuditReportExport';
import { SettledPacketUpdate } from './components/canvas/PacketFlightLayer';
import { TopBar } from './components/layout/TopBar';
import { DevicePalette } from './components/layout/DevicePalette';
import { NetworkCanvas } from './components/canvas/NetworkCanvas';
import { PacketDrawer } from './components/panels/PacketDrawer';
import { PanelErrorBoundary } from './components/layout/PanelErrorBoundary';
import { ReplayTimelineBar } from './components/layout/ReplayTimelineBar';
import { RightDockPanel } from './components/layout/RightDockPanel';
import { AppModals } from './components/modals/AppModals';
import { useBi } from './i18n';

export const App: React.FC = () => {
  const bi = useBi();
  const defaultPreset = SCENARIO_PRESETS[0]!;

  const { topo, ui, session, running, speed, setSpeed } = useAppStores();
  const { links: effectiveLinks, stp } = useMemo(
    () => computeEffectiveLinks(topo.nodes, topo.manualLinks, topo.walls),
    [topo.nodes, topo.manualLinks, topo.walls]
  );
  const vpnTunnels = useMemo(() => discoverVpnTunnels(topo.nodes), [topo.nodes]);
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
  workerNotifyRef.current = worker.notifyPacket;

  const clearSaveSlotRef = useRef<() => void>(() => {});
  const edit = useTopologyEditing({
    onPresetLoaded: () => clearSaveSlotRef.current(),
  });

  const persist = useScenarioPersistence({
    defaultPresetId: defaultPreset.id,
    convergeAllRouting: edit.convergeAllRouting,
  });
  clearSaveSlotRef.current = () => persist.setActiveSaveId(null);

  const warfare = useAttackDefenseOps({ sendPacketCore });
  const exportsOps = useAuditReportExport();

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
      u.setDockTab(action);
    },
    []
  );

  const { draggingPane, startResizeLeft, startResizeRight } = usePaneResize();
  const selectedNode = topo.nodes.find((n) => n.id === ui.selectedNodeId) || null;
  const selectedLink =
    effectiveLinks.find((l) => l.id === ui.selectedLinkId) ||
    topo.manualLinks.find((l) => l.id === ui.selectedLinkId) ||
    null;

  return (
    <div className="app-shell">
      <TopBar
        activePresetId={topo.activePresetId}
        activeSaveId={persist.activeSaveId}
        savedScenarios={persist.savedScenarios}
        autosaveLabel={persist.autosaveLabel}
        extraPresets={topo.extraPresets}
        onSelectPreset={edit.loadPreset}
        onSelectSavedScenario={persist.handleLoadSavedSlot}
        onOpenSaveManager={actions.handleOpenSave}
        scores={session.scores}
        running={running}
        onToggleRunning={actions.handleToggleRunning}
        speed={speed}
        onChangeSpeed={setSpeed}
        autoBattle={ui.autoBattle}
        onToggleAutoBattle={actions.handleToggleAutoBattle}
        onExportJson={persist.handleExportJson}
        onImportJson={persist.handleImportJson}
        onOpenWelcome={actions.handleOpenWelcome}
        canUndo={topo.undoStack.length > 0}
        canRedo={topo.redoStack.length > 0}
        onUndo={topo.undo}
        onRedo={topo.redo}
        leftCollapsed={ui.leftCollapsed}
        rightCollapsed={ui.rightCollapsed}
        onToggleLeft={ui.toggleLeft}
        onToggleRight={ui.toggleRight}
        onToggleZen={ui.toggleZen}
        onOpenDiagnostics={actions.handleOpenDiagnostics}
        onOpenStudio={actions.handleOpenStudio}
        dvrBarOpen={ui.dvrBarOpen}
        onToggleDvr={actions.handleToggleDvr}
        uiMode={ui.uiMode}
        onToggleUiMode={ui.toggleUiMode}
        canvasViewMode={ui.canvasViewMode}
        onToggleCanvasViewMode={actions.handleToggleCanvasViewMode}
        onOpenCommandPalette={actions.handleOpenCommandPalette}
      />

      <div className="workspace-body">
        {!ui.leftCollapsed && (
          <>
            <PanelErrorBoundary
              panelName={bi('Device Palette', '左侧设备库')}
              onExportDiagnostics={exportsOps.handleExportDiagnostics}
            >
              <DevicePalette
                tool={ui.tool}
                onChangeTool={ui.setTool}
                placeDeviceType={ui.placeDeviceType}
                onSelectPlaceType={ui.setPlaceDeviceType}
                onQuickAddDevice={edit.handleQuickAddDevice}
                connectMedium={ui.connectMedium}
                onChangeConnectMedium={ui.setConnectMedium}
                wallMaterial={ui.wallMaterial}
                onChangeWallMaterial={ui.setWallMaterial}
                subnets={topo.subnets}
                activeSubnetId={ui.activeSubnetId || topo.subnets[0]?.id || ''}
                onChangeActiveSubnet={ui.setActiveSubnetId}
                showSubnets={ui.showSubnets}
                onToggleSubnets={ui.toggleSubnets}
                showRadios={ui.showRadios}
                onToggleRadios={ui.toggleRadios}
                showLinkLabels={ui.showLinkLabels}
                onToggleLinkLabels={ui.toggleLinkLabels}
                showMinimap={ui.showMinimap}
                onToggleMinimap={ui.toggleMinimap}
                onInstantiatePrefab={(pf) => edit.handleInstantiatePrefab(pf, 540, 290)}
              />
            </PanelErrorBoundary>
            <div
              className={`pane-splitter-v ${draggingPane === 'left' ? 'dragging' : ''}`}
              data-testid="left-splitter"
              title={bi('Drag to resize left palette (double-click to reset)', '左右拖拽调节左侧设备库宽度（双击恢复默认宽度）')}
              onMouseDown={startResizeLeft}
              onDoubleClick={() => ui.setLeftRailWidth(LAYOUT_BOUNDS.left.defaultWidth)}
            />
          </>
        )}

        <main className="center-stage">
          <PanelErrorBoundary
            panelName={bi('Network Canvas', '网络拓扑画布')}
            onExportDiagnostics={exportsOps.handleExportDiagnostics}
          >
            <NetworkCanvas
              scenarioLoadKey={topo.scenarioLoadKey}
              nodes={topo.nodes}
              links={effectiveLinks}
              walls={topo.walls}
              vpnTunnels={vpnTunnels}
              stp={stp}
              subnets={topo.subnets}
              packets={session.packets}
              running={running}
              speed={speed}
              onPacketsSettled={handlePacketsSettled}
              mitmSessions={session.mitmSessions}
              callouts={session.callouts}
              tool={ui.tool}
              connectMedium={ui.connectMedium}
              wallMaterial={ui.wallMaterial}
              selectedNodeId={ui.selectedNodeId}
              selectedNodeIds={ui.selectedNodeIds}
              selectedLinkId={ui.selectedLinkId}
              selectedWallId={ui.selectedWallId}
              showSubnets={ui.showSubnets}
              showRadios={ui.showRadios}
              showLinkLabels={ui.showLinkLabels}
              showMinimap={ui.showMinimap}
              onSelectNode={edit.handleSelectNode}
              onSelectNodeIds={ui.setSelectedNodeIds}
              onSelectLink={edit.handleSelectLink}
              onSelectWall={edit.handleSelectWall}
              onBeforeMoveNodes={topo.pushHistory}
              onMoveNodes={edit.handleMoveNodes}
              onPlaceNodeAt={edit.handlePlaceNodeAt}
              onConnectNodes={edit.handleConnectNodes}
              onAddWall={edit.handleAddWall}
              onToggleSubnetCollapse={edit.handleToggleSubnetCollapse}
              onDeleteSelected={edit.handleDeleteSelected}
              onCreatePrefab={actions.handleQuickPrefab}
              onNodeQuickAction={handleNodeQuickAction}
              onDropDeviceAt={edit.addDeviceNode}
              onDropPrefabAt={actions.handleDropPrefabAt}
              onDuplicateNode={edit.handleDuplicateNode}
              onToggleQuarantineNode={edit.handleToggleQuarantineNode}
              onToggleLinkJammed={edit.handleToggleLinkJammed}
              onDeleteLinkById={edit.handleDeleteLinkById}
              onDeleteNodeById={edit.handleDeleteNodeById}
              onChangeTool={ui.setTool}
            />
          </PanelErrorBoundary>

          {ui.dvrBarOpen && (
            <ReplayTimelineBar
              running={running}
              onToggleRunning={actions.handleToggleRunning}
              onStepOnce={worker.stepOnce}
              onResetDvr={worker.resetDvr}
              onClose={() => ui.setDvrBarOpen(false)}
            />
          )}

          <PanelErrorBoundary
            panelName={bi('Packet Drawer', '实时抓包抽屉')}
            onReset={session.clearPackets}
            onExportDiagnostics={exportsOps.handleExportDiagnostics}
          >
            <PacketDrawer
              packets={session.packets}
              events={session.events}
              tcpSessions={session.tcpSessions}
              nodes={topo.nodes}
              onReplayPacket={warfare.handleReplayPacket}
              onClearPackets={session.clearPackets}
            />
          </PanelErrorBoundary>
        </main>

        {!ui.rightCollapsed && (
          <>
            <div
              className={`pane-splitter-v ${draggingPane === 'right' ? 'dragging' : ''}`}
              data-testid="right-splitter"
              title={bi('Drag to resize right inspector (double-click to reset)', '左右拖拽调节右侧检查器宽度（双击恢复默认宽度）')}
              onMouseDown={startResizeRight}
              onDoubleClick={() => ui.setRightDockWidth(LAYOUT_BOUNDS.right.defaultWidth)}
            />
            <RightDockPanel
              selectedNode={selectedNode}
              selectedLink={selectedLink}
              effectiveLinks={effectiveLinks}
              stp={stp}
              sendPacketCore={sendPacketCore}
              onRunHandshakeSequence={handleRunHandshakeSequence}
              onRunDhcpDora={handleRunDhcpDora}
              onRunDnsQuery={handleRunDnsQuery}
              onUpsertFlow={worker.upsertFlow}
              onLoadPreset={edit.loadPreset}
              onDeleteNodeById={edit.handleDeleteNodeById}
              onDeleteLinkById={edit.handleDeleteLinkById}
              onStartMitm={warfare.handleStartMitm}
              onPortScan={warfare.handlePortScan}
              onSynFlood={warfare.handleSynFlood}
              onRfJam={warfare.handleRfJam}
              onReplayLatest={() => {
                if (session.packets[0]) warfare.handleReplayPacket(session.packets[0]);
              }}
              onBlueHardenAll={warfare.handleBlueHardenAll}
              onBlueEnableDaiAll={warfare.handleBlueEnableDaiAll}
              onBlueToggleIpsAll={warfare.handleBlueToggleIpsAll}
              onBlueQuarantineRed={warfare.handleBlueQuarantineRed}
              onAddAclDeny={warfare.handleAddAclDeny}
              onTriggerOspfConverge={warfare.handleTriggerOspfConverge}
              onTriggerBgpConverge={() => warfare.handleTriggerBgpConverge()}
              onToggleBgpHijack={warfare.handleToggleBgpHijack}
              onEnableRpkiAll={warfare.handleEnableRpkiAll}
              onExportAuditReport={exportsOps.handleExportAuditReport}
              onExportDiagnostics={exportsOps.handleExportDiagnostics}
            />
          </>
        )}
      </div>

      <AppModals
        savedScenarios={persist.savedScenarios}
        activeSaveId={persist.activeSaveId}
        onSaveAsNew={persist.handleSaveAsNew}
        onOverwriteSave={persist.handleOverwriteSave}
        onLoadSave={persist.handleLoadSavedSlot}
        onDeleteSave={persist.handleDeleteSave}
        onLoadPreset={edit.loadPreset}
        onToggleCanvasViewMode={actions.handleToggleCanvasViewMode}
        onEnableRpkiAll={warfare.handleEnableRpkiAll}
        onTriggerOspfConverge={warfare.handleTriggerOspfConverge}
        onTriggerBgpConverge={() => warfare.handleTriggerBgpConverge()}
        onOpenStudio={actions.handleOpenStudio}
        onExportPcapQuick={exportsOps.handleExportPcapQuick}
        onExportDiagnostics={exportsOps.handleExportDiagnostics}
        onCreatePrefabFromSelection={edit.handleCreatePrefabFromSelection}
        onInstantiatePrefab={edit.handleInstantiatePrefab}
        onImportExtensionPack={edit.handleImportExtensionPack}
        onUpsertFlow={worker.upsertFlow}
        onRemoveFlow={worker.removeFlow}
      />
    </div>
  );
};

export default App;
