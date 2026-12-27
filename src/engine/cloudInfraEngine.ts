import { HostNode, NetworkLink, VpnTunnel } from './types';

/**
 * L4/L7 Load Balancer Backend Selection:
 * Picks the next healthy backend server connected to the LB (Round-Robin or Least CPU Load),
 * automatically skipping offline/quarantined servers.
 */
export function selectLoadBalancerBackend(
  lb: HostNode,
  nodes: HostNode[],
  links: NetworkLink[]
): { backend: HostNode; nextCursor: number } | null {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  let poolIds = lb.lbPoolNodeIds && lb.lbPoolNodeIds.length > 0 ? lb.lbPoolNodeIds : [];

  if (poolIds.length === 0) {
    // Auto-discover directly connected servers AND servers reachable through active non-blocking L2 switches.
    const activeLinks = links.filter((l) => l.active && !l.jammed && l.stpState !== 'blocking');
    const visited = new Set<string>([lb.id]);
    const queue: { id: string; depth: number }[] = [{ id: lb.id, depth: 0 }];
    const discovered: string[] = [];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur.depth >= 2) continue;
      for (const l of activeLinks) {
        const nextId = l.sourceId === cur.id ? l.targetId : l.targetId === cur.id ? l.sourceId : null;
        if (!nextId || visited.has(nextId)) continue;
        visited.add(nextId);
        const peer = nodeMap.get(nextId);
        if (!peer || peer.status === 'offline' || peer.status === 'quarantined') continue;
        if (peer.type === 'server') discovered.push(peer.id);
        else if (peer.type === 'switch') queue.push({ id: peer.id, depth: cur.depth + 1 });
      }
    }
    poolIds = discovered;
  }

  const healthy = poolIds
    .map((id) => nodeMap.get(id))
    .filter((n): n is HostNode => Boolean(n && n.status !== 'offline' && n.status !== 'quarantined'));

  if (healthy.length === 0) return null;

  if (lb.lbAlgorithm === 'least_load') {
    const best = [...healthy].sort((a, b) => a.cpuLoad - b.cpuLoad)[0];
    if (!best) return null;
    return { backend: best, nextCursor: lb.lbCursor ?? 0 };
  }

  const cursor = (lb.lbCursor ?? 0) % healthy.length;
  const chosen = healthy[cursor];
  if (!chosen) return null;
  return { backend: chosen, nextCursor: (cursor + 1) % healthy.length };
}

/**
 * CDN Edge Cache Evaluation:
 * Checks whether the requested resource key is cached at the CDN Edge PoP.
 */
export function evaluateCdnCache(
  cdnNode: HostNode,
  resourceKey: string
): { hit: boolean; updatedCache: string[] } {
  const cache = cdnNode.cdnCachedKeys || [];
  if (cache.includes(resourceKey)) {
    return { hit: true, updatedCache: cache };
  }
  return { hit: false, updatedCache: [resourceKey, ...cache].slice(0, 16) };
}

/**
 * Discover active Site-to-Site VPN Tunnels between paired VPN Gateways.
 */
export function discoverVpnTunnels(nodes: HostNode[]): VpnTunnel[] {
  const tunnels: VpnTunnel[] = [];
  const seen = new Set<string>();
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  for (const n of nodes) {
    if (n.type !== 'vpn_gateway' || !n.vpnPeerNodeId) continue;
    if (n.status === 'offline' || n.status === 'quarantined') continue;
    const peer = nodeMap.get(n.vpnPeerNodeId);
    if (!peer || peer.status === 'offline' || peer.status === 'quarantined') continue;
    if (peer.type !== 'vpn_gateway' && peer.type !== 'router' && peer.type !== 'blue_firewall') continue;
    const key = [n.id, peer.id].sort().join('::');
    if (seen.has(key)) continue;
    seen.add(key);
    tunnels.push({
      id: `vpn-${key}`,
      peerAId: n.id,
      peerBId: peer.id,
      cipher: n.vpnCipher || 'wireguard-noise',
      active: true,
    });
  }
  return tunnels;
}

/**
 * Check if a packet's path enters and exits a Site-to-Site VPN tunnel,
 * automatically encapsulating plaintext inside the VPN cipher over public ISP hops.
 */
export function findTraversedVpnTunnel(pathNodeIds: string[], tunnels: VpnTunnel[]): VpnTunnel | null {
  for (const t of tunnels) {
    if (!t.active) continue;
    if (pathNodeIds.includes(t.peerAId) && pathNodeIds.includes(t.peerBId)) {
      return t;
    }
  }
  return null;
}

/**
 * Build a hierarchical multi-tier DNS resolution chain (Root '.' -> TLD '.com' -> Authoritative Server)
 * with DNS Cache Poisoning & DNSSEC cryptographic validation.
 */
export function buildHierarchicalDnsPlan(
  domain: string,
  nodes: HostNode[],
  poisonedByRed: boolean
): {
  steps: { label: string; serverId: string; serverName: string; detail: string; poisoned?: boolean }[];
  resolvedIp: string;
  dnssecBlocked: boolean;
} {
  const onlineDnsNodes = nodes.filter(
    (n) => (n.type === 'dns_root' || n.type === 'server') && n.status !== 'offline' && n.status !== 'quarantined'
  );
  const rootDns =
    onlineDnsNodes.find((n) => n.dnsTier === 'root') ||
    onlineDnsNodes.find((n) => n.type === 'dns_root') ||
    onlineDnsNodes[0];
  const tldDns = onlineDnsNodes.find((n) => n.dnsTier === 'tld' && n.id !== rootDns?.id);
  const authSrv =
    onlineDnsNodes.find((n) => n.dnsTier === 'authoritative' && n.dnsRecords?.some((r) => r.domain === domain)) ||
    onlineDnsNodes.find((n) => n.type === 'dns_root' && n.dnsRecords?.some((r) => r.domain === domain)) ||
    onlineDnsNodes.find((n) => n.dnsRecords?.some((r) => r.domain === domain)) ||
    onlineDnsNodes.find((n) => n.dnsTier === 'authoritative') ||
    onlineDnsNodes.find((n) => n.type === 'server') ||
    rootDns;

  const legitIp = authSrv?.dnsRecords?.find((r) => r.domain === domain)?.ip || authSrv?.ip || '10.0.20.10';
  const redIp = nodes.find((n) => n.type === 'red_attacker')?.ip || '198.51.100.66';
  const dnssecProtected = Boolean(rootDns?.dnssecEnabled || authSrv?.dnssecEnabled);

  if (!rootDns) {
    return { steps: [], resolvedIp: legitIp, dnssecBlocked: false };
  }

  const tldSuffix = domain.split('.').pop() || 'com';
  const steps: { label: string; serverId: string; serverName: string; detail: string; poisoned?: boolean }[] = [
    {
      label: 'DNS Root (.)',
      serverId: rootDns.id,
      serverName: rootDns.name,
      detail: `Root Referral: .${tldSuffix} TLD NS -> ${tldDns ? tldDns.ip : rootDns.ip}`,
    },
  ];
  if (tldDns) {
    steps.push({
      label: `DNS TLD (.${tldSuffix})`,
      serverId: tldDns.id,
      serverName: tldDns.name,
      detail: `TLD Referral: ${domain} Auth NS -> ${authSrv ? authSrv.ip : tldDns.ip}`,
    });
  }

  if (poisonedByRed && !dnssecProtected) {
    steps.push({
      label: 'DNS Cache Poisoned!',
      serverId: rootDns.id,
      serverName: rootDns.name,
      detail: `[POISONED] Forged A record ${domain} -> ${redIp} (missing DNSSEC verification!)`,
      poisoned: true,
    });
    return { steps, resolvedIp: redIp, dnssecBlocked: false };
  }

  if (poisonedByRed && dnssecProtected) {
    steps.push({
      label: 'DNSSEC Rejected Poison',
      serverId: rootDns.id,
      serverName: rootDns.name,
      detail: `🛡️ DNSSEC RRSIG check failed; dropped forged record and fell back to authoritative ${domain} -> ${legitIp}`,
    });
    return { steps, resolvedIp: legitIp, dnssecBlocked: true };
  }

  if (authSrv && authSrv.id !== rootDns.id) {
    steps.push({
      label: 'DNS Authoritative',
      serverId: authSrv.id,
      serverName: authSrv.name,
      detail: `Authoritative A ${domain} -> ${legitIp} (DNSSEC=${dnssecProtected ? 'SIGNED' : 'OFF'})`,
    });
  }

  return { steps, resolvedIp: legitIp, dnssecBlocked: false };
}
