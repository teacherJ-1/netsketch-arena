import React, { useCallback, useEffect } from 'react';
import { LAYOUT_BOUNDS } from '../../config/constants';
import { artifactExchange } from '../../platform';
import { useProtocolStore } from '../../store/protocolStore';
import { useSessionStore } from '../../store/sessionStore';
import { useAppOrchestrator } from '../../hooks/useAppOrchestrator';
import { TopBar } from '../../components/layout/TopBar';
import { ArenaMatchHud } from '../../components/arena/ArenaMatchHud';
import { DevicePalette } from '../../components/layout/DevicePalette';
import { NetworkCanvas } from '../../components/canvas/NetworkCanvas';
import { PacketDrawer } from '../../components/panels/PacketDrawer';
import { PanelErrorBoundary } from '../../components/layout/PanelErrorBoundary';
import { ReplayTimelineBar } from '../../components/layout/ReplayTimelineBar';
import { RightDockPanel } from '../../components/layout/RightDockPanel';
import { AppModals } from '../../components/modals/AppModals';
import { useBi } from '../../i18n';
import type { WorkspaceProps } from '../catalog';

// Focused L1-L7 Network Architecture dock (Crypto Lab, DPI Forge, Compute Grid live in their own independent workspaces).
const NET_SIM_DOCK_TABS = ['compose', 'host', 'subnets', 'missions'] as const;

export const NetSimWorkspace: React.FC<WorkspaceProps> = ({
  onBackToHub,
  pendingArtifact,
  onConsumeArtifact,
  pendingSaveSlotId,
  onConsumeSaveSlotId,
}) => {
  const bi = useBi();
  const {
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
  } = useAppOrchestrator();

  // Consume cross-workspace artifacts routed into NetSim
  useEffect(() => {
    if (!pendingArtifact) return;
    if (pendingArtifact.kind === 'topology-map') {
      edit.loadPreset(pendingArtifact.payload);
      onConsumeArtifact();
    } else if (pendingArtifact.kind === 'custom-protocol') {
      useProtocolStore.getState().upsertCustomProtocol(structuredClone(pendingArtifact.payload));
      useSessionStore.getState().showToast(
        bi(`Imported protocol "${pendingArtifact.payload.name}" from Artifact Bus`, `已导入共享协议「${pendingArtifact.payload.name}」`),
        'success'
      );
      onConsumeArtifact();
    }
  }, [pendingArtifact, edit, bi, onConsumeArtifact]);

  // Open a specific saved topology requested from the Main Hub
  useEffect(() => {
    if (!pendingSaveSlotId || persist.savedScenarios.length === 0) return;
    const found = persist.savedScenarios.find((s) => s.id === pendingSaveSlotId);
    if (found) {
      persist.handleLoadSavedSlot(found);
      onConsumeSaveSlotId?.();
    }
  }, [pendingSaveSlotId, persist, onConsumeSaveSlotId]);

  const handlePublishTopologyArtifact = useCallback(() => {
    const presetName = `${topo.activePresetId} (${topo.nodes.length} hosts)`;
    artifactExchange.publish('topology-map', presetName, 'net-sim', {
      id: `shared-${Date.now().toString(36)}`,
      name: presetName,
      subtitle: 'Published from Network Architecture Simulator',
      description: 'Exported topology map via Cross-Workspace Artifact Exchange Bus.',
      subnets: topo.subnets,
      nodes: topo.nodes,
      links: topo.manualLinks,
      walls: topo.walls,
    });
    useSessionStore.getState().showToast(
      bi('Published topology map to Artifact Bus (openable in PVP Arena / Hub)', '已将拓扑图发布至跨工作台共享资产（可在竞技场/大厅一键载入）'),
      'success'
    );
  }, [topo.activePresetId, topo.manualLinks, topo.nodes, topo.subnets, topo.walls, bi]);

  return (
    <div className="app-shell" data-testid="workspace-net-sim">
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
        onBackToHub={onBackToHub}
        onPublishTopologyArtifact={handlePublishTopologyArtifact}
      />

      <ArenaMatchHud
        onSendIntent={arena.sendIntent}
        onOpenRoomModal={handleOpenRoomModal}
        onExportAuditReport={exportsOps.handleExportAuditReport}
        onExportPcap={exportsOps.handleExportPcapQuick}
        onOpenDvr={handleOpenDvr}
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
                onQuickAddDevice={routed.onQuickAddDevice}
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
                onInstantiatePrefab={handleInstantiatePalettePrefab}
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
              onPlaceNodeAt={routed.onPlaceNodeAt}
              onConnectNodes={routed.onConnectNodes}
              onAddWall={routed.onAddWall}
              onToggleSubnetCollapse={edit.handleToggleSubnetCollapse}
              onDeleteSelected={edit.handleDeleteSelected}
              onCreatePrefab={actions.handleQuickPrefab}
              onNodeQuickAction={handleNodeQuickAction}
              onDropDeviceAt={routed.onDropDeviceAt}
              onDropPrefabAt={actions.handleDropPrefabAt}
              onDuplicateNode={edit.handleDuplicateNode}
              onToggleQuarantineNode={edit.handleToggleQuarantineNode}
              onToggleLinkJammed={edit.handleToggleLinkJammed}
              onDeleteLinkById={edit.handleDeleteLinkById}
              onDeleteNodeById={routed.onDeleteNodeById}
              onChangeTool={ui.setTool}
            />
          </PanelErrorBoundary>

          {ui.dvrBarOpen && (
            <ReplayTimelineBar
              running={running}
              onToggleRunning={actions.handleToggleRunning}
              onStepOnce={worker.stepOnce}
              onResetDvr={worker.resetDvr}
              onClose={handleCloseDvr}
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
              allowedTabs={NET_SIM_DOCK_TABS}
              selectedNode={selectedNode}
              selectedLink={selectedLink}
              effectiveLinks={effectiveLinks}
              stp={stp}
              sendPacketCore={routed.sendPacketCore}
              onRunHandshakeSequence={handleRunHandshakeSequence}
              onRunDhcpDora={handleRunDhcpDora}
              onRunDnsQuery={handleRunDnsQuery}
              onUpsertFlow={worker.upsertFlow}
              onLoadPreset={edit.loadPreset}
              onDeleteNodeById={routed.onDeleteNodeById}
              onDeleteLinkById={edit.handleDeleteLinkById}
              onStartMitm={routed.onStartMitm}
              onPortScan={routed.onPortScan}
              onSynFlood={routed.onSynFlood}
              onRfJam={routed.onRfJam}
              onReplayLatest={handleReplayLatest}
              onBlueHardenAll={routed.onBlueHardenAll}
              onBlueEnableDaiAll={routed.onBlueEnableDaiAll}
              onBlueToggleIpsAll={routed.onBlueToggleIpsAll}
              onBlueQuarantineRed={warfare.handleBlueQuarantineRed}
              onAddAclDeny={routed.onAddAclDeny}
              onTriggerOspfConverge={routed.onTriggerOspfConverge}
              onTriggerBgpConverge={routed.onTriggerBgpConverge}
              onToggleBgpHijack={routed.onToggleBgpHijack}
              onEnableRpkiAll={routed.onEnableRpkiAll}
              onExportAuditReport={exportsOps.handleExportAuditReport}
              onExportDiagnostics={exportsOps.handleExportDiagnostics}
              onArenaUpdateNode={routed.onArenaUpdateNode}
              onArenaDeleteWall={routed.onArenaDeleteWall}
              onArenaStopAllMitm={routed.onStopAllMitm}
              onArenaTerminalCommand={routed.onArenaTerminalCommand}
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
        onEnableRpkiAll={routed.onEnableRpkiAll}
        onTriggerOspfConverge={routed.onTriggerOspfConverge}
        onTriggerBgpConverge={routed.onTriggerBgpConverge}
        onOpenStudio={actions.handleOpenStudio}
        onExportPcapQuick={exportsOps.handleExportPcapQuick}
        onExportDiagnostics={exportsOps.handleExportDiagnostics}
        onCreatePrefabFromSelection={edit.handleCreatePrefabFromSelection}
        onInstantiatePrefab={edit.handleInstantiatePrefab}
        onImportExtensionPack={edit.handleImportExtensionPack}
        onUpsertFlow={worker.upsertFlow}
        onRemoveFlow={worker.removeFlow}
        arenaOps={arena}
      />
    </div>
  );
};

export default NetSimWorkspace;
