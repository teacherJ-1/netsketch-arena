import {
  BgpHijackEvent,
  BgpPeerConfig,
  BgpRelationship,
  BgpRouteEntry,
  HostNode,
  NetworkLink,
  RoaEntry,
  SubnetZone,
} from './types';
import { deriveMoreSpecificPrefix, ipToInt, isIpInCidr, parseCidr } from './subnet';

export interface BgpConvergenceResult {
  updatedNodes: HostNode[];
  updatesExchanged: number;
  hijackedRouters: number;
  rpkiRejectedCount: number;
  routeLeaksDetected: number;
  rtbhBlackholedCount: number;
  peerPairs: [string, string][];
}

const DEFAULT_LP_BY_REL: Record<BgpRelationship, number> = {
  customer: 200,
  peer: 100,
  provider: 50,
};

function findPeerConfig(node: HostNode, peerId: string): BgpPeerConfig | undefined {
  return node.bgpPeers?.find((p) => p.peerNodeId === peerId);
}

function matchesPrefixFilter(prefix: string, filterList?: string[]): boolean {
  if (!filterList || filterList.length === 0) return false;
  const p = parseCidr(prefix);
  return filterList.some((f) => {
    if (f === prefix) return true;
    const fp = parseCidr(f);
    return Boolean(p && fp && p.prefix >= fp.prefix && isIpInCidr(p.networkIp, f));
  });
}

/**
 * RFC 4271 eBGP Path-Vector Routing Engine + RFC 6811 RPKI ROV:
 * - LOCAL_PREF is NEVER leaked across eBGP AS boundaries (always reset to 100 on eBGP receipt)
 * - BGP Prefix Hijack uses authentic Sub-Prefix Hijack (/25 more-specific inside /24) or shorter AS-PATH
 * - Explicit deterministic ROA Registry derived from SubnetZone AS owners (never fragile array order)
 */
export function convergeBgpInternet(
  nodes: HostNode[],
  links: NetworkLink[],
  hijack: BgpHijackEvent | null = null,
  subnets: SubnetZone[] = [],
  explicitRoas: RoaEntry[] = []
): BgpConvergenceResult {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const activeLinks = links.filter((l) => l.active && !l.jammed && l.stpState !== 'blocking');

  const isBgpSpeaker = (n: HostNode) =>
    n.status !== 'offline' &&
    n.status !== 'quarantined' &&
    n.bgpEnabled !== false &&
    n.asNumber !== undefined &&
    (n.bgpEnabled === true ||
      n.type === 'router' ||
      n.type === 'vpn_gateway' ||
      n.type === 'blue_firewall' ||
      n.type === 'red_attacker');

  const speakers = nodes.filter(isBgpSpeaker);
  if (speakers.length === 0) {
    return {
      updatedNodes: nodes,
      updatesExchanged: 0,
      hijackedRouters: 0,
      rpkiRejectedCount: 0,
      routeLeaksDetected: 0,
      rtbhBlackholedCount: 0,
      peerPairs: [],
    };
  }

  // Deterministic ROA registry: explicit ROAs > SubnetZone AS assignments > non-red speaker defaults
  const redAsns = new Set<number>([65666]);
  for (const n of nodes) {
    if (n.team === 'red' && n.asNumber !== undefined) redAsns.add(n.asNumber);
  }
  const roas: RoaEntry[] = [...explicitRoas];
  const roaCovered = new Set(roas.map((r) => r.prefix));
  for (const sub of subnets) {
    if (sub.asNumber && !roaCovered.has(sub.cidr) && !redAsns.has(sub.asNumber)) {
      const parsed = parseCidr(sub.cidr);
      roas.push({ prefix: sub.cidr, originAs: sub.asNumber, maxLength: parsed?.prefix ?? 24 });
      roaCovered.add(sub.cidr);
    }
  }
  if (explicitRoas.length === 0) {
    for (const n of nodes) {
      if (n.team !== 'red' && n.asNumber !== undefined && !roaCovered.has(n.cidr)) {
        const parsed = parseCidr(n.cidr);
        roas.push({ prefix: n.cidr, originAs: n.asNumber, maxLength: parsed?.prefix ?? 24 });
        roaCovered.add(n.cidr);
      }
    }
  }

  function validateRpki(prefix: string, originAs: number): 'VALID' | 'INVALID' | 'UNKNOWN' {
    const p = parseCidr(prefix);
    if (!p) return 'UNKNOWN';
    let covered = false;
    for (const roa of roas) {
      const rp = parseCidr(roa.prefix);
      if (!rp) continue;
      // Check if announced prefix falls inside ROA block
      if (p.prefix >= rp.prefix && isIpInCidr(p.networkIp, roa.prefix)) {
        covered = true;
        const maxLen = roa.maxLength ?? rp.prefix;
        if (roa.originAs === originAs && p.prefix <= maxLen) {
          return 'VALID';
        }
      }
    }
    return covered ? 'INVALID' : 'UNKNOWN';
  }

  // Discover real BGP peer adjacencies
  const adj = new Map<string, string[]>();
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
    adj.get(l.sourceId)!.push(l.targetId);
    adj.get(l.targetId)!.push(l.sourceId);
  }

  const bgpPeers = new Map<string, HostNode[]>();
  const peerPairSet = new Set<string>();
  const peerPairs: [string, string][] = [];
  const speakerSet = new Set(speakers.map((s) => s.id));

  for (const sp of speakers) {
    const peers: HostNode[] = [];
    const seen = new Set<string>([sp.id]);
    const q = [sp.id];
    while (q.length > 0) {
      const cur = q.shift()!;
      for (const nxt of adj.get(cur) || []) {
        if (seen.has(nxt)) continue;
        seen.add(nxt);
        const peerNode = nodeMap.get(nxt);
        if (!peerNode) continue;
        if (speakerSet.has(nxt)) {
          peers.push(peerNode);
          const pk = [sp.id, peerNode.id].sort().join('::');
          if (!peerPairSet.has(pk)) {
            peerPairSet.add(pk);
            peerPairs.push([sp.id, peerNode.id]);
          }
        } else if (peerNode.type === 'switch') {
          q.push(nxt);
        }
      }
    }
    bgpPeers.set(sp.id, peers);
  }

  // Seed RIBs (preserving any pre-injected RTBH 65535:666 or custom BGP announcements.)
  const rib = new Map<string, Map<string, BgpRouteEntry>>();
  for (const sp of speakers) {
    const table = new Map<string, BgpRouteEntry>();
    const ownAs = sp.asNumber!;
    table.set(sp.cidr, {
      prefix: sp.cidr,
      originAs: ownAs,
      asPath: [ownAs],
      nextHopIp: '0.0.0.0',
      nextHopNodeId: sp.id,
      localPref: 100,
      rpkiStatus: validateRpki(sp.cidr, ownAs),
      learnedFromRelationship: 'customer',
    });

    // Preserve explicit locally-originated RTBH (65535:666) or injected announcements
    if (sp.bgpTable) {
      for (const existing of sp.bgpTable) {
        if (
          existing.communities?.includes('65535:666') ||
          (existing.nextHopIp === '0.0.0.0' && existing.prefix !== sp.cidr)
        ) {
          table.set(existing.prefix, { ...existing, learnedFromRelationship: 'customer' });
        }
      }
    }

    // Authentic RFC 4271 Sub-Prefix Hijack (/25 inside /24) — wins via Longest Prefix Match, NOT cross-AS localPref.
    if (hijack?.active && hijack.attackerId === sp.id) {
      const subPfx = hijack.subPrefix || deriveMoreSpecificPrefix(hijack.hijackedPrefix);
      table.set(subPfx, {
        prefix: subPfx,
        originAs: hijack.attackerAs,
        asPath: [hijack.attackerAs],
        nextHopIp: sp.ip,
        nextHopNodeId: sp.id,
        localPref: 100,
        rpkiStatus: validateRpki(subPfx, hijack.attackerAs),
        hijacked: true,
        learnedFromRelationship: 'customer',
      });
    }
    rib.set(sp.id, table);
  }

  let updatesExchanged = 0;
  const rpkiRejectedCount = new Set<string>();
  const routeLeaksDetected = new Set<string>();
  const rtbhBlackholedCount = new Set<string>();

  for (let round = 0; round < speakers.length + 2; round++) {
    let changed = false;
    for (const sp of speakers) {
      const myTable = rib.get(sp.id)!;
      for (const peer of bgpPeers.get(sp.id) || []) {
        const peerAs = peer.asNumber!;
        const peerTable = rib.get(peer.id)!;
        const isEbgp = peerAs !== sp.asNumber;
        const spExportCfg = findPeerConfig(sp, peer.id);
        const peerImportCfg = findPeerConfig(peer, sp.id);

        for (const route of myTable.values()) {
          if (route.nextHopNodeId === peer.id) continue;
          // RFC 4271 AS-PATH Loop Prevention (eBGP) & iBGP Split-Horizon / Route Reflector (RFC 4456)
          if (isEbgp && route.asPath.includes(peerAs)) continue;
          const existingPeerRoute = peerTable.get(route.prefix);
          // Protect locally originated prefixes from being overwritten by higher-LP external announcements.
          if (existingPeerRoute && existingPeerRoute.nextHopIp === '0.0.0.0' && existingPeerRoute.originAs === peerAs) {
            continue;
          }
          if (!isEbgp) {
            if (route.originatorId && route.originatorId === peer.id) continue;
            if (route.clusterList?.includes(peer.id)) continue;
            if (route.learnedVia === 'iBGP') {
              const fromClient = Boolean(findPeerConfig(sp, route.nextHopNodeId)?.isRouteReflectorClient);
              const toClient = Boolean(spExportCfg?.isRouteReflectorClient);
              // RFC 4456: iBGP routes are never re-advertised to iBGP peers unless speaker is an RR reflecting with >=1 client.
              if (!sp.bgpRouteReflector || (!fromClient && !toClient)) continue;
            }
          }

          // Export Prefix Deny & Route-Map Filters (exact or CIDR containment)
          if (matchesPrefixFilter(route.prefix, spExportCfg?.deniedPrefixes)) continue;
          if (matchesPrefixFilter(route.prefix, spExportCfg?.routeMapDenyPrefixes)) continue;
          if (
            spExportCfg?.routeMapAllowPrefixes &&
            spExportCfg.routeMapAllowPrefixes.length > 0 &&
            !matchesPrefixFilter(route.prefix, spExportCfg.routeMapAllowPrefixes)
          ) {
            continue;
          }

          // Gao-Rexford Valley-Free Export Rule:
          const isNonCustomerRoute =
            route.learnedFromRelationship === 'provider' || route.learnedFromRelationship === 'peer';
          const exportingToNonCustomer =
            spExportCfg?.relationship === 'provider' || spExportCfg?.relationship === 'peer';
          let isLeak = Boolean(route.leaked);
          if (isEbgp && isNonCustomerRoute && exportingToNonCustomer) {
            if (spExportCfg?.enforceValleyFree !== false) continue;
            isLeak = true;
            routeLeaksDetected.add(JSON.stringify([sp.id, peer.id, route.prefix, route.originAs]));
          }

          // Import Prefix Deny & Route-Map Filters on receiving peer
          if (matchesPrefixFilter(route.prefix, peerImportCfg?.deniedPrefixes)) continue;
          if (matchesPrefixFilter(route.prefix, peerImportCfg?.routeMapDenyPrefixes)) continue;
          if (
            peerImportCfg?.routeMapAllowPrefixes &&
            peerImportCfg.routeMapAllowPrefixes.length > 0 &&
            !matchesPrefixFilter(route.prefix, peerImportCfg.routeMapAllowPrefixes)
          ) {
            continue;
          }

          const rpkiStatus = validateRpki(route.prefix, route.originAs);
          if (peer.rpkiEnabled && rpkiStatus === 'INVALID') {
            rpkiRejectedCount.add(JSON.stringify([sp.id, peer.id, route.prefix, route.originAs]));
            continue;
          }

          // AS-PATH Prepending on eBGP export
          const prependCount = Math.max(0, Math.min(6, spExportCfg?.exportAsPathPrepend ?? 0));
          const prepended = prependCount > 0 ? Array(prependCount).fill(sp.asNumber!) : [];
          const newAsPath = isEbgp
            ? [...prepended, ...(route.asPath[0] === sp.asNumber ? [] : [sp.asNumber!]), ...route.asPath]
            : [...route.asPath];

          // Commercial Import LOCAL_PREF: strictly AS-local on eBGP, preserved across iBGP
          const importLp = isEbgp
            ? (peerImportCfg?.importLocalPref ??
              (peerImportCfg ? DEFAULT_LP_BY_REL[peerImportCfg.relationship] : 100))
            : route.localPref;

          const candidateMed = isEbgp ? (spExportCfg?.exportMed ?? 0) : (route.med ?? 0);

          // RTBH Blackhole Community (65535:666) scrubbing recognition
          const hasRtbh = Boolean(route.communities?.includes('65535:666'));
          const blackholed = Boolean(hasRtbh && peerImportCfg?.acceptRtbhCommunity === true);
          if (blackholed) rtbhBlackholedCount.add(JSON.stringify([sp.id, peer.id, route.prefix, route.originAs]));

          const isReflectedIbgp = !isEbgp && route.learnedVia === 'iBGP' && Boolean(sp.bgpRouteReflector);
          const preserveReflectedNh = isReflectedIbgp && route.nextHopIp !== '0.0.0.0';
          const candidate: BgpRouteEntry = {
            prefix: route.prefix,
            originAs: route.originAs,
            asPath: newAsPath,
            nextHopIp: preserveReflectedNh ? route.nextHopIp : sp.ip,
            nextHopNodeId: preserveReflectedNh ? route.nextHopNodeId : sp.id,
            localPref: importLp,
            med: candidateMed,
            learnedVia: isEbgp ? 'eBGP' : 'iBGP',
            originatorId: !isEbgp ? (route.originatorId ?? sp.id) : undefined,
            clusterList: isReflectedIbgp ? [...(route.clusterList ?? []), sp.id] : undefined,
            rpkiStatus,
            hijacked: route.hijacked,
            communities: route.communities ? [...route.communities] : undefined,
            blackholed,
            learnedFromRelationship: isEbgp
              ? (peerImportCfg?.relationship || route.learnedFromRelationship)
              : route.learnedFromRelationship,
            leaked: isLeak || undefined,
          };

          const existing = peerTable.get(route.prefix);
          const sameNeighborAs = Boolean(existing && existing.asPath[0] === candidate.asPath[0]);
          const candMedVal = candidate.med ?? 0;
          const existMedVal = existing?.med ?? 0;
          const candEbgpRank = candidate.learnedVia === 'eBGP' ? 1 : 0;
          const existEbgpRank = existing?.learnedVia === 'eBGP' ? 1 : 0;
          const medTied = !sameNeighborAs || candMedVal === existMedVal;
          const isBetter =
            !existing ||
            candidate.localPref > existing.localPref ||
            (candidate.localPref === existing.localPref && candidate.asPath.length < existing.asPath.length) ||
            (candidate.localPref === existing.localPref &&
              candidate.asPath.length === existing.asPath.length &&
              sameNeighborAs &&
              candMedVal < existMedVal) ||
            (candidate.localPref === existing.localPref &&
              candidate.asPath.length === existing.asPath.length &&
              medTied &&
              candEbgpRank > existEbgpRank) ||
            (candidate.localPref === existing.localPref &&
              candidate.asPath.length === existing.asPath.length &&
              medTied &&
              candEbgpRank === existEbgpRank &&
              (candidate.nextHopIp.includes(':') || existing.nextHopIp.includes(':')
                ? candidate.nextHopIp.localeCompare(existing.nextHopIp) < 0
                : ipToInt(candidate.nextHopIp) < ipToInt(existing.nextHopIp)));

          if (isBetter) {
            peerTable.set(route.prefix, candidate);
            updatesExchanged += 1;
            changed = true;
          }
        }
      }
    }
    if (!changed) break;
  }

  let hijackedRouters = 0;
  const updatedNodes = nodes.map((n) => {
    const table = rib.get(n.id);
    if (!table) return n;
    const entries = Array.from(table.values());
    if (entries.some((e) => e.hijacked && n.id !== hijack?.attackerId)) {
      hijackedRouters += 1;
    }
    return { ...n, bgpEnabled: true, bgpTable: entries };
  });

  return {
    updatedNodes,
    updatesExchanged,
    hijackedRouters,
    rpkiRejectedCount: rpkiRejectedCount.size,
    routeLeaksDetected: routeLeaksDetected.size,
    rtbhBlackholedCount: rtbhBlackholedCount.size,
    peerPairs,
  };
}
