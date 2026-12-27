import { describe, expect, it } from 'vitest';
import { computeEffectiveLinks, planPacketRoute } from '../../src/engine/routerEngine';
import { convergeOspfNetwork } from '../../src/engine/routingProtocolEngine';
import { ensureNodeInterfaces } from '../../src/engine/migrations';
import { verifyTlsCertificate } from '../../src/engine/pkiEngine';
import { PipelineRegistry, defaultPipelineRegistry } from '../../src/engine/pipeline/registry';
import { evaluateLinkCongestion } from '../../src/engine/pipeline/linkQueueStage';
import { conntrackAclStage } from '../../src/engine/pipeline/conntrackAclStage';
import { ipsSpanStage } from '../../src/engine/pipeline/ipsSpanStage';
import {
  MICRO_SCRIPT_TEMPLATES,
  runSandboxedMicroScript,
  validateMicroScript,
} from '../../src/engine/sandboxScriptEngine';
import { createDmzMultiNicPkiPreset, createGlobalIspCloudPreset } from '../../src/engine/presets';
import { executeHostCommand } from '../../src/engine/terminalEngine';
import { dispatchPacketCore } from '../../src/engine/dispatch/packetDispatchCore';
import { INITIAL_SCORES } from '../../src/store/sessionStore';
import { AppProtocol, AttackKind } from '../../src/engine/types';
import { makeNode } from './testHelpers';

describe('9-Stage Pipeline, Stateful Conntrack, WAF/IDS, PKI & Micro-Script VM', () => {
  it('enforces stateful Conntrack ESTABLISHED bypass and SYN Cookie flood mitigation', () => {
    const fw = ensureNodeInterfaces(
      makeNode({
        id: 'fw1',
        name: 'FW1',
        type: 'blue_firewall',
        ip: '192.168.10.1',
        cidr: '192.168.10.0/24',
        synCookieEnabled: true,
        firewallRules: [
          {
            id: 'r1',
            action: 'DENY',
            sourceIp: '203.0.113.0/24',
            protocol: 'ANY',
            port: 'ANY',
            enabled: true,
            comment: 'deny wan',
          },
        ],
        conntrack: [
          {
            fiveTuple: '192.168.10.10:50000->203.0.113.9:443/HTTPS',
            state: 'ESTABLISHED',
            expiresAtTick: 500,
          },
        ],
      })
    );
    const world: import('../../src/engine/pipeline/types').SimWorld = {
      tick: 10,
      nodes: [fw],
      links: [],
      walls: [],
      subnets: [],
      vpnTunnels: [],
      mitmSessions: [],
      linkLoads: {},
      spanMirroredPackets: [],
    };

    const establishedCtx: import('../../src/engine/pipeline/types').PacketContext = {
      id: 'p-ret',
      sourceId: 'wan',
      targetId: 'lan',
      srcIp: '203.0.113.9',
      dstIp: '192.168.10.10',
      srcPort: 443,
      dstPort: 50000,
      protocol: 'HTTPS',
      crypto: 'tls13-aes-256-gcm',
      attackKind: 'none',
      payload: 'HTTP/1.1 200 OK',
      vlanId: 10,
      ttl: 64,
      sizeBytes: 120,
      extraLatencyMs: 0,
      currentNodeId: 'fw1',
      trace: [],
    };
    expect(conntrackAclStage.process(establishedCtx, world)).toBe('continue');

    const synFloodCtx: import('../../src/engine/pipeline/types').PacketContext = {
      ...establishedCtx,
      id: 'p-syn',
      srcIp: '203.0.113.66',
      srcPort: 12345,
      dstPort: 443,
      protocol: 'TCP',
      attackKind: 'syn_flood',
      trace: [],
    };
    expect(conntrackAclStage.process(synFloodCtx, world)).toBe('drop');
    expect(synFloodCtx.dropReason).toContain('SYN_COOKIE');
  });

  it('marks conntrackDirtyNodeIds when SYN_SENT promotes to ESTABLISHED without table length change', () => {
    const fw = ensureNodeInterfaces(
      makeNode({
        id: 'fw-ct',
        name: 'FW',
        type: 'blue_firewall',
        ip: '10.0.0.1',
        conntrack: [
          { fiveTuple: '192.168.1.10:50000->10.0.2.20:443/HTTPS', state: 'SYN_SENT', expiresAtTick: 100 },
        ],
      })
    );
    const dirty = new Set<string>();
    const world = {
      tick: 20,
      nodes: [fw],
      links: [],
      walls: [],
      subnets: [],
      vpnTunnels: [],
      mitmSessions: [],
      linkLoads: {},
      spanMirroredPackets: [],
      conntrackDirtyNodeIds: dirty,
    };
    const revCtx = {
      id: 'p-rev',
      sourceId: 'srv',
      targetId: 'cli',
      currentNodeId: 'fw-ct',
      srcIp: '10.0.2.20',
      dstIp: '192.168.1.10',
      srcPort: 443,
      dstPort: 50000,
      protocol: 'HTTPS' as const,
      vlanId: 1,
      ttl: 64,
      sizeBytes: 100,
      crypto: 'tls13-aes-256-gcm' as const,
      attackKind: 'none' as const,
      payload: 'OK',
      extraLatencyMs: 0,
      trace: [] as string[],
    };
    expect(conntrackAclStage.process(revCtx, world)).toBe('continue');
    expect(fw.conntrack!.length).toBe(1);
    expect(fw.conntrack?.[0]?.state).toBe('ESTABLISHED');
    expect(dirty.has('fw-ct')).toBe(true);
  });

  it('registers all 10 built-in pipeline stages (incl. PREROUTING DNAT + POSTROUTING SNAT) and supports custom device stage composition + SPAN mirroring', () => {
    expect(defaultPipelineRegistry.listStageIds().length).toBe(10);
    const customReg = new PipelineRegistry();
    customReg.registerStage(ipsSpanStage);
    customReg.registerCustomDevice({
      id: 'tap_sensor',
      label: 'TAP 探针',
      shortLabel: 'TAP',
      baseType: 'blue_firewall',
      accentColor: '#168A76',
      description: 'Mirror traffic',
      stageIds: ['ips_span'],
    });

    const fw = makeNode({
      id: 'fw-span',
      name: 'FW',
      type: 'blue_firewall',
      ip: '10.0.0.1',
      ipsAutoBlock: false,
      spanMirrorToNodeId: 'ids-probe',
      customDeviceTypeId: 'tap_sensor',
    });
    const ctx: import('../../src/engine/pipeline/types').PacketContext = {
      id: 'p-span',
      sourceId: 'a',
      targetId: 'b',
      srcIp: '10.0.0.1',
      dstIp: '10.0.0.2',
      srcPort: 5555,
      dstPort: 443,
      protocol: 'HTTPS',
      crypto: 'tls13-aes-256-gcm',
      attackKind: 'none',
      payload: 'ok',
      vlanId: 1,
      ttl: 64,
      sizeBytes: 80,
      currentNodeId: 'fw-span',
      extraLatencyMs: 0,
      trace: [],
    };
    const world: import('../../src/engine/pipeline/types').SimWorld = {
      tick: 1,
      nodes: [fw],
      links: [],
      walls: [],
      subnets: [],
      vpnTunnels: [],
      mitmSessions: [],
      linkLoads: {},
      spanMirroredPackets: [],
    };
    customReg.executeNodePipeline(fw, ctx, world);
    expect(world.spanMirroredPackets.some((m) => m.mirrorNodeId === 'ids-probe')).toBe(true);
  });

  it('models link bandwidth saturation with zero drop below 85% and progressive TAIL_DROP above 100%', () => {
    const low = evaluateLinkCongestion('l1', 400, 1000);
    expect(low.utilization).toBeCloseTo(0.4, 2);
    expect(low.queueDropRate).toBe(0);

    const saturated = evaluateLinkCongestion('l1', 1500, 1000);
    expect(saturated.utilization).toBeCloseTo(1.5, 2);
    expect(saturated.queueDropRate).toBeGreaterThan(0.3);
    expect(saturated.extraLatencyMs).toBeGreaterThan(10);
  });

  it('verifies PKI TLS certificate expiry, revocation (CRL), CA trust, and Certificate Pinning', () => {
    const client = makeNode({
      id: 'cli',
      name: 'Client',
      type: 'pc',
      ip: '10.0.0.2',
      trustedCaIds: ['ca-corp'],
    });
    const server = makeNode({
      id: 'srv',
      name: 'PayAPI',
      type: 'server',
      ip: '10.0.0.3',
      tlsCert: {
        subjectCn: 'pay.corp.local',
        issuerCaId: 'ca-corp',
        validFromTick: 0,
        validToTick: 100,
        revoked: false,
        pinnedFingerprint: 'sha256:abc123',
      },
    });
    expect(
      verifyTlsCertificate({ server, client, currentTick: 50, expectedPin: 'sha256:abc123' }).valid
    ).toBe(true);
    expect(verifyTlsCertificate({ server, client, currentTick: 150 }).reason).toContain('PKI_CERT_EXPIRED');
    expect(
      verifyTlsCertificate({
        server: { ...server, tlsCert: { ...server.tlsCert!, revoked: true } },
        client,
        currentTick: 50,
      }).reason
    ).toContain('PKI_CERT_REVOKED');
    expect(
      verifyTlsCertificate({
        server: { ...server, tlsCert: { ...server.tlsCert!, issuerCaId: 'rogue-ca' } },
        client,
        currentTick: 50,
      }).reason
    ).toContain('PKI_UNTRUSTED_CA');
    expect(
      verifyTlsCertificate({ server, client, currentTick: 50, expectedPin: 'sha256:wrong' }).reason
    ).toContain('PKI_PIN_MISMATCH');
  });

  it('enforces PKI revoked cert, link congestion TAIL_DROP & interface DOWN live in runPath', () => {
    const dmz = createDmzMultiNicPkiPreset();
    const eff = computeEffectiveLinks(dmz.nodes, dmz.links, []);
    const convNodes = convergeOspfNetwork(dmz.nodes, eff.links).updatedNodes.map(ensureNodeInterfaces);
    const admin = convNodes.find((n) => n.id === 'lan-admin')!;
    const api = convNodes.find((n) => n.id === 'dmz-api')!;

    const revokedNodes = convNodes.map((n) =>
      n.id === 'dmz-api' && n.tlsCert ? { ...n, tlsCert: { ...n.tlsCert, revoked: true } } : n
    );
    const plan = planPacketRoute({
      source: admin,
      target: api,
      nodes: revokedNodes,
      links: eff.links,
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(plan.reachable).toBe(true);
    const ctxRev = {
      id: 'p-rev',
      sourceId: admin.id,
      targetId: api.id,
      currentNodeId: admin.id,
      srcIp: admin.ip,
      dstIp: api.ip,
      srcPort: 50001,
      dstPort: 443,
      protocol: 'HTTPS' as const,
      vlanId: 10,
      ttl: 64,
      sizeBytes: 120,
      crypto: 'tls13-aes-256-gcm' as const,
      attackKind: 'none' as const,
      payload: 'GET /pay HTTP/1.1',
      presentedCert: revokedNodes.find((n) => n.id === 'dmz-api')!.tlsCert,
      extraLatencyMs: 0,
      trace: [] as string[],
    };
    const resRev = defaultPipelineRegistry.runPath(
      ctxRev,
      {
        tick: 10,
        nodes: revokedNodes,
        links: eff.links,
        walls: [],
        subnets: dmz.subnets,
        vpnTunnels: [],
        mitmSessions: [],
        linkLoads: {},
        spanMirroredPackets: [],
      },
      plan.pathNodeIds,
      plan.pathLinkIds
    );
    expect(resRev.outcome).toBe('drop');
    expect(resRev.dropReason).toContain('PKI_CERT_REVOKED');

    const firstLinkId = plan.pathLinkIds[0]!;
    const hotLoads = { [firstLinkId]: evaluateLinkCongestion(firstLinkId, 1500, 1000) };
    const ctxDrop = {
      ...ctxRev,
      id: 'p-drop',
      presentedCert: api.tlsCert,
      deterministicRand: 0.01,
      extraLatencyMs: 0,
      trace: [] as string[],
    };
    const resDrop = defaultPipelineRegistry.runPath(
      ctxDrop,
      {
        tick: 10,
        nodes: convNodes,
        links: eff.links,
        walls: [],
        subnets: dmz.subnets,
        vpnTunnels: [],
        mitmSessions: [],
        linkLoads: hotLoads,
        spanMirroredPackets: [],
      },
      plan.pathNodeIds,
      plan.pathLinkIds
    );
    expect(resDrop.outcome).toBe('drop');
    expect(resDrop.dropReason).toContain('TAIL_DROP');
    expect(resDrop.extraLatencyMs).toBeGreaterThan(10);

    const downNodes = convNodes.map((n) =>
      n.id === 'fw-tri' && n.interfaces
        ? {
            ...n,
            interfaces: n.interfaces.map((nic) =>
              nic.id === 'eth0' ? { ...nic, status: 'DOWN' as const } : nic
            ),
          }
        : n
    );
    const ctxDown = {
      ...ctxRev,
      id: 'p-down',
      presentedCert: api.tlsCert,
      extraLatencyMs: 0,
      trace: [] as string[],
    };
    const resDown = defaultPipelineRegistry.runPath(
      ctxDown,
      {
        tick: 10,
        nodes: downNodes,
        links: eff.links,
        walls: [],
        subnets: dmz.subnets,
        vpnTunnels: [],
        mitmSessions: [],
        linkLoads: {},
        spanMirroredPackets: [],
      },
      plan.pathNodeIds,
      plan.pathLinkIds
    );
    expect(resDown.outcome).toBe('drop');
    expect(resDown.dropReason).toContain('INTERFACE_DOWN');
  });

  it('enforces custom L7 WAF/IDS rules (drop SQLi, honeypot redirect, quarantine) and ACL MIRROR_SPAN/RATE_LIMIT', () => {
    const hp = makeNode({ id: 'hp-1', name: 'Honeypot', type: 'server', ip: '10.0.20.99', honeypot: true });
    const fw = ensureNodeInterfaces(
      makeNode({
        id: 'fw-waf',
        name: 'WAF-FW',
        type: 'blue_firewall',
        ip: '10.0.20.1',
        firewallRules: [
          {
            id: 'acl-span',
            action: 'MIRROR_SPAN',
            sourceIp: 'ANY',
            protocol: 'ANY',
            port: 'ANY',
            enabled: true,
            comment: 'mirror',
          },
          {
            id: 'acl-rl',
            action: 'RATE_LIMIT',
            sourceIp: '192.168.10.66',
            protocol: 'TCP',
            port: 443,
            enabled: true,
            comment: 'rl',
          },
        ],
        customIdsRules: [
          {
            id: 'w1',
            name: 'Block SQLi',
            enabled: true,
            matchPhase: 'payload',
            pattern: 'UNION SELECT',
            action: 'drop',
          },
          {
            id: 'w2',
            name: 'Trap Admin',
            enabled: true,
            matchPhase: 'uri',
            pattern: '/admin',
            action: 'redirect_honeypot',
            honeypotNodeId: 'hp-1',
          },
          {
            id: 'w3',
            name: 'Quarantine RCE',
            enabled: true,
            matchPhase: 'any',
            pattern: '/etc/passwd',
            action: 'quarantine_src',
          },
        ],
      })
    );
    const world: import('../../src/engine/pipeline/types').SimWorld = {
      tick: 5,
      nodes: [fw, hp],
      links: [],
      walls: [],
      subnets: [],
      vpnTunnels: [],
      mitmSessions: [],
      linkLoads: {},
      spanMirroredPackets: [],
    };
    const mkCtx = (
      payload: string,
      uri = '/',
      attackKind: AttackKind = 'none',
      protocol: AppProtocol = 'HTTPS'
    ): import('../../src/engine/pipeline/types').PacketContext => ({
      id: 'c1',
      sourceId: 'att',
      targetId: 'srv',
      currentNodeId: 'fw-waf',
      srcIp: '192.168.10.66',
      dstIp: '10.0.20.10',
      srcPort: 44444,
      dstPort: 443,
      protocol,
      vlanId: 10,
      ttl: 64,
      sizeBytes: 100,
      crypto: 'tls13-aes-256-gcm',
      attackKind,
      payload,
      wirePacket: { l7: { kind: 'http', http: { method: 'POST', path: uri, headers: {}, body: payload } } },
      extraLatencyMs: 0,
      trace: [],
    });

    const c1 = mkCtx('id=1 UNION SELECT password FROM users');
    expect(ipsSpanStage.process(c1, world)).toBe('drop');
    expect(c1.dropReason).toContain('WAF_DROP');

    const c2 = mkCtx('hello', '/admin');
    expect(ipsSpanStage.process(c2, world)).toBe('redirect');
    expect(c2.redirectedTargetId).toBe('hp-1');

    const c3 = mkCtx('cat /etc/passwd');
    expect(ipsSpanStage.process(c3, world)).toBe('drop');
    expect(c3.quarantineSrcIp).toBe('192.168.10.66');

    const c4 = mkCtx('syn', '/', 'syn_flood', 'TCP');
    expect(conntrackAclStage.process(c4, world)).toBe('drop');
    expect(c4.dropReason).toContain('ACL_RATE_LIMIT');
    expect(world.spanMirroredPackets.length).toBeGreaterThan(0);
  });

  it('executes Sandboxed Micro-Script VM, supports || precedence, blocks dangerous identifiers, and rejects unknown directives', () => {
    expect(validateMicroScript('window.alert(1)').ok).toBe(false);
    expect(validateMicroScript('process.exit(0)').ok).toBe(false);
    expect(validateMicroScript('eval("1+1")').ok).toBe(false);
    expect(validateMicroScript('__proto__.polluted = true').ok).toBe(false);
    expect(validateMicroScript('dropp "TYPO_DIRECTIVE"').ok).toBe(false);
    expect(validateMicroScript('if pkt.dstPort == 80 then unknown_action 123').ok).toBe(false);

    const modbus = MICRO_SCRIPT_TEMPLATES[0]!.script;
    const state: Record<string, string | number | boolean> = {};
    const baseCtx = {
      id: 'm1',
      sourceId: 'a',
      targetId: 'b',
      currentNodeId: 'b',
      srcIp: '10.0.0.1',
      dstIp: '10.0.0.2',
      srcPort: 50000,
      dstPort: 502,
      protocol: 'TCP' as const,
      vlanId: 1,
      ttl: 64,
      sizeBytes: 80,
      crypto: 'none' as const,
      attackKind: 'none' as const,
      payload: 'MODBUS FC=0x06 WRITE_REG=999',
      extraLatencyMs: 0,
      trace: [] as string[],
    };
    const rDrop = runSandboxedMicroScript(modbus, baseCtx, state);
    expect(rDrop.outcome).toBe('drop');
    expect(rDrop.dropReason).toContain('MODBUS_ILLEGAL_WRITE');
    expect(state.modbus_seen).toBe(1);

    const rRead = runSandboxedMicroScript(modbus, { ...baseCtx, payload: 'MODBUS FC=0x03 READ_TEMP' }, state);
    expect(rRead.outcome).toBe('continue');
    expect(rRead.customReplyPayload).toContain('TEMP=42.6C');
    expect(state.modbus_seen).toBe(2);

    const bbr = MICRO_SCRIPT_TEMPLATES[1]!.script;
    const bbrState: Record<string, string | number | boolean> = {};
    for (let i = 0; i < 3; i++)
      expect(runSandboxedMicroScript(bbr, baseCtx, bbrState).addedLatencyMs).toBe(0);
    expect(runSandboxedMicroScript(bbr, baseCtx, bbrState).addedLatencyMs).toBe(18);
    runSandboxedMicroScript(bbr, baseCtx, bbrState);
    runSandboxedMicroScript(bbr, baseCtx, bbrState);
    expect(runSandboxedMicroScript(bbr, baseCtx, bbrState).dropReason).toContain('BBR_PACER_DROP');

    const orScript = [
      'if pkt.dstPort == 502 || pkt.dstPort == 20000 && pkt.payload contains "WRITE" then drop "SCADA_GUARD"',
      'if pkt.payload contains "A||B" || pkt.srcIp == "10.9.9.9" then trace "QUOTED_OR_MATCH"',
    ].join('\n');
    expect(runSandboxedMicroScript(orScript, { ...baseCtx, payload: 'READ_ONLY' }, {}).dropReason).toBe(
      'SCADA_GUARD'
    );
    expect(
      runSandboxedMicroScript(orScript, { ...baseCtx, dstPort: 20000, payload: 'READ_ONLY' }, {}).outcome
    ).toBe('continue');
    expect(
      runSandboxedMicroScript(orScript, { ...baseCtx, dstPort: 20000, payload: 'DNP3 WRITE_COIL' }, {})
        .outcome
    ).toBe('drop');
    expect(
      runSandboxedMicroScript(orScript, { ...baseCtx, dstPort: 80, payload: 'VAL=A||B' }, {}).traces
    ).toContain('QUOTED_OR_MATCH');

    // Quoted string literals containing forbidden host identifier words (e.g. "fetch") must be allowed.
    const quotedFetchRule = 'if pkt.payload contains "fetch" then drop "BLOCKED_FETCH_PAYLOAD"';
    expect(validateMicroScript(quotedFetchRule).ok).toBe(true);
    expect(
      runSandboxedMicroScript(quotedFetchRule, { ...baseCtx, payload: 'GET /api/fetch-users' }, {}).dropReason
    ).toBe('BLOCKED_FETCH_PAYLOAD');
    expect(validateMicroScript('fetch("https://evil.example")').ok).toBe(false);
  });

  it('rewrites egress ctx.srcIp/srcPort on NAT router so downstream firewalls observe real NAT public IP', () => {
    const cli = ensureNodeInterfaces(
      makeNode({ id: 'cli', name: 'LAN-PC', type: 'pc', ip: '192.168.10.25', cidr: '192.168.10.0/24' })
    );
    const natGw = ensureNodeInterfaces(
      makeNode({
        id: 'nat-gw',
        name: 'NAT-GW',
        type: 'router',
        ip: '192.168.10.1',
        cidr: '192.168.10.0/24',
        natEnabled: true,
        natPublicIp: '203.0.113.50',
        routes: [
          { destinationCidr: '198.51.100.0/24', nextHop: '198.51.100.1', interfaceName: 'eth0', metric: 1, proto: 'S' },
        ],
      })
    );
    const wanFw = ensureNodeInterfaces(
      makeNode({
        id: 'wan-fw',
        name: 'WAN-FW',
        type: 'blue_firewall',
        ip: '198.51.100.1',
        cidr: '198.51.100.0/24',
        firewallRules: [
          {
            id: 'deny-nat-pub',
            action: 'DENY',
            sourceIp: '203.0.113.50',
            protocol: 'ANY',
            port: 'ANY',
            enabled: true,
            comment: 'deny nat public ip',
          },
        ],
        routes: [
          { destinationCidr: '198.51.100.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' },
        ],
      })
    );
    const srv = ensureNodeInterfaces(
      makeNode({ id: 'srv', name: 'WAN-Srv', type: 'server', ip: '198.51.100.10', cidr: '198.51.100.0/24' })
    );
    const links = [
      { id: 'l1', sourceId: 'cli', targetId: 'nat-gw', medium: 'ethernet' as const, bandwidthMbps: 1000, latencyMs: 1, lossRate: 0, linkSecurity: 'none' as const, active: true, jammed: false },
      { id: 'l2', sourceId: 'nat-gw', targetId: 'wan-fw', medium: 'fiber_wan' as const, bandwidthMbps: 1000, latencyMs: 2, lossRate: 0, linkSecurity: 'none' as const, active: true, jammed: false },
      { id: 'l3', sourceId: 'wan-fw', targetId: 'srv', medium: 'ethernet' as const, bandwidthMbps: 1000, latencyMs: 1, lossRate: 0, linkSecurity: 'none' as const, active: true, jammed: false },
    ];
    const ctx: import('../../src/engine/pipeline/types').PacketContext = {
      id: 'p-nat',
      sourceId: 'cli',
      targetId: 'srv',
      currentNodeId: 'cli',
      srcIp: '192.168.10.25',
      dstIp: '198.51.100.10',
      srcPort: 51000,
      dstPort: 443,
      protocol: 'HTTPS',
      vlanId: 10,
      ttl: 64,
      sizeBytes: 120,
      crypto: 'tls13-aes-256-gcm',
      attackKind: 'none',
      payload: 'GET /',
      extraLatencyMs: 0,
      trace: [],
    };
    const res = defaultPipelineRegistry.runPath(
      ctx,
      { tick: 1, nodes: [cli, natGw, wanFw, srv], links, walls: [], subnets: [], vpnTunnels: [], mitmSessions: [], linkLoads: {}, spanMirroredPackets: [] },
      ['cli', 'nat-gw', 'wan-fw', 'srv'],
      ['l1', 'l2', 'l3']
    );
    expect(ctx.natOriginalSrcIp).toBe('192.168.10.25');
    expect(ctx.srcIp).toBe('203.0.113.50');
    expect(res.outcome).toBe('drop');
    expect(res.droppedByNodeId).toBe('wan-fw');
    expect(res.dropReason).toContain('deny nat public ip');
  });

  it('runs custom_script pipeline stage (Modbus drop & BBR latency pacing) and mutates node scriptState', () => {
    const cli = ensureNodeInterfaces(
      makeNode({ id: 'cli', name: 'SCADA-Client', type: 'pc', ip: '10.0.0.10', cidr: '10.0.0.0/24', gateway: '10.0.0.1' })
    );
    const plc = ensureNodeInterfaces(
      makeNode({
        id: 'plc',
        name: 'PLC-Guard',
        type: 'server',
        ip: '10.0.0.20',
        cidr: '10.0.0.0/24',
        gateway: '10.0.0.1',
        microScript: MICRO_SCRIPT_TEMPLATES[0]!.script,
        scriptState: {},
      })
    );
    const links = [
      { id: 'l1', sourceId: 'cli', targetId: 'plc', medium: 'ethernet' as const, bandwidthMbps: 1000, latencyMs: 1, lossRate: 0, linkSecurity: 'none' as const, active: true, jammed: false },
    ];
    const dirty = new Set<string>();
    const badWriteCtx: import('../../src/engine/pipeline/types').PacketContext = {
      id: 'p-mod-bad',
      sourceId: 'cli',
      targetId: 'plc',
      currentNodeId: 'cli',
      srcIp: '10.0.0.10',
      dstIp: '10.0.0.20',
      srcPort: 50000,
      dstPort: 502,
      protocol: 'TCP',
      vlanId: 10,
      ttl: 64,
      sizeBytes: 80,
      crypto: 'none',
      attackKind: 'none',
      payload: 'MODBUS FC=0x06 WRITE_REG=99',
      extraLatencyMs: 0,
      trace: [],
    };
    const rBad = defaultPipelineRegistry.runPath(
      badWriteCtx,
      { tick: 1, nodes: [cli, plc], links, walls: [], subnets: [], vpnTunnels: [], mitmSessions: [], linkLoads: {}, spanMirroredPackets: [], scriptStateDirtyNodeIds: dirty },
      ['cli', 'plc'],
      ['l1']
    );
    expect(rBad.outcome).toBe('drop');
    expect(rBad.dropReason).toContain('MODBUS_ILLEGAL_WRITE');
    expect(dirty.has('plc')).toBe(true);
    expect(plc.scriptState?.modbus_seen).toBe(1);

    const goodReadCtx = { ...badWriteCtx, id: 'p-mod-ok', payload: 'MODBUS FC=0x03 READ_TEMP', trace: [] as string[] };
    const rOk = defaultPipelineRegistry.runPath(
      goodReadCtx,
      { tick: 2, nodes: [cli, plc], links, walls: [], subnets: [], vpnTunnels: [], mitmSessions: [], linkLoads: {}, spanMirroredPackets: [], scriptStateDirtyNodeIds: dirty },
      ['cli', 'plc'],
      ['l1']
    );
    expect(rOk.outcome).toBe('continue');
    expect(rOk.generatedResponse?.payload).toContain('TEMP=42.6C');
  });

  it('records only immediate same-subnet local gateway in ARP table (never remote WAN routers) and resolves multi-tenant overlapping IPs', async () => {
    const preset = createGlobalIspCloudPreset();
    let nodes = preset.nodes.map(ensureNodeInterfaces);
    const links = preset.links;
    const hqClient = nodes.find((n) => n.id === 'hq-pc')!;
    const webPod = nodes.find((n) => n.type === 'server')!;
    await dispatchPacketCore(
      {
        sourceId: hqClient.id,
        targetId: webPod.id,
        protocol: 'HTTPS',
        dstPort: 443,
        payload: 'arp-locality-check',
        crypto: 'tls13-aes-256-gcm',
        skipAutoReply: true,
        quietLog: true,
      },
      {
        getNodes: () => nodes,
        getLinks: () => links,
        getWalls: () => [],
        getSubnets: () => preset.subnets,
        getVpnTunnels: () => [],
        getMitmSessions: () => [],
        getLinkLoads: () => ({}),
        getTick: () => 1,
        getSpeed: () => 1,
        setNodes: (u) => {
          nodes = typeof u === 'function' ? u(nodes) : u;
        },
        setPackets: () => {},
        setScores: () => INITIAL_SCORES,
        recordEnvelope: () => {},
        scheduleAutoReply: () => {},
        pushCallout: () => {},
        pushEvent: () => {},
      }
    );
    const updatedClient = nodes.find((n) => n.id === 'hq-pc')!;
    expect(updatedClient.arpTable.some((a) => a.ip === '192.168.100.1')).toBe(true);
    expect(updatedClient.arpTable.some((a) => a.ip === '198.51.100.1')).toBe(false);

    const pcA = ensureNodeInterfaces(makeNode({ id: 'pc-a', name: 'PC-A', type: 'pc', ip: '192.168.1.10', cidr: '192.168.1.0/24', gateway: '192.168.1.1', routes: [{ destinationCidr: '192.168.1.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' }, { destinationCidr: '0.0.0.0/0', nextHop: '192.168.1.1', interfaceName: 'eth0', metric: 10, proto: 'S' }] }));
    const gwB = ensureNodeInterfaces(makeNode({ id: 'gw-b', name: 'GW-Other', type: 'router', ip: '192.168.1.1', cidr: '192.168.1.0/24', gateway: '192.168.1.1' }));
    const gwA = ensureNodeInterfaces(makeNode({ id: 'gw-a', name: 'GW-Local', type: 'router', ip: '192.168.1.1', cidr: '192.168.1.0/24', gateway: '192.168.1.1', routes: [{ destinationCidr: '192.168.1.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0, proto: 'C' }, { destinationCidr: '10.9.0.0/24', nextHop: '0.0.0.0', interfaceName: 'eth1', metric: 0, proto: 'C' }] }));
    const srv = ensureNodeInterfaces(makeNode({ id: 'srv-ext', name: 'Srv-Ext', type: 'server', ip: '10.9.0.5', cidr: '10.9.0.0/24', gateway: '10.9.0.1' }));
    const plan = planPacketRoute({
      source: pcA,
      target: srv,
      nodes: [gwB, pcA, gwA, srv],
      links: [
        { id: 'mt1', sourceId: 'pc-a', targetId: 'gw-a', medium: 'ethernet', bandwidthMbps: 1000, latencyMs: 1, lossRate: 0, linkSecurity: 'none', active: true, jammed: false },
        { id: 'mt2', sourceId: 'gw-a', targetId: 'srv-ext', medium: 'fiber_wan', bandwidthMbps: 1000, latencyMs: 2, lossRate: 0, linkSecurity: 'none', active: true, jammed: false },
      ],
      mitmSessions: [],
      protocol: 'HTTPS',
      dstPort: 443,
    });
    expect(plan.reachable).toBe(true);
    expect(plan.pathNodeIds).toEqual(['pc-a', 'gw-a', 'srv-ext']);
  });

  it('executes core host CLI commands cleanly with properly spaced show interfaces output', async () => {
    const h = ensureNodeInterfaces(
      makeNode({
        id: 'h1',
        name: 'HQ-Client',
        type: 'pc',
        ip: '192.168.100.10',
        cidr: '192.168.100.0/24',
        gateway: '192.168.100.1',
        vlanId: 100,
        services: [{ port: 443, protocol: 'TCP', service: 'nginx', state: 'OPEN', banner: 'nginx/1.25' }],
      })
    );
    const peer = ensureNodeInterfaces(makeNode({ id: 'h2', name: 'Web-Srv', type: 'server', ip: '10.0.20.10', cidr: '10.0.20.0/24' }));
    const ctx = {
      host: h,
      allNodes: [h, peer],
      onSendPacket: async () => 'Delivered',
      onPortScan: async () => '443/tcp open',
      onStartArpSpoof: () => 'MITM started',
      onToggleSniff: () => {},
      onAddFirewallDeny: () => {},
    };
    const ifOut = await executeHostCommand('show interfaces', ctx);
    expect(ifOut[1]).toContain('192.168.100.10 (192.168.100.0/24) 100');
    expect((await executeHostCommand('help', ctx)).length).toBeGreaterThan(5);
    expect((await executeHostCommand('ifconfig', ctx)).join('\n')).toContain('192.168.100.10');
    expect((await executeHostCommand('netstat', ctx)).join('\n')).toContain('nginx');
    expect((await executeHostCommand('crypto list', ctx)).length).toBeGreaterThan(10);
    expect((await executeHostCommand('ping 10.0.20.10', ctx)).join('\n')).toContain('Delivered');
    expect((await executeHostCommand('whoami', ctx))[0]).toContain('HQ-Client');
    expect((await executeHostCommand('uname', ctx))[0]).toContain('NetSketch-Kernel');
    expect((await executeHostCommand('show conntrack', ctx)).length).toBeGreaterThan(0);
    expect((await executeHostCommand('show bgp', ctx)).length).toBeGreaterThan(0);
    expect((await executeHostCommand('show ospf', ctx)).length).toBeGreaterThan(0);
    expect((await executeHostCommand('show mac', ctx)).length).toBeGreaterThan(0);
    expect((await executeHostCommand('show nat', ctx)).length).toBeGreaterThan(0);
    expect((await executeHostCommand('iptables deny 198.51.100.66', ctx))[0]).toContain('198.51.100.66');
    expect((await executeHostCommand('unknowncmd', ctx))[0]).toContain('command not found');
  });
});
