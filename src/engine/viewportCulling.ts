import { HostNode, NetworkLink, RfWall } from './types';

export interface ViewportTransform {
  x: number;
  y: number;
  scale: number;
}

export interface ViewportBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface CulledTopologyResult {
  bounds: ViewportBounds;
  visibleNodes: HostNode[];
  visibleLinks: NetworkLink[];
  visibleWalls: RfWall[];
  lodCompact: boolean;
  stats: {
    renderedNodes: number;
    totalNodes: number;
    renderedLinks: number;
    totalLinks: number;
    culled: boolean;
  };
}

/**
 * Computes world-space viewport bounding box with safety margin (so labels, halos, and smooth panning never pop).
 */
export function computeWorldViewportBounds(
  view: ViewportTransform,
  viewportSize: { w: number; h: number },
  marginPx = 220
): ViewportBounds {
  const safeScale = Math.max(0.05, view.scale);
  const worldMargin = marginPx / safeScale;
  const minX = -view.x / safeScale - worldMargin;
  const minY = -view.y / safeScale - worldMargin;
  const maxX = (viewportSize.w - view.x) / safeScale + worldMargin;
  const maxY = (viewportSize.h - view.y) / safeScale + worldMargin;
  return { minX, maxX, minY, maxY };
}

function circleIntersectsBounds(x: number, y: number, radius: number, b: ViewportBounds): boolean {
  const r = Math.max(0, radius);
  return x + r >= b.minX && x - r <= b.maxX && y + r >= b.minY && y - r <= b.maxY;
}

function segmentIntersectsBounds(x1: number, y1: number, x2: number, y2: number, b: ViewportBounds): boolean {
  const segMinX = Math.min(x1, x2);
  const segMaxX = Math.max(x1, x2);
  const segMinY = Math.min(y1, y2);
  const segMaxY = Math.max(y1, y2);
  return segMaxX >= b.minX && segMinX <= b.maxX && segMaxY >= b.minY && segMinY <= b.maxY;
}

/**
 * Spatial Viewport Culling + LOD Engine for 200+ node / 1000+ link topologies.
 * Keeps all nodes, links, and walls intersecting the visible viewport (plus selected / pinned endpoints).
 */
export function cullTopologyToViewport(params: {
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  view: ViewportTransform;
  viewportSize: { w: number; h: number };
  getPos?: (n: HostNode) => { x: number; y: number };
  pinnedNodeIds?: Set<string>;
  marginPx?: number;
}): CulledTopologyResult {
  const { nodes, links, walls, view, viewportSize, getPos, pinnedNodeIds, marginPx = 220 } = params;
  const bounds = computeWorldViewportBounds(view, viewportSize, marginPx);
  const posOf = getPos || ((n: HostNode) => ({ x: n.x, y: n.y }));

  const posMap = new Map<string, { x: number; y: number }>();
  const visibleNodes: HostNode[] = [];

  for (const n of nodes) {
    const p = posOf(n);
    posMap.set(n.id, p);
    const radioPad = n.wirelessRadius > 0 ? n.wirelessRadius : 0;
    if (pinnedNodeIds?.has(n.id) || circleIntersectsBounds(p.x, p.y, radioPad, bounds)) {
      visibleNodes.push(n);
    }
  }

  const visibleLinks: NetworkLink[] = [];
  for (const l of links) {
    const pa = posMap.get(l.sourceId);
    const pb = posMap.get(l.targetId);
    if (!pa || !pb) continue;
    if (segmentIntersectsBounds(pa.x, pa.y, pb.x, pb.y, bounds)) {
      visibleLinks.push(l);
    }
  }

  const visibleWalls: RfWall[] = [];
  for (const w of walls) {
    if (segmentIntersectsBounds(w.x1, w.y1, w.x2, w.y2, bounds)) {
      visibleWalls.push(w);
    }
  }

  // Automatic LOD compaction when zoomed far out or rendering very large topologies
  const lodCompact = view.scale < 0.48 || visibleLinks.length > 160;
  const culled = visibleNodes.length < nodes.length || visibleLinks.length < links.length;

  return {
    bounds,
    visibleNodes,
    visibleLinks,
    visibleWalls,
    lodCompact,
    stats: {
      renderedNodes: visibleNodes.length,
      totalNodes: nodes.length,
      renderedLinks: visibleLinks.length,
      totalLinks: links.length,
      culled,
    },
  };
}
