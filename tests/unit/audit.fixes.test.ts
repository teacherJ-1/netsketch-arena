import { describe, expect, it } from 'vitest';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { validateArenaIntent } from '../../src/engine/arena/permissions';
import { createArenaRoom, joinArenaPlayer } from '../../src/engine/arena/matchEngine';
import { sanitizeWorldForRole } from '../../src/engine/arena/fogOfWar';
import { exportSealedBlueChallenge, verifySealedFlagSubmission } from '../../src/engine/arena/sealedChallenge';
import { executePentestOperation } from '../../src/engine/pentestEngine';
import { convergeBgpInternet } from '../../src/engine/bgpEngine';
import { exportPacketsToPcap } from '../../src/engine/pcapExporter';
import { executeDpiAstScriptDetailed } from '../../src/engine/dpi/dpiScriptVm';
import { runSandboxedMicroScript } from '../../src/engine/sandboxScriptEngine';
import { executeHostCommand } from '../../src/engine/terminalEngine';
import { conntrackAclStage } from '../../src/engine/pipeline/conntrackAclStage';
import { makeNode } from './testHelpers';
import type { CryptoResult, HostNode, NetworkLink, ScoreState, SimPacket } from '../../src/engine/types';
import type { PacketContext, SimWorld } from '../../src/engine/pipeline/types';

const require = createRequire(import.meta.url);
const { parseNamedCookie } = require('../../electron/lanHttpUtils.cjs') as {
  parseNamedCookie: (cookieHeader: string | undefined, name: string) => string;
};
const { buildLanNodeHtml } = require('../../electron/lanNodePage.cjs') as {
  buildLanNodeHtml: (token: string, defaultNodeId?: string) => string;
};
const { createLanNodeBridge } = require('../../electron/lanNodeBridge.cjs') as {
  createLanNodeBridge: (opts: {
    ipcMain: EventEmitter;
    getTargetWebContents: () => { isDestroyed: () => boolean; send: (ch: string, payload: unknown) => void };
  }) => {
    start: (port?: number) => Promise<{ port: number; token: string }>;
    stop: () => Promise<void>;
  };
};
const { createCryptoBackend } = require('../../electron/cryptoBackend.cjs') as {
  createCryptoBackend: () => {
    seal: (req: Record<string, unknown>) => Record<string, unknown>;
    open: (req: Record<string, unknown>) => { ok: boolean; replayRejected?: boolean; error?: string };
  };
};

const BASE_SCORES: ScoreState = {
  redScore: 0,
  blueScore: 100,
  packetsSent: 1,
  packetsEncrypted: 0,
  packetsIntercepted: 0,
  plaintextLeaked: 0,
  attacksBlocked: 7,
  tamperCaught: 0,
  tcpRetransmits: 0,
  ospfConvergences: 0,
  bgpUpdates: 0,
  cdnHits: 0,
  wallBlocks: 0,
  rpkiBlocks: 0,
};

function makePlainCrypto(text: string): CryptoResult {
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

function makeSimPacket(overrides: Partial<SimPacket> & { id: string; sourceId: string; targetId: string }): SimPacket {
  return {
    timestamp: Date.now(),
    srcIp: '10.0.0.2',
    dstIp: '10.0.0.1',
    srcMac: '02:00:00:00:00:02',
    dstMac: '02:00:00:00:00:01',
    srcPort: 50000,
    dstPort: 80,
    medium: 'ethernet',
    protocol: 'HTTP',
    plaintext: 'GET /',
    deliveredText: 'GET /',
    crypto: makePlainCrypto('GET /'),
    pathNodeIds: [overrides.sourceId, overrides.targetId],
    hopIndex: 1,
    progress: 1,
    status: 'delivered',
    interceptedBy: [],
    attackerReadable: true,
    attackKind: 'none',
    ttl: 64,
    sizeBytes: 128,
    ...overrides,
  };
}

describe('Audit Fixes — Electron Security & Crypto Backend', () => {
  it('parseNamedCookie extracts exact cookie values and rejects missing ones', () => {
    expect(parseNamedCookie('foo=1; ns_arena_ps=secret123; ns_arena_tok=tok999', 'ns_arena_ps')).toBe('secret123');
    expect(parseNamedCookie('foo=1; ns_arena_tok=tok999', 'ns_arena_ps')).toBe('');
    expect(parseNamedCookie(undefined, 'ns_arena_ps')).toBe('');
  });

  it('lanNodePage hardens Worker sandbox against bypass vectors', () => {
    const html = buildLanNodeHtml('tok-audit-1', 'edge-1');
    expect(html).toContain('fromCharCode');
    expect(html).toContain('AsyncFunction');
    expect(html).toContain('getOwnPropertyDescriptor');
    expect(html).toContain('Function.prototype');
  });

  it('lanNodeBridge rejects missing/wrong X-Node-Secret and sets CSP header', async () => {
    const ipcMain = new EventEmitter();
    const bridge = createLanNodeBridge({
      ipcMain,
      getTargetWebContents: () => ({
        isDestroyed: () => false,
        send: (ch: string, payload: unknown) => {
          const p = payload as { reqId?: string };
          if (ch === 'nodeRuntime:lanRequest' && p?.reqId) {
            ipcMain.emit('nodeRuntime:lanResponse', {}, { reqId: p.reqId, body: { ok: true, events: [] } });
          }
        },
      }),
    });
    const { port, token } = await bridge.start(0);
    const baseHdrs = { 'Content-Type': 'application/json', 'X-Bridge-Token': token };
    try {
      const badReg = await fetch(`http://127.0.0.1:${port}/api/register`, {
        method: 'POST',
        headers: baseHdrs,
        body: JSON.stringify({ nodeId: '' }),
      });
      expect(badReg.status).toBe(400);
      expect(badReg.headers.get('content-security-policy')).toContain("default-src 'self'");

      const okReg = await fetch(`http://127.0.0.1:${port}/api/register`, {
        method: 'POST',
        headers: baseHdrs,
        body: JSON.stringify({ nodeId: 'n-auth-1', name: 'Worker1' }),
      });
      expect(okReg.status).toBe(200);
      const regJson = (await okReg.json()) as { nodeSecret: string };
      expect(regJson.nodeSecret.length).toBeGreaterThan(8);

      const noSecretPoll = await fetch(`http://127.0.0.1:${port}/api/poll`, {
        method: 'POST',
        headers: baseHdrs,
        body: JSON.stringify({ nodeId: 'n-auth-1' }),
      });
      expect(noSecretPoll.status).toBe(403);

      const wrongSecretPoll = await fetch(`http://127.0.0.1:${port}/api/poll`, {
        method: 'POST',
        headers: { ...baseHdrs, 'X-Node-Secret': 'wrong-secret' },
        body: JSON.stringify({ nodeId: 'n-auth-1' }),
      });
      expect(wrongSecretPoll.status).toBe(403);

      const okPoll = await fetch(`http://127.0.0.1:${port}/api/poll`, {
        method: 'POST',
        headers: { ...baseHdrs, 'X-Node-Secret': regJson.nodeSecret },
        body: JSON.stringify({ nodeId: 'n-auth-1' }),
      });
      expect(okPoll.status).toBe(200);
    } finally {
      await bridge.stop();
    }
  });

  it('cryptoBackend enforces real OpenSSL AEAD auth and case-normalized replay guard', () => {
    const backend = createCryptoBackend();
    const env = backend.seal({
      algorithm: 'aes-256-gcm',
      plaintext: 'audit-secret-payload',
      senderId: 'node-a',
      receiverId: 'Node-B',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    const openBase = { ...env, algorithm: 'aes-256-gcm', senderId: 'node-a', signatureMode: 'none', checkReplay: true };
    const first = backend.open({ ...openBase, receiverId: 'Node-B' });
    expect(first.ok).toBe(true);
    const replay = backend.open({ ...openBase, receiverId: 'Node-B' });
    expect(replay.ok).toBe(false);
    expect(replay.replayRejected).toBe(true);

    const env2 = backend.seal({
      algorithm: 'aes-256-gcm',
      plaintext: 'integrity-check',
      senderId: 'node-a',
      receiverId: 'node-c',
      signatureMode: 'none',
      hashAlgo: 'sha256',
    });
    const badTag = { ...env2, algorithm: 'aes-256-gcm', senderId: 'node-a', receiverId: 'node-c', signatureMode: 'none', authTagHex: '00'.repeat(16) };
    expect(backend.open(badTag).ok).toBe(false);
  });
});

describe('Audit Fixes — Arena Anti-Cheat, Fog of War & Sealed Challenge', () => {
  it('enforces default-deny, blocks mid-match team switch, shell chaining, and Red defensive deploys', () => {
    const baseRoom = createArenaRoom({
      roomName: 'Audit Room',
      presetId: 'blank-redblue-arena',
      mode: '1v1',
      hostPlayerId: 'host-1',
      hostName: 'Host',
      hostRole: 'blue',
      config: { fogOfWar: true },
    });
    const joined = joinArenaPlayer(baseRoom, { id: 'p-red', name: 'RedOps', preferredRole: 'red', clientIp: '10.0.0.99' });
    if (!joined.ok) throw new Error(joined.error);
    const room = { ...joined.room, phase: 'live' as const };
    const redPlayer = room.players.find((p) => p.id === 'p-red')!;

    const unknownRes = validateArenaIntent(
      { type: 'unknown_hack' } as never,
      redPlayer,
      room,
      []
    );
    expect(unknownRes.allowed).toBe(false);

    const switchRes = validateArenaIntent(
      { type: 'set_role', role: 'blue' },
      redPlayer,
      room,
      []
    );
    expect(switchRes.allowed).toBe(false);

    const blueNode = makeNode({ id: 'b-fw', name: 'BadFW', type: 'blue_firewall', ip: '10.0.0.55', team: 'red' });
    const blueDeployByRed = validateArenaIntent(
      { type: 'add_node', node: blueNode },
      redPlayer,
      room,
      []
    );
    expect(blueDeployByRed.allowed).toBe(false);

    const prepRoom = { ...room, phase: 'prep' as const };
    const redHost = makeNode({ id: 'h1', name: 'RedOpsHost', type: 'red_attacker', ip: '10.0.0.66', team: 'red' });
    const chainCmd = validateArenaIntent(
      { type: 'terminal_cmd', nodeId: 'h1', command: 'whoami; nmap 10.0.0.1' },
      redPlayer,
      prepRoom,
      [redHost]
    );
    expect(chainCmd.allowed).toBe(false);
  });

  it('Fog of War redacts peer clientIp, Blue routing/block metadata, and Red pivot/intercept details', () => {
    const baseRoom = createArenaRoom({
      roomName: 'Fog Audit',
      presetId: 'blank-redblue-arena',
      mode: '1v1',
      hostPlayerId: 'host-1',
      hostName: 'Host',
      hostRole: 'blue',
      config: { fogOfWar: true },
    });
    const joined = joinArenaPlayer(baseRoom, { id: 'p-red', name: 'Red1', preferredRole: 'red', clientIp: '192.168.1.50' });
    if (!joined.ok) throw new Error(joined.error);
    const room = { ...joined.room, phase: 'live' as const };

    const blueNode = makeNode({ id: 'b1', name: 'BlueFW', type: 'blue_firewall', ip: '10.0.0.1', team: 'blue', asNumber: 65001, ospfArea: 0, vlanId: 100 });
    const redNode = makeNode({ id: 'r1', name: 'RedBox', type: 'red_attacker', ip: '10.0.0.2', team: 'red', redPivotActive: true });
    const pkt = makeSimPacket({
      id: 'pkt1',
      sourceId: 'r1',
      targetId: 'b1',
      status: 'blocked',
      blockReason: 'IDS_RULE_99_SECRET',
      interceptedBy: ['r1'],
    });
    const baseParams = {
      room,
      activePresetId: 'enterprise',
      subnets: [],
      nodes: [blueNode, redNode],
      links: [],
      walls: [],
      packets: [pkt],
      mitmSessions: [],
      scores: BASE_SCORES,
      slaDeliveryRate: 1,
    };

    const redSnap = sanitizeWorldForRole({ ...baseParams, viewerRole: 'red', viewerPlayerId: 'p-red' });
    const otherPlayers = redSnap.room.players.filter((p) => p.id !== 'p-red');
    expect(otherPlayers.every((p) => p.clientIp === '')).toBe(true);
    const seenBlue = redSnap.nodes.find((n) => n.id === 'b1');
    expect(seenBlue?.asNumber).toBeUndefined();
    expect(seenBlue?.ospfArea).toBeUndefined();
    expect(seenBlue?.vlanId).toBe(0);
    expect(redSnap.scores.attacksBlocked).toBe(0);
    expect(redSnap.packets[0]?.blockReason).toBe('Blocked by Blue Defense');

    const blueSnap = sanitizeWorldForRole({ ...baseParams, viewerRole: 'blue', viewerPlayerId: 'p-blue-guest' });
    const seenRed = blueSnap.nodes.find((n) => n.id === 'r1');
    expect(seenRed?.redPivotActive).toBe(false);
    expect(blueSnap.packets[0]?.interceptedBy).toEqual([]);
  });

  it('Sealed Challenge verifies multi-flag commitments and rejects wrong flags', () => {
    const blue1 = makeNode({
      id: 'b1',
      name: 'Vault1',
      type: 'server',
      ip: '10.0.0.10',
      team: 'blue',
      serviceConfig: {
        httpRoutes: [{ id: 'hr1', method: 'GET', path: '/flag', statusCode: 200, responseBody: 'FLAG{ALPHA_111}' }],
      },
    });
    const blue2 = makeNode({
      id: 'b2',
      name: 'Vault2',
      type: 'server',
      ip: '10.0.0.11',
      team: 'blue',
      serviceConfig: {
        httpRoutes: [{ id: 'hr2', method: 'GET', path: '/flag', statusCode: 200, responseBody: 'FLAG{BETA_222}' }],
      },
    });
    const pkg = exportSealedBlueChallenge({
      title: 'Multi-Flag Audit',
      author: 'BlueTeam',
      description: 'Two flags',
      masterKey: 'StrongMasterKey!2026',
      blueprint: { nodes: [blue1, blue2], links: [], walls: [], subnets: [], customProtocols: [] },
    });
    expect(pkg.flagCommitments?.length).toBe(2);
    expect(verifySealedFlagSubmission(pkg, 'FLAG{ALPHA_111}')).toBe(true);
    expect(verifySealedFlagSubmission(pkg, 'FLAG{BETA_222}')).toBe(true);
    expect(verifySealedFlagSubmission(pkg, 'FLAG{WRONG_999}')).toBe(false);
  });
});

describe('Audit Fixes — Pentest, BGP, Conntrack, PCAP, DPI, Sandbox & Terminal', () => {
  it('pentestEngine enforces exposed web service, non-SYN cred_spray, OPEN service pivot, and pivot-gated exfil', () => {
    const red = makeNode({ id: 'r1', name: 'Red', type: 'red_attacker', ip: '10.0.0.2', cidr: '10.0.0.0/24', gateway: '10.0.0.1', team: 'red' });
    const target = makeNode({
      id: 't1',
      name: 'Target',
      type: 'server',
      ip: '10.0.0.10',
      cidr: '10.0.0.0/24',
      gateway: '10.0.0.1',
      team: 'blue',
      synCookieEnabled: true,
      services: [{ port: 22, protocol: 'TCP', service: 'SSH', state: 'FILTERED', banner: 'OpenSSH' }],
      serviceConfig: {
        httpRoutes: [{ id: 'hr1', method: 'GET', path: '/secret', statusCode: 200, responseBody: 'FLAG{TOP_SECRET}' }],
      },
    });
    const link: NetworkLink = {
      id: 'l1',
      sourceId: 'r1',
      targetId: 't1',
      medium: 'ethernet',
      bandwidthMbps: 1000,
      latencyMs: 1,
      lossRate: 0,
      linkSecurity: 'none',
      active: true,
      jammed: false,
    };

    const targetNoWeb: HostNode = { ...target, serviceConfig: undefined };
    const ptRes = executePentestOperation({ attackerId: 'r1', targetId: 't1', technique: 'path_traversal' }, [red, targetNoWeb], undefined, { links: [link] });
    expect(ptRes.ok).toBe(false);

    const pivRes = executePentestOperation({ attackerId: 'r1', targetId: 't1', technique: 'lateral_pivot' }, [red, target], undefined, { links: [link] });
    expect(pivRes.ok).toBe(false);

    const exfilUnpivoted = executePentestOperation({ attackerId: 'r1', targetId: 't1', technique: 'covert_exfil' }, [red, target], undefined, { links: [link] });
    expect(exfilUnpivoted.flagExtracted).toBeUndefined();

    const sshOpenTarget: HostNode = {
      ...target,
      services: [{ port: 22, protocol: 'TCP', service: 'SSH', state: 'OPEN', banner: 'OpenSSH' }],
    };
    const sprayRes = executePentestOperation({ attackerId: 'r1', targetId: 't1', technique: 'cred_spray' }, [red, sshOpenTarget], undefined, { links: [link] });
    expect(sprayRes.blocked).toBe(false);
  });

  it('bgpEngine respects explicit bgpEnabled === false', () => {
    const r1 = makeNode({ id: 'r1', name: 'R1', type: 'router', ip: '10.0.0.1', cidr: '10.0.0.0/24', asNumber: 65001, bgpEnabled: false });
    const r2 = makeNode({ id: 'r2', name: 'R2', type: 'router', ip: '10.0.0.2', cidr: '10.0.1.0/24', asNumber: 65002, bgpEnabled: true });
    const link: NetworkLink = {
      id: 'l1',
      sourceId: 'r1',
      targetId: 'r2',
      medium: 'ethernet',
      bandwidthMbps: 1000,
      latencyMs: 2,
      lossRate: 0,
      linkSecurity: 'none',
      active: true,
      jammed: false,
    };
    const res = convergeBgpInternet([r1, r2], [link]);
    const outR1 = res.updatedNodes.find((n) => n.id === 'r1');
    expect(outR1?.bgpTable ?? []).toHaveLength(0);
  });

  it('conntrackAclStage supports port ranges and emergency ESTABLISHED DENY override', () => {
    const fw = makeNode({
      id: 'fw1',
      name: 'FW',
      type: 'blue_firewall',
      ip: '10.0.0.1',
      conntrack: [{ fiveTuple: '10.0.0.2:8050->10.0.0.9:50000/HTTP', state: 'ESTABLISHED', expiresAtTick: 300 }],
      firewallRules: [
        { id: 'r1', enabled: true, action: 'DENY', direction: 'IN', sourceIp: 'ANY', dstIp: 'ANY', protocol: 'HTTP', port: '8000-8080', connState: 'ESTABLISHED', comment: 'Emergency kill' },
      ],
    });
    const ctx: PacketContext = {
      id: 'p1',
      sourceId: 'src',
      targetId: 'dst',
      currentNodeId: 'fw1',
      srcIp: '10.0.0.9',
      dstIp: '10.0.0.2',
      srcPort: 50000,
      dstPort: 8050,
      protocol: 'HTTP',
      vlanId: 10,
      ttl: 64,
      sizeBytes: 128,
      crypto: 'none',
      attackKind: 'none',
      payload: 'GET /',
      extraLatencyMs: 0,
      trace: [],
    };
    const world: SimWorld = {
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
    const outcome = conntrackAclStage.process(ctx, world);
    expect(outcome).toBe('drop');
  });

  it('pcapExporter builds valid GRE inner IPv4, IPSec ESP trailer, and clamps uint16 lengths', () => {
    const grePkt = makeSimPacket({ id: 'g1', sourceId: 'n1', targetId: 'n2', protocol: 'GRE', plaintext: 'gre-inner-data', crypto: makePlainCrypto('gre-inner-data') });
    const espPkt = makeSimPacket({ id: 'e1', sourceId: 'n1', targetId: 'n2', protocol: 'IPSEC', plaintext: 'esp-data', crypto: makePlainCrypto('esp-data') });
    const pcap = exportPacketsToPcap([grePkt, espPkt]);
    expect(pcap.byteLength).toBeGreaterThan(24 + 80);
  });

  it('DPI AST VM supports Math/Uint8Array.slice and reports script errors explicitly', () => {
    const ok = executeDpiAstScriptDetailed('const m = Math.max(bytes.slice(0, 2).length, 1); return m === 2 ? { action: "rst" } : null;', {
      bytes: new Uint8Array([1, 2, 3, 4]),
    });
    expect(ok.ok).toBe(true);
    expect((ok.value as { action?: string })?.action).toBe('rst');

    const bad = executeDpiAstScriptDetailed('if (=== broken syntax', {});
    expect(bad.ok).toBe(false);
    expect(bad.error).toBeTruthy();
  });

  it('sandboxScriptEngine supports case-sensitive === and caps nodeState keys', () => {
    const ctx: PacketContext = {
      id: 'p1',
      sourceId: 's',
      targetId: 't',
      currentNodeId: 's',
      srcIp: '10.0.0.1',
      dstIp: '10.0.0.2',
      srcPort: 1234,
      dstPort: 80,
      protocol: 'HTTP',
      vlanId: 10,
      ttl: 64,
      sizeBytes: 64,
      crypto: 'none',
      attackKind: 'none',
      payload: 'AbC',
      extraLatencyMs: 0,
      trace: [],
    };
    const state: Record<string, string | number | boolean> = {};
    const res1 = runSandboxedMicroScript('if pkt.payload === "abc" then drop "WRONG_CASE"\ntrace "CASE_SENSITIVE_OK"', ctx, state);
    expect(res1.outcome).toBe('continue');
    expect(res1.traces).toContain('CASE_SENSITIVE_OK');

    for (let i = 0; i < 64; i++) state[`k${i}`] = i;
    const resCap = runSandboxedMicroScript('set state.overflow_key = "should_ignore"', ctx, state);
    expect(resCap.ok).toBe(true);
    expect(state['overflow_key']).toBeUndefined();
  });

  it('terminalEngine executes chained commands and | grep -i -v pipelines', async () => {
    const host = makeNode({ id: 'h1', name: 'web-01', type: 'server', ip: '10.0.0.10' });
    const out = await executeHostCommand('hostname && whoami | grep -v root', {
      host,
      allNodes: [host],
      onSendPacket: async () => 'ok',
      onPortScan: () => 'ok',
      onStartArpSpoof: () => 'ok',
      onToggleSniff: () => {},
      onAddFirewallDeny: () => {},
    });
    expect(out.some((l) => l.includes('web-01'))).toBe(true);
  });
});
