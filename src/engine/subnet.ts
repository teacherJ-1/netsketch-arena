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
  const [ipPart, prefixPart] = trimmed.split('/');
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

const PROTO_PRIORITY: Record<string, number> = { C: 4, S: 3, O: 2, 'O IA': 1.8, B: 1 };

/**
 * Longest Prefix Match (LPM) with Administrative Distance tie-breaking (Connected > Static > OSPF > BGP)
 * and lowest metric tie-breaker. Supports /0 through /32 accurately.
 */
export function longestPrefixMatch(dstIp: string, routes: RouteEntry[]): RouteEntry | null {
  if (!isValidIp(dstIp)) return null;
  let best: RouteEntry | null = null;
  let bestPrefix = -1;
  let bestPriority = -1;
  let bestMetric = Infinity;

  for (const r of routes) {
    const parsed = parseCidr(r.destinationCidr);
    if (!parsed) continue;
    if (!isIpInCidr(dstIp, parsed.cidr)) continue;

    const prio = PROTO_PRIORITY[r.proto || 'S'] ?? 1;
    const isBetter =
      parsed.prefix > bestPrefix ||
      (parsed.prefix === bestPrefix && prio > bestPriority) ||
      (parsed.prefix === bestPrefix && prio === bestPriority && r.metric < bestMetric);

    if (isBetter) {
      best = r;
      bestPrefix = parsed.prefix;
      bestPriority = prio;
      bestMetric = r.metric;
    }
  }
  return best;
}
