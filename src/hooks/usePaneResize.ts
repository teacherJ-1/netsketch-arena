import { useCallback, useState } from 'react';
import { useUiStore } from '../store/uiStore';

export function usePaneResize() {
  const [draggingPane, setDraggingPane] = useState<'left' | 'right' | null>(null);
  const startResizeLeft = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDraggingPane('left');
    const startX = e.clientX;
    const startW = useUiStore.getState().leftRailWidth;
    const onMove = (ev: MouseEvent) => useUiStore.getState().setLeftRailWidth(startW + (ev.clientX - startX));
    const onUp = () => {
      setDraggingPane(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  const startResizeRight = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDraggingPane('right');
    const startX = e.clientX;
    const startW = useUiStore.getState().rightDockWidth;
    const onMove = (ev: MouseEvent) =>
      useUiStore.getState().setRightDockWidth(startW - (ev.clientX - startX));
    const onUp = () => {
      setDraggingPane(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  return { draggingPane, startResizeLeft, startResizeRight };
}
