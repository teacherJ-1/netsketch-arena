import { useTopologyStore } from '../../store/topologyStore';
import { useUiStore } from '../../store/uiStore';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DeviceType, HostNode } from '../../engine/types';
import { computeSnapGuides, SnapGuide } from '../../engine/layoutEngine';
import type { CanvasTool } from '../../store/uiTypes';
import { CanvasContextMenuState } from './CanvasContextMenu';
import { CanvasViewState } from './useCanvasViewport';

interface UseCanvasInteractionsOptions {
  nodes: HostNode[];
  nodeMap: Map<string, HostNode>;
  tool: CanvasTool;
  spaceHeld: boolean;
  view: CanvasViewState;
  setView: React.Dispatch<React.SetStateAction<CanvasViewState>>;
  clientToWorld: (cx: number, cy: number) => { x: number; y: number };
  selectedNodeIds: string[];
  onSelectNode: (id: string | null) => void;
  onSelectNodeIds: (ids: string[]) => void;
  onSelectLink: (id: string | null) => void;
  onSelectWall: (id: string | null) => void;
  onMoveNodes: (deltas: { id: string; x: number; y: number }[]) => void;
  onBeforeMoveNodes: () => void;
  onPlaceNodeAt: (x: number, y: number) => void;
  onConnectNodes: (sourceId: string, targetId: string) => void;
  onAddWall: (x1: number, y1: number, x2: number, y2: number) => void;
  onDropDeviceAt?: (type: DeviceType, x: number, y: number) => void;
  onDropPrefabAt?: (prefabId: string, x: number, y: number) => void;
}

export function useCanvasInteractions(opts: UseCanvasInteractionsOptions) {
  const {
    nodes,
    nodeMap,
    tool,
    spaceHeld,
    view,
    setView,
    clientToWorld,
    selectedNodeIds,
    onSelectNode,
    onSelectNodeIds,
    onSelectLink,
    onSelectWall,
    onMoveNodes,
    onBeforeMoveNodes,
    onPlaceNodeAt,
    onConnectNodes,
    onAddWall,
    onDropDeviceAt,
    onDropPrefabAt,
  } = opts;

  const [dragOverCanvas, setDragOverCanvas] = useState(false);
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  const dragMovedRef = useRef(false);
  const dragHistoryPushedRef = useRef(false);
  const [dragState, setDragState] = useState<{
    clientX: number;
    clientY: number;
    startWorldX: number;
    startWorldY: number;
    initialPositions: { id: string; x: number; y: number }[];
  } | null>(null);
  const [panning, setPanning] = useState(false);
  const [panStart, setPanStart] = useState({ mx: 0, my: 0, vx: 0, vy: 0 });
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [wallDraft, setWallDraft] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [marqueeDraft, setMarqueeDraft] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [mouseWorld, setMouseWorld] = useState({ x: 0, y: 0 });
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);

  useEffect(() => {
    if (tool !== 'connect') setConnectFromId(null);
  }, [tool]);

  useEffect(() => {
    const onGlobalMouseDown = (e: MouseEvent) => {
      if (e.button !== 2) setContextMenu(null);
    };
    window.addEventListener('mousedown', onGlobalMouseDown);
    return () => window.removeEventListener('mousedown', onGlobalMouseDown);
  }, []);

  const handleEscape = useCallback(() => {
    setContextMenu(null);
    setConnectFromId(null);
  }, []);

  const openClampedContextMenu = useCallback(
    (
      payload:
        | { kind: 'node'; nodeId: string }
        | { kind: 'link'; linkId: string }
        | { kind: 'canvas'; worldX: number; worldY: number },
      clientX: number,
      clientY: number
    ) => {
      const x = Math.min(window.innerWidth - 220, Math.max(8, clientX));
      const y = Math.min(window.innerHeight - 310, Math.max(8, clientY));
      setContextMenu({ ...payload, x, y });
    },
    []
  );

  const finalizePointerInteraction = useCallback(() => {
    const movedNodes = dragMovedRef.current;
    if (movedNodes) useTopologyStore.getState().markDirty();
    if (wallDraft) {
      if (Math.hypot(wallDraft.x2 - wallDraft.x1, wallDraft.y2 - wallDraft.y1) >= 25) {
        onAddWall(wallDraft.x1, wallDraft.y1, wallDraft.x2, wallDraft.y2);
      }
      setWallDraft(null);
    }
    if (marqueeDraft) {
      const minX = Math.min(marqueeDraft.x1, marqueeDraft.x2);
      const maxX = Math.max(marqueeDraft.x1, marqueeDraft.x2);
      const minY = Math.min(marqueeDraft.y1, marqueeDraft.y2);
      const maxY = Math.max(marqueeDraft.y1, marqueeDraft.y2);
      const inside = nodes
        .filter((n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY)
        .map((n) => n.id);
      onSelectNode(inside[0] ?? null);
      onSelectNodeIds(inside);
      setMarqueeDraft(null);
    }
    dragMovedRef.current = false;
    dragHistoryPushedRef.current = false;
    setDragState(null);
    setSnapGuides([]);
    setPanning(false);
  }, [marqueeDraft, nodes, onAddWall, onSelectNode, onSelectNodeIds, wallDraft]);

  const applyPointerMove = useCallback(
    (clientX: number, clientY: number) => {
      if (tool === 'connect' && connectFromId) {
        setMouseWorld(clientToWorld(clientX, clientY));
        return;
      }
      if (wallDraft) {
        const world = clientToWorld(clientX, clientY);
        setWallDraft((d) => (d ? { ...d, x2: Math.round(world.x), y2: Math.round(world.y) } : null));
        return;
      }
      if (marqueeDraft) {
        const world = clientToWorld(clientX, clientY);
        setMarqueeDraft((m) => (m ? { ...m, x2: world.x, y2: world.y } : null));
        return;
      }
      if (dragState) {
        const world = clientToWorld(clientX, clientY);
        let dx = Math.round(world.x - dragState.startWorldX);
        let dy = Math.round(world.y - dragState.startWorldY);
        if (!dragHistoryPushedRef.current) {
          if (
            Math.hypot(clientX - dragState.clientX, clientY - dragState.clientY) <= 2 ||
            (!dx && !dy) ||
            !dragState.initialPositions.length
          )
            return;
          onBeforeMoveNodes();
          dragHistoryPushedRef.current = true;
        }
        dragMovedRef.current = true;
        const gridSnap = useUiStore.getState().snapToGridEnabled;
        const lead = dragState.initialPositions[0];
        if (lead) {
          const movingIds = new Set(dragState.initialPositions.map((p) => p.id));
          const others = nodes.filter((n) => !movingIds.has(n.id));
          const snap = computeSnapGuides(lead.id, lead.x + dx, lead.y + dy, others, 8, gridSnap ? 20 : 0);
          dx = snap.x - lead.x;
          dy = snap.y - lead.y;
          setSnapGuides(snap.guides);
        }
        onMoveNodes(dragState.initialPositions.map((p) => ({ id: p.id, x: p.x + dx, y: p.y + dy })));
        return;
      }
      if (panning) {
        setView((v) => ({
          ...v,
          x: panStart.vx + (clientX - panStart.mx),
          y: panStart.vy + (clientY - panStart.my),
        }));
      }
    },
    [
      clientToWorld,
      connectFromId,
      dragState,
      marqueeDraft,
      nodes,
      onBeforeMoveNodes,
      onMoveNodes,
      panStart.mx,
      panStart.my,
      panStart.vx,
      panStart.vy,
      panning,
      setView,
      tool,
      wallDraft,
    ]
  );

  // Bind mousemove + mouseup to window during active pointer drags so dragging past SVG edges stays smooth.
  useEffect(() => {
    if (!dragState && !panning && !wallDraft && !marqueeDraft) return;
    const onWinMove = (ev: MouseEvent) => applyPointerMove(ev.clientX, ev.clientY);
    window.addEventListener('mousemove', onWinMove);
    window.addEventListener('mouseup', finalizePointerInteraction);
    return () => {
      window.removeEventListener('mousemove', onWinMove);
      window.removeEventListener('mouseup', finalizePointerInteraction);
    };
  }, [dragState, panning, wallDraft, marqueeDraft, applyPointerMove, finalizePointerInteraction]);

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    setContextMenu(null);
    if (e.button === 2) return;
    if (spaceHeld && e.button === 0) {
      setPanning(true);
      setPanStart({ mx: e.clientX, my: e.clientY, vx: view.x, vy: view.y });
      return;
    }
    const world = clientToWorld(e.clientX, e.clientY);
    if (tool === 'place' && e.button === 0) {
      onPlaceNodeAt(Math.round(world.x), Math.round(world.y));
      return;
    }
    if (tool === 'wall' && e.button === 0) {
      const rx = Math.round(world.x);
      const ry = Math.round(world.y);
      setWallDraft({ x1: rx, y1: ry, x2: rx, y2: ry });
      return;
    }
    if ((tool === 'marquee' || e.shiftKey) && e.button === 0) {
      setMarqueeDraft({ x1: world.x, y1: world.y, x2: world.x, y2: world.y });
      return;
    }
    if (e.button === 0 || e.button === 1) {
      if (tool === 'connect') setConnectFromId(null);
      onSelectNode(null);
      onSelectNodeIds([]);
      onSelectLink(null);
      onSelectWall(null);
      setPanning(true);
      setPanStart({ mx: e.clientX, my: e.clientY, vx: view.x, vy: view.y });
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool === 'connect' && connectFromId) {
      applyPointerMove(e.clientX, e.clientY);
    }
  };

  const handleNodeMouseDown = useCallback(
    (e: React.MouseEvent, node: HostNode) => {
      e.stopPropagation();
      if (tool === 'connect') {
        if (!connectFromId) setConnectFromId(node.id);
        else if (connectFromId !== node.id) {
          onConnectNodes(connectFromId, node.id);
          setConnectFromId(null);
        } else {
          setConnectFromId(null);
        }
        return;
      }
      if (tool === 'wall' || e.button === 2) return;
      if (spaceHeld && e.button === 0) {
        setPanning(true);
        setPanStart({ mx: e.clientX, my: e.clientY, vx: view.x, vy: view.y });
        return;
      }
      const world = clientToWorld(e.clientX, e.clientY);
      const alreadyMulti = selectedNodeIds.includes(node.id) && selectedNodeIds.length > 1;
      const movingIds = alreadyMulti ? selectedNodeIds : [node.id];
      if (!alreadyMulti) {
        onSelectNode(node.id);
        onSelectNodeIds([node.id]);
      }
      onSelectLink(null);
      onSelectWall(null);
      setDragState({
        clientX: e.clientX,
        clientY: e.clientY,
        startWorldX: world.x,
        startWorldY: world.y,
        initialPositions: movingIds
          .map((id) => nodeMap.get(id))
          .filter((n): n is HostNode => Boolean(n))
          .map((n) => ({ id: n.id, x: n.x, y: n.y })),
      });
    },
    [
      clientToWorld,
      connectFromId,
      nodeMap,
      onConnectNodes,
      onSelectLink,
      onSelectNode,
      onSelectNodeIds,
      onSelectWall,
      selectedNodeIds,
      spaceHeld,
      tool,
      view.x,
      view.y,
    ]
  );

  const handleCanvasDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (
      e.dataTransfer.types.includes('application/x-netsketch-device') ||
      e.dataTransfer.types.includes('application/x-netsketch-prefab')
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!dragOverCanvas) setDragOverCanvas(true);
    }
  };

  const handleCanvasDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOverCanvas(false);
    const world = clientToWorld(e.clientX, e.clientY);
    const wx = Math.round(world.x);
    const wy = Math.round(world.y);
    const deviceType = e.dataTransfer.getData('application/x-netsketch-device') as DeviceType;
    if (deviceType && onDropDeviceAt) {
      onDropDeviceAt(deviceType, wx, wy);
      return;
    }
    const prefabId = e.dataTransfer.getData('application/x-netsketch-prefab');
    if (prefabId && onDropPrefabAt) onDropPrefabAt(prefabId, wx, wy);
  };

  return {
    dragOverCanvas,
    setDragOverCanvas,
    contextMenu,
    setContextMenu,
    panning,
    connectFromId,
    setConnectFromId,
    wallDraft,
    marqueeDraft,
    mouseWorld,
    snapGuides,
    handleEscape,
    openClampedContextMenu,
    finalizePointerInteraction,
    handleSvgMouseDown,
    handleSvgMouseMove,
    handleNodeMouseDown,
    handleCanvasDragOver,
    handleCanvasDrop,
  };
}
