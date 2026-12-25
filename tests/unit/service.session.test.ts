import { describe, expect, it } from 'vitest';
import {
  buildDhcpDoraSequence,
  buildDnsSequence,
  buildTcpTlsSequence,
} from '../../src/engine/protocolStateEngine';
import { computeEffectiveLinks } from '../../src/engine/routerEngine';
import { updateSwitchMacTable } from '../../src/engine/routingProtocolEngine';
import {
  buildHierarchicalDnsPlan,
  evaluateCdnCache,
  selectLoadBalancerBackend,
} from '../../src/engine/cloudInfraEngine';
import { buildServerServiceResponse } from '../../src/engine/pipeline/appServiceStage';
import { lpmRoutingStage } from '../../src/engine/pipeline/lpmRoutingStage';
import { PacketContext } from '../../src/engine/pipeline/types';
import { executeHostCommand } from '../../src/engine/terminalEngine';
import { matchesPacketDisplayFilter } from '../../src/components/panels/packetFilter';
import { formatHexAsciiRows } from '../../src/components/panels/PacketHexDump';
import { generateAuditReportMarkdown } from '../../src/engine/missions';
import {
  createEnterprisePreset,
  createGlobalAnycastEcmpLabPreset,
  createGlobalIspCloudPreset,
  createOspfStpBackbonePreset,
} from '../../src/engine/presets';
import { sanitizeDiagnostics } from '../../src/hooks/sanitizeDiagnostics';
import { makeNode } from './testHelpers';

it('redacts credentials, user paths and script/session fields in diagnostics', () => {
  const diagnostics = {
    logs: [
      'Bearer fake.value==',
      '-----BEGIN RSA PRIVATE KEY-----\nfixture\n-----END RSA PRIVATE KEY-----',
      'AKIA' + 'X'.repeat(16),
      'C:\\Users\\Example\\Desktop\\trace.log',
    ],
    node: { microScript: 'fixture', scriptState: { count: 1 }, sessionTable: [{ id: 42 }] },
  };

  expect(sanitizeDiagnostics(diagnostics)).toEqual({
    logs: ['Bearer [REDACTED]', '[REDACTED]', '[REDACTED]', '<USER_HOME>\\Desktop\\trace.log'],
    node: { microScript: '[REDACTED]', scriptState: '[REDACTED]', sessionTable: '[REDACTED]' },
  });
});

describe('L4/L7 Services, Bidirectional Responses, Sessions, CLI & Audit Report', () => {
  it('generates concurrent sliding-window TCP batches, DHCP DORA, and DNS frames', () => {
    const p = createEnterprisePreset();
    const alice = p.nodes.find((n) => n.id === 'pc-alice')!;
    const web = p.nodes.find((n) => n.id === 'srv-web')!;
    const { frames } = buildTcpTlsSequence({
      source: alice,
      target: web,
      protocol: 'HTTPS',
      srcPort: 51234,
      dstPort: 443,
      payload: 'Enterprise concurrent sliding-window payload spanning multiple MSS segments cleanly!',
      crypto: 'tls13-aes-256-gcm',
      includeArp: true,
      includeTls: true,
      includeTeardown: true,
      linkLossRate: 0.01,
      forceDropOnce: true,
    });
    expect(frames.filter((f) => f.windowBatchId === 1).length).toBe(2);
    expect(frames.some((f) => f.isRetransmit)).toBe(true);
    expect(buildDhcpDoraSequence(alice, web, '192.168.10.55').length).toBe(4);
    expect(buildDnsSequence('api.corp.internal', '10.0.20.10').length).toBe(2);
  });

  it('performs L7 Load Balancing, CDN MISS->HIT caching, DNSSEC anti-poisoning, and Switch CAM learning', () => {
    const cloud = createGlobalIspCloudPreset();
    const eff = computeEffectiveLinks(cloud.nodes, cloud.links, []);
    const lb = cloud.nodes.find((n) => n.id === 'cloud-lb')!;
    const p1 = selectLoadBalancerBackend(lb, cloud.nodes, eff.links);
    const p2 = selectLoadBalancerBackend({ ...lb, lbCursor: p1!.nextCursor }, cloud.nodes, eff.links);
    expect(p1!.backend.id).not.toBe(p2!.backend.id);

    const cdn = cloud.nodes.find((n) => n.id === 'cloud-cdn')!;
    const miss = evaluateCdnCache(cdn, 'GET /index.html');
    const hit = evaluateCdnCache({ ...cdn, cdnCachedKeys: miss.updatedCache }, 'GET /index.html');
    expect(miss.hit).toBe(false);
    expect(hit.hit).toBe(true);

    const unprotectedNodes = cloud.nodes.map((n) =>
      n.type === 'dns_root' ? { ...n, dnssecEnabled: false } : n
    );
    const poisoned = buildHierarchicalDnsPlan('api.cloud.io', unprotectedNodes, true);
    expect(poisoned.steps.some((s) => s.poisoned)).toBe(true);
    expect(poisoned.dnssecBlocked).toBe(false);

    const dnssecNodes = cloud.nodes.map((n) => (n.type === 'dns_root' ? { ...n, dnssecEnabled: true } : n));
    const shielded = buildHierarchicalDnsPlan('api.cloud.io', dnssecNodes, true);
    expect(shielded.dnssecBlocked).toBe(true);
    expect(shielded.resolvedIp).not.toBe(poisoned.resolvedIp);

    expect(updateSwitchMacTable([], '02:aa:bb:cc:dd:ee', 'pc-1', 'PC-1', 10).length).toBe(1);
  });

  it('generates bidirectional responses: HTTP 401, SQLi leak, TCP RST/SYN-ACK & ICMP TTL=0 Time Exceeded', () => {
    const srv = makeNode({
      id: 'srv-app',
      name: 'AppSrv',
      type: 'server',
      ip: '10.0.20.10',
      services: [{ port: 443, protocol: 'TCP', service: 'https', state: 'OPEN' }],
      serviceConfig: {
        httpRoutes: [
          {
            id: 'r1',
            method: 'GET',
            path: '/admin',
            statusCode: 200,
            requireAuthHeader: true,
            responseBody: '{"admin":true}',
          },
          {
            id: 'r2',
            method: 'POST',
            path: '/login',
            statusCode: 200,
            vulnerableSqli: true,
            responseBody: '{"ok":true}',
          },
        ],
      },
    });
    const world = {
      tick: 1,
      nodes: [srv],
      links: [],
      walls: [],
      subnets: [],
      vpnTunnels: [],
      mitmSessions: [],
      linkLoads: {},
      spanMirroredPackets: [],
    };

    const r401 = buildServerServiceResponse(
      srv,
      {
        id: 'p1',
        sourceId: 'pc',
        targetId: srv.id,
        currentNodeId: srv.id,
        srcIp: '192.168.10.10',
        dstIp: srv.ip,
        srcPort: 50000,
        dstPort: 443,
        protocol: 'HTTPS',
        vlanId: 10,
        ttl: 64,
        sizeBytes: 100,
        crypto: 'tls13-aes-256-gcm',
        attackKind: 'none',
        payload: 'GET /admin',
        wirePacket: { l7: { kind: 'http', http: { method: 'GET', path: '/admin', headers: {}, body: '' } } },
        extraLatencyMs: 0,
        trace: [],
      },
      world
    );
    expect(r401?.phaseLabel).toBe('HTTP 401');
    expect(r401?.payload).toContain('401 Unauthorized');

    const rSqli = buildServerServiceResponse(
      srv,
      {
        id: 'p2',
        sourceId: 'pc',
        targetId: srv.id,
        currentNodeId: srv.id,
        srcIp: '192.168.10.10',
        dstIp: srv.ip,
        srcPort: 50001,
        dstPort: 443,
        protocol: 'HTTPS',
        vlanId: 10,
        ttl: 64,
        sizeBytes: 100,
        crypto: 'tls13-aes-256-gcm',
        attackKind: 'none',
        payload: "user=' OR 1=1",
        wirePacket: {
          l7: { kind: 'http', http: { method: 'POST', path: '/login', headers: {}, body: "user=' OR 1=1" } },
        },
        extraLatencyMs: 0,
        trace: [],
      },
      world
    );
    expect(rSqli?.phaseLabel).toContain('SQLi');
    expect(rSqli?.payload).toContain('leaked_rows');

    const rRst = buildServerServiceResponse(
      srv,
      {
        id: 'p3',
        sourceId: 'pc',
        targetId: srv.id,
        currentNodeId: srv.id,
        srcIp: '192.168.10.10',
        dstIp: srv.ip,
        srcPort: 50002,
        dstPort: 22,
        protocol: 'TCP',
        tcpFlags: 'SYN',
        vlanId: 10,
        ttl: 64,
        sizeBytes: 60,
        crypto: 'none',
        attackKind: 'none',
        payload: 'SYN',
        extraLatencyMs: 0,
        trace: [],
      },
      world
    );
    expect(rRst?.tcpFlags).toBe('RST,ACK');

    const rSynAck = buildServerServiceResponse(
      srv,
      {
        id: 'p4',
        sourceId: 'pc',
        targetId: srv.id,
        currentNodeId: srv.id,
        srcIp: '192.168.10.10',
        dstIp: srv.ip,
        srcPort: 50003,
        dstPort: 443,
        protocol: 'TCP',
        tcpFlags: 'SYN',
        vlanId: 10,
        ttl: 64,
        sizeBytes: 60,
        crypto: 'none',
        attackKind: 'none',
        payload: 'SYN',
        extraLatencyMs: 0,
        trace: [],
      },
      world
    );
    expect(rSynAck?.tcpFlags).toBe('SYN,ACK');

    const rt = makeNode({ id: 'rt-1', name: 'CoreRT', type: 'router', ip: '192.168.10.1' });
    const ttlCtx: PacketContext = {
      id: 'p5',
      sourceId: 'pc',
      targetId: srv.id,
      currentNodeId: rt.id,
      srcIp: '192.168.10.10',
      dstIp: srv.ip,
      srcPort: 0,
      dstPort: 0,
      protocol: 'ICMP',
      vlanId: 10,
      ttl: 1,
      sizeBytes: 64,
      crypto: 'none',
      attackKind: 'none',
      payload: 'ping',
      extraLatencyMs: 0,
      trace: [],
    };
    expect(lpmRoutingStage.process(ttlCtx, { ...world, nodes: [rt, srv] })).toBe('drop');
    expect(ttlCtx.generatedResponse?.phaseLabel).toBe('ICMP TTL=0');
    expect(ttlCtx.generatedResponse?.payload).toContain('Time Exceeded');
  });

  it('reproduces 2-step L7 Cross-Request Cookie Session Hijacking across hosts', () => {
    const lab = createGlobalAnycastEcmpLabPreset();
    const srv = lab.nodes.find((n) => n.id === 'pop-us-west')!;
    const sessionDirty = new Set<string>();
    const world = {
      tick: 10,
      nodes: [srv],
      links: [],
      walls: [],
      subnets: [],
      vpnTunnels: [],
      mitmSessions: [],
      linkLoads: {},
      spanMirroredPackets: [],
      sessionDirtyNodeIds: sessionDirty,
    };

    const loginResp = buildServerServiceResponse(
      srv,
      {
        id: 'req-login',
        sourceId: 'us-alice',
        targetId: srv.id,
        currentNodeId: srv.id,
        srcIp: '192.168.50.10',
        dstIp: srv.ip,
        srcPort: 50000,
        dstPort: 443,
        protocol: 'HTTPS',
        vlanId: 10,
        ttl: 64,
        sizeBytes: 120,
        crypto: 'none',
        attackKind: 'none',
        payload: 'POST /api/login',
        wirePacket: {
          l7: {
            kind: 'http',
            http: { method: 'POST', path: '/api/login', headers: {}, body: '{"user":"alice"}' },
          },
        },
        extraLatencyMs: 0,
        trace: [],
      },
      world
    );
    expect(loginResp?.phaseLabel).toContain('Set-Cookie');
    const sid = srv.sessionTable?.[0]?.token;
    expect(sid).toBeTruthy();
    expect(sessionDirty.has(srv.id)).toBe(true);

    const unauth = buildServerServiceResponse(
      srv,
      {
        id: 'req-unauth',
        sourceId: 'us-mallory',
        targetId: srv.id,
        currentNodeId: srv.id,
        srcIp: '192.168.50.66',
        dstIp: srv.ip,
        srcPort: 50001,
        dstPort: 443,
        protocol: 'HTTPS',
        vlanId: 10,
        ttl: 64,
        sizeBytes: 100,
        crypto: 'none',
        attackKind: 'none',
        payload: 'GET /admin',
        wirePacket: { l7: { kind: 'http', http: { method: 'GET', path: '/admin', headers: {}, body: '' } } },
        extraLatencyMs: 0,
        trace: [],
      },
      world
    );
    expect(unauth?.phaseLabel).toBe('HTTP 401');

    const hijackCtx: PacketContext = {
      id: 'req-hijack',
      sourceId: 'us-mallory',
      targetId: srv.id,
      currentNodeId: srv.id,
      srcIp: '192.168.50.66',
      dstIp: srv.ip,
      srcPort: 50002,
      dstPort: 443,
      protocol: 'HTTPS',
      vlanId: 10,
      ttl: 64,
      sizeBytes: 120,
      crypto: 'none',
      attackKind: 'none',
      payload: 'GET /admin',
      wirePacket: {
        l7: {
          kind: 'http',
          http: { method: 'GET', path: '/admin', headers: { Cookie: `netsketch_sid=${sid}` }, body: '' },
        },
      },
      extraLatencyMs: 0,
      trace: [],
    };
    const hijacked = buildServerServiceResponse(srv, hijackCtx, world);
    expect(hijacked?.phaseLabel).toContain('Session Hijacked');
    expect(hijacked?.payload).toContain('TOP_SECRET_GLOBAL_KEYS');
    expect(hijackCtx.trace.some((t) => t.startsWith('SESSION_HIJACKED:'))).toBe(true);
  });

  it('prevents empty-traffic topologies from scoring 100/S in audit report and executes host CLI cleanly', async () => {
    const bb = createOspfStpBackbonePreset();
    const eff = computeEffectiveLinks(bb.nodes, bb.links, []);
    const emptyMd = generateAuditReportMarkdown({
      presetName: '空白测试',
      subnets: bb.subnets,
      ctx: {
        nodes: bb.nodes,
        links: eff.links,
        walls: [],
        mitmSessions: [],
        packets: [],
        tcpSessions: [],
        scores: {
          redScore: 0,
          blueScore: 0,
          packetsSent: 0,
          packetsEncrypted: 0,
          packetsIntercepted: 0,
          plaintextLeaked: 0,
          attacksBlocked: 0,
          tamperCaught: 0,
          tcpRetransmits: 0,
          ospfConvergences: 0,
          bgpUpdates: 0,
          cdnHits: 0,
          wallBlocks: 0,
          rpkiBlocks: 0,
        },
        stp: eff.stp,
      },
    });
    expect(emptyMd).toContain('Pending');
    expect(emptyMd).not.toContain('S (Enterprise Grade)');

    const firstNode = bb.nodes[0]!;
    const cliOut = await executeHostCommand('ifconfig', {
      host: firstNode,
      allNodes: bb.nodes,
      onSendPacket: async () => 'ok',
      onPortScan: async () => 'open',
      onStartArpSpoof: () => 'ok',
      onToggleSniff: () => {},
      onAddFirewallDeny: () => {},
      onDnsLookup: async () => '10.0.20.10',
    });
    expect(cliOut.join('\n')).toContain(firstNode.ip);
  });

  it('executes NetOps CLI commands (show bgp, show conntrack, show interfaces, traceroute) and packet display filter / hex dump', async () => {
    const ent = createEnterprisePreset();
    const eff = computeEffectiveLinks(ent.nodes, ent.links, []);
    const alice = ent.nodes.find((n) => n.id === 'pc-alice')!;
    const web = ent.nodes.find((n) => n.id === 'srv-web')!;
    const routerWithState = {
      ...ent.nodes.find((n) => n.id === 'rt-core')!,
      asNumber: 65001,
      rpkiEnabled: true,
      bgpTable: [
        {
          prefix: '100.64.30.0/24',
          originAs: 65300,
          asPath: [65200, 65300],
          nextHopIp: '203.0.113.1',
          nextHopNodeId: 'isp',
          localPref: 200,
          rpkiStatus: 'VALID' as const,
        },
      ],
      conntrack: [
        {
          fiveTuple: '192.168.10.11:51000->10.0.20.10:443/HTTPS',
          state: 'ESTABLISHED' as const,
          expiresAtTick: 400,
          natMapped: { ip: '203.0.113.7', port: 56000 },
        },
      ],
    };

    const baseCtx = {
      allNodes: ent.nodes,
      allLinks: eff.links,
      onSendPacket: async () => 'ok',
      onPortScan: async () => 'open',
      onStartArpSpoof: () => 'ok',
      onToggleSniff: () => {},
      onAddFirewallDeny: () => {},
    };

    const bgpOut = (await executeHostCommand('show bgp', { ...baseCtx, host: routerWithState })).join('\n');
    expect(bgpOut).toContain('100.64.30.0/24');
    expect(bgpOut).toContain('65200 65300');
    expect(bgpOut).toContain('RPKI=ENFORCED');

    const ctOut = (await executeHostCommand('show conntrack', { ...baseCtx, host: routerWithState })).join('\n');
    expect(ctOut).toContain('ESTABLISHED');
    expect(ctOut).toContain('203.0.113.7:56000');

    const ifOut = (await executeHostCommand('show interfaces', { ...baseCtx, host: routerWithState })).join('\n');
    expect(ifOut).toContain('eth0');
    expect(ifOut).toContain(routerWithState.ip);

    const traceOut = (
      await executeHostCommand(`traceroute ${web.ip}`, { ...baseCtx, host: alice })
    ).join('\n');
    expect(traceOut).toContain(`traceroute to ${web.name}`);
    expect(traceOut).toContain(web.ip);

    // Display filter & Hex+ASCII dump helpers
    const nodeMap = new Map(ent.nodes.map((n) => [n.id, n]));
    const samplePkt = {
      id: 'pkt-1',
      timestamp: Date.now(),
      sourceId: alice.id,
      targetId: web.id,
      srcIp: alice.ip,
      dstIp: web.ip,
      srcMac: alice.mac,
      dstMac: web.mac,
      srcPort: 54321,
      dstPort: 443,
      medium: 'ethernet' as const,
      protocol: 'HTTPS' as const,
      plaintext: 'GET /secret',
      deliveredText: '',
      crypto: {
        backend: 'webcrypto-ts' as const,
        actualPrimitive: 'AES-256-GCM',
        envelopeId: 'e1',
        algorithm: 'aes-256-gcm' as const,
        keyBits: 256,
        ivHex: '',
        nonceHex: '',
        authTagHex: '',
        wrappedKeyHex: '',
        ciphertextHex: '',
        ciphertextBase64: '',
        decryptedPreview: '',
        hashAlgo: 'sha256' as const,
        digestHex: '',
        signatureMode: 'none' as const,
        signatureHex: '',
        signatureValid: true,
        keyExchangeInfo: '',
      },
      pathNodeIds: [alice.id, web.id],
      hopIndex: 0,
      progress: 1,
      status: 'blocked' as const,
      blockReason: 'ACL_DENY',
      interceptedBy: [],
      attackerReadable: false,
      attackKind: 'none' as const,
      ttl: 63,
      sizeBytes: 90,
    };
    expect(matchesPacketDisplayFilter(samplePkt, 'proto:https port:443 status:blocked', nodeMap)).toBe(true);
    expect(matchesPacketDisplayFilter(samplePkt, 'proto:dns', nodeMap)).toBe(false);

    const hexRows = formatHexAsciiRows(new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x00]));
    expect(hexRows[0]).toContain('0000  48 65 6c 6c 6f 00');
    expect(hexRows[0]).toContain('|Hello.');
  });
});
