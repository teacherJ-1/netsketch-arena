import React, { useEffect, useMemo } from 'react';
import { Award, Pause, Play, Radio, Swords, Users } from 'lucide-react';
import { SCENARIO_PRESETS } from '../../engine/presets';
import { LAYOUT_BOUNDS } from '../../config/constants';
import { artifactExchange } from '../../platform';
import { useArenaStore } from '../../store/arenaStore';
import { useUiStore } from '../../store/uiStore';
import { useAppOrchestrator } from '../../hooks/useAppOrchestrator';
import { ArenaMatchHud } from '../../components/arena/ArenaMatchHud';
import { NetworkCanvas } from '../../components/canvas/NetworkCanvas';
import { PacketDrawer } from '../../components/panels/PacketDrawer';
import { PanelErrorBoundary } from '../../components/layout/PanelErrorBoundary';
import { RightDockPanel } from '../../components/layout/RightDockPanel';
import { AppModals } from '../../components/modals/AppModals';
import { WorkspaceHeader } from '../../shared-ui';
import { useBi, useLocale } from '../../i18n';
import { getLocalizedPresetName } from '../../i18n/detectLocale';
import type { WorkspaceProps } from '../catalog';

const ARENA_PRESET_IDS = new Set([
  'enterprise-zero-trust',
  'blank-red-blue-arena',
  'enterprise-soc-dmz',
  'global-isp-bgp',
  'campus-wifi-roaming',
]);

const PVP_DOCK_TABS = ['warfare', 'compose', 'host'] as const;

export const PvpArenaWorkspace: React.FC<WorkspaceProps> = ({
  onBackToHub,
  onOpenDiagnostics,
  pendingArtifact,
  onConsumeArtifact,
}) => {
  const bi = useBi();
  const locale = useLocale();
  const arenaMode = useArenaStore((s) => s.sessionMode);
  const {
    topo,
    ui,
    session,
    running,
    speed,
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
    handleReplayLatest,
    draggingPane,
    startResizeRight,
    selectedNode,
    selectedLink,
  } = useAppOrchestrator({ disablePersistence: true });

  const sharedMapPresets = useMemo(
    () =>
      artifactExchange
        .list('topology-map')
        .map((a) => (a.kind === 'topology-map' ? a.payload : null))
        .filter((p): p is NonNullable<typeof p> => p !== null),
    []
  );

  const arenaPresets = useMemo(() => {
    const builtins = SCENARIO_PRESETS.filter((p) => ARENA_PRESET_IDS.has(p.id));
    return [...sharedMapPresets, ...(builtins.length > 0 ? builtins : SCENARIO_PRESETS.slice(0, 4))];
  }, [sharedMapPresets]);

  useEffect(() => {
    useUiStore.getState().setDockTab('warfare');
    return () => {
      useUiStore.getState().setAutoBattle(false);
    };
  }, []);

  useEffect(() => {
    if (pendingArtifact?.kind === 'topology-map') {
      edit.loadPreset(pendingArtifact.payload);
      onConsumeArtifact();
    }
  }, [pendingArtifact, edit, onConsumeArtifact]);

  return (
    <div className="app-shell" data-testid="workspace-pvp-arena">
      <WorkspaceHeader
        title={bi('Red vs Blue LAN Cyber Arena', '局域网实时红蓝对抗竞技场')}
        subtitle={bi('Dual-World Fog of War · Pentest Kill-Chain · Sealed CTF', '双世界战争迷雾 · 渗透攻防 · 零知识挑战包')}
        badge={arenaMode !== 'off' ? bi('LAN LIVE', '实时联机中') : 'PVP ARENA'}
        badgeTone="red"
        icon={<Swords size={18} color="var(--red)" />}
        onBackToHub={onBackToHub}
        onOpenDiagnostics={onOpenDiagnostics}
        center={
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <select
              className="sketch-select"
              style={{ width: 175, fontWeight: 700 }}
              data-testid="pvp-map-select"
              value={topo.activePresetId}
              onChange={(e) => {
                const chosen = arenaPresets.find((p) => p.id === e.target.value);
                if (chosen) edit.loadPreset(chosen);
              }}
            >
              {arenaPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {getLocalizedPresetName(p.id, p.name, locale)}
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`sketch-btn sm ${arenaMode !== 'off' ? 'danger' : 'primary'}`}
              data-testid="pvp-open-room-btn"
              onClick={handleOpenRoomModal}
            >
              <Users size={13} />{' '}
              {arenaMode !== 'off' ? bi('LAN Room Lobby', '房间控制台') : bi('Host / Join LAN & Sealed CTF', '创建/加入联机 · 加密挑战')}
            </button>

            <button
              type="button"
              className={`sketch-btn sm ${ui.autoBattle ? 'danger' : ''}`}
              onClick={actions.handleToggleAutoBattle}
            >
              <Radio size={12} /> {ui.autoBattle ? bi('Stop Auto Battle', '停止自动对抗') : bi('Auto Battle', '自动攻防')}
            </button>

            <button
              type="button"
              className="sketch-btn sm teal"
              data-testid="pvp-postmortem-btn"
              onClick={() => useUiStore.getState().setPostMortemOpen(true)}
            >
              <Award size={12} /> {bi('ATT&CK Report', '赛后复盘')}
            </button>
          </div>
        }
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div className="scoreboard-compact" style={{ whiteSpace: 'nowrap' }}>
              <span style={{ color: 'var(--red)' }}>🦊 {session.scores.redScore}</span>
              <span style={{ color: 'var(--ink-muted)' }}>:</span>
              <span style={{ color: 'var(--blue)' }}>{session.scores.blueScore} 🦉</span>
            </div>
            <button type="button" className={`sketch-btn sm ${running ? 'teal' : 'amber'}`} onClick={actions.handleToggleRunning}>
              {running ? <Pause size={12} /> : <Play size={12} />}
            </button>
          </div>
        }
      />

      <ArenaMatchHud
        onSendIntent={arena.sendIntent}
        onOpenRoomModal={handleOpenRoomModal}
        onExportAuditReport={exportsOps.handleExportAuditReport}
        onExportPcap={exportsOps.handleExportPcapQuick}
        onOpenDvr={handleOpenDvr}
      />

      <div className="workspace-body">
        <main className="center-stage">
          <PanelErrorBoundary
            panelName={bi('Arena Tactical Canvas', '竞技场战术画布')}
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
              onNodeQuickAction={handleNodeQuickAction}
              onDropDeviceAt={routed.onDropDeviceAt}
              onDuplicateNode={edit.handleDuplicateNode}
              onToggleQuarantineNode={edit.handleToggleQuarantineNode}
              onToggleLinkJammed={edit.handleToggleLinkJammed}
              onDeleteLinkById={edit.handleDeleteLinkById}
              onDeleteNodeById={routed.onDeleteNodeById}
              onChangeTool={ui.setTool}
            />
          </PanelErrorBoundary>

          <PanelErrorBoundary
            panelName={bi('Arena Packet Capture', '实时抓包与事件')}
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

        <div
          className={`pane-splitter-v ${draggingPane === 'right' ? 'dragging' : ''}`}
          onMouseDown={startResizeRight}
          onDoubleClick={() => ui.setRightDockWidth(LAYOUT_BOUNDS.right.defaultWidth)}
        />
        <RightDockPanel
          allowedTabs={PVP_DOCK_TABS}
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

export default PvpArenaWorkspace;
