import { HostNode, NatEntry } from './types';
import { isIpInCidr } from './subnet';

/**
 * RFC 1918 SNAT/PAT translation covering 10.0.0.0/8, 172.16.0.0/12, and 192.168.0.0/16
 * with collision-free external port allocation per 5-tuple.
 */
export function recordNatTranslation(
  router: HostNode,
  srcIp: string,
  srcPort: number,
  dstIp: string,
  dstPort: number,
  protocol: string
): { natPublicIp: string; natTable: NatEntry[] } | null {
  if (!router.natEnabled) return null;
  const isRfc1918Src =
    isIpInCidr(srcIp, '10.0.0.0/8') ||
    isIpInCidr(srcIp, '172.16.0.0/12') ||
    isIpInCidr(srcIp, '192.168.0.0/16');
  if (!isRfc1918Src) return null;
  // Directional SNAT: never translate intra-subnet LAN traffic or loopback to WAN IP.
  if (isIpInCidr(srcIp, router.cidr) && isIpInCidr(dstIp, router.cidr)) return null;

  const pubIp = router.natPublicIp || '203.0.113.1';
  const insideLocal = `${srcIp}:${srcPort}`;
  const outsideDst = `${dstIp}:${dstPort}`;
  const existing = router.natTable || [];

  const found = existing.find(
    (e) => e.insideLocal === insideLocal && e.outsideDst === outsideDst && e.protocol === protocol
  );
  if (found) {
    return { natPublicIp: found.insideGlobal, natTable: existing };
  }

  const usedGlobals = new Set(existing.map((e) => e.insideGlobal));
  let candidatePort = 50000 + (srcPort % 12000);
  while (usedGlobals.has(`${pubIp}:${candidatePort}`)) {
    candidatePort = 50000 + ((candidatePort - 50000 + 1) % 15000);
  }

  const entry: NatEntry = {
    id: `nat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    kind: 'SNAT',
    insideLocal,
    insideGlobal: `${pubIp}:${candidatePort}`,
    outsideDst,
    protocol,
    createdAt: Date.now(),
  };
  return {
    natPublicIp: entry.insideGlobal,
    natTable: [entry, ...existing].slice(0, 256),
  };
}

/**
 * Inbound DNAT / Port Forwarding: maps external (natPublicIp:externalPort) to internal (internalIp:internalPort).
 */
export function applyDnatForwarding(
  router: HostNode,
  srcIp: string,
  srcPort: number,
  dstIp: string,
  dstPort: number,
  protocol: string
): { internalIp: string; internalPort: number; natTable: NatEntry[] } | null {
  const rules = router.dnatRules;
  if (!rules || rules.length === 0) return null;

  const routerIps = new Set([router.ip, router.natPublicIp].filter(Boolean));
  if (!routerIps.has(dstIp)) return null;

  const protoUpper = protocol.toUpperCase();
  const isUdp = ['UDP', 'DNS', 'DHCP', 'COAP', 'QUIC', 'HTTP3', 'WIREGUARD', 'AMNEZIAWG', 'HYSTERIA2', 'TUIC', 'VXLAN'].includes(protoUpper);
  const isTcp = !isUdp && protoUpper !== 'ICMP' && protoUpper !== 'OSPF' && protoUpper !== 'ARP';

  const rule = rules.find((r) => {
    if (!r.enabled) return false;
    if (r.externalPort !== dstPort) return false;
    if (r.protocol === 'ANY') return true;
    if (r.protocol === 'TCP' && isTcp) return true;
    if (r.protocol === 'UDP' && isUdp) return true;
    return false;
  });
  if (!rule) return null;

  const existing = router.natTable || [];
  const insideLocal = `${rule.internalIp}:${rule.internalPort}`;
  const insideGlobal = `${dstIp}:${dstPort}`;
  const outsideDst = `${srcIp}:${srcPort}`;
  const already = existing.find(
    (e) => e.kind === 'DNAT' && e.insideGlobal === insideGlobal && e.insideLocal === insideLocal
  );
  const nextTable = already
    ? existing
    : [
        {
          id: `dnat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          kind: 'DNAT' as const,
          insideLocal,
          insideGlobal,
          outsideDst,
          protocol,
          createdAt: Date.now(),
        },
        ...existing,
      ].slice(0, 256);

  return {
    internalIp: rule.internalIp,
    internalPort: rule.internalPort,
    natTable: nextTable,
  };
}
