import React from 'react';
import { SCENARIO_PRESETS } from '../../engine/presets';
import { ArchitecturePrefab, SavedScenarioSlot, ScenarioPreset, TrafficFlowSpec } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useUiStore } from '../../store/uiStore';
import { CommandPaletteModal } from './CommandPaletteModal';
import { WelcomeModal } from './WelcomeModal';
import { SystemDiagnosticsModal } from './SystemDiagnosticsModal';
import { SaveManagerModal } from './SaveManagerModal';
import { ScenarioStudioModal } from '../studio/ScenarioStudioModal';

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
}) => {
  const topo = useTopologyStore();
  const ui = useUiStore();
  const session = useSessionStore();

  return (
    <>
      {session.toast && (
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
              session.toast.tone === 'error'
                ? '#FDEAEA'
                : session.toast.tone === 'success'
                  ? '#E4F6F2'
                  : 'var(--paper-card)',
            color:
              session.toast.tone === 'error'
                ? '#9E1C1C'
                : session.toast.tone === 'success'
                  ? '#0D6354'
                  : 'var(--ink)',
          }}
        >
          {session.toast.message}
        </div>
      )}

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
        onClearPackets={session.clearPackets}
        onLoadBlankPreset={() => {
          const blank = SCENARIO_PRESETS.find((p) => p.id === 'blank-sketch');
          if (blank) onLoadPreset(blank);
        }}
      />

      <WelcomeModal
        open={ui.welcomeOpen}
        onClose={() => ui.setWelcomeOpen(false)}
        onPickPreset={onLoadPreset}
      />
      <SystemDiagnosticsModal
        open={ui.diagnosticsOpen}
        onClose={() => ui.setDiagnosticsOpen(false)}
        onExportDiagnostics={onExportDiagnostics}
      />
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
      <ScenarioStudioModal
        open={ui.studioOpen}
        onClose={() => ui.setStudioOpen(false)}
        onCreatePrefabFromSelection={onCreatePrefabFromSelection}
        onInstantiatePrefab={onInstantiatePrefab}
        onImportExtensionPack={onImportExtensionPack}
        onUpsertFlow={onUpsertFlow}
        onRemoveFlow={onRemoveFlow}
      />
    </>
  );
};
