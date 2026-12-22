import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HostNode } from '../../engine/types';

export interface CanvasViewState {
  x: number;
  y: number;
  scale: number;
}

export interface CanvasViewportSize {
  w: number;
  h: number;
}

export interface MinimapBounds {
  minX: number;
  minY: number;
  worldW: number;
  worldH: number;
  vLeft: number;
  vTop: number;
  vWidth: number;
  vHeight: number;
}

interface UseCanvasViewportOptions {
  svgRef: React.RefObject<SVGSVGElement | null>;
  nodes: HostNode[];
  scenarioLoadKey: number;
  fitViewSignal: number;
  focusNodeRequest: { nodeId: string; seq: number } | null;
  onEscape?: () => void;
}

export function useCanvasViewport({
  svgRef,
  nodes,
  scenarioLoadKey,
  fitViewSignal,
  focusNodeRequest,
  onEscape,
}: UseCanvasViewportOptions) {
  const [view, setView] = useState<CanvasViewState>({ x: 40, y: 40, scale: 0.85 });
  const [viewportSize, setViewportSize] = useState<CanvasViewportSize>({ w: 960, h: 600 });
  const [spaceHeld, setSpaceHeld] = useState(false);

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const viewportSizeRef = useRef(viewportSize);
  viewportSizeRef.current = viewportSize;
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    const updateSize = () => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (rect) setViewportSize({ w: rect.width, h: rect.height });
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [svgRef]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left - view.x) / view.scale,
        y: (clientY - rect.top - view.y) / view.scale,
      };
    },
    [svgRef, view.scale, view.x, view.y]
  );

  const fitView = useCallback(() => {
    const currentNodes = nodesRef.current;
    if (currentNodes.length === 0) {
      setView({ x: 80, y: 60, scale: 1 });
      return;
    }
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 100) return;
    const minX = Math.min(...currentNodes.map((n) => n.x)) - 125;
    const maxX = Math.max(...currentNodes.map((n) => n.x)) + 125;
    const minY = Math.min(...currentNodes.map((n) => n.y)) - 105;
    const maxY = Math.max(...currentNodes.map((n) => n.y)) + 115;
    const scaleX = rect.width / Math.max(320, maxX - minX);
    const scaleY = rect.height / Math.max(240, maxY - minY);
    const scale = Math.max(0.25, Math.min(1.06, Math.min(scaleX, scaleY)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setView({
      scale,
      x: rect.width / 2 - cx * scale,
      y: rect.height / 2 - cy * scale,
    });
  }, [svgRef]);

  const fitViewRef = useRef(fitView);
  fitViewRef.current = fitView;

  // Auto-fit when a preset, saved slot, or imported topology is loaded.
  useEffect(() => {
    const id = requestAnimationFrame(() => fitViewRef.current());
    return () => cancelAnimationFrame(id);
  }, [scenarioLoadKey]);

  // External Ctrl+0 fit-view trigger.
  useEffect(() => {
    if (fitViewSignal > 0) fitViewRef.current();
  }, [fitViewSignal]);

  // Command palette fly-to camera center.
  useEffect(() => {
    if (!focusNodeRequest) return;
    const target = nodesRef.current.find((n) => n.id === focusNodeRequest.nodeId);
    if (!target) return;
    const rect = svgRef.current?.getBoundingClientRect();
    const vw = rect?.width || viewportSizeRef.current.w;
    const vh = rect?.height || viewportSizeRef.current.h;
    setView((v) => {
      const nextScale = Math.max(0.9, Math.min(1.35, v.scale < 0.85 ? 1.0 : v.scale));
      return {
        scale: nextScale,
        x: vw / 2 - target.x * nextScale,
        y: vh / 2 - target.y * nextScale,
      };
    });
  }, [focusNodeRequest, svgRef]);

  // Spacebar temporary pan mode and Escape dismissal.
  useEffect(() => {
    const isEditable = (el: EventTarget | null) =>
      el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isEditable(e.target)) {
        e.preventDefault();
        setSpaceHeld(true);
      } else if (e.key === 'Escape') {
        onEscapeRef.current?.();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceHeld(false);
    };
    const onBlur = () => setSpaceHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent<SVGSVGElement>) => {
      e.preventDefault();
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setView((v) => {
        const nextScale = Math.max(0.15, Math.min(3.0, Number((v.scale * factor).toFixed(4))));
        const ratio = nextScale / v.scale;
        return {
          scale: nextScale,
          x: mouseX - (mouseX - v.x) * ratio,
          y: mouseY - (mouseY - v.y) * ratio,
        };
      });
    },
    [svgRef]
  );

  const zoomByCenter = useCallback((factor: number) => {
    setView((v) => {
      const nextScale = Math.max(0.15, Math.min(3.0, Number((v.scale * factor).toFixed(4))));
      const cx = viewportSizeRef.current.w / 2;
      const cy = viewportSizeRef.current.h / 2;
      const ratio = nextScale / v.scale;
      return {
        scale: nextScale,
        x: cx - (cx - v.x) * ratio,
        y: cy - (cy - v.y) * ratio,
      };
    });
  }, []);

  const resetZoomTo100 = useCallback(() => {
    setView((v) => ({ ...v, scale: 1 }));
  }, []);

  const minimapData = useMemo<MinimapBounds>(() => {
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const vLeft = -view.x / view.scale;
    const vTop = -view.y / view.scale;
    const vWidth = viewportSize.w / view.scale;
    const vHeight = viewportSize.h / view.scale;
    const minX = Math.min(...xs, vLeft, 0) - 220;
    const maxX = Math.max(...xs, vLeft + vWidth, 1200) + 220;
    const minY = Math.min(...ys, vTop, 0) - 200;
    const maxY = Math.max(...ys, vTop + vHeight, 700) + 200;
    const worldW = Math.max(400, maxX - minX);
    const worldH = Math.max(300, maxY - minY);
    return { minX, minY, worldW, worldH, vLeft, vTop, vWidth, vHeight };
  }, [nodes, view, viewportSize]);

  const handleMinimapTeleport = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const rx = (e.clientX - rect.left) / rect.width;
      const ry = (e.clientY - rect.top) / rect.height;
      const targetWorldX = minimapData.minX + rx * minimapData.worldW;
      const targetWorldY = minimapData.minY + ry * minimapData.worldH;
      setView((v) => ({
        ...v,
        x: viewportSizeRef.current.w / 2 - targetWorldX * v.scale,
        y: viewportSizeRef.current.h / 2 - targetWorldY * v.scale,
      }));
    },
    [minimapData]
  );

  return {
    view,
    setView,
    viewportSize,
    spaceHeld,
    clientToWorld,
    fitView,
    zoomByCenter,
    resetZoomTo100,
    handleWheel,
    minimapData,
    handleMinimapTeleport,
  };
}
