import { useEffect, useRef } from 'react';
import { useTopologyStore } from '../store/topologyStore';
import { useUiStore } from '../store/uiStore';

interface UseKeyboardShortcutsOptions {
  onSaveShortcut: () => void;
  onDuplicateSelected: (nodeId: string) => void;
  onDeleteSelected: () => void;
}

export function useKeyboardShortcuts(opts: UseKeyboardShortcutsOptions) {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const topo = useTopologyStore.getState();
      const ui = useUiStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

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
        e.preventDefault();
        optsRef.current.onSaveShortcut();
        return;
      }
      if (inInput) return;

      if (mod && key === 'd') {
        if (ui.selectedNodeId) {
          e.preventDefault();
          optsRef.current.onDuplicateSelected(ui.selectedNodeId);
        }
      } else if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) topo.redo();
        else topo.undo();
      } else if (mod && key === 'y') {
        e.preventDefault();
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
      } else if (e.key === 'Escape') {
        if (ui.commandPaletteOpen) ui.setCommandPaletteOpen(false);
        else ui.setTool('select');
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
