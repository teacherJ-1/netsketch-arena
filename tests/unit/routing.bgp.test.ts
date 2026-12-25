import { describe, expect, it } from 'vitest';
import {
  allocateNextIp,
  computeEcmpFiveTupleHash,
  deriveMoreSpecificPrefix,
  isIpInCidr,
  longestPrefixMatch,
  parseCidr,
  sameSubnet,
} from '../../src/engine/subnet';
import {
  computeEffectiveLinks,
  isAttackerAbleToRead,
  planPacketRoute,
  resolveAnycastTarget,
} from '../../src/engine/routerEngine';
import {
  computeStpTopology,
  convergeOspfNetwork,
  recordNatTranslation,
} from '../../src/engine/routingProtocolEngine';
import { convergeBgpInternet } from '../../src/engine/bgpEngine';
import { evaluateRfPropagation, segmentsIntersect } from '../../src/engine/rfPhysicsEngine';
import { computeWorldLinkLoads } from '../../src/engine/pipeline/linkQueueStage';
import {
  createAllProtocolPreset,
  createBgpRouteLeakRtbhPreset,
  createEnterprisePreset,
  createGlobalAnycastEcmpLabPreset,
  createGlobalIspCloudPreset,
  createOspfStpBackbonePreset,
} from '../../src/engine/presets';
import { NetworkLink, RfWall, VpnTunnel } from '../../src/engine/types';
import { makeNode } from './testHelpers';

describe('Routing, BGP, OSPF, STP, VLAN, VPN & RF Physics', () => {
  it('parses full /0 through /32 CIDR prefixes including default, /31 P2P, and /32 host routes', () => {
    expect(parseCidr('0.0.0.0/0')?.prefix).toBe(0);
    expect(parseCidr('10.0.0.1/31')?.prefix).toBe(31);
    expect(parseCidr('10.0.0.5/32')?.prefix).toBe(32);
    expect(parseCidr('999.0.0.1/24')).toBeNull();
    expect(isIpInCidr('10.0.0.5', '10.0.0.5/32')).toBe(true);
    expect(isIpInCidr('10.0.0.6', '10.0.0.5/32')).toBe(false);
    expect(isIpInCidr('172.24.10.5', '172.16.0.0/12')).toBe(true);
    expect(sameSubnet('192.168.10.11', '192.168.10.0/24', '192.168.10.55')).toBe(true);
    expect(deriveMoreSpecificPrefix('100.64.30.0/24')).toBe('100.64.30.0/25');
    expect(allocateNextIp('192.168.10.0/24', ['192.168.10.1', '192.168.10.2'])).toBe('192.168.10.10');
  });

  it('selects longest matching prefix first and applies real Cisco/FRR AD (C > S > eBGP 20 > OSPF Intra 110 > OSPF Inter)', () => {
    const routes = [
      {
        destinationCidr: '0.0.0.0/0',
        nextHop: '192.168.1.1',
        interfaceName: 'eth0',
        metric: 10,
        proto: 'S' as const,
      },
      {
        destinationCidr: '10.0.20.0/24',
        nextHop: '192.168.1.2',
        interfaceName: 'ospf0',
        metric: 20,
        proto: 'O' as const,
      },
      {
        destinationCidr: '10.0.20.0/25',
        nextHop: '203.0.113.66',
        interfaceName: 'bgp0',
        metric: 1,
        proto: 'B' as const,
      },
    ];
    expect(longestPrefixMatch('10.0.20.10', routes)?.destinationCidr).toBe('10.0.20.0/25');
    expect(longestPrefixMatch('10.0.20.200', routes)?.destinationCidr).toBe('10.0.20.0/24');
    expect(longestPrefixMatch('8.8.8.8', routes)?.destinationCidr).toBe('0.0.0.0/0');

    // Equal-prefix AD tie-breaking: C(0) > S(1) > eBGP(20) > OSPF Intra(110) > OSPF Inter(110)
    const equalPrefix = [
      { destinationCidr: '10.50.0.0/24', nextHop: '10.0.0.5', interfaceName: 'oia0', metric: 1, proto: 'O IA' as const },
      { destinationCidr: '10.50.0.0/24', nextHop: '10.0.0.4', interfaceName: 'ospf0', metric: 10, proto: 'O' as const },
      { destinationCidr: '10.50.0.0/24', nextHop: '10.0.0.3', interfaceName: 'bgp0', metric: 5, proto: 'B' as const },
    ];
    expect(longestPrefixMatch('10.50.0.9', equalPrefix)?.proto).toBe('B');
    expect(longestPrefixMatch('10.50.0.9', equalPrefix.slice(0, 2))?.proto).toBe('O');
    expect(
      longestPrefixMatch('10.50.0.9', [
        ...equalPrefix,
        { destinationCidr: '10.50.0.0/24', nextHop: '10.0.0.2', interfaceName: 'eth0', metric: 100, proto: 'S' as const },
      ])?.proto
    ).toBe('S');
    expect(
      longestPrefixMatch('10.50.0.9', [
        ...equalPrefix,
        { destinationCidr: '10.50.0.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' as const },
      ])?.proto
    ).toBe('C');
  });

  it('uses numeric IPv4 BGP tie-breaker (10.0.0.2 < 10.0.0.10) and full 5-tuple FNV-1a ECMP hashing', () => {
    const rDst = makeNode({ id: 'dst', name: 'Dst', type: 'router', ip: '10.99.0.1', cidr: '10.99.0.0/24', asNumber: 65300, bgpEnabled: true });
    const rLow = makeNode({ id: 'r-low', name: 'R-Low', type: 'router', ip: '10.0.0.2', cidr: '10.0.0.0/24', asNumber: 65100, bgpEnabled: true });
    const rHigh = makeNode({ id: 'r-high', name: 'R-High', type: 'router', ip: '10.0.0.10', cidr: '10.0.1.0/24', asNumber: 65200, bgpEnabled: true });
    const rEdge = makeNode({ id: 'r-edge', name: 'R-Edge', type: 'router', ip: '10.0.2.1', cidr: '10.0.2.0/24', asNumber: 65001, bgpEnabled: true });
    const mkLink = (id: string, a: string, b: string): NetworkLink => ({
      id, sourceId: a, targetId: b, medium: 'fiber_wan', bandwidthMbps: 1000, latencyMs: 1, lossRate: 0, linkSecurity: 'none', active: true, jammed: false,
    });
    // Place rHigh before rLow so localeCompare("10.0.0.10" < "10.0.0.2") would fail if not numeric!
    const bgp = convergeBgpInternet(
      [rHigh, rLow, rDst, rEdge],
      [mkLink('l1', 'r-high', 'dst'), mkLink('l2', 'r-low', 'dst'), mkLink('l3', 'r-high', 'r-edge'), mkLink('l4', 'r-low', 'r-edge')]
    );
    const edgeEntry = bgp.updatedNodes.find((n) => n.id === 'r-edge')?.bgpTable?.find((b) => b.prefix === '10.99.0.0/24');
    expect(edgeEntry?.nextHopIp).toBe('10.0.0.2');

    // Full 5-tuple hash changes when middle octets or protocol change (unlike last-char IP hack)
    const h1 = computeEcmpFiveTupleHash('10.1.0.1', '10.2.0.1', 50000, 443, 'HTTPS');
    const h2 = computeEcmpFiveTupleHash('10.9.0.1', '10.2.0.1', 50000, 443, 'HTTPS');
    const h3 = computeEcmpFiveTupleHash('10.1.0.1', '10.2.0.1', 50000, 443, 'UDP');
    expect(h1).not.toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('matches RFC 1918 private blocks (172.16/12) and avoids PAT port collisions across hosts', () => {
    const p = createEnterprisePreset();
    const router = { ...p.nodes.find((n) => n.id === 'rt-core')!, natEnabled: true, natTable: [] };
    const n1 = recordNatTranslation(router, '172.24.5.10', 52000, '8.8.8.8', 443, 'HTTPS');
    expect(n1).not.toBeNull();
    const routerAfter = { ...router, natTable: n1!.natTable };
    const n2 = recordNatTranslation(routerAfter, '172.31.9.20', 52000, '8.8.8.8', 443, 'HTTPS');
    expect(n2).not.toBeNull();
    expect(n2!.natPublicIp).not.toBe(n1!.natPublicIp);
  });

  it('forwards cross-subnet traffic hop-by-hop via OSPF converged tables and rejects bad gateways', () => {
    const p = createEnterprisePreset();
    const eff = computeEffectiveLinks(p.nodes, p.links, []);
    const nodes = convergeOspfNetwork(p.nodes, eff.links).updatedNodes;
    const alice = nodes.find((n) => n.id === 'pc-alice')!;
    const web = nodes.find((n) => n.id === 'srv-web')!;

    const okPlan = planPacketRoute({
      source: alice,
      target: web,
      nodes,
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(okPlan.reachable).toBe(true);
    expect(okPlan.pathLinkIds.length).toBeGreaterThan(0);

    const badAlice = {
      ...alice,
      gateway: '192.168.10.254',
      routes: [
        {
          destinationCidr: alice.cidr,
          nextHop: '0.0.0.0',
          interfaceName: 'eth0',
          metric: 0,
          proto: 'C' as const,
        },
        {
          destinationCidr: '0.0.0.0/0',
          nextHop: '192.168.10.254',
          interfaceName: 'eth0',
          metric: 10,
          proto: 'S' as const,
        },
      ],
    };
    const badGw = planPacketRoute({
      source: badAlice,
      target: web,
      nodes: nodes.map((n) => (n.id === alice.id ? badAlice : n)),
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(badGw.reachable).toBe(false);
    expect(badGw.reason).toContain('GATEWAY_UNREACHABLE');
  });

  it('enforces blackhole NO_ROUTE_TO_HOST even on a router directly L2-adjacent to target', () => {
    const p = createEnterprisePreset();
    const eff = computeEffectiveLinks(p.nodes, p.links, []);
    const nodes = convergeOspfNetwork(p.nodes, eff.links).updatedNodes;
    const alice = nodes.find((n) => n.id === 'pc-alice')!;
    const web = nodes.find((n) => n.id === 'srv-web')!;

    const blackholeNodes = nodes.map((n) => (n.id === 'fw-blue' ? { ...n, routes: [] } : n));
    const plan = planPacketRoute({
      source: alice,
      target: web,
      nodes: blackholeNodes,
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(plan.reachable).toBe(false);
    expect(plan.reason).toContain('NO_ROUTE_TO_HOST');
  });

  it('honors BGP /25 sub-prefix hijack over /24 Connected route on L2-adjacent boundary router', () => {
    const src = makeNode({
      id: 'src',
      name: 'Client',
      type: 'pc',
      ip: '192.168.1.10',
      cidr: '192.168.1.0/24',
      gateway: '192.168.1.1',
      routes: [
        {
          destinationCidr: '192.168.1.0/24',
          nextHop: '0.0.0.0',
          interfaceName: 'eth0',
          metric: 0,
          proto: 'C',
        },
        {
          destinationCidr: '0.0.0.0/0',
          nextHop: '192.168.1.1',
          interfaceName: 'eth0',
          metric: 10,
          proto: 'S',
        },
      ],
    });
    const rEdge = makeNode({
      id: 'r-edge',
      name: 'Edge-Router',
      type: 'router',
      ip: '192.168.1.1',
      cidr: '192.168.1.0/24',
      routes: [
        {
          destinationCidr: '192.168.1.0/24',
          nextHop: '0.0.0.0',
          interfaceName: 'eth0',
          metric: 0,
          proto: 'C',
        },
        { destinationCidr: '10.0.20.0/24', nextHop: '0.0.0.0', interfaceName: 'eth1', metric: 0, proto: 'C' },
      ],
      bgpTable: [
        {
          prefix: '10.0.20.0/25',
          originAs: 65666,
          asPath: [65666],
          nextHopIp: '203.0.113.66',
          nextHopNodeId: 'rogue',
          localPref: 100,
          rpkiStatus: 'INVALID',
          hijacked: true,
        },
      ],
    });
    const rogue = makeNode({
      id: 'rogue',
      name: 'Rogue-AS65666',
      type: 'red_attacker',
      team: 'red',
      ip: '203.0.113.66',
      cidr: '203.0.113.0/24',
      sniffing: true,
      routes: [
        { destinationCidr: '10.0.20.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
      ],
    });
    const dst = makeNode({
      id: 'dst',
      name: 'Web-Server',
      type: 'server',
      ip: '10.0.20.10',
      cidr: '10.0.20.0/24',
      gateway: '192.168.1.1',
    });
    const links: NetworkLink[] = [
      {
        id: 'l1',
        sourceId: 'src',
        targetId: 'r-edge',
        medium: 'ethernet',
        bandwidthMbps: 1000,
        latencyMs: 1,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      },
      {
        id: 'l2',
        sourceId: 'r-edge',
        targetId: 'dst',
        medium: 'ethernet',
        bandwidthMbps: 1000,
        latencyMs: 1,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      },
      {
        id: 'l3',
        sourceId: 'r-edge',
        targetId: 'rogue',
        medium: 'fiber_wan',
        bandwidthMbps: 1000,
        latencyMs: 5,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      },
      {
        id: 'l4',
        sourceId: 'rogue',
        targetId: 'dst',
        medium: 'fiber_wan',
        bandwidthMbps: 1000,
        latencyMs: 5,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      },
    ];

    const plan = planPacketRoute({
      source: src,
      target: dst,
      nodes: [src, rEdge, rogue, dst],
      links,
      mitmSessions: [],
      protocol: 'HTTP',
      dstPort: 80,
    });
    expect(plan.reachable).toBe(true);
    expect(plan.pathNodeIds).toContain('rogue');
    expect(plan.interceptedBy).toContain('rogue');
  });

  it('enforces strict switch VLAN access-port isolation and allows trunk transit', () => {
    const pcA = makeNode({ id: 'a', name: 'PC-A', type: 'pc', ip: '192.168.10.11', vlanId: 10 });
    const pcB = makeNode({ id: 'b', name: 'PC-B', type: 'pc', ip: '192.168.10.12', vlanId: 10 });
    const swMismatch = makeNode({
      id: 'sw',
      name: 'SW-VLAN20',
      type: 'switch',
      ip: '192.168.10.2',
      vlanId: 20,
    });
    const accessLinks: NetworkLink[] = [
      {
        id: 'l1',
        sourceId: 'a',
        targetId: 'sw',
        medium: 'ethernet',
        bandwidthMbps: 1000,
        latencyMs: 1,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
        portMode: 'access',
      },
      {
        id: 'l2',
        sourceId: 'sw',
        targetId: 'b',
        medium: 'ethernet',
        bandwidthMbps: 1000,
        latencyMs: 1,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
        portMode: 'access',
      },
    ];

    const blocked = planPacketRoute({
      source: pcA,
      target: pcB,
      nodes: [pcA, swMismatch, pcB],
      links: accessLinks,
      mitmSessions: [],
      protocol: 'ICMP',
      dstPort: 0,
    });
    expect(blocked.reachable).toBe(false);

    const swMatch = { ...swMismatch, vlanId: 10 };
    const allowed = planPacketRoute({
      source: pcA,
      target: pcB,
      nodes: [pcA, swMatch, pcB],
      links: accessLinks,
      mitmSessions: [],
      protocol: 'ICMP',
      dstPort: 0,
    });
    expect(allowed.reachable).toBe(true);

    const trunkLinks = accessLinks.map((l) => ({ ...l, portMode: 'trunk' as const }));
    const allowedTrunk = planPacketRoute({
      source: pcA,
      target: pcB,
      nodes: [pcA, swMismatch, pcB],
      links: trunkLinks,
      mitmSessions: [],
      protocol: 'ICMP',
      dstPort: 0,
    });
    expect(allowedTrunk.reachable).toBe(true);
  });

  it('tracks all serial multi-segment VPN tunnel ranges and distinguishes encrypted vs plaintext hops', () => {
    const branch = makeNode({
      id: 'branch',
      name: 'Branch-VPN',
      type: 'vpn_gateway',
      ip: '10.1.0.1',
      cidr: '10.1.0.0/24',
      x: 0,
      y: 0,
      routes: [
        { destinationCidr: '10.4.0.0/24', nextHop: '10.2.0.1', interfaceName: 'eth0', metric: 1, proto: 'S' },
      ],
    });
    const hqIn = makeNode({
      id: 'hq-in',
      name: 'HQ-VPN-In',
      type: 'vpn_gateway',
      ip: '10.2.0.1',
      cidr: '10.2.0.0/24',
      x: 100,
      y: 0,
      routes: [
        { destinationCidr: '10.4.0.0/24', nextHop: '10.3.0.1', interfaceName: 'eth0', metric: 1, proto: 'S' },
      ],
    });
    const hqOut = makeNode({
      id: 'hq-out',
      name: 'HQ-VPN-Out',
      type: 'vpn_gateway',
      ip: '10.3.0.1',
      cidr: '10.3.0.0/24',
      x: 200,
      y: 0,
      routes: [
        { destinationCidr: '10.4.0.0/24', nextHop: '10.4.0.1', interfaceName: 'eth0', metric: 1, proto: 'S' },
      ],
    });
    const cloud = makeNode({
      id: 'cloud',
      name: 'Cloud-VPN',
      type: 'vpn_gateway',
      ip: '10.4.0.1',
      cidr: '10.4.0.0/24',
      x: 300,
      y: 0,
      routes: [
        { destinationCidr: '10.4.0.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
      ],
    });
    const snifferTunnel2 = makeNode({
      id: 'red-t2',
      name: 'Red-Tunnel2',
      type: 'red_attacker',
      team: 'red',
      ip: '10.9.0.66',
      cidr: '10.9.0.0/24',
      x: 250,
      y: 20,
      wirelessRadius: 120,
      sniffing: true,
    });
    const links: NetworkLink[] = [
      {
        id: 'g1',
        sourceId: 'branch',
        targetId: 'hq-in',
        medium: 'wifi_6',
        bandwidthMbps: 300,
        latencyMs: 2,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      },
      {
        id: 'g2',
        sourceId: 'hq-in',
        targetId: 'hq-out',
        medium: 'ethernet',
        bandwidthMbps: 1000,
        latencyMs: 1,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      },
      {
        id: 'g3',
        sourceId: 'hq-out',
        targetId: 'cloud',
        medium: 'wifi_6',
        bandwidthMbps: 300,
        latencyMs: 2,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      },
    ];
    const tunnels: VpnTunnel[] = [
      { id: 'vpn-1', peerAId: 'branch', peerBId: 'hq-in', cipher: 'wireguard-noise', active: true },
      { id: 'vpn-2', peerAId: 'hq-out', peerBId: 'cloud', cipher: 'wireguard-noise', active: true },
    ];

    const plan = planPacketRoute({
      source: branch,
      target: cloud,
      nodes: [branch, hqIn, hqOut, cloud, snifferTunnel2],
      links,
      vpnTunnels: tunnels,
      mitmSessions: [],
      protocol: 'HTTP',
      dstPort: 80,
    });
    expect(plan.reachable).toBe(true);
    expect(plan.vpnRanges).toEqual([
      [0, 1],
      [2, 3],
    ]);
    const t2Hit = plan.interceptions.find((x) => x.attackerId === 'red-t2' && x.hopIndex === 2);
    expect(t2Hit?.insideVpn).toBe(true);
    expect(isAttackerAbleToRead('none', [t2Hit!])).toBe(false);
    expect(
      isAttackerAbleToRead('none', [
        {
          attackerId: 'lan-fox',
          hopIndex: 0,
          linkId: 'g1',
          medium: 'ethernet',
          linkSecurity: 'none',
          insideVpn: false,
        },
      ])
    ).toBe(true);
  });

  it('reports HOST_UNREACHABLE (not TTL_EXCEEDED) when L3 Connected-route target cable is cut', () => {
    const p = createEnterprisePreset();
    const eff = computeEffectiveLinks(p.nodes, p.links, []);
    const nodes = convergeOspfNetwork(p.nodes, eff.links).updatedNodes;
    const rtCore = nodes.find((n) => n.id === 'rt-core')!;
    const patchedNodes = nodes.map((n) => (n.id === 'fw-blue' ? { ...n, gateway: rtCore.ip } : n));
    const cutLinks = eff.links.filter(
      (l) =>
        !(
          (l.sourceId === 'fw-blue' && l.targetId === 'srv-web') ||
          (l.targetId === 'fw-blue' && l.sourceId === 'srv-web')
        )
    );
    const plan = planPacketRoute({
      source: patchedNodes.find((n) => n.id === 'pc-alice')!,
      target: patchedNodes.find((n) => n.id === 'srv-web')!,
      nodes: patchedNodes,
      links: cutLinks,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(plan.reachable).toBe(false);
    expect(plan.reason).toContain('HOST_UNREACHABLE');
    expect(plan.reason).not.toContain('TTL_EXCEEDED');
  });

  it('converges RFC 4271 BGP /25 hijack without cross-AS localPref leak and blocks via RPKI ROA', () => {
    const cloud = createGlobalIspCloudPreset();
    const eff = computeEffectiveLinks(cloud.nodes, cloud.links, []);
    const hijackEv = {
      attackerId: 'rogue-as',
      attackerAs: 65666,
      hijackedPrefix: '100.64.30.0/24',
      subPrefix: '100.64.30.0/25',
      active: true,
    };
    const hijacked = convergeBgpInternet(cloud.nodes, eff.links, hijackEv, cloud.subnets);
    expect(hijacked.hijackedRouters).toBeGreaterThan(0);
    expect(hijacked.peerPairs.length).toBeGreaterThan(0);
    expect(
      hijacked.updatedNodes
        .find((n) => n.id === 'isp-r1')!
        .bgpTable?.find((b) => b.prefix === '100.64.30.0/25')?.localPref
    ).toBe(100);

    const rpkiNodes = cloud.nodes.map((n) => (n.team !== 'red' ? { ...n, rpkiEnabled: true } : n));
    const defended = convergeBgpInternet(rpkiNodes, eff.links, hijackEv, cloud.subnets);
    expect(defended.rpkiRejectedCount).toBeGreaterThan(0);
    expect(defended.hijackedRouters).toBe(0);
  });

  it('routes end-to-end across Multi-AS Global ISP Cloud via eBGP without OSPF Connected leak', () => {
    const cloud = createGlobalIspCloudPreset();
    const eff = computeEffectiveLinks(cloud.nodes, cloud.links, []);
    const ospf = convergeOspfNetwork(cloud.nodes, eff.links);
    const fullBgp = convergeBgpInternet(ospf.updatedNodes, eff.links, null, cloud.subnets);
    const cloudPlan = planPacketRoute({
      source: fullBgp.updatedNodes.find((n) => n.id === 'hq-pc')!,
      target: fullBgp.updatedNodes.find((n) => n.id === 'web-node-2')!,
      nodes: fullBgp.updatedNodes,
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(cloudPlan.reachable).toBe(true);
    expect(cloudPlan.pathNodeIds).toContain('isp-r2');
    expect(cloudPlan.pathNodeIds).toContain('cloud-vpn');
  });

  it('reproduces Gao-Rexford BGP Route Leak when enforceValleyFree=false and prevents it when true', () => {
    const preset = createBgpRouteLeakRtbhPreset();
    const eff = computeEffectiveLinks(preset.nodes, preset.links, []);
    const leaked = convergeBgpInternet(preset.nodes, eff.links, null, preset.subnets);
    expect(leaked.routeLeaksDetected).toBeGreaterThan(0);

    const hardenedNodes = preset.nodes.map((n) =>
      n.id === 'isp-leak' && n.bgpPeers
        ? { ...n, bgpPeers: n.bgpPeers.map((p) => ({ ...p, enforceValleyFree: true })) }
        : n
    );
    expect(convergeBgpInternet(hardenedNodes, eff.links, null, preset.subnets).routeLeaksDetected).toBe(0);
  });

  it('honors BGP exportAsPathPrepend and RTBH 65535:666 blackhole drops in forwarding', () => {
    const preset = createBgpRouteLeakRtbhPreset();
    const eff = computeEffectiveLinks(preset.nodes, preset.links, []);
    const prependedNodes = preset.nodes.map((n) =>
      n.id === 'cloud-gw' && n.bgpPeers
        ? { ...n, bgpPeers: n.bgpPeers.map((p) => ({ ...p, exportAsPathPrepend: 2 })) }
        : n
    );
    const prepRes = convergeBgpInternet(prependedNodes, eff.links, null, preset.subnets);
    const originEntry = prepRes.updatedNodes
      .find((n) => n.id === 'isp-t2')!
      .bgpTable?.find((b) => b.prefix === '100.64.80.0/24');
    expect(originEntry?.asPath.filter((a) => a === 65400).length).toBeGreaterThanOrEqual(3);

    const rtbhNodes = preset.nodes.map((n) =>
      n.id === 'isp-t2'
        ? {
            ...n,
            bgpTable: [
              {
                prefix: '100.64.80.0/24',
                originAs: 65400,
                asPath: [65200, 65400],
                nextHopIp: '100.64.80.1',
                nextHopNodeId: 'cloud-gw',
                localPref: 200,
                rpkiStatus: 'VALID' as const,
                communities: ['65535:666'],
                blackholed: true,
              },
            ],
          }
        : n
    );
    const rtbhConv = convergeBgpInternet(rtbhNodes, eff.links, null, preset.subnets);
    expect(rtbhConv.rtbhBlackholedCount).toBeGreaterThan(0);

    const plan = planPacketRoute({
      source: rtbhConv.updatedNodes.find((n) => n.id === 'user-eu')!,
      target: rtbhConv.updatedNodes.find((n) => n.id === 'origin-web')!,
      nodes: rtbhConv.updatedNodes,
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(plan.reachable).toBe(false);
    expect(plan.reason).toContain('RTBH_BLACKHOLED');
  });

  it('routes Global BGP Anycast (1.1.1.1) to nearest healthy PoP and fails over automatically', () => {
    const lab = createGlobalAnycastEcmpLabPreset();
    const eff = computeEffectiveLinks(lab.nodes, lab.links, []);
    const conv = convergeOspfNetwork(lab.nodes, eff.links).updatedNodes;
    const alice = conv.find((n) => n.id === 'us-alice')!;

    const res1 = resolveAnycastTarget({
      source: alice,
      anycastIp: '1.1.1.1',
      nodes: conv,
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(res1.selectedTarget?.id).toBe('pop-us-west');
    expect(res1.reachableCount).toBe(2);

    const failedNodes = conv.map((n) => (n.id === 'pop-us-west' ? { ...n, status: 'offline' as const } : n));
    const eff2 = computeEffectiveLinks(failedNodes, lab.links, []);
    const res2 = resolveAnycastTarget({
      source: alice,
      anycastIp: '1.1.1.1',
      nodes: failedNodes,
      links: eff2.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(res2.selectedTarget?.id).toBe('pop-eu-frankfurt');
    expect(res2.reachableCount).toBe(1);
  });

  it('balances traffic across dual-active ECMP trunks via 5-tuple hashing and splits flow load evenly', () => {
    const lab = createGlobalAnycastEcmpLabPreset();
    const eff = computeEffectiveLinks(lab.nodes, lab.links, []);
    const conv = convergeOspfNetwork(lab.nodes, eff.links).updatedNodes;
    const alice = conv.find((n) => n.id === 'us-alice')!;
    const popWest = conv.find((n) => n.id === 'pop-us-west')!;

    const p0 = planPacketRoute({
      source: alice,
      target: popWest,
      nodes: conv,
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
      ecmpHashSeed: 0,
    });
    const p1 = planPacketRoute({
      source: alice,
      target: popWest,
      nodes: conv,
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
      ecmpHashSeed: 1,
    });
    expect(p0.ecmpGroupSize).toBe(2);
    expect(p0.pathNodeIds).not.toEqual(p1.pathNodeIds);

    const loads = computeWorldLinkLoads({ nodes: conv, links: eff.links, flows: lab.flows || [] });
    expect(loads['ae3']?.loadMbps).toBeCloseTo(400, 0);
    expect(loads['ae4']?.loadMbps).toBeCloseTo(400, 0);
  });

  it('converges Multi-Area OSPF (Area 0 + ABR O IA + Stub 0.0.0.0/0) and blocks non-backbone Area 1<->Area 2 transit', () => {
    const r0 = makeNode({
      id: 'r0',
      name: 'Area0-ABR',
      type: 'router',
      ip: '10.0.0.1',
      cidr: '10.0.0.0/24',
      ospfEnabled: true,
      ospfArea: 0,
    });
    const rStub = makeNode({
      id: 'r1',
      name: 'Area1-Stub',
      type: 'router',
      ip: '10.1.0.1',
      cidr: '10.1.0.0/24',
      ospfEnabled: true,
      ospfArea: 1,
      ospfStubArea: true,
    });
    const rArea2 = makeNode({
      id: 'r2',
      name: 'Area2-Isolated',
      type: 'router',
      ip: '10.2.0.1',
      cidr: '10.2.0.0/24',
      ospfEnabled: true,
      ospfArea: 2,
    });
    const links: NetworkLink[] = [
      {
        id: 'l01',
        sourceId: 'r0',
        targetId: 'r1',
        medium: 'fiber_wan',
        bandwidthMbps: 1000,
        latencyMs: 2,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
        ospfCost: 1,
      },
      {
        id: 'l12',
        sourceId: 'r1',
        targetId: 'r2',
        medium: 'fiber_wan',
        bandwidthMbps: 1000,
        latencyMs: 2,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
        ospfCost: 1,
      },
    ];
    const conv = convergeOspfNetwork([r0, rStub, rArea2], links).updatedNodes;
    expect(
      conv
        .find((n) => n.id === 'r0')!
        .routes.some((rt) => rt.destinationCidr === '10.1.0.0/24' && rt.proto === 'O IA')
    ).toBe(true);
    expect(
      conv
        .find((n) => n.id === 'r1')!
        .routes.some((rt) => rt.destinationCidr === '0.0.0.0/0' && rt.proto === 'O IA')
    ).toBe(true);
    expect(
      conv
        .find((n) => n.id === 'r1')!
        .routes.some((rt) => rt.destinationCidr === '10.0.0.0/24' && rt.proto === 'O IA')
    ).toBe(false);
    expect(conv.find((n) => n.id === 'r2')!.routes.some((rt) => rt.destinationCidr === '10.0.0.0/24')).toBe(
      false
    );
  });

  it('elects STP Root Bridge, blocks redundant loops, detects L2 Broadcast Storm when disabled, and handles RF physics', () => {
    const bb = createOspfStpBackbonePreset();
    const eff = computeEffectiveLinks(bb.nodes, bb.links, []);
    expect(eff.stp.rootBridgeId).toBe('sw-root');
    expect(eff.stp.blockedLinkIds.length).toBe(1);

    const stormNodes = bb.nodes.map((n) => (n.type === 'switch' ? { ...n, stpDisabled: true } : n));
    const storm = computeStpTopology(stormNodes, bb.links);
    expect(storm.summary.broadcastStorm).toBe(true);
    expect((storm.summary.stormNodeIds || []).length).toBeGreaterThanOrEqual(2);
    expect(storm.summary.blockedLinkIds.length).toBe(0);

    const healed = computeStpTopology(bb.nodes, bb.links);
    expect(healed.summary.broadcastStorm).toBe(false);

    const iot = createAllProtocolPreset();
    const jammedNodes = iot.nodes.map((n) => (n.id === 'red-rf' ? { ...n, jammingActive: true } : n));
    expect(computeEffectiveLinks(jammedNodes, iot.links, []).links.some((l) => l.jammed)).toBe(true);

    expect(segmentsIntersect(0, 0, 10, 0, 5, 0, 15, 0)).toBe(true);
    expect(segmentsIntersect(0, 0, 10, 0, 10, 0, 10, 10)).toBe(true);
    const metalWall: RfWall = {
      id: 'w1',
      name: 'Shield',
      material: 'metal_shield',
      x1: 110,
      y1: -100,
      x2: 110,
      y2: 100,
      attenuationDb: 40,
    };
    expect(evaluateRfPropagation({ x: 0, y: 0 }, { x: 220, y: 0 }, 'wifi_6', []).reachable).toBe(true);
    expect(evaluateRfPropagation({ x: 0, y: 0 }, { x: 220, y: 0 }, 'wifi_6', [metalWall]).reachable).toBe(
      false
    );
  });
});
