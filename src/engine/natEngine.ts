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
  const isRfc1918 =
    isIpInCidr(srcIp, '10.0.0.0/8') ||
    isIpInCidr(srcIp, '172.16.0.0/12') ||
    isIpInCidr(srcIp, '192.168.0.0/16');
  if (!isRfc1918) return null;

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
    insideLocal,
    insideGlobal: `${pubIp}:${candidatePort}`,
    outsideDst,
    protocol,
    createdAt: Date.now(),
  };
  return {
    natPublicIp: entry.insideGlobal,
    natTable: [entry, ...existing].slice(0, 32),
  };
}
