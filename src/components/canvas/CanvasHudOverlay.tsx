import React from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Trash2,
  Spline,
  Minus,
  CornerDownRight,
  Puzzle,
  Layers,
} from 'lucide-react';
import { HostNode, LinkLoadTelemetry, NetworkLink, StpSummary, SubnetZone } from '../../engine/types';
import { CanvasViewMode } from '../../store/uiStore';
import { useBi, useLocale, useT } from '../../i18n';
import { getLocalizedSubnetName } from '../../i18n/detectLocale';
import { MacroAsOverlay } from './MacroAsOverlay';
import { LinkCurveMode, DrillScope } from './CanvasLinkLayer';
import { CollapsedSubnetAnchor, SubnetBoxLayout } from './CanvasGridAndSubnets';
import { CanvasViewState, CanvasViewportSize, MinimapBounds } from './useCanvasViewport';

interface CanvasHudOverlayProps {
  modeHint: string;
  canvasViewMode: CanvasViewMode;
  onSetCanvasViewMode: (mode: CanvasViewMode) => void;
  curveMode: LinkCurveMode;
  onChangeCurveMode: (mode: LinkCurveMode) => void;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  selectedLinkId: string | null;
  selectedWallId: string | null;
  onCreatePrefab?: () => void;
  onDeleteSelected: () => void;
  stp: StpSummary;
  drillScope: DrillScope | null;
  drillDownSubnetId: string | null;
  onSetDrillDownSubnetId: (id: string | null) => void;
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  linkLoads: Record<string, LinkLoadTelemetry>;
  nodeMap: Map<string, HostNode>;
  collapsedCidrAnchor: Map<string, CollapsedSubnetAnchor>;
  subnetBoxes: SubnetBoxLayout[];
  view: CanvasViewState;
  viewportSize: CanvasViewportSize;
  onNodeQuickAction?: (action: 'compose' | 'host' | 'warfare' | 'packets', nodeId: string) => void;
  showMinimap: boolean;
  minimapData: MinimapBounds;
  onMinimapTeleport: (e: React.MouseEvent<SVGSVGElement>) => void;
  culledStats: { culled: boolean; renderedNodes: number; totalNodes: number };
  lodCompact: boolean;
  onZoomIn: () => void;
  onZoomReset: () => void;
  onZoomOut: () => void;
  onFitView: () => void;
}

export const CanvasHudOverlay: React.FC<CanvasHudOverlayProps> = React.memo(
  ({
    modeHint,
    canvasViewMode,
    onSetCanvasViewMode,
    curveMode,
    onChangeCurveMode,
    selectedNodeId,
    selectedNodeIds,
    selectedLinkId,
    selectedWallId,
    onCreatePrefab,
    onDeleteSelected,
    stp,
    drillScope,
    drillDownSubnetId,
    onSetDrillDownSubnetId,
    subnets,
    nodes,
    links,
    linkLoads,
    nodeMap,
    collapsedCidrAnchor,
    subnetBoxes,
    view,
    viewportSize,
    onNodeQuickAction,
    showMinimap,
    minimapData,
    onMinimapTeleport,
    culledStats,
    lodCompact,
    onZoomIn,
    onZoomReset,
    onZoomOut,
    onFitView,
  }) => {
    const selectedCount = selectedNodeIds.length;
    const locale = useLocale();
    const t = useT();
    const bi = useBi();

    return (
      <>
        <div className="canvas-hud-top">
          <div className="canvas-hud-pill">
            <span>✏️ {modeHint}</span>
          </div>
          <div className="row-gap-sm" style={{ pointerEvents: 'auto' }}>
            <div className="canvas-hud-pill" style={{ gap: 3, padding: '3px 6px' }}>
              <button
                className={`sketch-btn sm ${canvasViewMode === 'as_macro' ? 'primary' : ''}`}
                style={{ padding: '2px 7px' }}
                data-testid="toggle-macro-view-btn"
                onClick={() => onSetCanvasViewMode(canvasViewMode === 'as_macro' ? 'flat' : 'as_macro')}
                title={bi('Toggle AS Macro View (double-click any AS to drill down)', '切换宏观 AS 分层视图（双击任意 AS 自治域钻入子画布）')}
              >
                <Layers size={12} /> {t.asMacro}
              </button>
              <button
                className={`sketch-btn sm ${curveMode === 'straight' ? 'active' : ''}`}
                style={{ padding: '2px 6px' }}
                onClick={() => onChangeCurveMode('straight')}
                title={t.curveStraight}
              >
                <Minus size={12} /> {t.curveStraight}
              </button>
              <button
                className={`sketch-btn sm ${curveMode === 'curved' ? 'active' : ''}`}
                style={{ padding: '2px 6px' }}
                onClick={() => onChangeCurveMode('curved')}
                title={t.curveCurved}
              >
                <Spline size={12} /> {t.curveCurved}
              </button>
              <button
                className={`sketch-btn sm ${curveMode === 'orthogonal' ? 'active' : ''}`}
                style={{ padding: '2px 6px' }}
                onClick={() => onChangeCurveMode('orthogonal')}
                title={t.curveOrthogonal}
              >
                <CornerDownRight size={12} /> {t.curveOrthogonal}
              </button>
            </div>

            {(selectedNodeId || selectedLinkId || selectedWallId || selectedCount > 0) && (
              <div className="canvas-hud-pill" style={{ padding: '3px 6px', gap: 4 }}>
                {onCreatePrefab && (selectedCount >= 2 || selectedNodeId) && (
                  <button
                    className="sketch-btn sm amber"
                    onClick={onCreatePrefab}
                    title={bi('Save selected nodes & links as a reusable Prefab', '将当前选中节点与内部链路封装为可复用蓝图 (Prefab)')}
                  >
                    <Puzzle size={12} /> {t.createPrefab}
                  </button>
                )}
                <button className="sketch-btn sm danger" onClick={onDeleteSelected}>
                  <Trash2 size={12} /> {t.deleteSelected}
                  {selectedCount > 1 ? ` (${selectedCount})` : ''}
                </button>
              </div>
            )}
          </div>
        </div>

        {stp.broadcastStorm && (
          <div className="canvas-storm-banner">
            {bi(
              '🔥 L2 Broadcast Storm detected: STP is disabled on a looped switch. Re-enable STP in the Host inspector.',
              '🔥 检测到二层广播风暴 (L2 Broadcast Storm)：环路交换机已禁用 STP，请在主机面板重新启用 STP 阻断环路。'
            )}
          </div>
        )}

        {drillScope && (
          <div className="canvas-breadcrumb" data-testid="drilldown-breadcrumb">
            <span>
              🌐 {bi('Global View', '全球互联视图')} / 🏢 {getLocalizedSubnetName(drillScope.sub.name, locale)} ({drillScope.sub.cidr})
            </span>
            <button
              className="sketch-btn sm primary"
              data-testid="drilldown-back-btn"
              style={{ padding: '1px 8px', fontSize: 11 }}
              onClick={() => onSetDrillDownSubnetId(null)}
            >
              {bi('← Back to AS Macro View', '← 返回 AS 宏观视图')}
            </button>
          </div>
        )}

        {canvasViewMode === 'as_macro' && !drillDownSubnetId && (
          <MacroAsOverlay
            subnets={subnets}
            nodes={nodes}
            links={links}
            linkLoads={linkLoads}
            onDrillDown={onSetDrillDownSubnetId}
            onExitMacro={() => onSetCanvasViewMode('flat')}
          />
        )}

        {selectedNodeId &&
          selectedNodeIds.length <= 1 &&
          onNodeQuickAction &&
          (() => {
            const selNode = nodeMap.get(selectedNodeId);
            if (!selNode || collapsedCidrAnchor.has(selNode.cidr)) return null;
            const sx = view.x + selNode.x * view.scale;
            const sy = view.y + (selNode.y - 52) * view.scale;
            if (sx < -40 || sy < 48 || sx > viewportSize.w + 40 || sy > viewportSize.h - 20) return null;
            const clampedX = Math.max(138, Math.min(viewportSize.w - 138, sx));
            return (
              <div
                className="canvas-node-quickbar"
                data-testid="node-quick-bar"
                style={{ left: Math.round(clampedX), top: Math.round(sy) }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <button
                  className="sketch-btn sm primary"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => onNodeQuickAction('compose', selNode.id)}
                  title={bi('Send packet or open Packet Crafter from this host', '以该节点为源主机快速发包或打开专家组包器')}
                >
                  📤 {t.quickSendAction}
                </button>
                <button
                  className="sketch-btn sm"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => onNodeQuickAction('host', selNode.id)}
                  title={t.hostServices}
                >
                  ⚙️ {t.quickRulesAction}
                </button>
                <button
                  className="sketch-btn sm danger"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => onNodeQuickAction('warfare', selNode.id)}
                  title={t.tabWarfare}
                >
                  🦊 {t.quickDuelAction}
                </button>
                <button
                  className="sketch-btn sm teal"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => onNodeQuickAction('packets', selNode.id)}
                  title={t.drawerCapture}
                >
                  🔎 {t.quickCaptureAction}
                </button>
              </div>
            );
          })()}

        {showMinimap && (
          <div className="canvas-minimap">
            <div className="canvas-minimap-title">
              🗺️ {t.minimapTitle} ({nodes.length})
            </div>
            <svg
              width="100%"
              height="100%"
              viewBox={`${minimapData.minX} ${minimapData.minY} ${minimapData.worldW} ${minimapData.worldH}`}
              style={{ cursor: 'crosshair', display: 'block' }}
              onMouseDown={(e) => {
                e.stopPropagation();
                onMinimapTeleport(e);
              }}
              onMouseMove={(e) => {
                if (e.buttons === 1) onMinimapTeleport(e);
              }}
            >
              {subnetBoxes.map((b) => (
                <rect
                  key={`mm-s-${b.subnet.id}`}
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  fill={b.subnet.color}
                  fillOpacity={0.14}
                  stroke={b.subnet.color}
                  strokeWidth={14}
                />
              ))}
              {nodes.map((n) => (
                <circle
                  key={`mm-n-${n.id}`}
                  cx={n.x}
                  cy={n.y}
                  r={26}
                  fill={n.team === 'red' ? '#DC3F3F' : n.team === 'blue' ? '#2563EB' : '#D48215'}
                  stroke="#1F2430"
                  strokeWidth={8}
                />
              ))}
              <rect
                x={minimapData.vLeft}
                y={minimapData.vTop}
                width={minimapData.vWidth}
                height={minimapData.vHeight}
                fill="rgba(37, 99, 235, 0.1)"
                stroke="#2563EB"
                strokeWidth={18}
              />
            </svg>
          </div>
        )}

        <div className="canvas-zoom-controls">
          {(culledStats.culled || lodCompact) && (
            <span
              className="sketch-btn sm mono"
              style={{
                pointerEvents: 'none',
                fontSize: 10.5,
                background: '#E4F6F2',
                color: '#0D6354',
              }}
              title={bi('Viewport culling and zoom LOD active', '视口裁剪与缩放 LOD 简化已启用')}
            >
              👁️ {culledStats.renderedNodes}/{culledStats.totalNodes} {bi('nodes', '节点')}
              {lodCompact ? ' · LOD' : ''}
            </span>
          )}
          <button className="sketch-btn sm" onClick={onZoomIn} title={bi('Zoom in', '放大')}>
            <ZoomIn size={14} />
          </button>
          <button
            className="sketch-btn sm mono"
            onClick={onZoomReset}
            title={bi('Reset 100%', '重置 100%')}
            style={{ minWidth: 52 }}
          >
            {Math.round(view.scale * 100)}%
          </button>
          <button className="sketch-btn sm" onClick={onZoomOut} title={bi('Zoom out', '缩小')}>
            <ZoomOut size={14} />
          </button>
          <button className="sketch-btn sm primary" onClick={onFitView} title={t.zoomFit}>
            <Maximize2 size={13} /> {t.zoomFit}
          </button>
        </div>
      </>
    );
  }
);
