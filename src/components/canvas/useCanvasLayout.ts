import { useCallback, useMemo } from 'react';
import {
  DeviceType,
  HostNode,
  MediumType,
  MitmSession,
  NetworkLink,
  RfWall,
  SimPacket,
  StpSummary,
  SubnetZone,
  VpnTunnel,
  WallMaterial,
} from '../../engine/types';
import { NodeCallout } from '../../store/sessionStore';
import { SettledPacketUpdate } from './PacketFlightLayer';

export interface NetworkCanvasProps {
  scenarioLoadKey: number;
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  vpnTunnels: VpnTunnel[];
  stp: StpSummary;
  subnets: SubnetZone[];
  packets: SimPacket[];
  running: boolean;
  speed: number;
  onPacketsSettled: (updates: SettledPacketUpdate[]) => void;
  mitmSessions: MitmSession[];
  callouts: NodeCallout[];
  tool: CanvasTool;
  connectMedium: MediumType;
  wallMaterial: WallMaterial;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  selectedLinkId: string | null;
  selectedWallId: string | null;
  showSubnets: boolean;
  showRadios: boolean;
  showLinkLabels: boolean;
  showMinimap: boolean;
  onSelectNode: (id: string | null) => void;
  onSelectNodeIds: (ids: string[]) => void;
  onSelectLink: (id: string | null) => void;
  onSelectWall: (id: string | null) => void;
  onMoveNodes: (deltas: { id: string; x: number; y: number }[]) => void;
  onBeforeMoveNodes: () => void;
  onPlaceNodeAt: (x: number, y: number) => void;
  onConnectNodes: (sourceId: string, targetId: string) => void;
  onAddWall: (x1: number, y1: number, x2: number, y2: number) => void;
  onToggleSubnetCollapse: (subnetId: string) => void;
  onDeleteSelected: () => void;
  onCreatePrefab?: () => void;
  onNodeQuickAction?: (action: 'compose' | 'host' | 'warfare' | 'packets', nodeId: string) => void;
  onDropDeviceAt?: (type: DeviceType, x: number, y: number) => void;
  onDropPrefabAt?: (prefabId: string, x: number, y: number) => void;
  onDuplicateNode?: (nodeId: string) => void;
  onToggleQuarantineNode?: (nodeId: string) => void;
  onToggleLinkJammed?: (linkId: string) => void;
  onDeleteLinkById?: (linkId: string) => void;
  onDeleteNodeById?: (nodeId: string) => void;
  onChangeTool?: (tool: CanvasTool) => void;
}
import { useT } from '../../i18n';
import { useUiStore } from '../../store/uiStore';
import { cullTopologyToViewport } from '../../engine/viewportCulling';
import { CanvasTool } from '../layout/DevicePalette';
import { CollapsedSubnetAnchor, SubnetBoxLayout } from './CanvasGridAndSubnets';
import { DrillScope } from './CanvasLinkLayer';
import { CanvasViewState } from './useCanvasViewport';

export function useCanvasLayout(params: {
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  subnets: SubnetZone[];
  packets: SimPacket[];
  drillDownSubnetId: string | null;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  connectFromId: string | null;
  view: CanvasViewState;
  viewportSize: { w: number; h: number };
  tool: CanvasTool;
  connectMedium: MediumType;
  wallMaterial: WallMaterial;
}) {
  const {
    nodes,
    links,
    walls,
    subnets,
    packets,
    drillDownSubnetId,
    selectedNodeId,
    selectedNodeIds,
    connectFromId,
    view,
    viewportSize,
    tool,
    connectMedium,
    wallMaterial,
  } = params;

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const drillScope = useMemo<DrillScope | null>(() => {
    if (!drillDownSubnetId) return null;
    const sub = subnets.find((s) => s.id === drillDownSubnetId);
    if (!sub) return null;
    const internalIds = new Set(
      nodes
        .filter((n) => n.cidr === sub.cidr || (sub.asNumber !== undefined && n.asNumber === sub.asNumber))
        .map((n) => n.id)
    );
    const externalPortalIds = new Set<string>();
    for (const l of links) {
      if (internalIds.has(l.sourceId) && !internalIds.has(l.targetId)) externalPortalIds.add(l.targetId);
      if (internalIds.has(l.targetId) && !internalIds.has(l.sourceId)) externalPortalIds.add(l.sourceId);
    }
    return { sub, internalIds, externalPortalIds };
  }, [drillDownSubnetId, links, nodes, subnets]);

  const subnetInfo = useMemo(() => {
    const collapsedCidrAnchor = new Map<string, CollapsedSubnetAnchor>();
    const boxes: SubnetBoxLayout[] = [];
    for (const s of subnets) {
      const members = nodes.filter((n) => n.cidr === s.cidr);
      if (members.length === 0) continue;
      const minX = Math.min(...members.map((m) => m.x)) - 78;
      const maxX = Math.max(...members.map((m) => m.x)) + 78;
      const minY = Math.min(...members.map((m) => m.y)) - 66;
      const maxY = Math.max(...members.map((m) => m.y)) + 80;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      boxes.push({
        subnet: s,
        x: minX,
        y: minY,
        w: Math.max(190, maxX - minX),
        h: Math.max(150, maxY - minY),
        cx,
        cy,
        count: members.length,
      });
      if (s.collapsed) {
        collapsedCidrAnchor.set(s.cidr, { x: cx, y: cy, subnet: s, count: members.length });
      }
    }
    return { boxes, collapsedCidrAnchor };
  }, [nodes, subnets]);

  const getRenderPos = useCallback(
    (node: HostNode) => {
      const folded = subnetInfo.collapsedCidrAnchor.get(node.cidr);
      if (folded) return { x: folded.x, y: folded.y, hidden: true };
      return { x: node.x, y: node.y, hidden: false };
    },
    [subnetInfo.collapsedCidrAnchor]
  );

  const culled = useMemo(() => {
    const pinned = new Set<string>();
    if (selectedNodeId) pinned.add(selectedNodeId);
    for (const id of selectedNodeIds) pinned.add(id);
    if (connectFromId) pinned.add(connectFromId);
    for (const p of packets) {
      if (p.status === 'in_flight') {
        for (const nid of p.pathNodeIds) pinned.add(nid);
      }
    }
    return cullTopologyToViewport({
      nodes,
      links,
      walls,
      view,
      viewportSize,
      getPos: getRenderPos,
      pinnedNodeIds: pinned,
      marginPx: 220,
    });
  }, [
    connectFromId,
    getRenderPos,
    links,
    nodes,
    packets,
    selectedNodeId,
    selectedNodeIds,
    view,
    viewportSize,
    walls,
  ]);

  const t = useT();
  const locale = useUiStore((s) => s.locale);
  const modeHint =
    tool === 'place'
      ? locale === 'en-US'
        ? 'Place mode: click anywhere on canvas to drop device'
        : '放置模式：点击画布任意位置放下新设备'
      : tool === 'marquee'
        ? locale === 'en-US'
          ? `Marquee select: drag box to group-move (${selectedNodeIds.length} selected)`
          : `框选模式：拖拽虚线框批量选中并群移节点（当前已选 ${selectedNodeIds.length} 台）`
        : tool === 'wall'
          ? locale === 'en-US'
            ? `RF Wall (${wallMaterial}): drag to draw physical attenuation barrier`
            : `画墙模式 (${wallMaterial})：拖拽绘制物理 RF 衰减墙`
          : tool === 'connect'
            ? connectFromId
              ? locale === 'en-US'
                ? `Linking (${connectMedium}): click target node to finish`
                : `连线中 (${connectMedium})：点击目标节点完成连接`
              : locale === 'en-US'
                ? `Link mode (${connectMedium}): click two devices to connect`
                : `连线模式 (${connectMedium})：依次点击两个设备`
            : t.canvasHintDefault;

  return { nodeMap, drillScope, subnetInfo, getRenderPos, culled, modeHint };
}
