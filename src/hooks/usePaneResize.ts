import { useCallback, useEffect, useRef, useState } from 'react';
import { LAYOUT_BOUNDS } from '../config/constants';
import { useUiStore } from '../store/uiStore';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function usePaneResize() {
  const [draggingPane, setDraggingPane] = useState<'left' | 'right' | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      cleanupRef.current?.();
    },
    []
  );

  const startResizeLeft = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    cleanupRef.current?.();
    setDraggingPane('left');
    const startX = e.clientX;
    const startW = useUiStore.getState().leftRailWidth;
    let latestW = startW;
    const onMove = (ev: MouseEvent) => {
      latestW = clamp(startW + (ev.clientX - startX), LAYOUT_BOUNDS.left.min, LAYOUT_BOUNDS.left.max);
      useUiStore.setState({ leftRailWidth: latestW });
    };
    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      cleanupRef.current = null;
    };
    const onUp = () => {
      cleanup();
      setDraggingPane(null);
      useUiStore.getState().setLeftRailWidth(latestW);
    };
    cleanupRef.current = cleanup;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  const startResizeRight = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    cleanupRef.current?.();
    setDraggingPane('right');
    const startX = e.clientX;
    const startW = useUiStore.getState().rightDockWidth;
    let latestW = startW;
    const onMove = (ev: MouseEvent) => {
      latestW = clamp(startW - (ev.clientX - startX), LAYOUT_BOUNDS.right.min, LAYOUT_BOUNDS.right.max);
      useUiStore.setState({ rightDockWidth: latestW });
    };
    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      cleanupRef.current = null;
    };
    const onUp = () => {
      cleanup();
      setDraggingPane(null);
      useUiStore.getState().setRightDockWidth(latestW);
    };
    cleanupRef.current = cleanup;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  return { draggingPane, startResizeLeft, startResizeRight };
}
