import { describe, expect, it } from 'vitest';
import { executeDpiAstScript, isSafeRegexPattern, safeRegexTest, validateDpiAstScript } from '../../src/engine/dpi/dpiScriptVm';
import { validateNodeProgramCode } from '../../src/engine/nodeRuntime/sandboxValidator';
import {
  _evictLocalKeyForTest,
  openAndVerifyWireFrame,
  sealWireFrame,
  tamperWireFrame,
} from '../../src/engine/cryptoEngine';
import { verifyTlsCertificate } from '../../src/engine/pkiEngine';
import { exportPacketsToPcap } from '../../src/engine/pcapExporter';
import { parseIpv6Cidr } from '../../src/engine/ipv6';
import { parseCidr } from '../../src/engine/subnet';
import { hasChannelConflict } from '../../src/engine/rfPhysicsEngine';
import { executePentestOperation } from '../../src/engine/pentestEngine';
import { validateArenaIntent } from '../../src/engine/arena/permissions';
import { createArenaRoom } from '../../src/engine/arena/matchEngine';
import { DiscreteSimEngine } from '../../src/worker/discreteClock';
import { tokenizeShellArgs } from '../../src/engine/terminalEngine';
import { createEnterpriseZeroTrustPreset, createEnterprisePreset } from '../../src/engine/presets';
import { CryptoResult, HostNode, SimPacket } from '../../src/engine/types';

function makePlainCryptoResult(text: string): CryptoResult {
  return {
    backend: 'webcrypto-ts',
    algorithm: 'none',
    keyBits: 0,
    ciphertextHex: '68656c6c6f',
    ciphertextBase64: 'aGVsbG8=',
    decryptedPreview: text,
    ivHex: '',
    authTagHex: '',
    digestHex: '',
    hashAlgo: 'sha256',
    signatureMode: 'none',
    signatureHex: '',
    signatureValid: true,
    keyExchangeInfo: '',
  };
}

describe('Security & Sandbox Regressions', () => {
  it('DPI AST VM executes safe rules and rejects prototype/eval/ReDoS vectors', () => {
    const okRule = validateDpiAstScript('if (sni.endsWith(".blocked.test")) return { action: "rst", reason: "SNI" };');
    expect(okRule.ok).toBe(true);
    const hit = executeDpiAstScript(
      'if (sni.endsWith(".blocked.test")) return { action: "rst", reason: "SNI" };',
      { sni: 'api.blocked.test' }
    ) as { action?: string } | null;
    expect(hit?.action).toBe('rst');

    expect(validateDpiAstScript('return ({}).constructor.constructor("return process")();').ok).toBe(false);
    expect(validateDpiAstScript('eval("1+1");').ok).toBe(false);
    expect(isSafeRegexPattern('(a+)+$')).toBe(false);
    expect(safeRegexTest('(a+)+$', 'aaaaaaaaaaaaaaaaaaaaaaaa!')).toBe(false);
  });

  it('Node compute sandbox rejects template-literal escapes, unicode identifier escapes, and prototype hops', () => {
    expect(validateNodeProgramCode('const x = `${globalThis.process}`;').ok).toBe(false);
    expect(validateNodeProgramCode('const x = \\u0065val("1");').ok).toBe(false);
    expect(validateNodeProgramCode('const fn = (()=>{})["con" + "structor"];').ok).toBe(false);
    expect(validateNodeProgramCode('export function onPacket(pkt) { return pkt.payload; }').ok).toBe(true);
  });
});

describe('Crypto, PKI & PCAP Regressions', () => {
  it('rejects SM4-CBC tamper via EtM SM3 MAC and rejects truncated GCM authTag', async () => {
    const sm4Env = await sealWireFrame({
      algorithm: 'sm4-cbc',
      plaintext: 'top-secret-payroll',
      senderId: 'a',
      receiverId: 'b',
      signatureMode: 'none',
      hashAlgo: 'sm3',
    });
    const sm4Tampered = tamperWireFrame(sm4Env, 'sm4-tamper');
    const sm4Res = await openAndVerifyWireFrame(sm4Tampered);
    expect(sm4Res.ok).toBe(false);

    const gcmEnv = await sealWireFrame({
      algorithm: 'aes-256-gcm',
      plaintext: 'hello-gcm',
      senderId: 'a',
      receiverId: 'b',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    const shortTagEnv = { ...gcmEnv, authTagHex: gcmEnv.authTagHex.slice(0, 8) };
    const gcmRes = await openAndVerifyWireFrame(shortTagEnv);
    expect(gcmRes.ok).toBe(false);
  });

  it('uses real ephemeral X25519 key exchange (unique handshake per seal) and fails closed on evicted key', async () => {
    const e1 = await sealWireFrame({
      algorithm: 'x25519-aes-256-gcm',
      plaintext: 'pfs-msg-1',
      senderId: 'a',
      receiverId: 'b',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    const e2 = await sealWireFrame({
      algorithm: 'x25519-aes-256-gcm',
      plaintext: 'pfs-msg-2',
      senderId: 'a',
      receiverId: 'b',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    expect(e1.ivHex).not.toBe(e2.ivHex);
    expect(e1.keyExchangeInfo).not.toBe(e2.keyExchangeInfo);
    expect(e1.keyExchangeInfo).toContain('X25519');

    _evictLocalKeyForTest(e1.envelopeId);
    const opened = await openAndVerifyWireFrame(e1);
    expect(opened.ok).toBe(false);
    expect(opened.error).toContain('KEY_EXPIRED_OR_UNKNOWN');
  });

  it('PKI rejects NO_CERT when expectedPin is set and rejects forged presentedCert with pin mismatch', () => {
    const baseNode = createEnterprisePreset().nodes[0]!;
    const clientNode = createEnterprisePreset().nodes[1]!;
    const noCertNode: HostNode = { ...baseNode, tlsCert: undefined };
    const res1 = verifyTlsCertificate({
      server: noCertNode,
      client: clientNode,
      currentTick: 10,
      expectedPin: 'SHA256:AABBCC',
    });
    expect(res1.valid).toBe(false);
    expect(res1.code).toBe('PIN_MISMATCH');

    const badPresented = verifyTlsCertificate({
      server: noCertNode,
      client: clientNode,
      currentTick: 10,
      expectedPin: 'SHA256:AABBCC',
      presentedCert: {
        subjectCn: 'fake.local',
        issuerCaId: 'trusted-root-ca',
        validFromTick: 0,
        validToTick: 99999,
        revoked: false,
      },
    });
    expect(badPresented.valid).toBe(false);
    expect(badPresented.code).toBe('PIN_MISMATCH');
  });

  it('PCAP preserves TTL=0, window=0, and encodes QUIC/GRE/IPSEC frames cleanly', () => {
    const makePkt = (partial: Partial<SimPacket>): SimPacket => ({
      id: 'p-1',
      timestamp: Date.now(),
      sourceId: 'n1',
      targetId: 'n2',
      srcIp: '10.0.0.1',
      dstIp: '10.0.0.2',
      srcMac: 'aa:bb:cc:dd:ee:01',
      dstMac: 'aa:bb:cc:dd:ee:02',
      srcPort: 54321,
      dstPort: 443,
      protocol: 'HTTPS',
      medium: 'ethernet',
      crypto: makePlainCryptoResult('hello'),
      plaintext: 'hello',
      deliveredText: 'hello',
      status: 'delivered',
      pathNodeIds: ['n1', 'n2'],
      hopIndex: 1,
      interceptedBy: [],
      attackerReadable: true,
      attackKind: 'none',
      ttl: 64,
      sizeBytes: 64,
      progress: 1,
      ...partial,
    });

    const buf = exportPacketsToPcap([
      makePkt({
        id: 'p-ttl0',
        timestamp: 1000,
        protocol: 'HTTP',
        ttl: 0,
        windowSize: 0,
      }),
      makePkt({ id: 'p-quic', timestamp: 2000, protocol: 'QUIC', dstPort: 443 }),
      makePkt({ id: 'p-gre', timestamp: 3000, protocol: 'GRE' }),
      makePkt({ id: 'p-esp', timestamp: 4000, protocol: 'IPSEC' }),
    ]);
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    expect(dv.getUint32(0, true)).toBe(0xa1b2c3d4);
    // First packet: 24B global + 16B pkt hdr + 14B Ethernet -> IPv4 starts at offset 54; TTL is at +8 = 62
    expect(buf[62]).toBe(0);
    // TCP header starts at 54 + 20 = 74; Window Size is at +14..+15 = 88..89
    expect(dv.getUint16(88, false)).toBe(0);
  });
});

describe('Routing, RF, Pentest, Arena, Worker & Terminal Regressions', () => {
  it('rejects empty IPv6 prefixes and malformed IPv4 CIDRs, and models non-overlapping 2.4GHz channels', () => {
    expect(parseIpv6Cidr('2001:db8::/')).toBeNull();
    expect(parseCidr('10.0.0.1/24extra')).toBeNull();
    expect(parseCidr('010.0.0.1/24')).toBeNull();

    const preset = createEnterprisePreset();
    const ap1: HostNode = { ...preset.nodes[0]!, id: 'ap1', x: 0, y: 0, wirelessRadius: 260, wirelessMedium: 'zigbee', wifiChannel: 1 };
    const ap6: HostNode = { ...preset.nodes[1]!, id: 'ap6', x: 100, y: 0, wirelessRadius: 260, wirelessMedium: 'zigbee', wifiChannel: 6 };
    const ap3: HostNode = { ...preset.nodes[2]!, id: 'ap3', x: 100, y: 0, wirelessRadius: 260, wirelessMedium: 'zigbee', wifiChannel: 3 };

    expect(hasChannelConflict(ap1, [ap1, ap6])).toBe(false);
    expect(hasChannelConflict(ap1, [ap1, ap3])).toBe(true);
  });

  it('pentestEngine enforces redPivotActive on lateral_pivot', () => {
    const preset = createEnterpriseZeroTrustPreset();
    const red = preset.nodes.find((n) => n.team === 'red')!;
    const dmz = preset.nodes.find((n) => n.id === 'zt-dmz-api')!;
    const vault = preset.nodes.find((n) => n.name.toLowerCase().includes('vault'))!;

    const uncompromisedRes = executePentestOperation(
      { technique: 'lateral_pivot', attackerId: red.id, pivotNodeId: dmz.id, targetId: vault.id },
      preset.nodes
    );
    expect(uncompromisedRes.blocked).toBe(true);
  });

  it('Arena permissions block spectator Fog peek, Red-to-Blue wiring, and forbidden update_node fields', () => {
    const preset = createEnterpriseZeroTrustPreset();
    const room = createArenaRoom({
      roomName: 'SecTest',
      presetId: preset.id,
      mode: 'team',
      hostPlayerId: 'p-host',
      hostName: 'Host',
      hostRole: 'blue',
    });
    room.phase = 'live';
    const redPlayer = {
      id: 'p-red',
      name: 'Red1',
      role: 'red' as const,
      isHost: false,
      connected: true,
      ready: true,
      joinedAt: Date.now(),
      lastSeenAt: Date.now(),
      clientIp: '127.0.0.1',
    };
    const specPlayer = {
      id: 'p-spec',
      name: 'Spec1',
      role: 'spectator' as const,
      isHost: false,
      connected: true,
      ready: true,
      joinedAt: Date.now(),
      lastSeenAt: Date.now(),
      clientIp: '127.0.0.1',
    };
    room.players.push(redPlayer, specPlayer);

    const blueNode = preset.nodes.find((n) => n.team === 'blue')!;
    const redNode = preset.nodes.find((n) => n.team === 'red')!;

    expect(validateArenaIntent({ type: 'host_toggle_fog', fogOfWar: false }, specPlayer, room, preset.nodes).allowed).toBe(false);
    expect(validateArenaIntent({ type: 'set_role', role: 'spectator' }, redPlayer, room, preset.nodes).allowed).toBe(false);
    expect(
      validateArenaIntent(
        { type: 'connect_nodes', sourceId: redNode.id, targetId: blueNode.id, medium: 'ethernet' },
        redPlayer,
        room,
        preset.nodes
      ).allowed
    ).toBe(false);
    expect(
      validateArenaIntent(
        { type: 'update_node', nodeId: redNode.id, patch: { team: 'blue' } },
        redPlayer,
        room,
        preset.nodes
      ).allowed
    ).toBe(false);
  });

  it('Worker SLA returns 0% for unreachable active flows and terminal tokenizer preserves quoted args', () => {
    const preset = createEnterprisePreset();
    const engine = new DiscreteSimEngine();
    const isolatedNodes = preset.nodes.slice(0, 2);
    engine.syncWorld({
      nodes: isolatedNodes,
      links: [],
      walls: [],
      subnets: preset.subnets,
      vpnTunnels: [],
      mitmSessions: [],
      triggers: [],
      assertions: [],
      flows: [
        {
          id: 'fl-cut',
          name: 'Cut Flow',
          sourceIds: [isolatedNodes[0]!.id],
          targetId: isolatedNodes[1]!.id,
          protocol: 'HTTPS',
          dstPort: 443,
          rateMbps: 100,
          active: true,
        },
      ],
      scores: {
        redScore: 0, blueScore: 0, packetsSent: 0, packetsEncrypted: 0, packetsIntercepted: 0,
        plaintextLeaked: 0, attacksBlocked: 0, tamperCaught: 0, tcpRetransmits: 0,
        ospfConvergences: 0, bgpUpdates: 0, cdnHits: 0, wallBlocks: 0, rpkiBlocks: 0,
      },
      packetCount: 0,
    });
    const step = engine.stepTick();
    expect(step.digest.slaDeliveryRate).toBe(0);

    expect(tokenizeShellArgs('curl -H "Cookie: sid=abc 123" http://10.0.0.2/admin')).toEqual([
      'curl',
      '-H',
      'Cookie: sid=abc 123',
      'http://10.0.0.2/admin',
    ]);
  });
});
