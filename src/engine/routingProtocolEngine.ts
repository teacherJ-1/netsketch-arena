import { HostNode, NetworkLink, OspfLsaEntry, RouteEntry } from './types';

export { computeStpTopology, updateSwitchMacTable } from './stpEngine';
export { applyDnatForwarding, recordNatTranslation } from './natEngine';

function getInterfaceOspfArea(node: HostNode | undefined, ifId?: string): number {
  if (!node) return 0;
  if (ifId && node.interfaces) {
    const nic = node.interfaces.find((x) => x.id === ifId || x.name === ifId);
    if (nic && typeof nic.ospfArea === 'number') return nic.ospfArea;
  }
  return node.ospfArea ?? 0;
}

function getNodeOspfAreas(node: HostNode | undefined): Set<number> {
  const areas = new Set<number>([node?.ospfArea ?? 0]);
  for (const nic of node?.interfaces ?? []) {
    if (nic.status !== 'DOWN' && typeof nic.ospfArea === 'number') areas.add(nic.ospfArea);
  }
  return areas;
}

/**
 * RFC 2328 Multi-Area OSPF link-state routing engine (preserves manual Static routes).
 */
export function convergeOspfNetwork(
  nodes: HostNode[],
  links: NetworkLink[]
): { updatedNodes: HostNode[]; lsasFlooded: number } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const activeLinks = links.filter((l) => l.active && !l.jammed && l.stpState !== 'blocking');

  const adj = new Map<string, { to: string; link: NetworkLink }[]>();
  for (const l of activeLinks) {
    const a = nodeMap.get(l.sourceId);
    const b = nodeMap.get(l.targetId);
    if (!a || !b) continue;
    if (
      a.status === 'offline' ||
      a.status === 'quarantined' ||
      b.status === 'offline' ||
      b.status === 'quarantined'
    )
      continue;
    if (!adj.has(l.sourceId)) adj.set(l.sourceId, []);
    if (!adj.has(l.targetId)) adj.set(l.targetId, []);
    adj.get(l.sourceId)!.push({ to: l.targetId, link: l });
    adj.get(l.targetId)!.push({ to: l.sourceId, link: l });
  }

  const isL3Router = (n: HostNode) =>
    (n.type === 'router' ||
      n.type === 'blue_firewall' ||
      n.type === 'cellular_5g' ||
      n.type === 'vpn_gateway' ||
      n.type === 'iot_hub' ||
      n.type === 'load_balancer' ||
      n.type === 'cdn_edge') &&
    n.status !== 'offline' &&
    n.status !== 'quarantined' &&
    n.ospfEnabled !== false;

  const routers = nodes.filter(isL3Router);
  if (routers.length === 0) return { updatedNodes: nodes, lsasFlooded: 0 };

  const routerIds = new Set(routers.map((r) => r.id));
  const now = Date.now();

  const lsaMap = new Map<string, OspfLsaEntry>();
  const lsaNetAreas = new Map<string, Map<string, number>>();
  for (const r of routers) {
    const connectedCidrs = new Set<string>([r.cidr]);
    const netAreas = new Map<string, number>([[r.cidr, r.ospfArea ?? 0]]);
    for (const nic of r.interfaces ?? []) {
      if (nic.status !== 'DOWN' && nic.cidr) {
        connectedCidrs.add(nic.cidr);
        netAreas.set(nic.cidr, nic.ospfArea ?? r.ospfArea ?? 0);
      }
    }
    const neighborCosts = new Map<string, { id: string; name: string; cost: number }>();

    const visited = new Set<string>([r.id]);
    const queue: { id: string; cost: number; vlanId: number }[] = [{ id: r.id, cost: 0, vlanId: r.vlanId }];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const e of adj.get(cur.id) || []) {
        const peer = nodeMap.get(e.to);
        if (!peer) continue;
        if (r.asNumber !== undefined && peer.asNumber !== undefined && peer.asNumber !== r.asNumber) continue;
        if (
          e.link.portMode === 'trunk' &&
          e.link.allowedVlans &&
          e.link.allowedVlans.length > 0 &&
          !e.link.allowedVlans.includes(cur.vlanId)
        ) {
          continue;
        }
        // 100 Gbps OSPF reference bandwidth so 10G Fiber (cost 10) clearly beats 1G Ethernet (cost 100).
        const hopCost = e.link.ospfCost ?? Math.max(1, Math.round(100000 / Math.max(1, e.link.bandwidthMbps)));
        if (routerIds.has(peer.id) && peer.id !== r.id) {
          const totalCost = cur.cost + hopCost;
          const prev = neighborCosts.get(peer.id);
          if (!prev || totalCost < prev.cost) {
            neighborCosts.set(peer.id, { id: peer.id, name: peer.name, cost: totalCost });
          }
          continue;
        }
        // Never falsely claim a non-OSPF L3 gateway/BGP peer or foreign-AS node's remote subnet as Connected ('C').
        const isPeerL3Gateway =
          peer.type === 'router' ||
          peer.type === 'blue_firewall' ||
          peer.type === 'vpn_gateway' ||
          peer.type === 'cellular_5g' ||
          peer.type === 'iot_hub' ||
          peer.type === 'red_attacker';
        if (isPeerL3Gateway) {
          continue;
        }
        connectedCidrs.add(peer.cidr);
        if (!netAreas.has(peer.cidr)) netAreas.set(peer.cidr, r.ospfArea ?? 0);
        if (!visited.has(peer.id) && (peer.type === 'switch' || peer.type === 'wifi_ap')) {
          visited.add(peer.id);
          queue.push({ id: peer.id, cost: cur.cost + hopCost, vlanId: e.link.vlanId ?? peer.vlanId });
        }
      }
    }

    lsaNetAreas.set(r.id, netAreas);
    lsaMap.set(r.id, {
      routerId: r.id,
      routerName: r.name,
      networks: Array.from(connectedCidrs),
      neighbors: Array.from(neighborCosts.values()),
      seqNum: (r.ospfLsdb?.[0]?.seqNum ?? 0) + 1,
      updatedAt: now,
    });
  }

  // Multi-Area OSPF (RFC 2328): Per-Interface Area ABR detection + Area 0 Backbone + Stub Area 0.0.0.0/0 + ECMP.
  const areaOf = (id: string) => nodeMap.get(id)?.ospfArea ?? 0;

  // Identify Area Border Routers (ABRs): either per-interface multi-area (e.g. eth0=Area 0, eth1=Area 1)
  // or bordering Area 0 and a non-zero area neighbor.
  const abrIds = new Set<string>();
  for (const r of routers) {
    const ownAreas = getNodeOspfAreas(r);
    if (ownAreas.has(0) && ownAreas.size > 1) {
      abrIds.add(r.id);
      continue;
    }
    const rArea = areaOf(r.id);
    const lsa = lsaMap.get(r.id);
    if (!lsa) continue;
    const neighborAreas = new Set(lsa.neighbors.map((nb) => areaOf(nb.id)));
    if (rArea === 0 && Array.from(neighborAreas).some((a) => a !== 0)) {
      abrIds.add(r.id);
    } else if (rArea !== 0 && neighborAreas.has(0)) {
      abrIds.add(r.id);
    }
  }

  let lsasFlooded = 0;
  const updatedMap = new Map<string, HostNode>();

  for (const r of routers) {
    const myArea = areaOf(r.id);
    const isStub = Boolean(r.ospfStubArea && myArea !== 0);

    // Dijkstra tracking ALL equal-cost first-hops for true ECMP.
    // Enforce RFC 2328 Area 0 Transit rule: paths may only cross areas through Area 0 (never Area X <-> Area Y directly.)
    const dist = new Map<string, number>([[r.id, 0]]);
    const firstHops = new Map<string, Set<string>>();
    const crossedArea = new Map<string, boolean>([[r.id, false]]);
    const visited = new Set<string>();

    while (true) {
      let best: string | null = null;
      let bestDist = Infinity;
      for (const [id, d] of dist.entries()) {
        if (!visited.has(id) && d < bestDist) {
          best = id;
          bestDist = d;
        }
      }
      if (!best) break;
      visited.add(best);
      const lsa = lsaMap.get(best);
      if (!lsa) continue;
      const curArea = areaOf(best);

      for (const nb of lsa.neighbors) {
        const directLink = activeLinks.find(
          (l) => (l.sourceId === best && l.targetId === nb.id) || (l.sourceId === nb.id && l.targetId === best)
        );
        const bestIf = directLink ? (directLink.sourceId === best ? directLink.sourceIfId : directLink.targetIfId) : undefined;
        const nbIf = directLink ? (directLink.sourceId === nb.id ? directLink.sourceIfId : directLink.targetIfId) : undefined;
        const curIfArea = getInterfaceOspfArea(nodeMap.get(best), bestIf);
        const nbIfArea = getInterfaceOspfArea(nodeMap.get(nb.id), nbIf);
        const bestHasArea0 = getNodeOspfAreas(nodeMap.get(best)).has(0);
        const nbHasArea0 = getNodeOspfAreas(nodeMap.get(nb.id)).has(0);
        // RFC 2328 Area 0 Transit constraint: direct Area X <-> Area Y (both non-zero) forbidden unless one is an ABR with Area 0.
        if (curIfArea !== nbIfArea && curIfArea !== 0 && nbIfArea !== 0 && !bestHasArea0 && !nbHasArea0) continue;
        // RFC 2328 E-bit Stub Area mismatch prevents adjacency within the same non-zero area (unless peer is an ABR).
        const bestNode = nodeMap.get(best);
        const nbNode = nodeMap.get(nb.id);
        if (
          curIfArea === nbIfArea &&
          curIfArea !== 0 &&
          !abrIds.has(best) &&
          !abrIds.has(nb.id) &&
          Boolean(bestNode?.ospfStubArea) !== Boolean(nbNode?.ospfStubArea)
        ) {
          continue;
        }
        const alt = bestDist + nb.cost;
        const prevD = dist.get(nb.id) ?? Infinity;
        const stepFirstHops = best === r.id ? [nb.id] : Array.from(firstHops.get(best) || []);
        const nowCrossed = Boolean(crossedArea.get(best)) || curIfArea !== nbIfArea || curArea !== nbIfArea;

        if (alt < prevD) {
          dist.set(nb.id, alt);
          firstHops.set(nb.id, new Set(stepFirstHops));
          crossedArea.set(nb.id, nowCrossed);
        } else if (alt === prevD) {
          const existingSet = firstHops.get(nb.id) || new Set<string>();
          for (const fh of stepFirstHops) existingSet.add(fh);
          firstHops.set(nb.id, existingSet);
        }
      }
    }

    const reachableLsas: OspfLsaEntry[] = [];
    const routesByKey = new Map<string, RouteEntry>();

    // Preserve user-configured manual Static ('S') routes
    for (const existing of r.routes) {
      if (existing.proto === 'S') {
        routesByKey.set(`S::${existing.destinationCidr}::${existing.nextHop}`, existing);
      }
    }

    // Connected routes ('C')
    const myLsa = lsaMap.get(r.id)!;
    for (const cidr of myLsa.networks) {
      routesByKey.set(`C::${cidr}`, {
        destinationCidr: cidr,
        nextHop: '0.0.0.0',
        interfaceName: 'eth0',
        metric: 0,
        proto: 'C',
      });
    }

    // Learned OSPF routes ('O' intra-area strictly preferred over 'O IA' inter-area per RFC 2328 §16.4).
    const bestProtoRankPerNet = new Map<string, number>();
    const bestMetricPerNet = new Map<string, number>();
    const bestEntriesPerNet = new Map<string, RouteEntry[]>();
    let nearestAbrMetric = Infinity;
    let nearestAbrNextHops: string[] = [];

    for (const rid of visited) {
      const lsa = lsaMap.get(rid);
      if (!lsa) continue;
      reachableLsas.push(lsa);
      if (rid === r.id) continue;

      const metric = dist.get(rid) ?? 10;
      const nhList = Array.from(firstHops.get(rid) || []);
      const baseInterArea = areaOf(rid) !== myArea || Boolean(crossedArea.get(rid));

      if (abrIds.has(rid) && metric < nearestAbrMetric && nhList.length > 0) {
        nearestAbrMetric = metric;
        nearestAbrNextHops = nhList;
      }

      const netAreaMap = lsaNetAreas.get(rid);
      for (const net of lsa.networks) {
        if (routesByKey.has(`C::${net}`)) continue;
        const netArea = netAreaMap?.get(net) ?? areaOf(rid);
        const isInterArea = baseInterArea || netArea !== myArea;
        // Stub Area suppresses specific Inter-Area ('O IA') routes and uses a single 0.0.0.0/0 summary via ABR.
        if (isStub && isInterArea) continue;

        const protoRank = isInterArea ? 1 : 2;
        const prevRank = bestProtoRankPerNet.get(net) ?? 0;
        const prevMetric = bestMetricPerNet.get(net) ?? Infinity;
        if (protoRank < prevRank) continue;
        if (protoRank === prevRank && metric > prevMetric) continue;

        const proto: RouteEntry['proto'] = isInterArea ? 'O IA' : 'O';
        const candidates: RouteEntry[] = nhList.map((nhId) => {
          const nhNode = nodeMap.get(nhId);
          return {
            destinationCidr: net,
            nextHop: nhNode ? nhNode.ip : r.gateway,
            interfaceName: 'ospf0',
            metric,
            proto,
          };
        });

        if (protoRank > prevRank || metric < prevMetric) {
          bestProtoRankPerNet.set(net, protoRank);
          bestMetricPerNet.set(net, metric);
          bestEntriesPerNet.set(net, candidates);
        } else {
          const prevList = bestEntriesPerNet.get(net) || [];
          for (const c of candidates) {
            if (!prevList.some((p) => p.nextHop === c.nextHop)) prevList.push(c);
          }
          bestEntriesPerNet.set(net, prevList);
        }
      }
    }

    for (const [net, entries] of bestEntriesPerNet.entries()) {
      for (const entry of entries) {
        routesByKey.set(`${entry.proto}::${net}::${entry.nextHop}`, entry);
      }
    }

    // Stub Area default summary route 0.0.0.0/0 via nearest ABR
    if (isStub && nearestAbrNextHops.length > 0) {
      for (const nhId of nearestAbrNextHops) {
        const nhNode = nodeMap.get(nhId);
        if (!nhNode) continue;
        routesByKey.set(`O IA::0.0.0.0/0::${nhNode.ip}`, {
          destinationCidr: '0.0.0.0/0',
          nextHop: nhNode.ip,
          interfaceName: 'ospf0',
          metric: nearestAbrMetric + 1,
          proto: 'O IA',
        });
      }
    }

    lsasFlooded += Math.max(0, reachableLsas.length - 1);
    updatedMap.set(r.id, {
      ...r,
      ospfEnabled: true,
      ospfArea: myArea,
      ospfLsdb: reachableLsas,
      routes: Array.from(routesByKey.values()),
    });
  }

  return {
    updatedNodes: nodes.map((n) => updatedMap.get(n.id) ?? n),
    lsasFlooded,
  };
}
