import type { HostNode, NetworkLink } from './types';
import { allocateNextIp, generateMac } from './subnet';

export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom' | 'distributeH' | 'distributeV';

export interface SnapGuide {
  axis: 'x' | 'y';
  coord: number;
  from: number;
  to: number;
}

export interface SnapResult {
  x: number;
  y: number;
  guides: SnapGuide[];
}

export function snapToGrid(value: number, gridSize = 20): number {
  if (gridSize <= 1) return Math.round(value);
  return Math.round(value / gridSize) * gridSize;
}

/**
 * Computes Figma/Excalidraw-style dynamic alignment snap guides against nearby sibling nodes.
 */
export function computeSnapGuides(
  draggingId: string,
  rawX: number,
  rawY: number,
  nodes: HostNode[],
  threshold = 8,
  gridSize = 0
): SnapResult {
  let snappedX = gridSize > 1 ? snapToGrid(rawX, gridSize) : rawX;
  let snappedY = gridSize > 1 ? snapToGrid(rawY, gridSize) : rawY;
  let bestDx = threshold + 1;
  let bestDy = threshold + 1;
  let xGuide: SnapGuide | null = null;
  let yGuide: SnapGuide | null = null;

  for (const n of nodes) {
    if (n.id === draggingId) continue;
    const dx = Math.abs(rawX - n.x);
    if (dx <= threshold && dx < bestDx) {
      bestDx = dx;
      snappedX = n.x;
      xGuide = { axis: 'x', coord: n.x, from: Math.min(rawY, n.y) - 36, to: Math.max(rawY, n.y) + 36 };
    }
    const dy = Math.abs(rawY - n.y);
    if (dy <= threshold && dy < bestDy) {
      bestDy = dy;
      snappedY = n.y;
      yGuide = { axis: 'y', coord: n.y, from: Math.min(rawX, n.x) - 36, to: Math.max(rawX, n.x) + 36 };
    }
  }

  const guides: SnapGuide[] = [];
  if (xGuide) guides.push(xGuide);
  if (yGuide) guides.push(yGuide);
  return { x: snappedX, y: snappedY, guides };
}

/**
 * Aligns or evenly distributes a set of selected nodes without mutating unselected nodes.
 */
export function alignSelectedNodes(nodes: HostNode[], selectedIds: string[], mode: AlignMode): HostNode[] {
  const idSet = new Set(selectedIds);
  const targets = nodes.filter((n) => idSet.has(n.id));
  if (targets.length < 2) return nodes;

  const xs = targets.map((n) => n.x);
  const ys = targets.map((n) => n.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const midX = Math.round((minX + maxX) / 2);
  const midY = Math.round((minY + maxY) / 2);

  const posMap = new Map<string, { x: number; y: number }>();
  if (mode === 'distributeH' && targets.length >= 3) {
    const sorted = [...targets].sort((a, b) => a.x - b.x);
    const step = (maxX - minX) / (sorted.length - 1);
    sorted.forEach((n, idx) => posMap.set(n.id, { x: Math.round(minX + idx * step), y: n.y }));
  } else if (mode === 'distributeV' && targets.length >= 3) {
    const sorted = [...targets].sort((a, b) => a.y - b.y);
    const step = (maxY - minY) / (sorted.length - 1);
    sorted.forEach((n, idx) => posMap.set(n.id, { x: n.x, y: Math.round(minY + idx * step) }));
  } else {
    for (const n of targets) {
      let x = n.x;
      let y = n.y;
      if (mode === 'left') x = minX;
      else if (mode === 'centerX') x = midX;
      else if (mode === 'right') x = maxX;
      else if (mode === 'top') y = minY;
      else if (mode === 'centerY') y = midY;
      else if (mode === 'bottom') y = maxY;
      posMap.set(n.id, { x, y });
    }
  }

  return nodes.map((n) => {
    const next = posMap.get(n.id);
    return next ? { ...n, x: next.x, y: next.y } : n;
  });
}

function classifyLayerTier(node: HostNode): number {
  if (node.team === 'red' || node.type === 'red_attacker') return 0;
  if (node.type === 'cdn_edge' || node.type === 'dns_root' || node.type === 'vpn_gateway') return 1;
  if (node.type === 'blue_firewall' || node.type === 'load_balancer') return 2;
  if (node.type === 'router' || node.type === 'switch') return 3;
  if (node.type === 'wifi_ap' || node.type === 'cellular_5g' || node.type === 'iot_hub') return 4;
  return 5;
}

/**
 * Subnet-grouped hierarchical auto-layout: arranges subnet zones left-to-right by lowest tier
 * and neatly stacks nodes inside each subnet by tier so subnet boxes never overlap awkwardly.
 */
export function computeLayeredAutoLayout(
  nodes: HostNode[],
  opts?: { startX?: number; startY?: number; colGap?: number; rowGap?: number }
): HostNode[] {
  if (nodes.length === 0) return nodes;
  const startX = opts?.startX ?? 120;
  const startY = opts?.startY ?? 120;
  const colGap = opts?.colGap ?? 220;
  const rowGap = opts?.rowGap ?? 140;

  const subnetGroups = new Map<string, HostNode[]>();
  for (const n of nodes) {
    const key = n.cidr || 'default';
    const list = subnetGroups.get(key) ?? [];
    list.push(n);
    subnetGroups.set(key, list);
  }

  // Order subnets by their minimum architectural tier (Red/Edge -> DMZ -> Core -> Servers).
  const orderedSubnets = [...subnetGroups.entries()].sort(([, a], [, b]) => {
    const minA = Math.min(...a.map(classifyLayerTier));
    const minB = Math.min(...b.map(classifyLayerTier));
    if (minA !== minB) return minA - minB;
    return a[0]!.name.localeCompare(b[0]!.name);
  });

  const posMap = new Map<string, { x: number; y: number }>();
  let curCol = 0;

  for (const [, group] of orderedSubnets) {
    const tierBuckets = new Map<number, HostNode[]>();
    for (const n of group) {
      const t = classifyLayerTier(n);
      const list = tierBuckets.get(t) ?? [];
      list.push(n);
      tierBuckets.set(t, list);
    }
    const orderedTiers = [...tierBuckets.keys()].sort((a, b) => a - b);
    const maxRows = Math.max(...orderedTiers.map((t) => tierBuckets.get(t)?.length ?? 0), 1);

    orderedTiers.forEach((tier, tierIdx) => {
      const colNodes = [...(tierBuckets.get(tier) ?? [])].sort((a, b) => a.name.localeCompare(b.name));
      const yOffset = Math.round(((maxRows - colNodes.length) * rowGap) / 2);
      colNodes.forEach((n, rowIdx) => {
        posMap.set(n.id, {
          x: startX + (curCol + tierIdx) * colGap,
          y: startY + yOffset + rowIdx * rowGap,
        });
      });
    });
    curCol += orderedTiers.length;
  }

  return nodes.map((n) => {
    const pos = posMap.get(n.id);
    return pos ? { ...n, x: pos.x, y: pos.y } : n;
  });
}

/**
 * Clones a selected subgraph (nodes + internal links) with fresh IDs, collision-free IPs,
 * synced primary NIC IP, unique MACs, unique key fingerprints, and offset coordinates.
 */
export function cloneSubgraph(
  nodes: HostNode[],
  links: NetworkLink[],
  selectedIds: string[],
  offsetX = 48,
  offsetY = 48
): { clonedNodes: HostNode[]; clonedLinks: NetworkLink[] } {
  const idSet = new Set(selectedIds);
  const srcNodes = nodes.filter((n) => idSet.has(n.id));
  if (srcNodes.length === 0) return { clonedNodes: [], clonedLinks: [] };

  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const usedIps = nodes.map((n) => n.ip);
  const idMap = new Map<string, string>();

  const clonedNodes: HostNode[] = srcNodes.map((n, idx) => {
    const newId = `${n.id}-cp-${stamp}-${idx}`;
    idMap.set(n.id, newId);
    const nextIp = n.ip.includes(':') ? n.ip : allocateNextIp(n.cidr, usedIps);
    usedIps.push(nextIp);
    const nextMac = generateMac(newId);
    const nextFp = generateMac(`fp-${newId}`).replace(/:/g, '').slice(0, 12);
    const cloned = structuredClone(n);
    if (cloned.interfaces && cloned.interfaces.length > 0 && cloned.interfaces[0]) {
      cloned.interfaces[0] = { ...cloned.interfaces[0], ip: nextIp, mac: nextMac };
    }
    return {
      ...cloned,
      id: newId,
      name: `${n.name}-copy`,
      ip: nextIp,
      mac: nextMac,
      keyFingerprint: nextFp,
      x: n.x + offsetX,
      y: n.y + offsetY,
    };
  });

  const clonedLinks: NetworkLink[] = links
    .filter((l) => idMap.has(l.sourceId) && idMap.has(l.targetId))
    .map((l, idx) => ({
      ...structuredClone(l),
      id: `${l.id}-cp-${stamp}-${idx}`,
      sourceId: idMap.get(l.sourceId)!,
      targetId: idMap.get(l.targetId)!,
    }));

  return { clonedNodes, clonedLinks };
}
