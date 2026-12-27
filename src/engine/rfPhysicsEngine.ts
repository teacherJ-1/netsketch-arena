import { HostNode, MediumType, RfWall } from './types';
import { MEDIUM_CATALOG } from './catalog';

export interface RfLinkMetrics {
  distancePx: number;
  fsplDb: number;
  wallLossDb: number;
  intersectedWallIds: string[];
  rssiDbm: number;
  reachable: boolean;
  effectiveBandwidthMbps: number;
  effectiveLossRate: number;
  channelConflict: boolean;
}

function orientation(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const val = (by - ay) * (cx - bx) - (bx - ax) * (cy - by);
  if (Math.abs(val) < 1e-6) return 0; // collinear
  return val > 0 ? 1 : 2;
}

function onSegment(ax: number, ay: number, bx: number, by: number, px: number, py: number): boolean {
  return (
    px <= Math.max(ax, bx) + 1e-6 &&
    px >= Math.min(ax, bx) - 1e-6 &&
    py <= Math.max(ay, by) + 1e-6 &&
    py >= Math.min(ay, by) - 1e-6
  );
}

/**
 * Exact 2D line segment intersection handling general crossing AND degenerate collinear / endpoint cases.
 */
export function segmentsIntersect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number
): boolean {
  const o1 = orientation(x1, y1, x2, y2, x3, y3);
  const o2 = orientation(x1, y1, x2, y2, x4, y4);
  const o3 = orientation(x3, y3, x4, y4, x1, y1);
  const o4 = orientation(x3, y3, x4, y4, x2, y2);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && onSegment(x1, y1, x2, y2, x3, y3)) return true;
  if (o2 === 0 && onSegment(x1, y1, x2, y2, x4, y4)) return true;
  if (o3 === 0 && onSegment(x3, y3, x4, y4, x1, y1)) return true;
  if (o4 === 0 && onSegment(x3, y3, x4, y4, x2, y2)) return true;
  return false;
}

export function evaluateRfPropagation(
  a: { x: number; y: number },
  b: { x: number; y: number },
  medium: MediumType,
  walls: RfWall[],
  channelConflict = false
): RfLinkMetrics {
  const meta = MEDIUM_CATALOG[medium];
  const distancePx = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  const meters = Math.max(0.5, distancePx / 10);

  const txPowerDbm = medium === 'cellular_5g' ? 28 : medium === 'lorawan' ? 20 : medium === 'wifi_6' ? 18 : 8;
  const freqMhz = Math.max(868, meta.freqGhz * 1000);
  // ITU-R P.525 Free-Space Path Loss: 20*log10(d_m) + 20*log10(f_MHz) - 27.55
  const fsplDb = Math.max(24, 20 * Math.log10(meters) + 20 * Math.log10(freqMhz) - 27.55);
  const freqWallFactor = medium === 'lorawan' ? 0.6 : medium === 'wifi_6' ? 1.05 : 0.9;

  let wallLossDb = 0;
  const intersectedWallIds: string[] = [];
  for (const w of walls) {
    if (segmentsIntersect(a.x, a.y, b.x, b.y, w.x1, w.y1, w.x2, w.y2)) {
      intersectedWallIds.push(w.id);
      wallLossDb += w.attenuationDb * freqWallFactor;
    }
  }

  const conflictPenaltyDb = channelConflict ? 8 : 0;
  const rssiDbm = Math.round(txPowerDbm - fsplDb - wallLossDb - conflictPenaltyDb);
  const minSensitivityDbm = medium === 'lorawan' ? -115 : medium === 'cellular_5g' ? -102 : -90;
  const reachable = rssiDbm >= minSensitivityDbm;

  const quality = Math.max(0.05, Math.min(1, (rssiDbm - minSensitivityDbm) / 52));
  const effectiveBandwidthMbps = Number(Math.max(0.02, meta.bandwidthMbps * quality).toFixed(2));
  const effectiveLossRate = Number(
    Math.min(0.85, meta.lossRate + (1 - quality) * 0.25 + (channelConflict ? 0.08 : 0)).toFixed(3)
  );

  return {
    distancePx: Math.round(distancePx),
    fsplDb: Math.round(fsplDb),
    wallLossDb: Math.round(wallLossDb),
    intersectedWallIds,
    rssiDbm,
    reachable,
    effectiveBandwidthMbps,
    effectiveLossRate,
    channelConflict,
  };
}

export function hasChannelConflict(node: HostNode, allNodes: HostNode[]): boolean {
  if (!node.wirelessRadius || !node.wirelessMedium) return false;
  const myMeta = MEDIUM_CATALOG[node.wirelessMedium];
  if (!myMeta.wireless) return false;
  for (const other of allNodes) {
    if (other.id === node.id || !other.wirelessRadius || !other.wirelessMedium) continue;
    if (other.status === 'offline' || other.status === 'quarantined') continue;
    const otherMeta = MEDIUM_CATALOG[other.wirelessMedium];
    if (!otherMeta.wireless) continue;
    const dist = Math.hypot(node.x - other.x, node.y - other.y);
    if (dist < (node.wirelessRadius + other.wirelessRadius) * 0.72) {
      const sameBand = Math.abs(myMeta.freqGhz - otherMeta.freqGhz) < 0.2;
      const both24g = Math.abs(myMeta.freqGhz - 2.4) < 0.15 && Math.abs(otherMeta.freqGhz - 2.4) < 0.15;
      if (node.wifiChannel !== undefined && other.wifiChannel !== undefined) {
        if (node.wifiChannel === other.wifiChannel) return true;
        // 2.4 GHz channels overlap if separated by fewer than 5 channels (non-overlapping: 1, 6, 11).
        if (both24g && Math.abs(node.wifiChannel - other.wifiChannel) < 5) return true;
      } else if (sameBand) {
        return true;
      }
    }
  }
  return false;
}
