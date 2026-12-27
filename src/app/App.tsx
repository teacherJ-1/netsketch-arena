import React, { Suspense, useCallback, useEffect } from 'react';
import type { WorkspaceArtifact, WorkspaceId } from '../platform';
import { useUiStore } from '../store/uiStore';
import { useGlobalPrefsStore } from './globalPrefsStore';
import { WORKSPACE_COMPONENTS } from '../workspaces/registry';
import { HubWorkspace } from '../workspaces/hub/HubWorkspace';
import { PanelErrorBoundary } from '../components/layout/PanelErrorBoundary';
import { SystemDiagnosticsModal } from '../components/modals/SystemDiagnosticsModal';
import { useAuditReportExport } from '../hooks/useAuditReportExport';
import { useBi } from '../i18n';

/**
 * Thin Root Application Shell & Workspace Router.
 * Hosts the Launcher Hub and lazy-loads each of the 5 physically isolated workspaces on demand.
 */
export const App: React.FC = () => {
  const bi = useBi();
  const theme = useUiStore((s) => s.theme);
  const activeWorkspace = useGlobalPrefsStore((s) => s.activeWorkspace);
  const pendingArtifact = useGlobalPrefsStore((s) => s.pendingArtifact);
  const pendingSaveSlotId = useGlobalPrefsStore((s) => s.pendingSaveSlotId);
  const diagnosticsOpen = useGlobalPrefsStore((s) => s.diagnosticsOpen);

  const setActiveWorkspace = useGlobalPrefsStore((s) => s.setActiveWorkspace);
  const openWorkspaceWithArtifact = useGlobalPrefsStore((s) => s.openWorkspaceWithArtifact);
  const consumePendingArtifact = useGlobalPrefsStore((s) => s.consumePendingArtifact);
  const openNetSimWithSaveSlot = useGlobalPrefsStore((s) => s.openNetSimWithSaveSlot);
  const consumePendingSaveSlotId = useGlobalPrefsStore((s) => s.consumePendingSaveSlotId);
  const setDiagnosticsOpen = useGlobalPrefsStore((s) => s.setDiagnosticsOpen);
  const exportsOps = useAuditReportExport();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const handleBackToHub = useCallback(() => setActiveWorkspace('hub'), [setActiveWorkspace]);
  const handleOpenDiagnostics = useCallback(() => setDiagnosticsOpen(true), [setDiagnosticsOpen]);
  const handleSwitchWorkspace = useCallback(
    (id: WorkspaceId, artifact?: WorkspaceArtifact) => {
      if (artifact) openWorkspaceWithArtifact(id, artifact);
      else setActiveWorkspace(id);
    },
    [openWorkspaceWithArtifact, setActiveWorkspace]
  );

  const ActiveWorkspaceComponent = activeWorkspace === 'hub' ? null : WORKSPACE_COMPONENTS[activeWorkspace];

  return (
    <>
      {activeWorkspace === 'hub' || !ActiveWorkspaceComponent ? (
        <HubWorkspace
          onSelectWorkspace={handleSwitchWorkspace}
          onOpenSavedTopology={openNetSimWithSaveSlot}
          onOpenDiagnostics={handleOpenDiagnostics}
        />
      ) : (
        <PanelErrorBoundary
          panelName={bi(`Workspace (${activeWorkspace})`, `工作台 (${activeWorkspace})`)}
          onReset={handleBackToHub}
          onExportDiagnostics={exportsOps.handleExportDiagnostics}
        >
          <Suspense
            fallback={
              <div
                style={{
                  height: '100vh',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'var(--paper-bg)',
                  color: 'var(--ink)',
                  fontWeight: 800,
                }}
              >
                {bi('Loading modular workspace…', '正在按需加载独立工作台…')}
              </div>
            }
          >
            <ActiveWorkspaceComponent
              onBackToHub={handleBackToHub}
              onSwitchWorkspace={handleSwitchWorkspace}
              onOpenDiagnostics={handleOpenDiagnostics}
              pendingArtifact={pendingArtifact}
              onConsumeArtifact={consumePendingArtifact}
              pendingSaveSlotId={pendingSaveSlotId}
              onConsumeSaveSlotId={consumePendingSaveSlotId}
            />
          </Suspense>
        </PanelErrorBoundary>
      )}

      <SystemDiagnosticsModal
        open={diagnosticsOpen}
        onClose={() => setDiagnosticsOpen(false)}
        onExportDiagnostics={exportsOps.handleExportDiagnostics}
      />
    </>
  );
};

export default App;
