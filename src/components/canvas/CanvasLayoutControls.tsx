import React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  Columns3,
  LayoutGrid,
  Magnet,
  Rows3,
} from 'lucide-react';
import { AlignMode, alignSelectedNodes, computeLayeredAutoLayout } from '../../engine/layoutEngine';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useUiStore } from '../../store/uiStore';
import { useBi } from '../../i18n';

export const CanvasSnapAndLayoutButtons: React.FC = () => {
  const bi = useBi();
  const snapToGridEnabled = useUiStore((s) => s.snapToGridEnabled);
  const toggleSnapToGrid = useUiStore((s) => s.toggleSnapToGrid);

  const handleAutoLayout = () => {
    const topo = useTopologyStore.getState();
    if (topo.nodes.length < 2) return;
    topo.pushHistory();
    const laidOut = computeLayeredAutoLayout(topo.nodes);
    topo.setNodes(laidOut);
    topo.markDirty();
    useUiStore.getState().requestFitView();
    useSessionStore.getState().showToast(bi('Applied layered auto-layout', '已执行分层拓扑自动排布'), 'success');
  };

  return (
    <>
      <button
        className={`sketch-btn sm ${snapToGridEnabled ? 'teal' : ''}`}
        style={{ padding: '2px 6px' }}
        data-testid="toggle-snap-grid-btn"
        onClick={toggleSnapToGrid}
        title={bi('Toggle 20px grid snap + smart alignment guides', '开关 20px 网格吸附与拖拽智能对齐参考线')}
      >
        <Magnet size={12} /> {bi('Snap', '吸附')}
      </button>
      <button
        className="sketch-btn sm"
        style={{ padding: '2px 6px' }}
        data-testid="auto-layout-btn"
        onClick={handleAutoLayout}
        title={bi('Auto-arrange topology by subnet & tier (Edge → Perimeter → Core → Server)', '按子网与架构层级一键自动排布拓扑')}
      >
        <LayoutGrid size={12} /> {bi('Auto-Layout', '自动排布')}
      </button>
    </>
  );
};

export const CanvasAlignButtons: React.FC<{ selectedNodeIds: string[] }> = ({ selectedNodeIds }) => {
  const bi = useBi();
  if (selectedNodeIds.length < 2) return null;

  const handleAlign = (op: AlignMode) => {
    const topo = useTopologyStore.getState();
    topo.pushHistory();
    topo.setNodes((prev) => alignSelectedNodes(prev, selectedNodeIds, op));
    topo.markDirty();
  };

  return (
    <>
      <button className="sketch-btn sm" style={{ padding: '2px 5px' }} onClick={() => handleAlign('left')} title={bi('Align Left', '左对齐')}>
        <AlignLeft size={12} />
      </button>
      <button className="sketch-btn sm" style={{ padding: '2px 5px' }} onClick={() => handleAlign('centerX')} title={bi('Align Center X', '水平居中')}>
        <AlignCenterHorizontal size={12} />
      </button>
      <button className="sketch-btn sm" style={{ padding: '2px 5px' }} onClick={() => handleAlign('right')} title={bi('Align Right', '右对齐')}>
        <AlignRight size={12} />
      </button>
      <button className="sketch-btn sm" style={{ padding: '2px 5px' }} onClick={() => handleAlign('top')} title={bi('Align Top', '顶部对齐')}>
        <AlignStartHorizontal size={12} />
      </button>
      <button className="sketch-btn sm" style={{ padding: '2px 5px' }} onClick={() => handleAlign('centerY')} title={bi('Align Middle Y', '垂直居中')}>
        <AlignCenterVertical size={12} />
      </button>
      <button className="sketch-btn sm" style={{ padding: '2px 5px' }} onClick={() => handleAlign('bottom')} title={bi('Align Bottom', '底部对齐')}>
        <AlignEndHorizontal size={12} />
      </button>
      {selectedNodeIds.length >= 3 && (
        <>
          <button className="sketch-btn sm" style={{ padding: '2px 5px' }} onClick={() => handleAlign('distributeH')} title={bi('Distribute Horizontally', '水平等距分布')}>
            <Columns3 size={12} />
          </button>
          <button className="sketch-btn sm" style={{ padding: '2px 5px' }} onClick={() => handleAlign('distributeV')} title={bi('Distribute Vertically', '垂直等距分布')}>
            <Rows3 size={12} />
          </button>
        </>
      )}
    </>
  );
};
