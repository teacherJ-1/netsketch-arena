import { ArchitecturePrefab, HostNode, NetworkLink, RfWall, SubnetZone } from './types';
import { generateMac } from './subnet';
import { ensureNodeInterfaces } from './migrations';

function deepClone<T>(v: T): T {
  return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
}

/**
 * Encapsulate any selected group of nodes into a reusable, portable Architecture Prefab
 * (`.netsketch-prefab.json`) with relative coordinates & boundary port identification.
 */
export function createPrefabFromSelection(params: {
  name: string;
  description: string;
  selectedNodeIds: string[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  subnets: SubnetZone[];
}): ArchitecturePrefab {
  const selSet = new Set(params.selectedNodeIds);
  const pickedNodes = params.nodes.filter((n) => selSet.has(n.id));
  if (pickedNodes.length === 0) {
    throw new Error('Select at least 1 device before saving a prefab');
  }

  const cx = pickedNodes.reduce((s, n) => s + n.x, 0) / pickedNodes.length;
  const cy = pickedNodes.reduce((s, n) => s + n.y, 0) / pickedNodes.length;

  const relNodes = pickedNodes.map((n) => ({
    ...deepClone(n),
    x: Math.round(n.x - cx),
    y: Math.round(n.y - cy),
  }));

  const internalLinks = params.links
    .filter((l) => !l.autoWireless && selSet.has(l.sourceId) && selSet.has(l.targetId))
    .map((l) => deepClone(l));

  // Boundary nodes are those connected to outside links (or any router/firewall/vpn_gateway in selection)
  const boundarySet = new Set<string>();
  for (const l of params.links) {
    if (selSet.has(l.sourceId) && !selSet.has(l.targetId)) boundarySet.add(l.sourceId);
    if (selSet.has(l.targetId) && !selSet.has(l.sourceId)) boundarySet.add(l.targetId);
  }
  if (boundarySet.size === 0) {
    for (const n of pickedNodes) {
      if (
        n.type === 'router' ||
        n.type === 'blue_firewall' ||
        n.type === 'vpn_gateway' ||
        n.type === 'load_balancer'
      ) {
        boundarySet.add(n.id);
      }
    }
  }

  const usedCidrs = new Set(pickedNodes.map((n) => n.cidr));
  const pickedSubnets = params.subnets.filter((s) => usedCidrs.has(s.cidr)).map((s) => deepClone(s));

  const minX = Math.min(...pickedNodes.map((n) => n.x)) - 120;
  const maxX = Math.max(...pickedNodes.map((n) => n.x)) + 120;
  const minY = Math.min(...pickedNodes.map((n) => n.y)) - 120;
  const maxY = Math.max(...pickedNodes.map((n) => n.y)) + 120;
  const relWalls = params.walls
    .filter((w) => w.x1 >= minX && w.x1 <= maxX && w.y1 >= minY && w.y1 <= maxY)
    .map((w) => ({
      ...deepClone(w),
      x1: Math.round(w.x1 - cx),
      y1: Math.round(w.y1 - cy),
      x2: Math.round(w.x2 - cx),
      y2: Math.round(w.y2 - cy),
    }));

  return {
    schema: 'netsketch-prefab/v1',
    id: `prefab-${Date.now().toString(36)}`,
    name: params.name.trim() || 'Custom Architecture Prefab',
    description: params.description.trim() || `${relNodes.length}-node reusable module`,
    createdAt: Date.now(),
    subnets: pickedSubnets,
    nodes: relNodes,
    links: internalLinks,
    walls: relWalls,
    boundaryNodeIds: Array.from(boundarySet),
  };
}

function findNextFreePrivateCidr(usedCidrs: Set<string>): string {
  for (let second = 20; second <= 250; second++) {
    for (let third = 1; third <= 250; third++) {
      const candidate = `10.${second}.${third}.0/24`;
      if (!usedCidrs.has(candidate)) {
        usedCidrs.add(candidate);
        return candidate;
      }
    }
  }
  return `10.254.${Math.floor(Math.random() * 250)}.0/24`;
}

function remapIpToCidr(oldIp: string, newCidr: string): string {
  const lastOctet = oldIp.split('.')[3] || '10';
  const baseParts = (newCidr.split('/')[0] ?? '10.0.0.0').split('.');
  return `${baseParts[0] ?? '10'}.${baseParts[1] ?? '0'}.${baseParts[2] ?? '0'}.${lastOctet}`;
}

/**
 * Instantiate an Architecture Prefab onto the canvas at (targetX, targetY):
 * - Rewrites all node/link/subnet/wall IDs uniquely
 * - Auto-allocates conflict-free private CIDR blocks (`10.x.y.0/24`)
 * - Auto-allocates conflict-free private AS numbers (`65001+`)
 * - Rewrites node IPs, gateways, routes, interfaces, VPN peers & LB pools consistently.
 */
export function instantiatePrefab(params: {
  prefab: ArchitecturePrefab;
  targetX: number;
  targetY: number;
  existingNodes: HostNode[];
  existingSubnets: SubnetZone[];
}): {
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  allocatedCidrs: string[];
  allocatedAsNumbers: number[];
} {
  const { prefab, targetX, targetY, existingNodes, existingSubnets } = params;
  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  const usedCidrs = new Set<string>([
    ...existingSubnets.map((s) => s.cidr),
    ...existingNodes.map((n) => n.cidr),
  ]);
  const usedAs = new Set<number>([
    ...existingSubnets.map((s) => s.asNumber).filter((x): x is number => typeof x === 'number'),
    ...existingNodes.map((n) => n.asNumber).filter((x): x is number => typeof x === 'number'),
  ]);

  let nextAs = 65100;
  const allocAs = () => {
    while (usedAs.has(nextAs)) nextAs += 1;
    usedAs.add(nextAs);
    return nextAs;
  };

  const cidrMap = new Map<string, string>();
  const asMap = new Map<number, number>();
  const allocatedCidrs: string[] = [];
  const allocatedAsNumbers: number[] = [];

  const getMappedCidr = (oldCidr: string): string => {
    if (!cidrMap.has(oldCidr)) {
      const next = findNextFreePrivateCidr(usedCidrs);
      cidrMap.set(oldCidr, next);
      allocatedCidrs.push(next);
    }
    return cidrMap.get(oldCidr)!;
  };

  const getMappedAs = (oldAs?: number): number | undefined => {
    if (oldAs === undefined) return undefined;
    if (!asMap.has(oldAs)) {
      const next = allocAs();
      asMap.set(oldAs, next);
      allocatedAsNumbers.push(next);
    }
    return asMap.get(oldAs)!;
  };

  // Pre-seed cidrMap for every subnet/node CIDR so cross-subnet route nextHops remap accurately.
  for (const s of prefab.subnets) getMappedCidr(s.cidr);
  for (const n of prefab.nodes) {
    getMappedCidr(n.cidr);
    for (const nic of n.interfaces ?? []) getMappedCidr(nic.cidr);
  }
  const ipMap = new Map<string, string>();
  for (const n of prefab.nodes) {
    ipMap.set(n.ip, remapIpToCidr(n.ip, getMappedCidr(n.cidr)));
    for (const nic of n.interfaces ?? []) {
      ipMap.set(nic.ip, remapIpToCidr(nic.ip, getMappedCidr(nic.cidr)));
    }
  }
  const remapKnownIp = (ip: string, fallbackCidr: string): string => {
    if (!ip || ip === '0.0.0.0' || ip === 'ANY') return ip;
    if (ipMap.has(ip)) return ipMap.get(ip)!;
    if (ip.includes('/')) return cidrMap.get(ip) || ip;
    return remapIpToCidr(ip, fallbackCidr);
  };

  const newSubnets: SubnetZone[] = prefab.subnets.map((s, idx) => {
    const mappedCidr = getMappedCidr(s.cidr);
    const mappedAs = getMappedAs(s.asNumber);
    return {
      ...deepClone(s),
      id: `sub-${stamp}-${idx}`,
      cidr: mappedCidr,
      gateway: remapKnownIp(s.gateway, mappedCidr),
      asNumber: mappedAs,
    };
  });

  const nodeIdMap = new Map<string, string>();
  for (let i = 0; i < prefab.nodes.length; i++) {
    const pn = prefab.nodes[i];
    if (pn) nodeIdMap.set(pn.id, `pf-${stamp}-n${i}`);
  }

  const newNodes: HostNode[] = prefab.nodes.map((n) => {
    const newId = nodeIdMap.get(n.id)!;
    const mappedCidr = getMappedCidr(n.cidr);
    const mappedIp = remapIpToCidr(n.ip, mappedCidr);
    const mappedGw = n.gateway ? remapKnownIp(n.gateway, mappedCidr) : remapIpToCidr('0.0.0.1', mappedCidr);
    const mappedAs = getMappedAs(n.asNumber);
    const newMac = generateMac();
    const cloned = deepClone(n);
    const remappedInterfaces = cloned.interfaces?.map((nic, idx) => {
      const nicCidr = getMappedCidr(nic.cidr);
      return {
        ...nic,
        mac: idx === 0 ? newMac : generateMac(),
        ip: idx === 0 ? mappedIp : remapIpToCidr(nic.ip, nicCidr),
        cidr: nicCidr,
      };
    });
    const updated = ensureNodeInterfaces({
      ...cloned,
      id: newId,
      x: Math.round(targetX + n.x),
      y: Math.round(targetY + n.y),
      ip: mappedIp,
      cidr: mappedCidr,
      gateway: mappedGw,
      mac: newMac,
      asNumber: mappedAs,
      vpnPeerNodeId: n.vpnPeerNodeId ? nodeIdMap.get(n.vpnPeerNodeId) : undefined,
      spanMirrorToNodeId: n.spanMirrorToNodeId ? nodeIdMap.get(n.spanMirrorToNodeId) : undefined,
      lbPoolNodeIds: n.lbPoolNodeIds?.map((pid) => nodeIdMap.get(pid) || pid),
      bgpPeers: n.bgpPeers?.map((bp) => ({
        ...bp,
        peerNodeId: nodeIdMap.get(bp.peerNodeId) || bp.peerNodeId,
        peerAs: getMappedAs(bp.peerAs) ?? bp.peerAs,
      })),
      firewallRules: (cloned.firewallRules ?? []).map((r) => ({
        ...r,
        sourceIp: r.sourceIp === 'ANY' ? 'ANY' : remapKnownIp(r.sourceIp, mappedCidr),
        dstIp: r.dstIp && r.dstIp !== 'ANY' ? remapKnownIp(r.dstIp, mappedCidr) : r.dstIp,
      })),
      routes: n.routes.map((r) => ({
        ...r,
        destinationCidr: cidrMap.get(r.destinationCidr) || r.destinationCidr,
        nextHop: r.nextHop === '0.0.0.0' ? '0.0.0.0' : remapKnownIp(r.nextHop, mappedCidr),
      })),
      interfaces: remappedInterfaces,
    });
    return updated;
  });

  const newLinks: NetworkLink[] = prefab.links
    .filter((l) => nodeIdMap.has(l.sourceId) && nodeIdMap.has(l.targetId))
    .map((l, idx) => ({
      ...deepClone(l),
      id: `pf-${stamp}-l${idx}`,
      sourceId: nodeIdMap.get(l.sourceId)!,
      targetId: nodeIdMap.get(l.targetId)!,
    }));

  const newWalls: RfWall[] = prefab.walls.map((w, idx) => ({
    ...deepClone(w),
    id: `pf-${stamp}-w${idx}`,
    x1: Math.round(targetX + w.x1),
    y1: Math.round(targetY + w.y1),
    x2: Math.round(targetX + w.x2),
    y2: Math.round(targetY + w.y2),
  }));

  return {
    subnets: newSubnets,
    nodes: newNodes,
    links: newLinks,
    walls: newWalls,
    allocatedCidrs,
    allocatedAsNumbers,
  };
}

export { BUILTIN_PREFABS } from './builtinPrefabs';
