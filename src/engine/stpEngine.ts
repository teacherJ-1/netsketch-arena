import { HostNode, MacTableEntry, NetworkLink, StpSummary } from './types';

/**
 * IEEE 802.1D / RSTP Spanning Tree Protocol with bandwidth-weighted path cost
 * (port cost = 10000 / bandwidthMbps). Blocks redundant switch loops unless a
 * switch explicitly disables STP, which produces a broadcast storm.
 */
export function computeStpTopology(
  nodes: HostNode[],
  links: NetworkLink[]
): { links: NetworkLink[]; summary: StpSummary } {
  const switches = nodes.filter(
    (n) => n.type === 'switch' && n.status !== 'offline' && n.status !== 'quarantined'
  );
  if (switches.length < 2) {
    return {
      links: links.map((l) => ({ ...l, stpState: 'forwarding' })),
      summary: {
        rootBridgeId: switches[0]?.id ?? null,
        rootBridgeName: switches[0]?.name ?? 'No Switch',
        blockedLinkIds: [],
        loopDetected: false,
      },
    };
  }

  const switchIds = new Set(switches.map((s) => s.id));
  const sorted = [...switches].sort((a, b) => {
    const pa = a.bridgePriority ?? 32768;
    const pb = b.bridgePriority ?? 32768;
    if (pa !== pb) return pa - pb;
    return a.mac.localeCompare(b.mac);
  });
  const root = sorted[0]!;

  const swAdj = new Map<string, { to: string; linkId: string; cost: number }[]>();
  const swLinkIds = new Set<string>();
  for (const l of links) {
    if (!l.active || l.jammed) continue;
    if (switchIds.has(l.sourceId) && switchIds.has(l.targetId)) {
      swLinkIds.add(l.id);
      const portCost = Math.max(1, Math.round(10000 / Math.max(1, l.bandwidthMbps)));
      if (!swAdj.has(l.sourceId)) swAdj.set(l.sourceId, []);
      if (!swAdj.has(l.targetId)) swAdj.set(l.targetId, []);
      swAdj.get(l.sourceId)!.push({ to: l.targetId, linkId: l.id, cost: portCost });
      swAdj.get(l.targetId)!.push({ to: l.sourceId, linkId: l.id, cost: portCost });
    }
  }

  const visited = new Set<string>();
  const treeLinks = new Set<string>();

  const runSptFrom = (startId: string) => {
    const dist = new Map<string, number>([[startId, 0]]);
    const parentLink = new Map<string, string>();
    const localVisited = new Set<string>();

    while (true) {
      let u: string | null = null;
      let bestD = Infinity;
      for (const [id, d] of dist.entries()) {
        if (!localVisited.has(id) && d < bestD) {
          bestD = d;
          u = id;
        }
      }
      if (!u) break;
      localVisited.add(u);
      visited.add(u);
      if (parentLink.has(u)) treeLinks.add(parentLink.get(u)!);

      for (const e of swAdj.get(u) || []) {
        if (localVisited.has(e.to)) continue;
        const alt = bestD + e.cost;
        if (alt < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, alt);
          parentLink.set(e.to, e.linkId);
        }
      }
    }
  };

  runSptFrom(root.id);
  for (const sw of sorted) {
    if (!visited.has(sw.id)) runSptFrom(sw.id);
  }

  const blockedLinkIds: string[] = [];
  const stormLinkIds: string[] = [];
  const stormNodeSet = new Set<string>();
  const swMap = new Map(switches.map((s) => [s.id, s]));

  for (const id of swLinkIds) {
    if (!treeLinks.has(id)) {
      const lnk = links.find((x) => x.id === id);
      const a = lnk ? swMap.get(lnk.sourceId) : undefined;
      const b = lnk ? swMap.get(lnk.targetId) : undefined;
      if (a?.stpDisabled || b?.stpDisabled) {
        stormLinkIds.push(id);
        if (a) stormNodeSet.add(a.id);
        if (b) stormNodeSet.add(b.id);
      } else {
        blockedLinkIds.push(id);
      }
    }
  }
  const blockedSet = new Set(blockedLinkIds);
  const broadcastStorm = stormLinkIds.length > 0;

  return {
    links: links.map((l) => ({
      ...l,
      stpState: blockedSet.has(l.id) ? 'blocking' : 'forwarding',
    })),
    summary: {
      rootBridgeId: root.id,
      rootBridgeName: root.name,
      blockedLinkIds,
      loopDetected: blockedLinkIds.length > 0 || broadcastStorm,
      broadcastStorm,
      stormNodeIds: Array.from(stormNodeSet),
    },
  };
}

export function updateSwitchMacTable(
  existing: MacTableEntry[] | undefined,
  mac: string,
  peerNodeId: string,
  peerName: string,
  vlanId: number
): MacTableEntry[] {
  const list = existing ? [...existing] : [];
  const filtered = list.filter((e) => e.mac !== mac);
  filtered.unshift({ mac, peerNodeId, peerName, vlanId, learnedAt: Date.now() });
  return filtered.slice(0, 24);
}
