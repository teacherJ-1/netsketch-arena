import { describe, it, expect } from 'vitest';
import { DEFAULT_L3_TTL_HOPS } from '../../src/config/constants';
import { HostNode, NetworkLink } from '../../src/engine/types';
import { validateTopologyPayload } from '../../src/engine/topologyValidation';
import { applyDnatForwarding } from '../../src/engine/natEngine';
import { convergeBgpInternet } from '../../src/engine/bgpEngine';
import { convergeOspfNetwork } from '../../src/engine/routingProtocolEngine';
import {
  formatIpv6,
  isIpv6InCidr,
  longestPrefixMatchV6,
  parseIpv6ToBigInt,
} from '../../src/engine/ipv6';
import { discoverOverlayTunnels, findTraversedOverlayTunnel } from '../../src/engine/overlayEngine';
import {
  createTcpReactiveState,
  onTcpDupAck,
  onTcpNewAck,
  onTcpTimeoutDrop,
} from '../../src/engine/tcpReactiveEngine';
import { exportTopologyToDsl, parseTopologyDsl } from '../../src/engine/topologyDsl';
import { NodeSandboxHost } from '../../src/engine/nodeRuntime';

function makeRouter(id: string, ip: string, cidr: string, overrides: Partial<HostNode> = {}): HostNode {
  return {
    id,
    name: id.toUpperCase(),
    type: 'router',
    team: 'neutral',
    x: 100,
    y: 100,
    ip,
    cidr,
    gateway: ip,
    mac: '02:00:00:00:00:01',
    vlanId: 1,
    os: 'IOS-XR',
    status: 'online',
    cpuLoad: 5,
    wirelessRadius: 0,
    arpTable: [],
    routes: [{ destinationCidr: cidr, nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' }],
    firewallRules: [],
    services: [],
    dnsRecords: [],
    daiEnabled: false,
    idsEnabled: false,
    ipsAutoBlock: false,
    honeypot: false,
    sniffing: false,
    defaultCrypto: 'none',
    keyFingerprint: 'aa:bb',
    logs: [],
    ...overrides,
  };
}

function makeLink(id: string, sourceId: string, targetId: string, overrides: Partial<NetworkLink> = {}): NetworkLink {
  return {
    id,
    sourceId,
    targetId,
    medium: 'fiber_wan',
    bandwidthMbps: 1000,
    latencyMs: 2,
    lossRate: 0,
    linkSecurity: 'none',
    active: true,
    jammed: false,
    ...overrides,
  };
}

describe('Scale, Persistence & Validation Upgrades', () => {
  it('uses standard 64-hop IPv4 default TTL for global topologies', () => {
    expect(DEFAULT_L3_TTL_HOPS).toBe(64);
  });

  it('validates and preserves nodePrograms in topology JSON while blocking unsafe scripts', () => {
    const r1 = makeRouter('r1', '10.0.0.1', '10.0.0.0/24');
    const basePayload = {
      subnets: [
        {
          id: 's1',
          name: 'Core',
          cidr: '10.0.0.0/24',
          gateway: '10.0.0.1',
          vlanId: 10,
          color: '#2563EB',
          description: 'Core',
        },
      ],
      nodes: [r1],
      links: [],
      walls: [],
    };

    const valid = validateTopologyPayload({
      ...basePayload,
      nodePrograms: {
        r1: {
          name: 'SDN Guard',
          code: 'function onInit(h) { h.kv.set("ready", true); }',
          enabled: true,
          tickMs: 500,
          env: { mode: 'strict' },
        },
      },
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.nodePrograms?.r1?.name).toBe('SDN Guard');
      expect(valid.data.nodePrograms?.r1?.env?.mode).toBe('strict');
    }

    const malicious = validateTopologyPayload({
      ...basePayload,
      nodePrograms: {
        r1: {
          name: 'Evil',
          code: 'function onTick() { fetch("https://evil.invalid"); }',
          enabled: true,
          tickMs: 500,
        },
      },
    });
    expect(malicious.ok).toBe(false);
  });
});

describe('Inbound DNAT Port Forwarding', () => {
  it('translates public destination port to internal LAN host and records DNAT entry', () => {
    const gw = makeRouter('gw', '192.168.10.1', '192.168.10.0/24', {
      natEnabled: true,
      natPublicIp: '203.0.113.50',
      dnatRules: [
        {
          id: 'dnat-1',
          protocol: 'TCP',
          externalPort: 8443,
          internalIp: '192.168.10.20',
          internalPort: 443,
          enabled: true,
        },
      ],
    });

    const hit = applyDnatForwarding(gw, '198.51.100.7', 54321, '203.0.113.50', 8443, 'HTTPS');
    expect(hit).not.toBeNull();
    expect(hit?.internalIp).toBe('192.168.10.20');
    expect(hit?.internalPort).toBe(443);
    expect(hit?.natTable[0]?.kind).toBe('DNAT');

    // UDP should not match TCP-only DNAT rule
    const miss = applyDnatForwarding(gw, '198.51.100.7', 54321, '203.0.113.50', 8443, 'UDP');
    expect(miss).toBeNull();
  });
});

describe('BGP iBGP Route Reflector, MED & Route-Map Filters', () => {
  it('enforces iBGP split-horizon by default and reflects routes when Route Reflector is enabled', () => {
    const buildTriad = (rrEnabled: boolean) => {
      const r1 = makeRouter('r1', '10.1.0.1', '10.1.0.0/24', {
        asNumber: 65100,
        bgpEnabled: true,
      });
      const r2 = makeRouter('r2', '10.2.0.1', '10.2.0.0/24', {
        asNumber: 65100,
        bgpEnabled: true,
        bgpRouteReflector: rrEnabled,
        bgpPeers: rrEnabled
          ? [
              { peerNodeId: 'r1', peerAs: 65100, relationship: 'peer', enforceValleyFree: false, isRouteReflectorClient: true },
              { peerNodeId: 'r3', peerAs: 65100, relationship: 'peer', enforceValleyFree: false, isRouteReflectorClient: true },
            ]
          : undefined,
      });
      const r3 = makeRouter('r3', '10.3.0.1', '10.3.0.0/24', {
        asNumber: 65100,
        bgpEnabled: true,
      });
      const links = [makeLink('l1', 'r1', 'r2'), makeLink('l2', 'r2', 'r3')];
      return convergeBgpInternet([r1, r2, r3], links);
    };

    const withoutRr = buildTriad(false);
    const r3NoRr = withoutRr.updatedNodes.find((n) => n.id === 'r3')!;
    expect(r3NoRr.bgpTable?.some((r) => r.prefix === '10.1.0.0/24')).toBe(false);

    const withRr = buildTriad(true);
    const r3WithRr = withRr.updatedNodes.find((n) => n.id === 'r3')!;
    const reflected = r3WithRr.bgpTable?.find((r) => r.prefix === '10.1.0.0/24');
    expect(reflected).toBeDefined();
    expect(reflected?.learnedVia).toBe('iBGP');
    expect(reflected?.originatorId).toBe('r1');
  });

  it('uses MED tie-breaker and applies route-map deny filters', () => {
    const a1 = makeRouter('a1', '10.10.0.1', '10.10.0.0/24', {
      asNumber: 65100,
      bgpEnabled: true,
      bgpTable: [
        {
          prefix: '10.99.0.0/24',
          originAs: 65100,
          asPath: [65100],
          nextHopIp: '0.0.0.0',
          nextHopNodeId: 'a1',
          localPref: 100,
          rpkiStatus: 'VALID',
          communities: ['65100:100'],
        },
      ],
      bgpPeers: [{ peerNodeId: 'b1', peerAs: 65200, relationship: 'peer', enforceValleyFree: false, exportMed: 150 }],
    });
    const a2 = makeRouter('a2', '10.10.0.2', '10.10.0.0/24', {
      asNumber: 65100,
      bgpEnabled: true,
      bgpPeers: [{ peerNodeId: 'b1', peerAs: 65200, relationship: 'peer', enforceValleyFree: false, exportMed: 20 }],
    });
    const b1WithDeny = makeRouter('b1', '10.20.0.1', '10.20.0.0/24', {
      asNumber: 65200,
      bgpEnabled: true,
      bgpPeers: [
        {
          peerNodeId: 'a1',
          peerAs: 65100,
          relationship: 'peer',
          enforceValleyFree: false,
          routeMapDenyPrefixes: ['10.99.0.0/24'],
        },
        { peerNodeId: 'a2', peerAs: 65100, relationship: 'peer', enforceValleyFree: false },
      ],
    });
    const b1NoDeny = makeRouter('b1', '10.20.0.1', '10.20.0.0/24', {
      asNumber: 65200,
      bgpEnabled: true,
    });

    const unfiltered = convergeBgpInternet([a1, a2, b1NoDeny], [makeLink('l1', 'a1', 'b1'), makeLink('l2', 'a2', 'b1')]);
    expect(unfiltered.updatedNodes.find((n) => n.id === 'b1')!.bgpTable?.some((r) => r.prefix === '10.99.0.0/24')).toBe(
      true
    );

    const res = convergeBgpInternet([a1, a2, b1WithDeny], [makeLink('l1', 'a1', 'b1'), makeLink('l2', 'a2', 'b1')]);
    const b1Out = res.updatedNodes.find((n) => n.id === 'b1')!;
    const best10 = b1Out.bgpTable?.find((r) => r.prefix === '10.10.0.0/24');
    expect(best10?.nextHopIp).toBe('10.10.0.2');
    expect(best10?.med).toBe(20);
    expect(b1Out.bgpTable?.some((r) => r.prefix === '10.99.0.0/24')).toBe(false);
  });
});

describe('Per-Interface OSPF Area ABR', () => {
  it('bridges Area 0 and Area 1 via per-NIC ospfArea configuration', () => {
    const r0 = makeRouter('r0', '10.0.0.1', '10.0.0.0/24', { ospfArea: 0 });
    const abr = makeRouter('abr', '10.0.0.2', '10.0.0.0/24', {
      ospfArea: 0,
      interfaces: [
        { id: 'eth0', name: 'eth0', mac: '02:00:00:00:00:10', ip: '10.0.0.2', cidr: '10.0.0.0/24', vlanId: 1, ospfArea: 0, portMode: 'access', mtu: 1500, status: 'UP' },
        { id: 'eth1', name: 'eth1', mac: '02:00:00:00:00:11', ip: '10.1.0.2', cidr: '10.1.0.0/24', vlanId: 2, ospfArea: 1, portMode: 'access', mtu: 1500, status: 'UP' },
      ],
    });
    const r1 = makeRouter('r1', '10.1.0.1', '10.1.0.0/24', { ospfArea: 1 });
    const links = [
      makeLink('l0', 'r0', 'abr', { targetIfId: 'eth0' }),
      makeLink('l1', 'abr', 'r1', { sourceIfId: 'eth1' }),
    ];

    const res = convergeOspfNetwork([r0, abr, r1], links);
    const r0Out = res.updatedNodes.find((n) => n.id === 'r0')!;
    const iaRoute = r0Out.routes.find((r) => r.destinationCidr === '10.1.0.0/24');
    expect(iaRoute).toBeDefined();
    expect(iaRoute?.proto).toBe('O IA');
  });
});

describe('IPv6 128-bit LPM, VXLAN/MPLS Overlays & RFC 5681 Reactive TCP', () => {
  it('formats canonical RFC 5952 IPv6 and resolves 128-bit longest prefix match', () => {
    const addr = parseIpv6ToBigInt('2001:0db8:0000:0000:0000:0000:0000:0001');
    expect(addr).not.toBeNull();
    expect(formatIpv6(addr!)).toBe('2001:db8::1');
    expect(parseIpv6ToBigInt('2001::1::2')).toBeNull();
    expect(isIpv6InCidr('2001:db8:abcd::42', '2001:db8:abcd::/48')).toBe(true);

    const match = longestPrefixMatchV6('2001:db8:1:2::99', [
      { destinationCidr: '::/0', nextHop: 'fe80::1', metric: 10, proto: 'S' },
      { destinationCidr: '2001:db8::/32', nextHop: 'fe80::2', metric: 10, proto: 'B' },
      { destinationCidr: '2001:db8:1:2::/64', nextHop: 'fe80::3', metric: 5, proto: 'O' },
    ]);
    expect(match?.nextHop).toBe('fe80::3');
  });

  it('discovers and matches VXLAN and MPLS overlay tunnels along routed paths', () => {
    const vtepA = makeRouter('vtep-a', '10.0.0.1', '10.0.0.0/24', {
      overlayTunnels: [
        { id: 'ov-1', type: 'vxlan', peerNodeId: 'vtep-b', vniOrLabel: 10050, localVtepIp: '10.0.0.1', remoteVtepIp: '10.0.0.2', active: true },
      ],
    });
    const transit = makeRouter('transit', '10.0.0.9', '10.0.0.0/24');
    const vtepB = makeRouter('vtep-b', '10.0.0.2', '10.0.0.0/24');

    expect(discoverOverlayTunnels([vtepA, transit, vtepB])).toHaveLength(1);
    const traversed = findTraversedOverlayTunnel(['vtep-a', 'transit', 'vtep-b'], [vtepA, transit, vtepB]);
    expect(traversed?.encapLabel).toContain('VXLAN VNI=10050');
  });

  it('runs RFC 5681 Slow Start, 3x DupACK Fast Retransmit, and RTO Timeout backoff', () => {
    let st = createTcpReactiveState(1000, 4, 200);
    for (let i = 0; i < 4; i++) {
      st = onTcpNewAck(st, 1000 + (i + 1) * 1460).state;
    }
    expect(st.phase).toBe('CONGESTION_AVOIDANCE');
    expect(st.cwnd).toBeGreaterThanOrEqual(4);

    st = onTcpDupAck(st, 6840).state;
    st = onTcpDupAck(st, 6840).state;
    const fastRetx = onTcpDupAck(st, 6840);
    expect(fastRetx.retransmitSeq).toBe(6840);
    expect(fastRetx.state.phase).toBe('FAST_RECOVERY');
    expect(fastRetx.state.fastRetransmits).toBe(1);

    const exited = onTcpNewAck(fastRetx.state, 8300);
    expect(exited.state.phase).toBe('CONGESTION_AVOIDANCE');

    const timeout = onTcpTimeoutDrop(exited.state, 8300);
    expect(timeout.retransmitSeq).toBe(8300);
    expect(timeout.state.cwnd).toBe(1);
    expect(timeout.state.rtoMs).toBe(400);
    expect(timeout.state.timeoutRetransmits).toBe(1);
  });
});

describe('SDN Control-Plane API & Declarative Topology DSL', () => {
  it('exposes host.net.* SDN control-plane actions from programmable node scripts', () => {
    const sandbox = new NodeSandboxHost();
    const res = sandbox.deploy({
      nodeId: 'sdn-ctrl',
      name: 'SDN-Controller',
      ip: '10.0.0.10',
      code: `
        function onInit(host) {
          host.net.addAcl({ action: 'DENY', srcIp: '198.51.100.66', port: '443', direction: 'IN' });
          host.net.addRoute('172.16.0.0/16', '10.0.0.1', 5);
          host.net.announceBgp('198.51.100.66/32', true);
          host.net.setQuarantine('bad-node', true);
        }
      `,
    });
    expect(res.ok).toBe(true);
    const types = res.actions.map((a) => a.type);
    expect(types).toContain('net_add_acl');
    expect(types).toContain('net_add_route');
    expect(types).toContain('net_announce_bgp');
    expect(types).toContain('net_set_quarantine');
  });

  it('expands host[1..20] ranges in Topology DSL and round-trips through exportTopologyToDsl', () => {
    const dsl = `
name: Scale-Test-Fabric
subnets:
  - id: sub1 | name: Lab-LAN | cidr: 10.50.0.0/24 | gw: 10.50.0.1 | vlan: 50 | as: 65500 | ipv6: 2001:db8:50::/48
nodes:
  - id: core | type: router | ip: 10.50.0.1 | cidr: 10.50.0.0/24 | as: 65500 | rr: true | nat: 203.0.113.9
  - id: host[1..20] | type: pc | ip: 10.50.0.10 | cidr: 10.50.0.0/24 | gw: 10.50.0.1
links:
  - core -- host[1..20] | medium: ethernet | bw: 100 | latency: 1
`;
    const parsed = parseTopologyDsl(dsl);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.data.nodes).toHaveLength(21);
    expect(parsed.data.links).toHaveLength(20);
    expect(parsed.data.nodes.find((n) => n.id === 'host20')?.ip).toBe('10.50.0.29');
    expect(parsed.data.nodes.find((n) => n.id === 'core')?.bgpRouteReflector).toBe(true);

    const exported = exportTopologyToDsl(
      parsed.data.name,
      parsed.data.subnets,
      parsed.data.nodes,
      parsed.data.links
    );
    const reparsed = parseTopologyDsl(exported);
    expect(reparsed.ok).toBe(true);
    if (reparsed.ok) {
      expect(reparsed.data.nodes).toHaveLength(21);
      expect(reparsed.data.links).toHaveLength(20);
    }
  });
});
