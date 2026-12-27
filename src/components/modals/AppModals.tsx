import React, { Suspense, lazy } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { SCENARIO_PRESETS } from '../../engine/presets';
import { ArchitecturePrefab, SavedScenarioSlot, ScenarioPreset, TrafficFlowSpec } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useUiStore } from '../../store/uiStore';
import { useArenaStore } from '../../store/arenaStore';
import { ArenaClientIntent, ArenaMatchMode, ArenaRole, ArenaVictoryConfig } from '../../engine/arena';

const CommandPaletteModal = lazy(() =>
  import('./CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);
const WelcomeModal = lazy(() => import('./WelcomeModal').then((m) => ({ default: m.WelcomeModal })));
const SystemDiagnosticsModal = lazy(() =>
  import('./SystemDiagnosticsModal').then((m) => ({ default: m.SystemDiagnosticsModal }))
);
const SaveManagerModal = lazy(() =>
  import('./SaveManagerModal').then((m) => ({ default: m.SaveManagerModal }))
);
const ScenarioStudioModal = lazy(() =>
  import('../studio/ScenarioStudioModal').then((m) => ({ default: m.ScenarioStudioModal }))
);
const LanArenaModal = lazy(() =>
  import('../arena/LanArenaModal').then((m) => ({ default: m.LanArenaModal }))
);
const PostMortemModal = lazy(() =>
  import('./PostMortemModal').then((m) => ({ default: m.PostMortemModal }))
);
const TcpCongestionModal = lazy(() =>
  import('./TcpCongestionModal').then((m) => ({ default: m.TcpCongestionModal }))
);
const OnboardingTour = lazy(() =>
  import('./OnboardingTour').then((m) => ({ default: m.OnboardingTour }))
);

interface AppModalsProps {
  savedScenarios: SavedScenarioSlot[];
  activeSaveId: string | null;
  onSaveAsNew: (name: string, description: string) => Promise<void>;
  onOverwriteSave: (slot: SavedScenarioSlot) => Promise<void>;
  onLoadSave: (slot: SavedScenarioSlot) => void;
  onDeleteSave: (id: string) => Promise<void>;
  onLoadPreset: (preset: ScenarioPreset) => void;
  onToggleCanvasViewMode: () => void;
  onEnableRpkiAll: () => void;
  onTriggerOspfConverge: () => Promise<void>;
  onTriggerBgpConverge: () => void;
  onOpenStudio: () => void;
  onExportPcapQuick: () => Promise<void>;
  onExportDiagnostics: () => Promise<void>;
  onCreatePrefabFromSelection: (name?: string) => ArchitecturePrefab | null;
  onInstantiatePrefab: (prefab: ArchitecturePrefab, x?: number, y?: number) => void;
  onImportExtensionPack: (rawJson: string) => { ok: boolean; message: string };
  onUpsertFlow: (flow: TrafficFlowSpec) => void;
  onRemoveFlow: (flowId: string) => void;
  arenaOps: {
    createRoom: (params: {
      roomName: string;
      presetId: string;
      mode: ArenaMatchMode;
      hostName: string;
      hostRole: ArenaRole;
      config: Partial<ArenaVictoryConfig>;
    }) => Promise<void>;
    joinRemoteRoom: (params: { name: string; preferredRole: ArenaRole }) => Promise<boolean>;
    sendIntent: (intent: ArenaClientIntent) => Promise<{ ok: boolean; error?: string }>;
    stopOrLeaveArena: () => Promise<void>;
  };
}

export const AppModals: React.FC<AppModalsProps> = ({
  savedScenarios,
  activeSaveId,
  onSaveAsNew,
  onOverwriteSave,
  onLoadSave,
  onDeleteSave,
  onLoadPreset,
  onToggleCanvasViewMode,
  onEnableRpkiAll,
  onTriggerOspfConverge,
  onTriggerBgpConverge,
  onOpenStudio,
  onExportPcapQuick,
  onExportDiagnostics,
  onCreatePrefabFromSelection,
  onInstantiatePrefab,
  onImportExtensionPack,
  onUpsertFlow,
  onRemoveFlow,
  arenaOps,
}) => {
  const topo = useTopologyStore(
    useShallow((s) => ({
      nodes: s.nodes,
      subnets: s.subnets,
      manualLinks: s.manualLinks,
      walls: s.walls,
    }))
  );
  const ui = useUiStore(
    useShallow((s) => ({
      canvasViewMode: s.canvasViewMode,
      commandPaletteOpen: s.commandPaletteOpen,
      diagnosticsOpen: s.diagnosticsOpen,
      saveModalOpen: s.saveModalOpen,
      studioOpen: s.studioOpen,
      uiMode: s.uiMode,
      welcomeOpen: s.welcomeOpen,
      postMortemOpen: s.postMortemOpen,
      congestionLabOpen: s.congestionLabOpen,
      onboardingOpen: s.onboardingOpen,
      requestFitView: s.requestFitView,
      requestFocusNode: s.requestFocusNode,
      resetLayoutSizes: s.resetLayoutSizes,
      setCanvasViewMode: s.setCanvasViewMode,
      setCommandPaletteOpen: s.setCommandPaletteOpen,
      setDiagnosticsOpen: s.setDiagnosticsOpen,
      setDrillDownSubnetId: s.setDrillDownSubnetId,
      setSaveModalOpen: s.setSaveModalOpen,
      setStudioOpen: s.setStudioOpen,
      setWelcomeOpen: s.setWelcomeOpen,
      setPostMortemOpen: s.setPostMortemOpen,
      setCongestionLabOpen: s.setCongestionLabOpen,
      setOnboardingOpen: s.setOnboardingOpen,
      dismissOnboarding: s.dismissOnboarding,
      toggleUiMode: s.toggleUiMode,
    }))
  );
  const toast = useSessionStore((s) => s.toast);
  const clearPackets = useSessionStore((s) => s.clearPackets);
  const arenaModalOpen = useArenaStore((s) => s.modalOpen);
  const setArenaModalOpen = useArenaStore((s) => s.setModalOpen);

  return (
    <>
      {toast && (
        <div
          role="status"
          data-testid="app-toast"
          style={{
            position: 'fixed',
            bottom: 48,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 220,
            padding: '7px 14px',
            borderRadius: 999,
            border: '2px solid var(--border-ink)',
            boxShadow: 'var(--shadow-sm)',
            fontSize: 12,
            fontWeight: 800,
            background:
              toast.tone === 'error'
                ? 'var(--red-soft)'
                : toast.tone === 'success'
                  ? 'var(--teal-soft)'
                  : 'var(--paper-card)',
            color:
              toast.tone === 'error'
                ? 'var(--red)'
                : toast.tone === 'success'
                  ? 'var(--teal)'
                  : 'var(--ink)',
          }}
        >
          {toast.message}
        </div>
      )}

      <Suspense fallback={null}>
        {ui.commandPaletteOpen && (
          <CommandPaletteModal
            open={ui.commandPaletteOpen}
            onClose={() => ui.setCommandPaletteOpen(false)}
            nodes={topo.nodes}
            subnets={topo.subnets}
            uiMode={ui.uiMode}
            canvasViewMode={ui.canvasViewMode}
            onFocusNode={(nodeId) => ui.requestFocusNode(nodeId)}
            onDrillDownSubnet={(subnetId) => {
              ui.setCanvasViewMode('flat');
              ui.setDrillDownSubnetId(subnetId);
            }}
            onToggleUiMode={ui.toggleUiMode}
            onToggleMacroView={onToggleCanvasViewMode}
            onFitView={ui.requestFitView}
            onEnableRpkiAll={onEnableRpkiAll}
            onTriggerOspf={onTriggerOspfConverge}
            onTriggerBgp={onTriggerBgpConverge}
            onOpenStudio={onOpenStudio}
            onExportPcap={() => void onExportPcapQuick()}
            onExportDiagnostics={() => void onExportDiagnostics()}
            onResetLayout={ui.resetLayoutSizes}
            onClearPackets={clearPackets}
            onLoadBlankPreset={() => {
              const blank = SCENARIO_PRESETS.find((p) => p.id === 'blank-sketch');
              if (blank) onLoadPreset(blank);
            }}
          />
        )}

        {ui.welcomeOpen && (
          <WelcomeModal
            open={ui.welcomeOpen}
            onClose={() => ui.setWelcomeOpen(false)}
            onPickPreset={onLoadPreset}
          />
        )}
        {ui.diagnosticsOpen && (
          <SystemDiagnosticsModal
            open={ui.diagnosticsOpen}
            onClose={() => ui.setDiagnosticsOpen(false)}
            onExportDiagnostics={onExportDiagnostics}
          />
        )}
        {ui.saveModalOpen && (
          <SaveManagerModal
            open={ui.saveModalOpen}
            onClose={() => ui.setSaveModalOpen(false)}
            saves={savedScenarios}
            activeSaveId={activeSaveId}
            currentNodeCount={topo.nodes.length}
            currentSubnetCount={topo.subnets.length}
            currentLinkCount={topo.manualLinks.length}
            currentWallCount={topo.walls.length}
            onSaveAsNew={onSaveAsNew}
            onOverwriteSave={onOverwriteSave}
            onLoadSave={onLoadSave}
            onDeleteSave={onDeleteSave}
          />
        )}
        {ui.studioOpen && (
          <ScenarioStudioModal
            open={ui.studioOpen}
            onClose={() => ui.setStudioOpen(false)}
            onCreatePrefabFromSelection={onCreatePrefabFromSelection}
            onInstantiatePrefab={onInstantiatePrefab}
            onImportExtensionPack={onImportExtensionPack}
            onUpsertFlow={onUpsertFlow}
            onRemoveFlow={onRemoveFlow}
          />
        )}
        {arenaModalOpen && (
          <LanArenaModal
            open={arenaModalOpen}
            onClose={() => setArenaModalOpen(false)}
            onCreateRoom={arenaOps.createRoom}
            onJoinRoom={arenaOps.joinRemoteRoom}
            onSendIntent={arenaOps.sendIntent}
            onStopOrLeave={arenaOps.stopOrLeaveArena}
          />
        )}
        {ui.postMortemOpen && (
          <PostMortemModal open={ui.postMortemOpen} onClose={() => ui.setPostMortemOpen(false)} />
        )}
        {ui.congestionLabOpen && (
          <TcpCongestionModal open={ui.congestionLabOpen} onClose={() => ui.setCongestionLabOpen(false)} />
        )}
        {ui.onboardingOpen && (
          <OnboardingTour
            open={ui.onboardingOpen}
            onClose={() => ui.setOnboardingOpen(false)}
            onDismissForever={ui.dismissOnboarding}
            onOpenPostMortem={() => ui.setPostMortemOpen(true)}
          />
        )}
      </Suspense>
    </>
  );
};
