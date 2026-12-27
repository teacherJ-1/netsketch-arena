import { DeviceType, HostNode, MediumType, NetworkLink, SubnetZone } from './types';
import { DEVICE_CATALOG, MEDIUM_CATALOG } from './catalog';
import { makeLink, makeNode } from './presets/helpers';
import { parseCidr } from './subnet';

export interface ParsedDslTopology {
  name: string;
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
}

const VALID_DEVICES = new Set<string>(Object.keys(DEVICE_CATALOG));
const VALID_MEDIA = new Set<string>(Object.keys(MEDIUM_CATALOG));
function stripDslComment(line: string): string {
  const trimmed = line.trim();
  if (trimmed.startsWith('#')) return '';
  // Preserve hex color tokens like `#2563EB`; strip trailing comments introduced by whitespace + `#` not followed by hex color.
  return line.replace(/\s+#(?![0-9a-fA-F]{3,8}\b).*$/, '').trim();
}

function finiteOr(raw: string | undefined, fallback: number, min = -Infinity, max = Infinity): number {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function finiteOpt(raw: string | undefined, min = -Infinity, max = Infinity): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, n));
}

const SUBNET_COLORS = ['#2563EB', '#0F766E', '#D97706', '#7C3AED', '#DC2626', '#0284C7'];

function parseKvPairs(parts: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of parts) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim().toLowerCase();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function expandRangeToken(token: string): string[] {
  const m = token.match(/^([^[]+)\[(\d+)\.\.(\d+)\](.*)$/);
  if (!m) return [token];
  const [, pre, aStr, bStr, suf] = m;
  const a = Number(aStr);
  const b = Number(bStr);
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < a || b - a > 120) return [token];
  const out: string[] = [];
  for (let i = a; i <= b; i++) out.push(`${pre}${i}${suf}`);
  return out;
}

function incrementIpv4(ip: string, offset: number): string {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return ip;
  const val = (((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0) + offset;
  return [(val >>> 24) & 255, (val >>> 16) & 255, (val >>> 8) & 255, val & 255].join('.');
}

/**
 * Containerlab-inspired declarative Topology-as-Code YAML/DSL parser.
 * Supports subnets, nodes (with range expansion like `vol[1..20]`), links, BGP AS/RR, NAT, IPv6, and VXLAN/MPLS.
 */
export function parseTopologyDsl(text: string): { ok: true; data: ParsedDslTopology } | { ok: false; error: string } {
  const lines = text.split(/\r?\n/);
  let name = 'Custom DSL Topology';
  let section: 'none' | 'subnets' | 'nodes' | 'links' = 'none';
  const subnets: SubnetZone[] = [];
  const nodes: HostNode[] = [];
  const links: NetworkLink[] = [];
  const seenNodes = new Set<string>();

  for (let lineNo = 0; lineNo < lines.length; lineNo++) {
    const raw = stripDslComment(lines[lineNo]!);
    if (!raw) continue;

    if (raw.startsWith('name:')) {
      name = raw.slice(5).trim() || name;
      continue;
    }
    if (raw === 'subnets:') { section = 'subnets'; continue; }
    if (raw === 'nodes:') { section = 'nodes'; continue; }
    if (raw === 'links:') { section = 'links'; continue; }

    const item = raw.startsWith('-') ? raw.slice(1).trim() : raw;
    const segments = item.split('|').map((s) => s.trim()).filter(Boolean);

    if (section === 'subnets') {
      const kv = parseKvPairs(segments);
      const id = kv.id || `sub-${subnets.length + 1}`;
      const cidr = kv.cidr || `10.${subnets.length + 1}.0.0/24`;
      if (!parseCidr(cidr)) return { ok: false, error: `Line ${lineNo + 1}: invalid subnet CIDR "${cidr}"` };
      const idx = subnets.length;
      subnets.push({
        id,
        name: kv.name || id,
        cidr,
        ipv6Cidr: kv.ipv6 || undefined,
        gateway: kv.gw || kv.gateway || incrementIpv4(parseCidr(cidr)!.networkIp, 1),
        vlanId: Math.round(finiteOr(kv.vlan, (idx + 1) * 10, 1, 4094)),
        asNumber: finiteOpt(kv.as, 1, 4294967295),
        color: kv.color && /^#[0-9a-fA-F]{3,8}$/.test(kv.color) ? kv.color : SUBNET_COLORS[idx % SUBNET_COLORS.length]!,
        x: finiteOr(kv.x, 60 + (idx % 3) * 420, -10000, 10000),
        y: finiteOr(kv.y, 60 + Math.floor(idx / 3) * 310, -10000, 10000),
        width: finiteOr(kv.w, 380, 120, 4000),
        height: finiteOr(kv.h, 260, 100, 4000),
        description: kv.desc || `Declared via DSL (${cidr})`,
      });
    } else if (section === 'nodes') {
      const kv = parseKvPairs(segments);
      const idExpr = kv.id || `node-${nodes.length + 1}`;
      const expandedIds = expandRangeToken(idExpr);
      const devType = (VALID_DEVICES.has(kv.type || '') ? kv.type : 'pc') as DeviceType;
      const baseCidr = kv.cidr || subnets[0]?.cidr || '10.0.1.0/24';
      const parsedCidr = parseCidr(baseCidr);
      if (!parsedCidr) return { ok: false, error: `Line ${lineNo + 1}: invalid node CIDR "${baseCidr}"` };
      const baseIp = kv.ip || incrementIpv4(parsedCidr.networkIp, 10 + nodes.length);
      const gw = kv.gw || kv.gateway || subnets.find((s) => s.cidr === baseCidr)?.gateway || incrementIpv4(parsedCidr.networkIp, 1);

      expandedIds.forEach((nid, i) => {
        if (seenNodes.has(nid)) return;
        seenNodes.add(nid);
        const col = nodes.length % 6;
        const row = Math.floor(nodes.length / 6);
        const sub = subnets.find((s) => s.cidr === baseCidr);
        const baseX = finiteOpt(kv.x, -10000, 10000);
        const baseY = finiteOpt(kv.y, -10000, 10000);
        const x = baseX !== undefined ? baseX + (i % 4) * 95 : (sub?.x ?? 80) + 70 + (col % 3) * 110;
        const y = baseY !== undefined ? baseY + Math.floor(i / 4) * 90 : (sub?.y ?? 80) + 95 + (row % 3) * 95;
        const asNum = finiteOpt(kv.as, 1, 4294967295) ?? sub?.asNumber;
        const team = kv.team === 'red' || kv.team === 'blue' || kv.team === 'neutral' ? kv.team : undefined;
        nodes.push(
          makeNode({
            id: nid,
            name: kv.name ? (expandedIds.length > 1 ? `${kv.name}-${i + 1}` : kv.name) : nid,
            type: devType,
            team,
            x,
            y,
            ip: expandedIds.length > 1 ? incrementIpv4(baseIp, i) : baseIp,
            cidr: baseCidr,
            ipv6: kv.ipv6 || undefined,
            gateway: gw,
            vlanId: Math.round(finiteOr(kv.vlan, sub?.vlanId ?? 10, 1, 4094)),
            asNumber: asNum,
            bgpEnabled: kv.bgp === 'true' ? true : kv.bgp === 'false' ? false : Boolean(kv.as && (devType === 'router' || devType === 'vpn_gateway' || devType === 'blue_firewall' || devType === 'red_attacker')),
            bgpRouteReflector: kv.rr === 'true',
            ospfArea: Math.round(finiteOr(kv.ospf_area, 0, 0, 65535)),
            natEnabled: Boolean(kv.nat),
            natPublicIp: kv.nat && kv.nat !== 'true' ? kv.nat : undefined,
          })
        );
      });
    } else if (section === 'links') {
      const endpointPart = segments[0] || '';
      const kv = parseKvPairs(segments.slice(1));
      const match = endpointPart.match(/^(.+?)\s*--\s*(.+)$/);
      if (!match) return { ok: false, error: `Line ${lineNo + 1}: expected "src -- dst" link syntax` };
      const leftList = expandRangeToken(match[1]!.trim());
      const rightList = expandRangeToken(match[2]!.trim());
      const medium = (VALID_MEDIA.has(kv.medium || '') ? kv.medium : 'ethernet') as MediumType;
      for (const a of leftList) {
        for (const b of rightList) {
          if (!seenNodes.has(a) || !seenNodes.has(b)) {
            return { ok: false, error: `Line ${lineNo + 1}: link references unknown node "${!seenNodes.has(a) ? a : b}"` };
          }
          if (a === b) continue;
          const bwVal = finiteOpt(kv.bw, 1, 1_000_000);
          links.push(
            makeLink(`dsl-l-${links.length + 1}`, a, b, medium, undefined, {
              bandwidthMbps: bwVal,
              capacityMbps: bwVal,
              latencyMs: finiteOpt(kv.latency, 0, 10_000),
              ospfCost: finiteOpt(kv.cost, 1, 65535),
              portMode: kv.mode === 'trunk' ? 'trunk' : 'access',
            })
          );
        }
      }
    }
  }

  if (nodes.length === 0) return { ok: false, error: 'DSL produced zero nodes' };
  if (subnets.length === 0) {
    subnets.push({
      id: 'sub-dsl-default',
      name: name,
      cidr: nodes[0]!.cidr,
      gateway: nodes[0]!.gateway,
      vlanId: nodes[0]!.vlanId,
      color: SUBNET_COLORS[0]!,
      x: 50,
      y: 50,
      width: 780,
      height: 480,
      description: 'Auto-created subnet from Topology DSL',
    });
  }
  return { ok: true, data: { name, subnets, nodes, links } };
}

/** Export any live canvas topology back into clean, shareable declarative Topology DSL. */
export function exportTopologyToDsl(
  name: string,
  subnets: SubnetZone[],
  nodes: HostNode[],
  links: NetworkLink[]
): string {
  const out: string[] = [`name: ${name}`, '', 'subnets:'];
  for (const s of subnets) {
    const parts = [
      `id: ${s.id}`,
      `name: ${s.name}`,
      `cidr: ${s.cidr}`,
      `gw: ${s.gateway}`,
      `vlan: ${s.vlanId}`,
      s.asNumber ? `as: ${s.asNumber}` : '',
      s.ipv6Cidr ? `ipv6: ${s.ipv6Cidr}` : '',
      s.color ? `color: ${s.color}` : '',
    ].filter(Boolean);
    out.push(`  - ${parts.join(' | ')}`);
  }
  out.push('', 'nodes:');
  for (const n of nodes) {
    const parts = [
      `id: ${n.id}`,
      `name: ${n.name}`,
      `type: ${n.type}`,
      `team: ${n.team}`,
      `ip: ${n.ip}`,
      `cidr: ${n.cidr}`,
      `gw: ${n.gateway}`,
      `vlan: ${n.vlanId}`,
      n.asNumber ? `as: ${n.asNumber}` : '',
      n.bgpEnabled ? 'bgp: true' : '',
      n.bgpRouteReflector ? 'rr: true' : '',
      n.natEnabled ? `nat: ${n.natPublicIp || 'true'}` : '',
      n.ipv6 ? `ipv6: ${n.ipv6}` : '',
      `x: ${Math.round(n.x)}`,
      `y: ${Math.round(n.y)}`,
    ].filter(Boolean);
    out.push(`  - ${parts.join(' | ')}`);
  }
  out.push('', 'links:');
  for (const l of links) {
    if (l.autoWireless) continue;
    const parts = [
      `${l.sourceId} -- ${l.targetId}`,
      `medium: ${l.medium}`,
      `bw: ${l.capacityMbps ?? l.bandwidthMbps}`,
      `latency: ${l.latencyMs}`,
      l.portMode === 'trunk' ? 'mode: trunk' : '',
    ].filter(Boolean);
    out.push(`  - ${parts.join(' | ')}`);
  }
  return out.join('\n');
}
