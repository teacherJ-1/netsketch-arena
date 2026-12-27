import { RouteEntry } from './types';

export interface ParsedCidr {
  cidr: string;
  prefix: number;
  networkInt: number;
  maskInt: number;
  broadcastInt: number;
  networkIp: string;
  netmask: string;
  wildcard: string;
  broadcastIp: string;
  firstHost: string;
  lastHost: string;
  usableHosts: number;
}

export function isValidIp(ip: string): boolean {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => {
    if (!/^\d+$/.test(p)) return false;
    if (p.length > 1 && p.startsWith('0')) return false;
    const n = Number(p);
    return n >= 0 && n <= 255;
  });
}

export function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return 0;
  const [a = 0, b = 0, c = 0, d = 0] = parts;
  return (((a << 24) >>> 0) + ((b << 16) >>> 0) + ((c << 8) >>> 0) + d) >>> 0;
}

export function intToIp(num: number): string {
  const u = num >>> 0;
  return `${(u >>> 24) & 255}.${(u >>> 16) & 255}.${(u >>> 8) & 255}.${u & 255}`;
}

export function prefixToMaskInt(prefix: number): number {
  const p = Math.max(0, Math.min(32, Math.floor(prefix)));
  if (p === 0) return 0;
  return (0xffffffff << (32 - p)) >>> 0;
}

/**
 * Full IPv4 CIDR parser supporting /0 through /32 (including /32 host routes & /31 RFC 3021 P2P links).
 */
export function parseCidr(cidrStr: string): ParsedCidr | null {
  const trimmed = cidrStr.trim();
  const parts = trimmed.split('/');
  if (parts.length !== 2) return null;
  const [ipPart, prefixPart] = parts;
  if (!ipPart || prefixPart === undefined || !isValidIp(ipPart)) return null;
  if (!/^\d+$/.test(prefixPart)) return null;
  const prefix = Number(prefixPart);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) return null;

  const maskInt = prefixToMaskInt(prefix);
  const ipInt = ipToInt(ipPart);
  const networkInt = (ipInt & maskInt) >>> 0;
  const wildcardInt = ~maskInt >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;

  let usableHosts: number;
  let firstHost = intToIp(networkInt);
  let lastHost = intToIp(broadcastInt);
  if (prefix === 32) {
    usableHosts = 1;
  } else if (prefix === 31) {
    usableHosts = 2;
  } else {
    usableHosts = Math.max(0, broadcastInt - networkInt - 1);
    firstHost = intToIp((networkInt + 1) >>> 0);
    lastHost = intToIp((broadcastInt - 1) >>> 0);
  }

  return {
    cidr: `${intToIp(networkInt)}/${prefix}`,
    prefix,
    networkInt,
    maskInt,
    broadcastInt,
    networkIp: intToIp(networkInt),
    netmask: intToIp(maskInt),
    wildcard: intToIp(wildcardInt),
    broadcastIp: intToIp(broadcastInt),
    firstHost,
    lastHost,
    usableHosts,
  };
}

/** Subnet creation helper for LAN zones (/8 ~ /30). */
export function parseLanSubnetCidr(cidrStr: string): ParsedCidr | null {
  const p = parseCidr(cidrStr);
  if (!p || p.prefix < 8 || p.prefix > 30) return null;
  return p;
}

export function isIpInCidr(ip: string, cidrStr: string): boolean {
  if (!isValidIp(ip)) return false;
  const parsed = parseCidr(cidrStr);
  if (!parsed) return false;
  if (parsed.prefix === 0) return true;
  return (ipToInt(ip) & parsed.maskInt) >>> 0 === parsed.networkInt;
}

export function sameSubnet(ipA: string, cidrA: string, ipB: string): boolean {
  return isIpInCidr(ipA, cidrA) && isIpInCidr(ipB, cidrA);
}

/** Compute a valid more-specific sub-prefix (e.g. /24 -> /25) for authentic RFC 4271 BGP sub-prefix hijack. */
export function deriveMoreSpecificPrefix(cidrStr: string): string {
  const p = parseCidr(cidrStr);
  if (!p || p.prefix >= 32) return cidrStr;
  return `${p.networkIp}/${Math.min(32, p.prefix + 1)}`;
}

export function allocateNextIp(cidrStr: string, usedIps: Iterable<string>): string {
  const parsed = parseCidr(cidrStr);
  if (!parsed) return '192.168.1.10';
  const used = new Set(Array.from(usedIps));
  if (parsed.prefix === 32) return parsed.networkIp;
  if (parsed.prefix === 31) {
    const a = intToIp(parsed.networkInt);
    const b = intToIp(parsed.broadcastInt);
    if (!used.has(a)) return a;
    if (!used.has(b)) return b;
    return a;
  }
  const preferredStart = Math.min(parsed.broadcastInt - 1, parsed.networkInt + 10);
  for (let addr = preferredStart; addr < parsed.broadcastInt; addr++) {
    const candidate = intToIp(addr >>> 0);
    if (!used.has(candidate)) return candidate;
  }
  for (let addr = parsed.networkInt + 1; addr < preferredStart; addr++) {
    const candidate = intToIp(addr >>> 0);
    if (!used.has(candidate)) return candidate;
  }
  return parsed.firstHost;
}

export function generateMac(seedStr?: string): string {
  const bytes = [0x02, 0x4e, 0x53];
  let hash = 2166136261;
  const src = seedStr || `${Date.now()}-${Math.random()}`;
  for (let i = 0; i < src.length; i++) {
    hash ^= src.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  bytes.push((hash >>> 16) & 0xff, (hash >>> 8) & 0xff, hash & 0xff);
  return bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
}

/** Cisco/FRR Administrative Distance (lower wins); OSPF Intra beats Inter at equal AD 110 per RFC 2328 §16.4. */
const ADMIN_DISTANCE: Record<string, number> = {
  C: 0,
  S: 1,
  B: 20,
  O: 110,
  'O IA': 110.5,
};

/**
 * Deterministic 32-bit FNV-1a hash over the full 5-tuple (srcIp, dstIp, srcPort, dstPort, protocol)
 * so control-plane route planning and per-hop data-plane forwarding select the identical ECMP bucket.
 */
export function computeEcmpFiveTupleHash(
  srcIp: string,
  dstIp: string,
  srcPort: number,
  dstPort: number,
  protocol: string
): number {
  const key = `${srcIp}|${dstIp}|${srcPort}|${dstPort}|${protocol}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Longest Prefix Match (LPM) with Administrative Distance tie-breaking
 * (Connected AD 0 > Static AD 1 > eBGP AD 20 > OSPF Intra AD 110 > OSPF Inter AD 110)
 * and lowest metric tie-breaker. Supports /0 through /32 accurately.
 */
export function longestPrefixMatch(dstIp: string, routes: RouteEntry[]): RouteEntry | null {
  if (!isValidIp(dstIp)) return null;
  let best: RouteEntry | null = null;
  let bestPrefix = -1;
  let bestAd = Infinity;
  let bestMetric = Infinity;

  for (const r of routes) {
    const parsed = parseCidr(r.destinationCidr);
    if (!parsed) continue;
    if (!isIpInCidr(dstIp, parsed.cidr)) continue;

    const baseAd = ADMIN_DISTANCE[r.proto || 'S'] ?? 255;
    const ad = r.proto === 'B' && r.interfaceName === 'ibgp0' ? 200 : baseAd;
    const isBetter =
      parsed.prefix > bestPrefix ||
      (parsed.prefix === bestPrefix && ad < bestAd) ||
      (parsed.prefix === bestPrefix && ad === bestAd && r.metric < bestMetric);

    if (isBetter) {
      best = r;
      bestPrefix = parsed.prefix;
      bestAd = ad;
      bestMetric = r.metric;
    }
  }
  return best;
}
