import { describe, expect, it } from 'vitest';
import { applyShellPipeline, parseShellPipeline } from '../../src/engine/terminalPipeline';
import { executeHostCommand } from '../../src/engine/terminalEngine';
import { ReplayRecorder } from '../../src/worker/replayRecorder';
import { DiscreteSimEngine } from '../../src/worker/discreteClock';
import { SCENARIO_PRESETS, createEnterpriseZeroTrustPreset } from '../../src/engine/presets';
import { exportPacketsToPcap } from '../../src/engine/pcapExporter';
import { importPcapBytes, importedFramesToSimPackets } from '../../src/engine/pcapImporter';
import {
  buildFollowStreamFilter,
  filterPacketsByDisplayExpr,
  validateDisplayFilter,
} from '../../src/engine/displayFilterEngine';
import { buildPostMortemReport } from '../../src/engine/postMortemEngine';
import { cloneSubgraph } from '../../src/engine/layoutEngine';
import { selectEffectiveLinkLoads, useSimRuntimeStore } from '../../src/store/simRuntimeStore';
import { linkQueueStage } from '../../src/engine/pipeline/linkQueueStage';
import { findTraversedOverlayTunnel } from '../../src/engine/overlayEngine';
import type { BattleEvent, SimPacket } from '../../src/engine/types';
import type { PacketContext, SimWorld } from '../../src/engine/pipeline/types';

describe('Phase 3 Upgrades — Multi-stage Terminal Pipes & DVR Keyframe Time-Travel', () => {
  it('supports multi-stage Unix pipes: grep -> sort -> uniq -> head -> wc -l', () => {
    const sample = [
      '10.0.10.0/24 via 0.0.0.0 eth0',
      '10.0.20.0/24 via 10.0.10.1 eth0',
      '10.0.20.0/24 via 10.0.10.1 eth0',
      '192.168.1.0/24 via 10.0.10.1 eth0',
      '0.0.0.0/0 via 10.0.10.1 eth0',
    ];
    const parsed = parseShellPipeline('ip route | grep 10.0. | sort | uniq | head -n 2');
    expect(parsed.baseCmd).toBe('ip route');
    expect(parsed.stages).toHaveLength(4);
    const out = applyShellPipeline(sample, parsed.stages);
    expect(out).toEqual([
      '0.0.0.0/0 via 10.0.10.1 eth0',
      '10.0.10.0/24 via 0.0.0.0 eth0',
    ]);

    const countParsed = parseShellPipeline('ip route | grep -v 192.168 | wc -l');
    expect(applyShellPipeline(sample, countParsed.stages)).toEqual(['4']);

    const tailParsed = parseShellPipeline('ip route | tail -n 1');
    expect(applyShellPipeline(sample, tailParsed.stages)).toEqual(['0.0.0.0/0 via 10.0.10.1 eth0']);
  });

  it('records periodic DVR Keyframes and locates exact historical state at T+cursor', () => {
    const rec = new ReplayRecorder();
    rec.recordKeyframe({
      tick: 1,
      slaDeliveryRate: 1.0,
      linkLoads: {},
      nodeCpuOverrides: {},
      passedAssertions: 2,
      totalAssertions: 2,
      activeFlowCount: 1,
    });
    rec.recordKeyframe({
      tick: 5,
      slaDeliveryRate: 0.72,
      linkLoads: {
        'l-1': {
          linkId: 'l-1',
          loadMbps: 950,
          capacityMbps: 1000,
          utilization: 0.95,
          queueDropRate: 0.28,
          extraLatencyMs: 24,
        },
      },
      nodeCpuOverrides: { 'n-srv': 88 },
      passedAssertions: 1,
      totalAssertions: 2,
      activeFlowCount: 2,
    });

    const kfAt3 = rec.getKeyframeAtTick(3);
    expect(kfAt3?.tick).toBe(1);
    expect(kfAt3?.slaDeliveryRate).toBe(1.0);

    const kfAt7 = rec.getKeyframeAtTick(7);
    expect(kfAt7?.tick).toBe(5);
    expect(kfAt7?.slaDeliveryRate).toBe(0.72);
    expect(kfAt7?.nodeCpuOverrides['n-srv']).toBe(88);
    expect(kfAt7?.passedAssertions).toBe(1);
  });

  it('emits dvrKeyframes inside DiscreteSimEngine digest across ticks', () => {
    const preset = SCENARIO_PRESETS.find((p) => p.nodes.length >= 2) ?? SCENARIO_PRESETS[0]!;
    const engine = new DiscreteSimEngine();
    engine.syncWorld(
      {
        nodes: preset.nodes,
        links: preset.links,
        walls: preset.walls ?? [],
        subnets: preset.subnets,
        vpnTunnels: [],
        mitmSessions: [],
        triggers: [],
        assertions: [],
        flows: [],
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
        packetCount: 0,
      },
      true
    );

    let lastDigest = engine.stepTick().digest;
    for (let i = 0; i < 5; i += 1) {
      lastDigest = engine.stepTick().digest;
    }
    expect(lastDigest.tick).toBe(6);
    expect(lastDigest.dvrKeyframes && lastDigest.dvrKeyframes.length).toBeGreaterThanOrEqual(2);
    expect(lastDigest.dvrKeyframes?.[0]?.tick).toBe(1);
    expect(lastDigest.dvrKeyframes?.[1]?.tick).toBe(5);
  });

  it('replays imported .pcap frames through sandbox WAF/ACL rules and preserves TTL=0', () => {
    const preset = createEnterpriseZeroTrustPreset();
    const pkt: SimPacket = {
      id: 'sqli-1',
      timestamp: Date.now(),
      sourceId: 'zt-red-kali',
      targetId: 'zt-dmz-api',
      srcIp: '203.0.113.66',
      dstIp: '172.16.10.20',
      srcMac: '02:00:00:00:00:66',
      dstMac: '02:00:00:00:00:20',
      srcPort: 50000,
      dstPort: 80,
      medium: 'ethernet',
      protocol: 'HTTP',
      plaintext: 'GET /login?q=1 UNION SELECT password FROM users HTTP/1.1',
      deliveredText: 'GET /login?q=1 UNION SELECT password FROM users HTTP/1.1',
      crypto: {
        backend: 'webcrypto-ts', algorithm: 'none', keyBits: 0, ivHex: '', authTagHex: '',
        ciphertextHex: '474554', ciphertextBase64: '', decryptedPreview: '', hashAlgo: 'sha256',
        digestHex: '', signatureMode: 'none', signatureHex: '', signatureValid: true, keyExchangeInfo: '',
      },
      pathNodeIds: [],
      hopIndex: 0,
      progress: 1,
      status: 'delivered',
      interceptedBy: [],
      attackerReadable: true,
      attackKind: 'none',
      ttl: 0,
      sizeBytes: 120,
    };
    const bytes = exportPacketsToPcap([pkt]);
    const parsed = importPcapBytes(bytes);
    expect(parsed.ok).toBe(true);
    expect(parsed.frames[0]?.ttl).toBe(0);
    const replayed = importedFramesToSimPackets(parsed.frames, preset.nodes);
    expect(replayed[0]?.ttl).toBe(0);
    expect(replayed[0]?.status).toBe('blocked');
    expect(replayed[0]?.blockReason).toMatch(/ACL_DENY|WAF_IDS/);
  });

  it('enforces exact 4-tuple Follow Stream, tcp.port vs udp.port, port > N, and unknown field validation', () => {
    const base = {
      timestamp: Date.now(), sourceId: 'a', targetId: 'b', srcMac: '00:00:00:00:00:01', dstMac: '00:00:00:00:00:02',
      medium: 'ethernet' as const, plaintext: 'hi', deliveredText: 'hi',
      crypto: { backend: 'webcrypto-ts' as const, algorithm: 'none' as const, keyBits: 0, ivHex: '', authTagHex: '', ciphertextHex: '', ciphertextBase64: '', decryptedPreview: '', hashAlgo: 'sha256' as const, digestHex: '', signatureMode: 'none' as const, signatureHex: '', signatureValid: true, keyExchangeInfo: '' },
      pathNodeIds: [], hopIndex: 0, progress: 1, status: 'delivered' as const, interceptedBy: [], attackerReadable: true, attackKind: 'none' as const, ttl: 64, sizeBytes: 100,
    };
    const p1: SimPacket = { ...base, id: 'p1', srcIp: '10.0.0.1', dstIp: '10.0.0.2', srcPort: 50001, dstPort: 443, protocol: 'HTTPS' };
    const pReply: SimPacket = { ...base, id: 'p2', srcIp: '10.0.0.2', dstIp: '10.0.0.1', srcPort: 443, dstPort: 50001, protocol: 'HTTPS' };
    const pOtherConn: SimPacket = { ...base, id: 'p3', srcIp: '10.0.0.1', dstIp: '10.0.0.2', srcPort: 59999, dstPort: 443, protocol: 'HTTPS' };
    const pUdp: SimPacket = { ...base, id: 'p4', srcIp: '10.0.0.1', dstIp: '10.0.0.2', srcPort: 50001, dstPort: 443, protocol: 'QUIC' };

    const follow = buildFollowStreamFilter(p1);
    expect(filterPacketsByDisplayExpr([p1, pReply, pOtherConn], follow).map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(filterPacketsByDisplayExpr([p1, pUdp], 'tcp.port == 443').map((p) => p.id)).toEqual(['p1']);
    expect(filterPacketsByDisplayExpr([p1, pUdp], 'udp.port == 443').map((p) => p.id)).toEqual(['p4']);
    expect(filterPacketsByDisplayExpr([p1, pUdp], 'port > 50000').map((p) => p.id)).toEqual(['p1', 'p4']);
    expect(validateDisplayFilter('unknown.field == 1').ok).toBe(false);
  });

  it('computes chronological MTTD/MTTR on newest-first events, uses live linkLoads, and grades empty sessions N/A', () => {
    const preset = createEnterpriseZeroTrustPreset();
    const empty = buildPostMortemReport({ events: [], packets: [], nodes: preset.nodes, links: preset.links });
    expect(empty.grade).toBe('N/A');

    // Newest-first order (as stored by sessionStore)
    const events: BattleEvent[] = [
      { id: 'e3', timestamp: 9000, side: 'blue', severity: 'info', title: '蓝队二次拦截', detail: '阻断后续流量' },
      { id: 'e2', timestamp: 1200, side: 'blue', severity: 'info', title: 'IPS 拦截', detail: '已隔离攻击源' },
      { id: 'e1', timestamp: 1000, side: 'red', severity: 'warning', title: '端口扫描', detail: 'Nmap 探测' },
    ];
    const report = buildPostMortemReport({
      events,
      packets: [],
      nodes: preset.nodes,
      links: preset.links,
      linkLoads: {
        [preset.links[0]!.id]: {
          linkId: preset.links[0]!.id, loadMbps: 920, capacityMbps: 1000, utilization: 0.92, queueDropRate: 0.1, extraLatencyMs: 18,
        },
      },
    });
    expect(report.mttdMs).toBe(200);
    expect(report.mttrMs).toBe(200);
    expect(report.weakestLink?.loadRatio).toBe(0.92);
  });

  it('rewinds linkLoads via selectEffectiveLinkLoads, enforces PMTU in linkQueueStage, and short-circuits && on error', async () => {
    const liveLoads = { l1: { linkId: 'l1', loadMbps: 50, capacityMbps: 1000, utilization: 0.05, queueDropRate: 0, extraLatencyMs: 0 } };
    const histLoads = { l1: { linkId: 'l1', loadMbps: 980, capacityMbps: 1000, utilization: 0.98, queueDropRate: 0.25, extraLatencyMs: 30 } };
    useSimRuntimeStore.setState({
      tick: 10,
      linkLoads: liveLoads,
      isReplaying: true,
      dvrCursorTick: 5,
      dvrKeyframes: [{ tick: 5, timestamp: 1, slaDeliveryRate: 0.75, linkLoads: histLoads, nodeCpuOverrides: {}, passedAssertions: 0, totalAssertions: 0, activeFlowCount: 1 }],
    });
    expect(selectEffectiveLinkLoads(useSimRuntimeStore.getState())).toBe(histLoads);
    useSimRuntimeStore.getState().resetRuntime();

    const preset = createEnterpriseZeroTrustPreset();
    const { clonedNodes } = cloneSubgraph(preset.nodes, preset.links, [preset.nodes[0]!.id]);
    expect(clonedNodes[0]?.ip).not.toBe(preset.nodes[0]?.ip);
    expect(clonedNodes[0]?.mac).not.toBe(preset.nodes[0]?.mac);

    const nB = preset.nodes[1]!;
    const nA = {
      ...preset.nodes[0]!,
      interfaces: [{ id: 'eth0', name: 'eth0', mac: '02:00:00:00:00:01', ip: preset.nodes[0]!.ip, cidr: preset.nodes[0]!.cidr, vlanId: 10, portMode: 'access' as const, mtu: 1400, capacityMbps: 1000, status: 'UP' as const }],
      overlayTunnels: [{ id: 'ov1', type: 'vxlan' as const, vniOrLabel: 10042, peerNodeId: nB.id, localVtepIp: preset.nodes[0]!.ip, remoteVtepIp: nB.ip, active: true }],
    };
    expect(findTraversedOverlayTunnel([nA.id, nB.id], [nA, nB])?.encapLabel).toContain('VXLAN VNI=10042');

    const pmtuCtx: PacketContext = {
      id: 'pmtu-1', sourceId: nA.id, targetId: nB.id, currentNodeId: nA.id, currentLink: preset.links[0],
      srcIp: nA.ip, dstIp: nB.ip, srcPort: 12345, dstPort: 443, protocol: 'HTTPS', vlanId: 10, ttl: 64,
      sizeBytes: 1500, crypto: 'none', attackKind: 'none', payload: 'x', extraLatencyMs: 0, trace: [],
    };
    const world: SimWorld = {
      tick: 1, nodes: [nA, nB], links: preset.links,
      walls: [], subnets: preset.subnets, vpnTunnels: [], mitmSessions: [], linkLoads: {}, spanMirroredPackets: [],
    };
    expect(linkQueueStage.process(pmtuCtx, world)).toBe('drop');
    expect(pmtuCtx.dropReason).toContain('ICMP Type 3 Code 4');

    const shortOut = await executeHostCommand('nonexistent_cmd_xyz && whoami', {
      host: nA, allNodes: [nA, nB],
      onSendPacket: async () => 'ok', onPortScan: () => 'ok', onStartArpSpoof: () => 'ok',
      onToggleSniff: () => {}, onAddFirewallDeny: () => {},
    });
    expect(shortOut.some((l) => l.includes(nA.ip))).toBe(false);
  });
});
