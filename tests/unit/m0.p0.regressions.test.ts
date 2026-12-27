import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import {
  compileDisplayFilter,
  filterPacketsByDisplayExpr,
  validateDisplayFilter,
} from '../../src/engine/displayFilterEngine';
import { exportPacketsToPcap } from '../../src/engine/pcapExporter';
import { importPcapBytes, importedFramesToSimPackets } from '../../src/engine/pcapImporter';
import { evaluateTopologyAssertions } from '../../src/engine/scenario/assertionEngine';
import { createDmzMultiNicPkiPreset, createEnterpriseZeroTrustPreset } from '../../src/engine/presets';
import { defaultPipelineRegistry } from '../../src/engine/pipeline/registry';
import type { PacketContext, SimWorld } from '../../src/engine/pipeline/types';
import { verifyTlsCertificate } from '../../src/engine/pkiEngine';
import { executePentestOperation } from '../../src/engine/pentestEngine';
import { evaluateDpiFirewall, GFW_CLASS_DPI_PROFILE } from '../../src/engine/dpiEngine';
import { synthesizeProtocolWireFrame } from '../../src/engine/dpi/wireSynthesizer';
import {
  openAndVerifyWireFrame,
  sealWireFrame,
  tamperWireFrame,
} from '../../src/engine/cryptoEngine';
import { sanitizeWorldForRole } from '../../src/engine/arena/fogOfWar';
import { createArenaRoom, joinArenaPlayer } from '../../src/engine/arena/matchEngine';
import { validateArenaIntent } from '../../src/engine/arena/permissions';
import { openArenaWirePayload, sealArenaWirePayload } from '../../src/engine/arena/wireCrypto';
import { validateNodeProgramCode } from '../../src/engine/nodeRuntime/sandboxValidator';
import { validateExtensionPack, validateTopologyPayload } from '../../src/engine/topologyValidation';
import { makeNode } from '../../src/engine/presets/helpers';
import type { CustomProtocolSpec, HostNode, SimPacket } from '../../src/engine/types';

const req = createRequire(import.meta.url);
const { createCryptoBackend } = req('../../electron/cryptoBackend.cjs');
const { createEnterpriseUpdater } = req('../../electron/updater.cjs');

function makeTestPacket(overrides: Partial<SimPacket> = {}): SimPacket {
  return {
    id: 'pkt-1',
    timestamp: Date.now(),
    sourceId: 'n1',
    targetId: 'n2',
    srcIp: '10.0.10.10',
    dstIp: '10.0.20.10',
    srcMac: '02:00:00:00:00:01',
    dstMac: '02:00:00:00:00:02',
    srcPort: 50001,
    dstPort: 443,
    medium: 'ethernet',
    protocol: 'HTTPS',
    plaintext: 'GET / HTTP/1.1',
    deliveredText: 'GET / HTTP/1.1',
    crypto: {
      backend: 'webcrypto-ts',
      algorithm: 'tls13-aes-256-gcm',
      keyBits: 256,
      ivHex: '00112233445566778899aabb',
      authTagHex: '00112233445566778899aabbccddeeff',
      ciphertextHex: 'deadbeef',
      ciphertextBase64: '',
      decryptedPreview: 'GET / HTTP/1.1',
      hashAlgo: 'sha256',
      digestHex: '',
      signatureMode: 'none',
      signatureHex: '',
      signatureValid: true,
      keyExchangeInfo: '',
    },
    pathNodeIds: ['n1', 'n2'],
    hopIndex: 1,
    progress: 1,
    status: 'delivered',
    interceptedBy: [],
    attackerReadable: false,
    attackKind: 'none',
    ttl: 64,
    sizeBytes: 120,
    ...overrides,
  };
}

describe('M0 P0 Adversarial Regression Suite', () => {
  it('P0-1: DisplayFilter never infinite-loops on single =, &, | and does not match UDP on tcp.dstport < 1024', () => {
    expect(validateDisplayFilter('ip.src =').ok).toBe(false);
    expect(validateDisplayFilter('http &').ok).toBe(false);
    expect(validateDisplayFilter('http |').ok).toBe(false);
    expect(compileDisplayFilter('ip.src = 10.0.0.1')).toBeNull();

    const tcpPkt = makeTestPacket({ id: 'tcp', protocol: 'HTTPS', dstPort: 443 });
    const udpPkt = makeTestPacket({ id: 'udp', protocol: 'DNS', dstPort: 53 });
    const icmpPkt = makeTestPacket({ id: 'icmp', protocol: 'ICMP', srcPort: 0, dstPort: 0 });
    expect(filterPacketsByDisplayExpr([tcpPkt, udpPkt, icmpPkt], 'tcp.dstport < 1024').map((p) => p.id)).toEqual(['tcp']);
    expect(filterPacketsByDisplayExpr([tcpPkt, udpPkt, icmpPkt], 'udp.dstport <= 53').map((p) => p.id)).toEqual(['udp']);
  });

  it('P0-2: PCAP importer strips L2/L3/L4 headers before DPI and respects ordered ALLOW rules + alert-only IDS', () => {
    const plainHttp = makeTestPacket({
      id: 'http-ok',
      protocol: 'HTTP',
      dstPort: 80,
      srcIp: '10.0.10.5',
      dstIp: '10.0.20.20',
      plaintext: 'GET /index.html HTTP/1.1\r\nHost: safe.example\r\n\r\n',
      deliveredText: 'GET /index.html HTTP/1.1\r\nHost: safe.example\r\n\r\n',
      crypto: { ...makeTestPacket().crypto, algorithm: 'none', ciphertextHex: '' },
    });
    const parsed = importPcapBytes(exportPacketsToPcap([plainHttp]));
    expect(parsed.ok).toBe(true);
    expect(parsed.frames[0]?.l7Bytes.length).toBeGreaterThan(0);
    expect(new TextDecoder().decode(parsed.frames[0]!.l7Bytes)).toContain('GET /index.html');

    const fw = makeNode({
      id: 'fw-1',
      name: 'FW',
      type: 'blue_firewall',
      team: 'blue',
      x: 0,
      y: 0,
      ip: '10.0.10.1',
      cidr: '10.0.10.0/24',
      gateway: '10.0.10.1',
      idsEnabled: true,
      firewallRules: [
        { id: 'r1', action: 'ALLOW', sourceIp: '10.0.10.5', protocol: 'HTTP', port: 80, enabled: true, comment: 'allow vip' },
        { id: 'r2', action: 'DENY', sourceIp: 'ANY', protocol: 'ANY', port: 'ANY', enabled: true, comment: 'default deny' },
      ],
      customIdsRules: [
        { id: 'ids1', name: 'alert only', enabled: true, matchPhase: 'any', pattern: 'index\\.html', action: 'alert' },
      ],
      dpiConfig: { ...GFW_CLASS_DPI_PROFILE, enabled: true },
    });
    const replayed = importedFramesToSimPackets(parsed.frames, [fw]);
    expect(replayed[0]?.status).toBe('delivered');
  });

  it('P0-3: Dry-run assertion engine never mutates live node scriptState or global DPI state', () => {
    const preset = createEnterpriseZeroTrustPreset();
    const target = preset.nodes[1]!;
    target.microScript = 'inc state.burst 1\nif state.burst > 2 then drop';
    target.scriptState = { burst: 0 };

    for (let tick = 1; tick <= 5; tick++) {
      evaluateTopologyAssertions(
        [{ id: 'a1', label: 'reach', kind: 'reachable', fromId: preset.nodes[0]!.id, toId: target.id, protocol: 'HTTPS', port: 443 }],
        {
          tick,
          nodes: preset.nodes,
          links: preset.links,
          walls: preset.walls ?? [],
          vpnTunnels: [],
          mitmSessions: [],
          linkLoads: {},
          scores: { redScore: 0, blueScore: 0, packetsSent: 0, packetsEncrypted: 0, packetsIntercepted: 0, plaintextLeaked: 0, attacksBlocked: 0, tamperCaught: 0, tcpRetransmits: 0, ospfConvergences: 0, bgpUpdates: 0, cdnHits: 0, wallBlocks: 0, rpkiBlocks: 0 },
          slaDeliveryRate: 1,
        }
      );
    }
    expect(target.scriptState.burst).toBe(0);
  });

  it('P0-4: NAT runs POSTROUTING after Conntrack/ACL/IPS and DNAT cannot bypass firewall ACLs', () => {
    const internalSrc = makeNode({ id: 'lan-pc', name: 'LAN-PC', type: 'pc', team: 'blue', x: 0, y: 0, ip: '192.168.10.50', cidr: '192.168.10.0/24', gateway: '192.168.10.1' });
    const fw = makeNode({
      id: 'nat-fw',
      name: 'NAT-FW',
      type: 'blue_firewall',
      team: 'blue',
      x: 100,
      y: 0,
      ip: '203.0.113.1',
      cidr: '203.0.113.0/24',
      gateway: '203.0.113.1',
      natEnabled: true,
      natPublicIp: '203.0.113.1',
      firewallRules: [
        { id: 'deny-src', action: 'DENY', sourceIp: '192.168.10.50', protocol: 'ANY', port: 'ANY', enabled: true, comment: 'block lan pc' },
        { id: 'deny-ext', action: 'DENY', sourceIp: '198.51.100.66', protocol: 'HTTP', port: 8080, enabled: true, comment: 'block dnat attacker' },
      ],
      dnatRules: [{ id: 'dnat1', protocol: 'TCP', externalPort: 80, internalIp: '192.168.10.50', internalPort: 8080, enabled: true }],
    });
    const ext = makeNode({ id: 'ext-srv', name: 'EXT', type: 'server', team: 'neutral', x: 200, y: 0, ip: '198.51.100.66', cidr: '198.51.100.0/24', gateway: '198.51.100.1' });

    const world: SimWorld = { tick: 1, nodes: [internalSrc, fw, ext], links: [], walls: [], subnets: [], vpnTunnels: [], mitmSessions: [], linkLoads: {}, spanMirroredPackets: [] };

    // Outbound from banned internalSrc MUST hit DENY before SNAT rewrites srcIp to 203.0.113.1
    const outCtx: PacketContext = {
      id: 'out-1', sourceId: internalSrc.id, targetId: ext.id, currentNodeId: fw.id,
      srcIp: internalSrc.ip, dstIp: ext.ip, srcPort: 50000, dstPort: 443, protocol: 'HTTPS',
      vlanId: 10, ttl: 64, sizeBytes: 100, crypto: 'none', attackKind: 'none', payload: 'hi', extraLatencyMs: 0, trace: [],
    };
    expect(defaultPipelineRegistry.executeNodePipeline(fw, outCtx, world)).toBe('drop');

    // Inbound DNAT from banned external IP MUST still be inspected & dropped by firewall ACL (not redirected past ACL!)
    const inCtx: PacketContext = {
      id: 'in-1', sourceId: ext.id, targetId: fw.id, currentNodeId: fw.id,
      srcIp: ext.ip, dstIp: fw.ip, srcPort: 40000, dstPort: 80, protocol: 'HTTP',
      vlanId: 10, ttl: 64, sizeBytes: 100, crypto: 'none', attackKind: 'none', payload: 'GET / HTTP/1.1', extraLatencyMs: 0, trace: [],
    };
    expect(defaultPipelineRegistry.executeNodePipeline(fw, inCtx, world)).toBe('drop');
  });

  it('P0-5: Valid pinned certificates in dmz-multinic-pki pass PKI verification while forged certs fail', () => {
    const dmz = createDmzMultiNicPkiPreset();
    const client = dmz.nodes.find((n) => n.id === 'lan-admin')!;
    const api = dmz.nodes.find((n) => n.id === 'dmz-api')!;
    // Server's own cert passed as presentedCert (same as packetPipelineRunner) must succeed
    expect(verifyTlsCertificate({ server: api, client, currentTick: 10, presentedCert: api.tlsCert }).valid).toBe(true);
    // Forged cert with different fingerprint must fail with PIN_MISMATCH
    expect(verifyTlsCertificate({
      server: api,
      client,
      currentTick: 10,
      presentedCert: { ...api.tlsCert!, fingerprint: 'sha256:forged-attacker-fp' },
    }).code).toBe('PIN_MISMATCH');
  });

  it('P0-6: CDN Edge does NOT cache 401 Unauthorized responses (prevents 2x GET /admin auth bypass)', () => {
    const client = makeNode({ id: 'c', name: 'Client', type: 'pc', team: 'red', x: 0, y: 0, ip: '198.51.100.10', cidr: '198.51.100.0/24', gateway: '198.51.100.1' });
    const cdn = makeNode({
      id: 'cdn',
      name: 'CDN',
      type: 'cdn_edge',
      team: 'blue',
      x: 100,
      y: 0,
      ip: '172.16.10.2',
      cidr: '172.16.10.0/24',
      gateway: '172.16.10.1',
      cdnCachedKeys: [],
      routes: [
        { destinationCidr: '172.16.10.0/24', nextHop: '0.0.0.0', interfaceName: 'eth0', metric: 0 },
        { destinationCidr: '10.0.20.0/24', nextHop: '10.0.20.10', interfaceName: 'eth0', metric: 1 },
      ],
    });
    const origin = makeNode({
      id: 'srv', name: 'Origin', type: 'server', team: 'blue', x: 200, y: 0, ip: '10.0.20.10', cidr: '10.0.20.0/24', gateway: '10.0.20.1',
      serviceConfig: {
        httpRoutes: [
          { id: 'adm', method: 'GET', path: '/admin', statusCode: 200, requireAuthHeader: true, responseBody: 'FLAG{SECRET}' },
          { id: 'pub', method: 'GET', path: '/public', statusCode: 200, responseBody: '{"ok":true}' },
        ],
      },
    });
    const world: SimWorld = { tick: 1, nodes: [client, cdn, origin], links: [], walls: [], subnets: [], vpnTunnels: [], mitmSessions: [], linkLoads: {}, spanMirroredPackets: [] };
    const ctx1: PacketContext = {
      id: 'cdn-1', sourceId: client.id, targetId: origin.id, currentNodeId: client.id,
      srcIp: client.ip, dstIp: origin.ip, srcPort: 50000, dstPort: 80, protocol: 'HTTP',
      vlanId: 10, ttl: 64, sizeBytes: 100, crypto: 'none', attackKind: 'none', payload: 'GET /admin HTTP/1.1', extraLatencyMs: 0, trace: [],
    };
    const r1 = defaultPipelineRegistry.runPath(ctx1, world, [client.id, cdn.id, origin.id], []);
    expect(r1.generatedResponse?.payload).toContain('401');
    expect(cdn.cdnCachedKeys).toHaveLength(0);

    // 2nd unauthenticated request to /admin must STILL hit origin and get 401 (never CDN HIT 200)
    const r2 = defaultPipelineRegistry.runPath({ ...ctx1, id: 'cdn-2', trace: [] }, world, [client.id, cdn.id, origin.id], []);
    expect(r2.cdnHit).toBe(false);
    expect(r2.generatedResponse?.payload).toContain('401');

    // Legitimate 200 OK public route DOES populate CDN cache and returns CDN HIT on 2nd request
    const pub1 = defaultPipelineRegistry.runPath({ ...ctx1, id: 'cdn-pub-1', payload: 'GET /public HTTP/1.1', trace: [] }, world, [client.id, cdn.id, origin.id], []);
    expect(pub1.generatedResponse?.payload).toContain('200');
    expect(cdn.cdnCachedKeys).toHaveLength(1);
    const pub2 = defaultPipelineRegistry.runPath({ ...ctx1, id: 'cdn-pub-2', payload: 'GET /public HTTP/1.1', trace: [] }, world, [client.id, cdn.id, origin.id], []);
    expect(pub2.cdnHit).toBe(true);
  });

  it('P0-7: DPI detectTlsInTls does not false-positive on normal HTTPS, and tls_record_mimic cannot bypass JA4', () => {
    const httpsRes = evaluateDpiFirewall({
      firewallNodeId: 'fw-tls',
      dpi: { ...GFW_CLASS_DPI_PROFILE, detectTlsInTls: true, activeProbing: false },
      protocol: 'HTTPS',
      dstPort: 443,
      payload: 'GET / HTTP/1.1',
      sniHost: 'cdn.cloudflare.net',
      stateless: true,
    });
    expect(httpsRes.action).toBe('ALLOW');

    const mimicProto: CustomProtocolSpec = {
      id: 'sneaky', name: 'Sneaky', transport: 'TCP', defaultPort: 443, cipher: 'aes-256-gcm',
      handshakeRtts: 1, headerOverheadBytes: 24, paddingStrategy: 'tls_record_mimic',
      multiplexing: 'none', mimicry: 'none', activeProbeFallback: 'reset', antiReplay: true, forwardSecrecy: true,
    };
    const synth = synthesizeProtocolWireFrame({ protocol: 'CUSTOM', payload: 'secret', customProtocol: mimicProto });
    expect(synth.bytes[0]).toBe(0x17);
    const ja4Res = evaluateDpiFirewall({
      firewallNodeId: 'fw-ja4',
      dpi: { ...GFW_CLASS_DPI_PROFILE, activeProbing: false },
      protocol: 'CUSTOM',
      dstPort: 443,
      payload: 'secret',
      customProtocol: mimicProto,
      stateless: true,
    });
    expect(ja4Res.action).not.toBe('ALLOW');
  });

  it('P0-8: Pentest engine rejects benign customPayload WAF bypass and enforces real SSH port ACL on cred_spray', () => {
    const preset = createEnterpriseZeroTrustPreset();
    const attacker = preset.nodes.find((n) => n.id === 'zt-red-kali')!;
    const dmz = preset.nodes.find((n) => n.id === 'zt-dmz-api')!;

    const sqliBypass = executePentestOperation(
      { technique: 'sqli_dump', attackerId: attacker.id, targetId: dmz.id, customPayload: 'hello' },
      preset.nodes,
      undefined,
      { links: preset.links }
    );
    expect(sqliBypass.ok).toBe(false);

    // Block TCP/22 SSH on Edge WAF -> cred_spray must be blocked even though HTTP/80 is open
    const nodesWithSshBlock: HostNode[] = preset.nodes.map((n) =>
      n.id === 'zt-edge-cdn'
        ? {
            ...n,
            firewallRules: [
              { id: 'block-ssh', action: 'DENY', sourceIp: 'ANY', protocol: 'SSH', port: 22, enabled: true, comment: 'no ssh' },
              ...n.firewallRules,
            ],
          }
        : n.id === 'zt-dmz-api'
          ? { ...n, services: [...n.services, { port: 22, protocol: 'TCP', service: 'SSH', state: 'OPEN' }] }
          : n
    );
    const sprayRes = executePentestOperation(
      { technique: 'cred_spray', attackerId: attacker.id, targetId: dmz.id },
      nodesWithSshBlock,
      undefined,
      { links: preset.links }
    );
    expect(sprayRes.ok).toBe(false);
    expect(sprayRes.blockedBy).toContain('Edge-WAF-CDN');
  });

  it('P0-9: Crypto rejects non-hex replay bypass, forged env-clr prefix, empty-tag AEAD split, and cascade-evicts nonce-evicted keys', async () => {
    const backend = createCryptoBackend();
    const sealed = backend.seal({
      algorithm: 'aes-256-gcm',
      plaintext: 'transfer-100k',
      senderId: 'alice',
      receiverId: 'bob-0',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    expect(backend.open({ ...sealed, checkReplay: true }).ok).toBe(true);
    // Non-hex suffix replay bypass MUST be rejected
    expect(backend.open({ ...sealed, ivHex: `${sealed.ivHex}z`, checkReplay: true }).ok).toBe(false);
    expect(backend.open({ ...sealed, ivHex: `${sealed.ivHex}0`, checkReplay: true }).ok).toBe(false);
    // Untrusted env-clr- prefix forgery MUST be rejected
    expect(
      backend.open({
        ...sealed,
        envelopeId: 'env-clr-forged',
        algorithm: 'none',
        signatureMode: 'none',
        ciphertextHex: Buffer.from('forged').toString('hex'),
        checkReplay: false,
      }).ok
    ).toBe(false);

    // Cascade eviction: flushing >256 other receivers evicts bob-0's nonce window AND bob-0's key -> replay fails closed!
    for (let i = 1; i <= 260; i++) {
      const s = backend.seal({
        algorithm: 'aes-256-gcm',
        plaintext: `msg-${i}`,
        senderId: 'alice',
        receiverId: `other-${i}`,
        signatureMode: 'none',
        hashAlgo: 'sha256',
      });
      backend.open({ ...s, checkReplay: true });
    }
    const afterFlush = backend.open({ ...sealed, checkReplay: true });
    expect(afterFlush.ok).toBe(false);

    // Web mode: AEAD ciphertext/tag split bypass & empty-plaintext tamper no-op both fixed
    const webEnv = await sealWireFrame({
      algorithm: 'aes-256-gcm',
      plaintext: 'secret-web',
      senderId: 'wa',
      receiverId: 'wb',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    const splitBypass = await openAndVerifyWireFrame(
      { ...webEnv, ciphertextHex: webEnv.ciphertextHex + webEnv.authTagHex, authTagHex: '' },
      false
    );
    expect(splitBypass.ok).toBe(false);

    const emptyEnv = await sealWireFrame({
      algorithm: 'aes-256-gcm',
      plaintext: '',
      senderId: 'wa',
      receiverId: 'wb',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    expect((await openAndVerifyWireFrame(tamperWireFrame(emptyEnv, 'x'), false)).ok).toBe(false);
  });

  it('P0-10: Fog of War redacts encrypted Blue plaintext from Red; Arena wireCrypto blocks whitespace nonce replay; Permissions block quoted Prep cmds', () => {
    const blueA = makeNode({ id: 'b1', name: 'Blue-A', type: 'pc', team: 'blue', x: 0, y: 0, ip: '10.0.10.2', cidr: '10.0.10.0/24', gateway: '10.0.10.1' });
    const blueB = makeNode({ id: 'b2', name: 'Blue-B', type: 'server', team: 'blue', x: 100, y: 0, ip: '10.0.10.3', cidr: '10.0.10.0/24', gateway: '10.0.10.1' });
    const red = makeNode({ id: 'r1', name: 'Red', type: 'red_attacker', team: 'red', x: 200, y: 0, ip: '198.51.100.66', cidr: '198.51.100.0/24', gateway: '198.51.100.1' });
    let room = createArenaRoom({ roomId: 'rm1', roomName: 'T', presetId: 'p', mode: '1v1', hostPlayerId: 'h', hostName: 'H', hostRole: 'blue' });
    const joined = joinArenaPlayer(room, { id: 'rp', name: 'R', preferredRole: 'red', clientIp: '127.0.0.1' });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    room = { ...joined.room, phase: 'live' };

    const encBluePkt = makeTestPacket({
      id: 'enc-b',
      sourceId: blueA.id,
      targetId: blueB.id,
      plaintext: 'FLAG{TOP_SECRET_BLUE_PAYLOAD}',
      deliveredText: 'FLAG{TOP_SECRET_BLUE_PAYLOAD}',
      interceptedBy: [red.id],
      attackerReadable: false,
    });
    const redSnap = sanitizeWorldForRole({
      room,
      viewerRole: 'red',
      viewerPlayerId: 'rp',
      activePresetId: 'p',
      subnets: [],
      nodes: [blueA, blueB, red],
      links: [],
      walls: [],
      packets: [encBluePkt],
      mitmSessions: [],
      scores: { redScore: 0, blueScore: 0, packetsSent: 1, packetsEncrypted: 1, packetsIntercepted: 1, plaintextLeaked: 0, attacksBlocked: 0, tamperCaught: 0, tcpRetransmits: 0, ospfConvergences: 0, bgpUpdates: 0, cdnHits: 0, wallBlocks: 0, rpkiBlocks: 0 },
      slaDeliveryRate: 1,
    });
    expect(JSON.stringify(redSnap.packets)).not.toContain('FLAG{TOP_SECRET_BLUE_PAYLOAD}');

    // Arena wireCrypto strict 48-hex nonce check
    const env = sealArenaWirePayload('tok', 'sec', 'rm1', { hello: 1 });
    const seen = new Set<string>();
    expect(openArenaWirePayload('tok', 'sec', 'rm1', env, seen)).toEqual({ hello: 1 });
    expect(() => openArenaWirePayload('tok', 'sec', 'rm1', { ...env, nonceHex: ` ${env.nonceHex}` }, seen)).toThrow();

    // Quoted Prep command bypass blocked
    const prepRoom = { ...room, phase: 'prep' as const };
    const redPlayer = prepRoom.players.find((p) => p.id === 'rp')!;
    expect(validateArenaIntent({ type: 'terminal_cmd', nodeId: red.id, command: '"nmap" 10.0.10.3' }, redPlayer, prepRoom, [blueA, blueB, red]).allowed).toBe(false);
    expect(validateArenaIntent({ type: 'terminal_cmd', nodeId: red.id, command: '\\curl http://10.0.10.3' }, redPlayer, prepRoom, [blueA, blueB, red]).allowed).toBe(false);
  });

  it('P0-11: Node sandbox blocks RegExp literal & bracket constructor escapes; ExtensionPack validates prefabs; Updater verifies Base64 SHA-512 case-sensitively', async () => {
    // RegExp literal escape attempt: /"/; eval("1+1"); /"/
    expect(validateNodeProgramCode('/"/; eval("1+1"); /"/').ok).toBe(false);
    // Computed bracket constructor escape
    expect(validateNodeProgramCode('const f = ({})["constructor"]["constructor"]("return 1");').ok).toBe(false);
    expect(validateNodeProgramCode('const s = String.fromCharCode(99,111);').ok).toBe(false);

    // under_attack status accepted in topologyValidation
    const preset = createEnterpriseZeroTrustPreset();
    preset.nodes[0]!.status = 'under_attack';
    expect(validateTopologyPayload({ subnets: preset.subnets, nodes: preset.nodes, links: preset.links }).ok).toBe(true);

    // Malicious unvalidated prefab inside ExtensionPack rejected
    const badPack = validateExtensionPack({
      schema: 'netsketch-pack/v1',
      id: 'bad-pack',
      name: 'Bad Pack',
      version: '1.0.0',
      author: 'x',
      description: 'x',
      prefabs: [{ schema: 'netsketch-prefab/v1', id: 'pf1', name: 'Bad', subnets: [], nodes: [{ id: 'n1', type: 'INVALID_TYPE' }], links: [] }],
    });
    expect(badPack.ok).toBe(false);

    // Updater Base64 SHA-512 must reject case-mutated Base64 digest
    const nodeCrypto = req('node:crypto');
    const payload = Buffer.from('netsketch-update-binary');
    const realSha512B64 = nodeCrypto.createHash('sha512').update(payload).digest('base64');
    // Flip case of first ASCII letter in Base64 digest
    const mutatedB64 = realSha512B64.replace(/[A-Za-z]/, (ch: string) =>
      ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()
    );
    expect(mutatedB64).not.toBe(realSha512B64);
    const updater = createEnterpriseUpdater({
      configDir: req('node:os').tmpdir(),
      currentVersion: '1.0.0',
      fetchImpl: async () => ({ ok: true, status: 200, headers: new Headers(), arrayBuffer: async () => payload }),
    });
    await expect(updater.downloadAndVerifyUpdate('https://example.com/app.exe', realSha512B64)).resolves.toBeInstanceOf(Buffer);
    await expect(updater.downloadAndVerifyUpdate('https://example.com/app.exe', mutatedB64)).rejects.toThrow('UPDATE_SHA256_MISMATCH');
  });
});
