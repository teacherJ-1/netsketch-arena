// RFC 4291 IPv6 address parsing, canonical formatting, CIDR matching, and 128-bit LPM.

const MAX_IPV6 = (1n << 128n) - 1n;

export function parseIpv6ToBigInt(raw: string): bigint | null {
  const input = raw.trim().toLowerCase();
  if (!input || input.includes('%')) return null;

  const doubleColonParts = input.split('::');
  if (doubleColonParts.length > 2) return null;

  let groups: string[];
  if (doubleColonParts.length === 2) {
    const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
    const right = doubleColonParts[1] ? doubleColonParts[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    groups = input.split(':');
    if (groups.length !== 8) return null;
  }

  let acc = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    acc = (acc << 16n) | BigInt(parseInt(g, 16));
  }
  return acc;
}

export function isValidIpv6(raw: unknown): raw is string {
  return typeof raw === 'string' && parseIpv6ToBigInt(raw) !== null;
}

export function formatIpv6(addr: bigint): string {
  const masked = addr & MAX_IPV6;
  const groups: number[] = [];
  for (let i = 7; i >= 0; i--) {
    groups.push(Number((masked >> BigInt(i * 16)) & 0xffffn));
  }
  // RFC 5952 longest zero-run compression
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (groups[i] === 0) {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  const hexGroups = groups.map((g) => g.toString(16));
  if (bestLen >= 2) {
    const left = hexGroups.slice(0, bestStart).join(':');
    const right = hexGroups.slice(bestStart + bestLen).join(':');
    return `${left}::${right}`;
  }
  return hexGroups.join(':');
}

export interface ParsedIpv6Cidr {
  network: bigint;
  networkIp: string;
  prefix: number;
  mask: bigint;
}

export function parseIpv6Cidr(cidr: string): ParsedIpv6Cidr | null {
  const parts = cidr.trim().split('/');
  if (parts.length !== 2) return null;
  const addr = parseIpv6ToBigInt(parts[0]!);
  const prefixStr = parts[1]!.trim();
  if (!/^\d+$/.test(prefixStr)) return null;
  const prefix = Number(prefixStr);
  if (addr === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 128) return null;
  const mask = prefix === 0 ? 0n : (MAX_IPV6 << BigInt(128 - prefix)) & MAX_IPV6;
  const network = addr & mask;
  return { network, networkIp: formatIpv6(network), prefix, mask };
}

export function isIpv6InCidr(ip: string, cidr: string): boolean {
  const addr = parseIpv6ToBigInt(ip);
  const parsed = parseIpv6Cidr(cidr);
  if (addr === null || !parsed) return false;
  return (addr & parsed.mask) === parsed.network;
}

export interface Ipv6RouteCandidate {
  destinationCidr: string;
  nextHop: string;
  metric: number;
  proto?: 'C' | 'S' | 'O' | 'O IA' | 'B';
}

const AD_RANK: Record<string, number> = { C: 5, S: 4, B: 3, O: 2, 'O IA': 1.8 };

export function longestPrefixMatchV6<T extends Ipv6RouteCandidate>(
  dstIpv6: string,
  routes: T[]
): T | null {
  const addr = parseIpv6ToBigInt(dstIpv6);
  if (addr === null) return null;
  let best: T | null = null;
  let bestPrefix = -1;
  let bestRank = -1;
  let bestMetric = Infinity;

  for (const r of routes) {
    const p = parseIpv6Cidr(r.destinationCidr);
    if (!p) continue;
    if ((addr & p.mask) !== p.network) continue;
    const rank = AD_RANK[r.proto ?? 'S'] ?? 1;
    if (
      p.prefix > bestPrefix ||
      (p.prefix === bestPrefix && rank > bestRank) ||
      (p.prefix === bestPrefix && rank === bestRank && r.metric < bestMetric)
    ) {
      best = r;
      bestPrefix = p.prefix;
      bestRank = rank;
      bestMetric = r.metric;
    }
  }
  return best;
}
