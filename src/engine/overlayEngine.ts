import { HostNode, OverlayTunnel } from './types';

export interface ActiveOverlayMatch {
  tunnel: OverlayTunnel;
  ingressNodeId: string;
  egressNodeId: string;
  encapLabel: string;
}

/**
 * Discovers active VXLAN (RFC 7348, UDP/4789, 24-bit VNI) and MPLS (RFC 3031, 20-bit Label)
 * overlay tunnels configured across nodes.
 */
export function discoverOverlayTunnels(nodes: HostNode[]): OverlayTunnel[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const tunnels: OverlayTunnel[] = [];
  const seen = new Set<string>();

  for (const n of nodes) {
    if (n.status === 'offline' || n.status === 'quarantined') continue;
    for (const t of n.overlayTunnels ?? []) {
      if (!t.active) continue;
      const peer = nodeMap.get(t.peerNodeId);
      if (!peer || peer.status === 'offline' || peer.status === 'quarantined') continue;
      const pairKey = [n.id, peer.id].sort().join('<->') + `:${t.type}:${t.vniOrLabel}`;
      if (seen.has(pairKey)) continue;
      seen.add(pairKey);
      tunnels.push({
        ...t,
        localVtepIp: t.localVtepIp || n.ip,
        remoteVtepIp: t.remoteVtepIp || peer.ip,
      });
    }
  }
  return tunnels;
}

/** Check whether a routed hop path traverses a configured VXLAN or MPLS overlay tunnel. */
export function findTraversedOverlayTunnel(
  pathNodeIds: string[],
  nodes: HostNode[]
): ActiveOverlayMatch | null {
  if (pathNodeIds.length < 2) return null;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const posMap = new Map(pathNodeIds.map((id, idx) => [id, idx]));

  for (let i = 0; i < pathNodeIds.length; i++) {
    const cur = nodeMap.get(pathNodeIds[i]!);
    if (!cur?.overlayTunnels?.length) continue;
    for (const t of cur.overlayTunnels) {
      if (!t.active) continue;
      const peerIdx = posMap.get(t.peerNodeId);
      if (peerIdx === undefined || peerIdx <= i) continue;
      const encapLabel =
        t.type === 'vxlan'
          ? `VXLAN VNI=${t.vniOrLabel & 0xffffff} (UDP/4789 VTEP ${t.localVtepIp || cur.ip}→${t.remoteVtepIp || nodeMap.get(t.peerNodeId)?.ip || ''})`
          : `MPLS Label=${t.vniOrLabel & 0xfffff} (LSP ${cur.name}→${nodeMap.get(t.peerNodeId)?.name || t.peerNodeId})`;
      return {
        tunnel: t,
        ingressNodeId: cur.id,
        egressNodeId: t.peerNodeId,
        encapLabel,
      };
    }
  }
  return null;
}
