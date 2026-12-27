import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HostNode } from '../../engine/types';
import { useUiStore } from '../../store/uiStore';
import { NodeCallout } from '../../store/sessionStore';
import { PacketFlightLayer } from './PacketFlightLayer';
import { useCanvasViewport } from './useCanvasViewport';
import { useCanvasInteractions } from './useCanvasInteractions';
import { NetworkCanvasProps, useCanvasLayout } from './useCanvasLayout';
import { CanvasGridAndSubnets } from './CanvasGridAndSubnets';
import { CanvasLinkLayer, LinkCurveMode } from './CanvasLinkLayer';
import { CanvasNodeLayer } from './CanvasNodeLayer';
import { CanvasContextMenu } from './CanvasContextMenu';
import { CanvasHudOverlay } from './CanvasHudOverlay';

export type { LinkCurveMode, NetworkCanvasProps, NodeCallout };

export const NetworkCanvas: React.FC<NetworkCanvasProps> = React.memo((props) => {
  const {
    scenarioLoadKey,
    nodes,
    links,
    walls,
    vpnTunnels,
    stp,
    subnets,
    packets,
    running,
    speed,
    onPacketsSettled,
    mitmSessions,
    callouts,
    tool,
    connectMedium,
    wallMaterial,
    selectedNodeId,
    selectedNodeIds,
    selectedLinkId,
    selectedWallId,
    showSubnets,
    showRadios,
    showLinkLabels,
    showMinimap,
    onSelectNode,
    onSelectNodeIds,
    onSelectLink,
    onSelectWall,
    onMoveNodes,
    onBeforeMoveNodes,
    onPlaceNodeAt,
    onConnectNodes,
    onAddWall,
    onToggleSubnetCollapse,
    onDeleteSelected,
    onCreatePrefab,
    onNodeQuickAction,
    onDropDeviceAt,
    onDropPrefabAt,
    onDuplicateNode,
    onToggleQuarantineNode,
    onToggleLinkJammed,
    onDeleteLinkById,
    onDeleteNodeById,
    onChangeTool,
  } = props;

  const canvasViewMode = useUiStore((s) => s.canvasViewMode);
  const fitViewSignal = useUiStore((s) => s.fitViewSignal);
  const focusNodeRequest = useUiStore((s) => s.focusNodeRequest);
  const drillDownSubnetId = useUiStore((s) => s.drillDownSubnetId);
  const setCanvasViewMode = useUiStore((s) => s.setCanvasViewMode);
  const setDrillDownSubnetId = useUiStore((s) => s.setDrillDownSubnetId);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const escapeRef = useRef<() => void>(() => {});
  const [curveMode, setCurveMode] = useState<LinkCurveMode>('curved');

  const viewport = useCanvasViewport({
    svgRef,
    nodes,
    scenarioLoadKey,
    fitViewSignal,
    focusNodeRequest,
    onEscape: () => escapeRef.current(),
  });

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const interact = useCanvasInteractions({
    nodes,
    nodeMap,
    tool,
    spaceHeld: viewport.spaceHeld,
    view: viewport.view,
    setView: viewport.setView,
    clientToWorld: viewport.clientToWorld,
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
  });
  useEffect(() => {
    escapeRef.current = interact.handleEscape;
  }, [interact.handleEscape]);

  const layout = useCanvasLayout({
    nodes,
    links,
    walls,
    subnets,
    packets,
    drillDownSubnetId,
    selectedNodeId,
    selectedNodeIds,
    connectFromId: interact.connectFromId,
    view: viewport.view,
    viewportSize: viewport.viewportSize,
    tool,
    connectMedium,
    wallMaterial,
  });

  const handleSelectWallClick = useCallback(
    (wallId: string) => {
      onSelectWall(wallId);
      onSelectNode(null);
      onSelectLink(null);
    },
    [onSelectLink, onSelectNode, onSelectWall]
  );

  const handleLinkClick = useCallback(
    (linkId: string) => {
      onSelectLink(linkId);
      onSelectNode(null);
      onSelectWall(null);
    },
    [onSelectLink, onSelectNode, onSelectWall]
  );

  const handleLinkContextMenu = useCallback(
    (linkId: string, clientX: number, clientY: number) => {
      onSelectLink(linkId);
      onSelectNode(null);
      interact.openClampedContextMenu({ kind: 'link', linkId }, clientX, clientY);
    },
    [interact, onSelectLink, onSelectNode]
  );

  const handleNodeContextMenu = useCallback(
    (node: HostNode, clientX: number, clientY: number) => {
      onSelectNode(node.id);
      onSelectNodeIds([node.id]);
      onSelectLink(null);
      interact.openClampedContextMenu({ kind: 'node', nodeId: node.id }, clientX, clientY);
    },
    [interact, onSelectLink, onSelectNode, onSelectNodeIds]
  );

  const handleZoomIn = useCallback(() => viewport.zoomByCenter(1.2), [viewport]);
  const handleZoomOut = useCallback(() => viewport.zoomByCenter(0.82), [viewport]);
  const handleCanvasDragLeave = useCallback(() => interact.setDragOverCanvas(false), [interact]);
  const handleSvgContextMenu = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      e.preventDefault();
      const world = viewport.clientToWorld(e.clientX, e.clientY);
      interact.openClampedContextMenu(
        { kind: 'canvas', worldX: Math.round(world.x), worldY: Math.round(world.y) },
        e.clientX,
        e.clientY
      );
    },
    [interact, viewport]
  );
  const handleToggleMacroView = useCallback(
    () => setCanvasViewMode(canvasViewMode === 'as_macro' ? 'flat' : 'as_macro'),
    [canvasViewMode, setCanvasViewMode]
  );

  const gridStep = 26 * viewport.view.scale;
  const gridOffsetX = ((viewport.view.x % gridStep) + gridStep) % gridStep;
  const gridOffsetY = ((viewport.view.y % gridStep) + gridStep) % gridStep;

  return (
    <div
      className="canvas-wrapper"
      style={{
        backgroundImage: 'none',
        outline: interact.dragOverCanvas ? '3px dashed #2563EB' : undefined,
        outlineOffset: interact.dragOverCanvas ? -6 : undefined,
      }}
      onDragOver={interact.handleCanvasDragOver}
      onDragLeave={handleCanvasDragLeave}
      onDrop={interact.handleCanvasDrop}
    >
      <CanvasHudOverlay
        modeHint={layout.modeHint}
        canvasViewMode={canvasViewMode}
        onSetCanvasViewMode={setCanvasViewMode}
        curveMode={curveMode}
        onChangeCurveMode={setCurveMode}
        selectedNodeId={selectedNodeId}
        selectedNodeIds={selectedNodeIds}
        selectedLinkId={selectedLinkId}
        selectedWallId={selectedWallId}
        onCreatePrefab={onCreatePrefab}
        onDeleteSelected={onDeleteSelected}
        stp={stp}
        drillScope={layout.drillScope}
        drillDownSubnetId={drillDownSubnetId}
        onSetDrillDownSubnetId={setDrillDownSubnetId}
        subnets={subnets}
        nodes={nodes}
        links={links}
        nodeMap={layout.nodeMap}
        collapsedCidrAnchor={layout.subnetInfo.collapsedCidrAnchor}
        subnetBoxes={layout.subnetInfo.boxes}
        view={viewport.view}
        viewportSize={viewport.viewportSize}
        onNodeQuickAction={onNodeQuickAction}
        showMinimap={showMinimap}
        minimapData={viewport.minimapData}
        onMinimapTeleport={viewport.handleMinimapTeleport}
        culledStats={layout.culled.stats}
        lodCompact={layout.culled.lodCompact}
        onZoomIn={handleZoomIn}
        onZoomReset={viewport.resetZoomTo100}
        onZoomOut={handleZoomOut}
        onFitView={viewport.fitView}
      />

      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        style={{
          cursor: viewport.spaceHeld
            ? interact.panning
              ? 'grabbing'
              : 'grab'
            : tool === 'place' || tool === 'wall' || tool === 'marquee'
              ? 'crosshair'
              : interact.panning
                ? 'grabbing'
                : 'default',
        }}
        onMouseDown={interact.handleSvgMouseDown}
        onMouseMove={interact.handleSvgMouseMove}
        onMouseUp={interact.finalizePointerInteraction}
        onContextMenu={handleSvgContextMenu}
      >
        <defs>
          <pattern
            id="infiniteDotGrid"
            x={gridOffsetX}
            y={gridOffsetY}
            width={Math.max(8, gridStep)}
            height={Math.max(8, gridStep)}
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx={1.5}
              cy={1.5}
              r={Math.max(0.8, Math.min(2.1, 1.35 * viewport.view.scale))}
              fill="var(--canvas-dot)"
            />
          </pattern>
          <filter id="sketchShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="2" dy="3" stdDeviation="1.5" floodColor="#090c11" floodOpacity="0.24" />
          </filter>
        </defs>

        <rect width="100%" height="100%" fill="var(--canvas-bg)" />
        <rect width="100%" height="100%" fill="url(#infiniteDotGrid)" />

        <g transform={`translate(${viewport.view.x}, ${viewport.view.y}) scale(${viewport.view.scale})`}>
          <CanvasGridAndSubnets
            showSubnets={showSubnets}
            showRadios={showRadios}
            lodCompact={layout.culled.lodCompact}
            drillScope={layout.drillScope}
            subnetBoxes={layout.subnetInfo.boxes}
            collapsedCidrAnchor={layout.subnetInfo.collapsedCidrAnchor}
            visibleNodes={layout.culled.visibleNodes}
            visibleWalls={layout.culled.visibleWalls}
            vpnTunnels={vpnTunnels}
            nodeMap={layout.nodeMap}
            getRenderPos={layout.getRenderPos}
            selectedWallId={selectedWallId}
            wallDraft={interact.wallDraft}
            wallMaterial={wallMaterial}
            onToggleSubnetCollapse={onToggleSubnetCollapse}
            onSelectWall={handleSelectWallClick}
          />
          <CanvasLinkLayer
            visibleLinks={layout.culled.visibleLinks}
            drillScope={layout.drillScope}
            nodeMap={layout.nodeMap}
            getRenderPos={layout.getRenderPos}
            selectedLinkId={selectedLinkId}
            curveMode={curveMode}
            showLinkLabels={showLinkLabels}
            lodCompact={layout.culled.lodCompact}
            tool={tool}
            connectFromId={interact.connectFromId}
            connectMedium={connectMedium}
            mouseWorld={interact.mouseWorld}
            mitmSessions={mitmSessions}
            onLinkClick={handleLinkClick}
            onLinkContextMenu={handleLinkContextMenu}
          />
          <CanvasNodeLayer
            visibleNodes={layout.culled.visibleNodes}
            collapsedCidrAnchor={layout.subnetInfo.collapsedCidrAnchor}
            drillScope={layout.drillScope}
            selectedNodeId={selectedNodeId}
            selectedNodeIds={selectedNodeIds}
            connectFromId={interact.connectFromId}
            stp={stp}
            spaceHeld={viewport.spaceHeld}
            tool={tool}
            callouts={callouts}
            nodeMap={layout.nodeMap}
            getRenderPos={layout.getRenderPos}
            marqueeDraft={interact.marqueeDraft}
            viewScale={viewport.view.scale}
            lodCompact={layout.culled.lodCompact}
            onNodeMouseDown={interact.handleNodeMouseDown}
            onNodeContextMenu={handleNodeContextMenu}
          />
          {interact.snapGuides.map((g, idx) =>
            g.axis === 'x' ? (
              <line
                key={`sg-x-${idx}`}
                x1={g.coord}
                y1={g.from - 24}
                x2={g.coord}
                y2={g.to + 24}
                stroke="#2563EB"
                strokeWidth={1.5 / viewport.view.scale}
                strokeDasharray={`${5 / viewport.view.scale} ${4 / viewport.view.scale}`}
                pointerEvents="none"
              />
            ) : (
              <line
                key={`sg-y-${idx}`}
                x1={g.from - 24}
                y1={g.coord}
                x2={g.to + 24}
                y2={g.coord}
                stroke="#2563EB"
                strokeWidth={1.5 / viewport.view.scale}
                strokeDasharray={`${5 / viewport.view.scale} ${4 / viewport.view.scale}`}
                pointerEvents="none"
              />
            )
          )}
          <PacketFlightLayer
            packets={packets}
            nodeMap={layout.nodeMap}
            getRenderPos={layout.getRenderPos}
            curveMode={curveMode}
            running={running}
            speed={speed}
            onPacketsSettled={onPacketsSettled}
          />
        </g>
      </svg>

      {interact.contextMenu && (
        <CanvasContextMenu
          menu={interact.contextMenu}
          nodeMap={layout.nodeMap}
          links={links}
          canvasViewMode={canvasViewMode}
          onClose={() => interact.setContextMenu(null)}
          onStartConnectFrom={interact.setConnectFromId}
          onChangeTool={onChangeTool}
          onNodeQuickAction={onNodeQuickAction}
          onDuplicateNode={onDuplicateNode}
          onToggleQuarantineNode={onToggleQuarantineNode}
          onDeleteNodeById={onDeleteNodeById}
          onToggleLinkJammed={onToggleLinkJammed}
          onDeleteLinkById={onDeleteLinkById}
          onDropDeviceAt={onDropDeviceAt}
          onFitView={viewport.fitView}
          onToggleMacroView={handleToggleMacroView}
        />
      )}
    </div>
  );
});
