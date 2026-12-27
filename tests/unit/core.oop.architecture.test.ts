import { describe, expect, it } from 'vitest';
import {
  ArenaMatchSession,
  ComputeClusterRuntime,
  CryptoRuntime,
  DpiEngine,
  NetworkWorld,
} from '../../src/core';
import { ArtifactExchangeBus } from '../../src/platform';
import { GFW_CLASS_DPI_PROFILE } from '../../src/engine/dpiEngine';
import { SCENARIO_PRESETS } from '../../src/engine/presets';
import type { HostNode, SimPacket } from '../../src/engine/types';

function makePacket(overrides: Partial<SimPacket>): SimPacket {
  return {
    id: `pkt-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    sourceId: 'blue-srv',
    targetId: 'blue-pc',
    srcIp: '10.0.1.10',
    dstIp: '10.0.1.20',
    srcMac: '02:00:00:00:00:01',
    dstMac: '02:00:00:00:00:02',
    srcPort: 443,
    dstPort: 54000,
    medium: 'ethernet',
    protocol: 'HTTPS',
    plaintext: 'TOP_SECRET_BLUE_CREDENTIAL_XYZ',
    deliveredText: 'TOP_SECRET_BLUE_CREDENTIAL_XYZ',
    crypto: {
      algorithm: 'aes-256-gcm',
      backend: 'webcrypto-ts',
      keyBits: 256,
      keyExchangeInfo: '',
      ciphertextHex: 'deadbeef01020304',
      ciphertextBase64: '3q2+7w==',
      ivHex: '00112233445566778899aabb',
      authTagHex: 'aabbccddeeff00112233445566778899',
      digestHex: '1234',
      hashAlgo: 'sha256',
      signatureMode: 'ed25519',
      signatureHex: 'abcd',
      signatureValid: true,
      decryptedPreview: 'TOP_SECRET_BLUE_CREDENTIAL_XYZ',
    },
    pathNodeIds: ['blue-srv', 'blue-pc'],
    hopIndex: 1,
    progress: 1,
    status: 'delivered',
    interceptedBy: [],
    attackerReadable: false,
    attackKind: 'none',
    ttl: 64,
    sizeBytes: 128,
    ...overrides,
  };
}

describe('OOP Core Architecture & Instance Isolation (M1-M5)', () => {
  it('CryptoRuntime isolates envelopes, replay windows, cascade eviction, and dispose()', async () => {
    const rtA = new CryptoRuntime('rt-a', { maxReceivers: 2 });
    const rtB = new CryptoRuntime('rt-b');

    const envA = await rtA.seal({
      algorithm: 'aes-256-gcm',
      plaintext: 'Isolated-Payload-A',
      senderId: 'alice',
      receiverId: 'bob-1',
      signatureMode: 'ed25519',
      hashAlgo: 'sha256',
    });

    // rtB must NEVER be able to open an envelope sealed in rtA
    const crossOpen = await rtB.open(envA, true);
    expect(crossOpen.ok).toBe(false);
    expect(crossOpen.error).toContain('KEY_EXPIRED_OR_UNKNOWN');

    // rtA opens once cleanly, then blocks replay on second attempt
    const first = await rtA.open(envA, true);
    expect(first.ok).toBe(true);
    expect(first.decryptedText).toBe('Isolated-Payload-A');
    const replay = await rtA.open(envA, true);
    expect(replay.ok).toBe(false);
    expect(replay.replayRejected).toBe(true);

    // Cascade eviction: filling maxReceivers=2 with bob-2 & bob-3 evicts bob-1's window AND keys!
    const env2 = await rtA.seal({
      algorithm: 'aes-256-gcm',
      plaintext: 'msg-2',
      senderId: 'alice',
      receiverId: 'bob-2',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    const env3 = await rtA.seal({
      algorithm: 'aes-256-gcm',
      plaintext: 'msg-3',
      senderId: 'alice',
      receiverId: 'bob-3',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    expect((await rtA.open(env2, true)).ok).toBe(true);
    expect((await rtA.open(env3, true)).ok).toBe(true);
    const replayAfterEvict = await rtA.open(envA, true);
    expect(replayAfterEvict.ok).toBe(false);

    rtA.dispose();
    rtB.dispose();
    await expect(
      rtA.seal({
        algorithm: 'none',
        plaintext: 'x',
        senderId: 'a',
        receiverId: 'b',
        signatureMode: 'none',
        hashAlgo: 'sha256',
      })
    ).rejects.toThrow(/disposed/i);
  });

  it('DpiEngine isolates stateful flow/blackhole tables across instances & inspectStateless has zero side effects', () => {
    const dpiA = new DpiEngine('dpi-a');
    const dpiB = new DpiEngine('dpi-b');

    const statelessRes = dpiA.inspectStateless({
      firewallNodeId: 'fw-1',
      dpi: GFW_CLASS_DPI_PROFILE,
      protocol: 'SHADOWSOCKS',
      dstPort: 8388,
      payload: 'SS_STREAM_DRY_RUN',
      dstIp: '198.51.100.50',
      tick: 10,
    });
    expect(statelessRes.action).not.toBe('ALLOW');
    expect(dpiA.getStats().inspectedPackets).toBe(0);
    expect(dpiA.getStats().activeFlows).toBe(0);

    // Stateful inspect in dpiA records flow without polluting dpiB
    dpiA.inspect({
      firewallNodeId: 'fw-1',
      dpi: GFW_CLASS_DPI_PROFILE,
      protocol: 'SHADOWSOCKS',
      dstPort: 8388,
      payload: 'SS_STREAM_STATEFUL',
      dstIp: '198.51.100.50',
      tick: 11,
    });
    expect(dpiA.getStats().inspectedPackets).toBe(1);
    expect(dpiA.getStats().activeFlows).toBe(1);
    expect(dpiB.getStats().inspectedPackets).toBe(0);
    expect(dpiB.getStats().activeFlows).toBe(0);

    dpiA.dispose();
    dpiB.dispose();
    expect(() => dpiA.inspectStateless({ firewallNodeId: 'fw', dpi: GFW_CLASS_DPI_PROFILE, protocol: 'HTTP', dstPort: 80, payload: 'hi' })).toThrow(/disposed/i);
  });

  it('NetworkWorld isolates topology, custom PipelineRegistry devices, and OSPF/BGP convergence', () => {
    const preset = SCENARIO_PRESETS.find((p) => p.id === 'global-isp-cloud') ?? SCENARIO_PRESETS[0]!;
    const w1 = new NetworkWorld('world-1');
    const w2 = new NetworkWorld('world-2');

    w1.loadTopology({ subnets: preset.subnets, nodes: preset.nodes, links: preset.links, walls: preset.walls });
    w1.registerCustomDevice({
      id: 'custom-scada-plc',
      label: 'SCADA PLC',
      shortLabel: 'PLC',
      baseType: 'iot_hub',
      accentColor: '#168a76',
      description: 'Test industrial PLC',
      stageIds: ['lpm_routing', 'link_queue'],
    });
    expect(w1.pipeline.getCustomDevices().some((d) => d.id === 'custom-scada-plc')).toBe(true);
    expect(w2.pipeline.getCustomDevices().some((d) => d.id === 'custom-scada-plc')).toBe(false);

    const conv = w1.convergeRouting();
    expect(conv.ospfNodes).toBeGreaterThanOrEqual(0);
    expect(w1.getSnapshot().nodes.length).toBe(preset.nodes.length);
    expect(w2.getSnapshot().nodes.length).toBe(0);

    w1.dispose();
    w2.dispose();
  });

  it('ArenaMatchSession enforces Dual-World Fog-of-War even for Host playing as Red', () => {
    const preset = SCENARIO_PRESETS.find((p) => p.id === 'enterprise-zero-trust') ?? SCENARIO_PRESETS[0]!;
    const session = new ArenaMatchSession(
      {
        roomId: 'TEST-FOG',
        roomName: 'Fog Test',
        presetId: preset.id,
        mode: '1v1',
        hostPlayerId: 'host-red',
        hostName: 'HostRed',
        hostRole: 'red',
      },
      { subnets: preset.subnets, nodes: preset.nodes, links: preset.links, walls: preset.walls }
    );

    const secretBluePkt = makePacket({
      plaintext: 'BLUE_INTERNAL_VAULT_SECRET_999',
      deliveredText: 'BLUE_INTERNAL_VAULT_SECRET_999',
      attackerReadable: false,
    });
    session.recordPacket(secretBluePkt);

    // Even though host-red IS the host, projected snapshot for Red must redact encrypted Blue plaintext!
    const hostRedView = session.getProjectedSnapshot('host-red');
    expect(hostRedView).not.toBeNull();
    const rawJson = JSON.stringify(hostRedView);
    expect(rawJson).not.toContain('BLUE_INTERNAL_VAULT_SECRET_999');

    session.dispose();
  });

  it('ComputeClusterRuntime isolates KV per instance and resetKv clears sandbox state cleanly', () => {
    const c1 = new ComputeClusterRuntime('c1');
    const c2 = new ComputeClusterRuntime('c2');
    const code = `
      function onInit(host) { host.kv.set('counter', 42); host.metric('m', 1); }
      function onTick(host) { host.kv.set('counter', (host.kv.get('counter') || 0) + 1); }
    `;
    const dep = c1.deploy('n1', { name: 'Node1', ip: '10.0.0.1' }, { name: 'p', code, enabled: true, tickMs: 100 });
    expect(dep.ok).toBe(true);
    expect(c1.getState('n1')?.kv.counter).toBe(42);
    expect(c2.getState('n1')).toBeUndefined();

    c1.tick('n1');
    expect(c1.getState('n1')?.kv.counter).toBe(43);

    c1.resetKv('n1');
    expect(c1.getState('n1')).toBeUndefined();
    const redeploy = c1.deploy('n1', { name: 'Node1', ip: '10.0.0.1' }, { name: 'p', code, enabled: true, tickMs: 100 }, true);
    expect(redeploy.kv.counter).toBe(42);

    c1.dispose();
    c2.dispose();
    expect(() => c1.validateCode('function onInit() {}')).toThrow(/disposed/i);
  });

  it('ArtifactExchangeBus returns immutable deep-cloned payloads across workspaces', () => {
    const bus = new ArtifactExchangeBus();
    bus.clear();
    const published = bus.publish('dpi-profile', 'Strict GFW', 'dpi-range', GFW_CLASS_DPI_PROFILE);
    // Mutating caller's returned object must never affect stored artifact
    published.payload.blockedSniPatterns.push('mutated.evil');
    const listed = bus.list('dpi-profile');
    expect(listed.length).toBe(1);
    const first = listed[0];
    expect(first?.kind).toBe('dpi-profile');
    if (first?.kind === 'dpi-profile') {
      expect(first.payload.blockedSniPatterns).not.toContain('mutated.evil');
    }
    bus.clear();
  });

  it('HostNode smoke helper compatibility', () => {
    const dummy: Partial<HostNode> = { id: 'ok', status: 'online' };
    expect(dummy.status).toBe('online');
  });
});
