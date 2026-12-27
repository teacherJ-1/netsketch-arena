import { create } from 'zustand';
import type { WorkspaceArtifact, WorkspaceId } from '../platform';
import { VALID_WORKSPACE_IDS } from '../workspaces/catalog';

function detectInitialWorkspace(): WorkspaceId {
  if (typeof window === 'undefined') return 'hub';
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('arena') === '1') return 'pvp-arena';
    const ws = params.get('workspace') as WorkspaceId | null;
    if (ws && VALID_WORKSPACE_IDS.has(ws)) return ws;
  } catch {
    // Ignore malformed search query
  }
  return 'hub';
}

function syncWorkspaceUrl(workspace: WorkspaceId): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (workspace === 'hub') {
      url.searchParams.delete('workspace');
    } else {
      url.searchParams.set('workspace', workspace);
    }
    window.history.replaceState(null, '', url.toString());
  } catch {
    // Ignore history API restrictions in opaque origins
  }
}

interface GlobalPrefsState {
  activeWorkspace: WorkspaceId;
  pendingArtifact: WorkspaceArtifact | null;
  pendingSaveSlotId: string | null;
  diagnosticsOpen: boolean;

  setActiveWorkspace: (ws: WorkspaceId) => void;
  openWorkspaceWithArtifact: (ws: WorkspaceId, artifact: WorkspaceArtifact) => void;
  consumePendingArtifact: () => void;
  openNetSimWithSaveSlot: (saveSlotId: string) => void;
  consumePendingSaveSlotId: () => void;
  setDiagnosticsOpen: (open: boolean) => void;
}

export const useGlobalPrefsStore = create<GlobalPrefsState>((set) => ({
  activeWorkspace: detectInitialWorkspace(),
  pendingArtifact: null,
  pendingSaveSlotId: null,
  diagnosticsOpen: false,

  setActiveWorkspace: (activeWorkspace) => {
    syncWorkspaceUrl(activeWorkspace);
    set({ activeWorkspace });
  },

  openWorkspaceWithArtifact: (activeWorkspace, artifact) => {
    syncWorkspaceUrl(activeWorkspace);
    set({ activeWorkspace, pendingArtifact: structuredClone(artifact) });
  },

  consumePendingArtifact: () => set({ pendingArtifact: null }),

  openNetSimWithSaveSlot: (pendingSaveSlotId) => {
    syncWorkspaceUrl('net-sim');
    set({ activeWorkspace: 'net-sim', pendingSaveSlotId });
  },

  consumePendingSaveSlotId: () => set({ pendingSaveSlotId: null }),

  setDiagnosticsOpen: (diagnosticsOpen) => set({ diagnosticsOpen }),
}));
