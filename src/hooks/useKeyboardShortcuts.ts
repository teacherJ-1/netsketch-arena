import { useEffect, useRef } from 'react';
import { useTopologyStore } from '../store/topologyStore';
import { useUiStore } from '../store/uiStore';
import { useArenaStore } from '../store/arenaStore';
import { cloneSubgraph } from '../engine/layoutEngine';

interface UseKeyboardShortcutsOptions {
  onSaveShortcut: () => void;
  onDuplicateSelected: (nodeId: string) => void;
  onDeleteSelected: () => void;
}

function hasOpenModal(ui: ReturnType<typeof useUiStore.getState>): boolean {
  if (
    ui.commandPaletteOpen ||
    ui.welcomeOpen ||
    ui.saveModalOpen ||
    ui.diagnosticsOpen ||
    ui.studioOpen ||
    ui.postMortemOpen ||
    ui.congestionLabOpen ||
    ui.onboardingOpen ||
    useArenaStore.getState().modalOpen
  ) {
    return true;
  }
  return typeof document !== 'undefined' && Boolean(document.querySelector('.modal-backdrop, [role="dialog"]'));
}

function closeTopModal(ui: ReturnType<typeof useUiStore.getState>): boolean {
  if (ui.commandPaletteOpen) { ui.setCommandPaletteOpen(false); return true; }
  if (ui.postMortemOpen) { ui.setPostMortemOpen(false); return true; }
  if (ui.congestionLabOpen) { ui.setCongestionLabOpen(false); return true; }
  if (ui.onboardingOpen) { ui.setOnboardingOpen(false); return true; }
  if (ui.saveModalOpen) { ui.setSaveModalOpen(false); return true; }
  if (ui.diagnosticsOpen) { ui.setDiagnosticsOpen(false); return true; }
  if (ui.studioOpen) { ui.setStudioOpen(false); return true; }
  if (ui.welcomeOpen) { ui.setWelcomeOpen(false); return true; }
  if (useArenaStore.getState().modalOpen) {
    useArenaStore.getState().setModalOpen(false);
    return true;
  }
  if (typeof document !== 'undefined') {
    const backdrop = document.querySelector<HTMLElement>('.modal-backdrop');
    if (backdrop) {
      backdrop.click();
      return true;
    }
  }
  return false;
}

export function useKeyboardShortcuts(opts: UseKeyboardShortcutsOptions) {
  const optsRef = useRef(opts);
  const clipboardNodeIdsRef = useRef<string[]>([]);
  const lastNudgeHistoryAtRef = useRef(0);

  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const inInput =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);
      const topo = useTopologyStore.getState();
      const ui = useUiStore.getState();
      const isArenaClient = useArenaStore.getState().sessionMode === 'client';
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (closeTopModal(ui)) {
          e.preventDefault();
          return;
        }
        if (!inInput) ui.setTool('select');
        return;
      }

      if (mod && key === 'k') {
        e.preventDefault();
        ui.setCommandPaletteOpen(!ui.commandPaletteOpen);
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        ui.requestFitView();
        return;
      }
      if (mod && key === 's') {
        if (hasOpenModal(ui)) return;
        e.preventDefault();
        optsRef.current.onSaveShortcut();
        return;
      }
      if (inInput || hasOpenModal(ui)) return;

      const selectedSet = ui.selectedNodeIds.length > 0
        ? ui.selectedNodeIds
        : ui.selectedNodeId
          ? [ui.selectedNodeId]
          : [];

      if (mod && key === 'c' && selectedSet.length > 0) {
        // Respect native browser text selection (e.g. copying Flags, terminal logs, or Wireshark hex dumps)
        if (typeof window !== 'undefined' && window.getSelection?.()?.toString().trim()) {
          return;
        }
        e.preventDefault();
        clipboardNodeIdsRef.current = [...selectedSet];
        return;
      }
      if (mod && key === 'v' && clipboardNodeIdsRef.current.length > 0 && !isArenaClient) {
        e.preventDefault();
        const { clonedNodes, clonedLinks } = cloneSubgraph(topo.nodes, topo.manualLinks, clipboardNodeIdsRef.current);
        if (clonedNodes.length > 0) {
          topo.pushHistory();
          topo.setNodes((prev) => [...prev, ...clonedNodes]);
          if (clonedLinks.length > 0) {
            topo.setManualLinks((prev) => [...prev, ...clonedLinks]);
          }
          const newIds = clonedNodes.map((n) => n.id);
          ui.setSelectedNodeId(newIds[0] ?? null);
          ui.setSelectedNodeIds(newIds);
          clipboardNodeIdsRef.current = newIds;
          topo.markDirty();
        }
        return;
      }

      if (
        !mod &&
        !e.altKey &&
        selectedSet.length > 0 &&
        !isArenaClient &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const now = Date.now();
        if (now - lastNudgeHistoryAtRef.current > 600) {
          topo.pushHistory();
          lastNudgeHistoryAtRef.current = now;
        }
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const idLookup = new Set(selectedSet);
        topo.setNodes((prev) =>
          prev.map((n) => (idLookup.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n))
        );
        topo.markDirty();
        return;
      }

      if (mod && key === 'd') {
        if (ui.selectedNodeId) {
          e.preventDefault();
          optsRef.current.onDuplicateSelected(ui.selectedNodeId);
        }
      } else if (mod && key === 'z') {
        e.preventDefault();
        if (isArenaClient) return;
        if (e.shiftKey) topo.redo();
        else topo.undo();
      } else if (mod && key === 'y') {
        e.preventDefault();
        if (isArenaClient) return;
        topo.redo();
      } else if (!mod && !e.altKey && key === 'v') {
        e.preventDefault();
        ui.setTool('select');
      } else if (!mod && !e.altKey && key === 'c') {
        e.preventDefault();
        ui.setTool('connect');
      } else if (!mod && !e.altKey && key === 'm') {
        e.preventDefault();
        ui.setTool('marquee');
      } else if (!mod && !e.altKey && key === 'w') {
        e.preventDefault();
        ui.setTool('wall');
      } else if (!mod && !e.altKey && key === 'f') {
        e.preventDefault();
        ui.toggleZen();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (ui.selectedNodeIds.length > 0 || ui.selectedNodeId || ui.selectedLinkId || ui.selectedWallId) {
          e.preventDefault();
          optsRef.current.onDeleteSelected();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
