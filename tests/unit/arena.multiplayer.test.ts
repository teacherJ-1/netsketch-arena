import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import {
  appendChatMessage,
  createArenaRoom,
  forceEndMatch,
  forceStartMatch,
  joinArenaPlayer,
  resetForRematch,
  sanitizeWorldForRole,
  setPlayerReadyState,
  surrenderMatch,
  tickArenaOneSecond,
  updatePlayerRole,
  validateArenaIntent,
} from '../../src/engine/arena';
import { createBlankRedBlueArenaPreset } from '../../src/engine/presets/blankRedBlueArena';
import { executeHostCommand } from '../../src/engine/terminalEngine';
import { HostNode, ScoreState } from '../../src/engine/types';

const require = createRequire(import.meta.url);
const { createLanArenaServer } = require('../../electron/lanArenaServer.cjs') as {
  createLanArenaServer: (opts: {
    ipcMain: EventEmitter;
    getTargetWebContents: () => { isDestroyed: () => boolean; send: (ch: string, payload: unknown) => void };
    distDir: string;
    logger?: { info: (m: string, d?: unknown) => void; warn: (m: string, d?: unknown) => void };
  }) => {
    start: (port?: number) => Promise<{ running: boolean; port: number; token: string; joinUrl: string }>;
    stop: () => Promise<{ running: boolean }>;
    pushSnapshot: (playerId: string, snapshot: unknown) => void;
    kickPlayer: (playerId: string, reason: string) => void;
  };
};

const ZERO_SCORES: ScoreState = {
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
};

function httpReq(
  port: number,
  reqPath: string,
  method = 'GET',
  headers: Record<string, string> = {},
  body?: unknown
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : undefined;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(payload)) } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe('LAN Multiplayer Red vs Blue Arena Engine', () => {
  it('enforces 1v1 slot caps while allowing unlimited spectators and team mode scaling', () => {
    const duel = createArenaRoom({
      roomName: '1v1 Championship',
      presetId: 'blank-redblue-arena',
      mode: '1v1',
      hostPlayerId: 'host-1',
      hostName: 'BlueCaptain',
      hostRole: 'blue',
    });

    const jRed = joinArenaPlayer(duel, { id: 'p-red', name: 'RedFox', preferredRole: 'red', clientIp: '192.168.1.20' });
    expect(jRed.ok).toBe(true);
    if (!jRed.ok) throw new Error(jRed.error);
    expect(jRed.assignedRole).toBe('red');

    // Second Red player in 1v1 auto-assigns to Spectator since Red & Blue are full
    const jExtra = joinArenaPlayer(jRed.room, { id: 'p-spec', name: 'Observer', preferredRole: 'red', clientIp: '192.168.1.21' });
    expect(jExtra.ok).toBe(true);
    if (!jExtra.ok) throw new Error(jExtra.error);
    expect(jExtra.assignedRole).toBe('spectator');

    // Moving spectator into Red in 1v1 fails while Red slot is taken
    const illegalMove = updatePlayerRole(jExtra.room, 'p-spec', 'red', false);
    expect(illegalMove.ok).toBe(false);

    // Team mode supports multiple Red and Blue players simultaneously
    const team = createArenaRoom({
      roomName: 'Enterprise SOC Drill',
      presetId: 'blank-redblue-arena',
      mode: 'team',
      hostPlayerId: 'host-t',
      hostName: 'SOC-Lead',
      hostRole: 'blue',
    });
    const r1 = joinArenaPlayer(team, { id: 'r1', name: 'Red-1', preferredRole: 'red', clientIp: '10.0.0.2' });
    if (!r1.ok) throw new Error(r1.error);
    const r2 = joinArenaPlayer(r1.room, { id: 'r2', name: 'Red-2', preferredRole: 'red', clientIp: '10.0.0.3' });
    if (!r2.ok) throw new Error(r2.error);
    const b2 = joinArenaPlayer(r2.room, { id: 'b2', name: 'Blue-2', preferredRole: 'blue', clientIp: '10.0.0.4' });
    if (!b2.ok) throw new Error(b2.error);
    expect(r2.assignedRole).toBe('red');
    expect(b2.assignedRole).toBe('blue');
    expect(b2.room.players.filter((p) => p.role === 'red')).toHaveLength(2);
    expect(b2.room.players.filter((p) => p.role === 'blue')).toHaveLength(2);
  });

  it('transitions prep -> 3-2-1 countdown -> live -> ended across Flag Breach, Plaintext Breach, SLA Collapse, Timeout, Surrender & Rematch', () => {
    let room = createArenaRoom({
      roomName: 'Lifecycle Test',
      presetId: 'blank-redblue-arena',
      mode: '1v1',
      hostPlayerId: 'h1',
      hostName: 'BlueHost',
      hostRole: 'blue',
      config: { durationSec: 120, prepDurationSec: 0, slaCollapseSec: 3, plaintextLeakLimit: 2 },
    });
    const joined = joinArenaPlayer(room, { id: 'r1', name: 'RedClient', preferredRole: 'red', clientIp: '192.168.1.9' });
    if (!joined.ok) throw new Error(joined.error);
    room = joined.room;

    // Ready both sides -> enters 3-second countdown automatically
    room = setPlayerReadyState(room, 'h1', true);
    expect(room.phase).toBe('prep');
    room = setPlayerReadyState(room, 'r1', true);
    expect(room.phase).toBe('countdown');
    expect(room.countdownSec).toBe(3);

    // Tick 3 seconds -> LIVE
    for (let i = 0; i < 3; i += 1) {
      room = tickArenaOneSecond(room, { scores: ZERO_SCORES, slaDeliveryRate: 1 });
    }
    expect(room.phase).toBe('live');

    // Victory Case 1: Crown Jewel Flag Breach
    const flagEnded = tickArenaOneSecond(
      { ...room, flagCaptured: true, flagCapturedBy: 'RedClient' },
      { scores: ZERO_SCORES, slaDeliveryRate: 1 }
    );
    expect(flagEnded.phase).toBe('ended');
    expect(flagEnded.victory?.winner).toBe('red');
    expect(flagEnded.victory?.reason).toBe('red_breach_flag');

    // Victory Case 2: Plaintext Leak Breach
    const leakEnded = tickArenaOneSecond(room, {
      scores: { ...ZERO_SCORES, plaintextLeaked: 2 },
      slaDeliveryRate: 1,
    });
    expect(leakEnded.phase).toBe('ended');
    expect(leakEnded.victory?.winner).toBe('red');
    expect(leakEnded.victory?.reason).toBe('red_breach_plaintext');

    // Victory Case 3: Sustained SLA Collapse (<60% for 3 consecutive ticks with live traffic)
    let slaRoom = room;
    for (let i = 0; i < 3; i += 1) {
      slaRoom = tickArenaOneSecond(slaRoom, {
        scores: { ...ZERO_SCORES, packetsSent: 10 },
        slaDeliveryRate: 0.4,
      });
    }
    expect(slaRoom.phase).toBe('ended');
    expect(slaRoom.victory?.winner).toBe('red');
    expect(slaRoom.victory?.reason).toBe('red_breach_sla');

    // Victory Case 4: Timer Expired -> Blue Hold Victory
    const timerEnded = tickArenaOneSecond({ ...room, remainingSec: 1 }, { scores: ZERO_SCORES, slaDeliveryRate: 1 });
    expect(timerEnded.phase).toBe('ended');
    expect(timerEnded.victory?.winner).toBe('blue');
    expect(timerEnded.victory?.reason).toBe('blue_timeout_hold');

    // Victory Case 5: Surrender & Rematch reset
    const surrendered = surrenderMatch(room, 'red');
    expect(surrendered.phase).toBe('ended');
    expect(surrendered.victory?.winner).toBe('blue');
    expect(surrendered.victory?.reason).toBe('red_surrender');

    const rematch = resetForRematch(surrendered);
    expect(rematch.phase).toBe('prep');
    expect(rematch.victory).toBeNull();
    expect(rematch.flagCaptured).toBe(false);
    expect(rematch.players.every((p) => !p.ready)).toBe(true);

    // Host force start & force end
    const forced = forceStartMatch(rematch);
    expect(forced.phase).toBe('countdown');
    const endedByRef = forceEndMatch(room, { ...ZERO_SCORES, blueScore: 90, redScore: 40 });
    expect(endedByRef.phase).toBe('ended');
    expect(endedByRef.victory?.winner).toBe('blue');
  });

  it('enforces strict anti-cheat permissions per role and match phase', () => {
    const preset = createBlankRedBlueArenaPreset();
    let room = createArenaRoom({
      roomName: 'AntiCheat Room',
      presetId: preset.id,
      mode: 'team',
      hostPlayerId: 'host-blue',
      hostName: 'BlueLead',
      hostRole: 'blue',
    });
    const j1 = joinArenaPlayer(room, { id: 'p-red', name: 'RedOps', preferredRole: 'red', clientIp: '192.168.1.30' });
    if (!j1.ok) throw new Error(j1.error);
    const j2 = joinArenaPlayer(j1.room, { id: 'p-spec', name: 'Ref', preferredRole: 'spectator', clientIp: '192.168.1.31' });
    if (!j2.ok) throw new Error(j2.error);
    room = j2.room;

    const bluePlayer = room.players.find((p) => p.id === 'host-blue')!;
    const redPlayer = room.players.find((p) => p.id === 'p-red')!;
    const specPlayer = room.players.find((p) => p.id === 'p-spec')!;

    // During PREP: Red cannot launch active attacks, and cannot edit/delete Blue firewall
    expect(validateArenaIntent({ type: 'port_scan', attackerId: 'red-ops-rig', targetId: 'blue-vault-flag' }, redPlayer, room, preset.nodes).allowed).toBe(false);
    expect(validateArenaIntent({ type: 'delete_node', nodeId: 'blue-edge-gw' }, redPlayer, room, preset.nodes).allowed).toBe(false);
    expect(validateArenaIntent({ type: 'update_node', nodeId: 'blue-edge-gw', patch: { firewallRules: [] } }, redPlayer, room, preset.nodes).allowed).toBe(false);
    expect(validateArenaIntent({ type: 'blue_harden_all' }, redPlayer, room, preset.nodes).allowed).toBe(false);

    // During PREP: Blue CAN edit Blue firewall and add walls, CANNOT delete Red Kali or launch attacks
    expect(validateArenaIntent({ type: 'update_node', nodeId: 'blue-edge-gw', patch: { idsEnabled: true } }, bluePlayer, room, preset.nodes).allowed).toBe(true);
    expect(validateArenaIntent({ type: 'delete_node', nodeId: 'red-ops-rig' }, bluePlayer, room, preset.nodes).allowed).toBe(false);
    expect(validateArenaIntent({ type: 'syn_flood', attackerId: 'red-ops-rig', targetId: 'blue-vault-flag' }, bluePlayer, room, preset.nodes).allowed).toBe(false);

    // Non-host cannot invoke Host Privileges
    expect(validateArenaIntent({ type: 'host_kick', targetPlayerId: 'host-blue' }, redPlayer, room, preset.nodes).allowed).toBe(false);
    expect(validateArenaIntent({ type: 'host_force_start' }, redPlayer, room, preset.nodes).allowed).toBe(false);

    // Spectator is strictly read-only except chat
    expect(validateArenaIntent({ type: 'blue_harden_all' }, specPlayer, room, preset.nodes).allowed).toBe(false);
    expect(validateArenaIntent({ type: 'chat', text: 'GL HF', scope: 'all' }, specPlayer, room, preset.nodes).allowed).toBe(true);

    // During LIVE: Red CAN scan/attack from Red node, still CANNOT edit Blue firewall
    const liveRoom = { ...room, phase: 'live' as const };
    expect(validateArenaIntent({ type: 'port_scan', attackerId: 'red-ops-rig', targetId: 'blue-vault-flag' }, redPlayer, liveRoom, preset.nodes).allowed).toBe(true);
    expect(validateArenaIntent({ type: 'blue_enable_rpki' }, redPlayer, liveRoom, preset.nodes).allowed).toBe(false);
  });

  it('applies authoritative Fog of War before snapshot broadcast and lifts completely when match ends', () => {
    const preset = createBlankRedBlueArenaPreset();
    const nodes: HostNode[] = preset.nodes.map((n) =>
      n.id === 'blue-edge-gw'
        ? {
            ...n,
            honeypot: true,
            daiEnabled: true,
            rpkiEnabled: true,
            customIdsRules: [
              { id: 'waf-1', name: 'Block SQLi', matchPhase: 'payload', pattern: 'UNION SELECT', action: 'drop', enabled: true },
            ],
            firewallRules: [
              { id: 'acl-1', action: 'DENY', protocol: 'ANY', sourceIp: '198.51.100.1', port: 'ANY', enabled: true, comment: 'Secret Block' },
            ],
          }
        : n.id === 'red-ops-rig'
          ? { ...n, sniffing: true, logs: ['[RED-SECRET] Preparing exploit payload'] }
          : n
    );

    let room = createArenaRoom({
      roomName: 'Fog Test',
      presetId: preset.id,
      mode: 'team',
      hostPlayerId: 'h-b',
      hostName: 'Blue',
      hostRole: 'blue',
      config: { fogOfWar: true },
    });
    const jRed = joinArenaPlayer(room, { id: 'p-r', name: 'Red', preferredRole: 'red', clientIp: '192.168.1.40' });
    if (!jRed.ok) throw new Error(jRed.error);
    room = jRed.room;
    room = appendChatMessage(room, { senderId: 'h-b', senderName: 'Blue', role: 'blue', text: 'Enable WAF on vault!', scope: 'team' });
    room = appendChatMessage(room, { senderId: 'p-r', senderName: 'Red', role: 'red', text: 'Targeting /admin now', scope: 'team' });

    const mitm = [{ id: 'm1', attackerId: 'red-ops-rig', victimId: 'blue-edge-gw', targetId: 'blue-vault-flag', active: true, tamperEnabled: true, tamperText: 'PWN' }];
    const baseInput = {
      activePresetId: preset.id,
      subnets: preset.subnets,
      nodes,
      links: preset.links,
      walls: [{ id: 'w1', name: 'Steel Shield', material: 'metal_shield' as const, x1: 300, y1: 100, x2: 300, y2: 400, attenuationDb: 28 }],
      packets: [],
      mitmSessions: mitm,
      scores: ZERO_SCORES,
      slaDeliveryRate: 1,
    };

    // Red view during LIVE: Blue ACL/WAF/honeypot/DAI/RPKI/walls hidden; Blue team chat hidden
    const liveRoom = { ...room, phase: 'live' as const };
    const redSnap = sanitizeWorldForRole({ ...baseInput, room: liveRoom, viewerRole: 'red', viewerPlayerId: 'p-r' });
    expect(redSnap.fogActive).toBe(true);
    const blueFwForRed = redSnap.nodes.find((n) => n.id === 'blue-edge-gw')!;
    const blueVaultForRed = redSnap.nodes.find((n) => n.id === 'blue-vault-flag')!;
    expect(blueFwForRed.firewallRules).toHaveLength(0);
    expect(blueFwForRed.customIdsRules ?? []).toHaveLength(0);
    expect(blueFwForRed.honeypot).toBe(false);
    expect(blueFwForRed.daiEnabled).toBe(false);
    expect(blueFwForRed.rpkiEnabled).toBe(false);
    // Crown Jewel Flag response bodies must NOT leak in Red's Fog-of-War snapshot
    expect(JSON.stringify(blueVaultForRed)).not.toContain('FLAG{NETSKETCH_CROWN_JEWEL_BREACHED}');
    expect(redSnap.walls).toHaveLength(0);
    expect(redSnap.room.chat.some((c) => c.text.includes('Enable WAF'))).toBe(false);
    expect(redSnap.room.chat.some((c) => c.text.includes('Targeting /admin'))).toBe(true);

    // Blue view during LIVE: Red sniffing/logs/unexposed MITM hidden; Red team chat hidden
    const blueSnap = sanitizeWorldForRole({ ...baseInput, room: liveRoom, viewerRole: 'blue', viewerPlayerId: 'h-b' });
    const redKaliForBlue = blueSnap.nodes.find((n) => n.id === 'red-ops-rig')!;
    expect(redKaliForBlue.sniffing).toBe(false);
    expect(blueSnap.mitmSessions).toHaveLength(0);
    expect(blueSnap.walls).toHaveLength(1);
    expect(blueSnap.room.chat.some((c) => c.text.includes('Targeting /admin'))).toBe(false);

    // Spectator God View sees everything
    const specSnap = sanitizeWorldForRole({ ...baseInput, room: liveRoom, viewerRole: 'spectator', viewerPlayerId: 'spec-1' });
    expect(specSnap.fogActive).toBe(false);
    expect(specSnap.nodes.find((n) => n.id === 'blue-edge-gw')!.firewallRules).toHaveLength(1);
    expect(specSnap.mitmSessions).toHaveLength(1);
    expect(specSnap.room.chat).toHaveLength(2);

    // Ended match lifts Fog for Red ONLY after Blue explicitly enables disclosure
    const endedRoom = { ...liveRoom, phase: 'ended' as const, disclosure: { bluePublic: true, redPublic: true } };
    const revealForRed = sanitizeWorldForRole({ ...baseInput, room: endedRoom, viewerRole: 'red', viewerPlayerId: 'p-r' });
    expect(revealForRed.fogActive).toBe(false);
    expect(revealForRed.nodes.find((n) => n.id === 'blue-edge-gw')!.honeypot).toBe(true);
    expect(revealForRed.nodes.find((n) => n.id === 'blue-edge-gw')!.customIdsRules).toHaveLength(1);
    expect(JSON.stringify(revealForRed.nodes.find((n) => n.id === 'blue-vault-flag'))).toContain('FLAG{NETSKETCH_CROWN_JEWEL_BREACHED}');
    expect(revealForRed.walls).toHaveLength(1);
  });

  it('executes real-computer Linux/NetOps CLI commands faithfully in HostTerminal engine', async () => {
    const preset = createBlankRedBlueArenaPreset();
    let vault = preset.nodes.find((n) => n.id === 'blue-vault-flag')!;
    const kali = preset.nodes.find((n) => n.id === 'red-ops-rig')!;
    const sentPayloads: string[] = [];

    const makeCtx = (host: HostNode) => ({
      host,
      allNodes: preset.nodes.map((n) => (n.id === vault.id ? vault : n)),
      allLinks: preset.links,
      recentPackets: [],
      onSendPacket: async (o: { payload: string }) => {
        sentPayloads.push(o.payload);
        return '200 OK · Delivered';
      },
      onPortScan: async () => '22/tcp open, 443/tcp open',
      onStartArpSpoof: () => 'MITM started',
      onToggleSniff: () => {},
      onAddFirewallDeny: (_id: string, ip: string) => {
        vault = {
          ...vault,
          firewallRules: [
            ...vault.firewallRules,
            { id: 'r-cli', action: 'DENY', protocol: 'ANY', sourceIp: ip, port: 'ANY', enabled: true, comment: 'iptables CLI' },
          ],
        };
      },
      onUpdateHost: (_id: string, patch: Partial<HostNode>) => {
        vault = { ...vault, ...patch };
      },
      onDnsLookup: async (_cid: string, dom: string) => `${dom}. 60 IN A 10.10.0.50`,
    });

    const ipAddr = await executeHostCommand('ip addr', makeCtx(vault));
    expect(ipAddr.join('\n')).toContain('10.10.0.50');
    expect(ipAddr.join('\n')).toContain('mtu 1500');

    const routeAdd = await executeHostCommand('ip route add 192.168.99.0/24 via 10.10.0.1', makeCtx(vault));
    expect(routeAdd.join('\n')).toContain('Added static route');
    expect(vault.routes.some((r) => r.destinationCidr === '192.168.99.0/24')).toBe(true);

    const iptAdd = await executeHostCommand('iptables -A INPUT -s 198.51.100.1 -j DROP', makeCtx(vault));
    expect(iptAdd.join('\n')).toContain('DENY');
    expect(vault.firewallRules.some((r) => r.sourceIp === '198.51.100.1')).toBe(true);

    const ssOut = await executeHostCommand('ss -tulnp', makeCtx(vault));
    expect(ssOut.join('\n')).toContain('LISTEN');
    expect(ssOut.join('\n')).toContain(':443');

    const curlOut = await executeHostCommand('curl -X GET http://10.10.0.50/admin', makeCtx(kali));
    expect(curlOut.join('\n')).toContain('Connected to Crown-Vault-Srv');
    expect(sentPayloads[0]).toContain('GET /admin HTTP/1.1');

    const digOut = await executeHostCommand('dig vault.corp.internal', makeCtx(kali));
    expect(digOut.join('\n')).toContain('10.10.0.50');

    const flagOut = await executeHostCommand('cat /root/flag.txt', makeCtx(vault));
    expect(flagOut.join('\n')).toContain('FLAG{NETSKETCH_CROWN_JEWEL_BREACHED}');

    const sysctlOut = await executeHostCommand('sysctl -w net.ipv4.ip_forward=1', makeCtx(vault));
    expect(sysctlOut.join('\n')).toContain('net.ipv4.ip_forward = 1');

    const svcStop = await executeHostCommand('systemctl stop openssh', makeCtx(vault));
    expect(svcStop.join('\n')).toContain('inactive (stopped)');
    expect(vault.services.find((s) => s.service === 'openssh')?.state).toBe('CLOSED');
    await executeHostCommand('systemctl start openssh', makeCtx(vault));
    expect(vault.services.find((s) => s.service === 'openssh')?.state).toBe('OPEN');
  });
});

describe('Electron LAN Arena HTTP + SSE Server Security & Sync', () => {
  let activeServer: ReturnType<typeof createLanArenaServer> | null = null;
  let tmpDir: string | null = null;

  afterEach(async () => {
    if (activeServer) {
      await activeServer.stop();
      activeServer = null;
    }
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  it('enforces room token, path-traversal containment, per-player secret binding, SSE snapshot push, and kick', async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'netsketch-arena-test-'));
    fs.writeFileSync(path.join(tmpDir, 'index.html'), '<!doctype html><html><body>NetSketch LAN</body></html>', 'utf8');

    const ipcMain = new EventEmitter();
    const mockWebContents = {
      isDestroyed: () => false,
      send: (_channel: string, raw: unknown) => {
        const req = raw as { reqId: string; kind: string; payload: Record<string, unknown> };
        let body: unknown = { ok: true };
        if (req.kind === 'info') body = { ok: true, roomName: 'LAN-Test', playerCount: 1 };
        else if (req.kind === 'join') {
          body = {
            ok: true,
            role: req.payload.preferredRole,
            snapshot: { viewerPlayerId: req.payload.playerId, fogActive: true },
          };
        } else if (req.kind === 'action') {
          body = { ok: true, outputLines: ['executed:' + String((req.payload.intent as { type?: string })?.type)] };
        }
        setImmediate(() => ipcMain.emit('arena:ipcReply', null, { reqId: req.reqId, body }));
      },
    };

    const server = createLanArenaServer({
      ipcMain,
      getTargetWebContents: () => mockWebContents,
      distDir: tmpDir,
    });
    activeServer = server;

    const status = await server.start(0);
    expect(status.running).toBe(true);
    expect(status.port).toBeGreaterThan(0);

    // 1. Rejects bare `/` without room token, serves SPA index with valid token, and blocks path traversal
    const noTokenIdx = await httpReq(status.port, '/');
    expect(noTokenIdx.status).toBe(403);

    const idx = await httpReq(status.port, `/?arena=1&t=${status.token}`);
    expect(idx.status).toBe(200);
    expect(idx.body).toContain('NetSketch LAN');

    const traversal = await httpReq(status.port, '/..%2f..%2fpackage.json');
    expect(traversal.status).toBe(403);

    // 2. Rejects bad room token with 403
    const badInfo = await httpReq(status.port, '/api/arena/info?t=wrong-token');
    expect(badInfo.status).toBe(403);

    const goodInfo = await httpReq(status.port, `/api/arena/info?t=${status.token}`);
    expect(goodInfo.status).toBe(200);
    expect(JSON.parse(goodInfo.body).roomName).toBe('LAN-Test');

    // 3. Join yields unique playerId + playerSecret
    const joinRes = await httpReq(
      status.port,
      '/api/arena/join',
      'POST',
      { 'X-Arena-Token': status.token },
      { name: 'Red1', preferredRole: 'red' }
    );
    expect(joinRes.status).toBe(200);
    const joined = JSON.parse(joinRes.body) as { ok: boolean; playerId: string; playerSecret: string };
    expect(joined.ok).toBe(true);
    expect(joined.playerSecret.length).toBeGreaterThanOrEqual(24);

    // 4. Forged playerSecret on /api/arena/action is rejected with 403
    const forgedAct = await httpReq(
      status.port,
      '/api/arena/action',
      'POST',
      { 'X-Arena-Token': status.token, 'X-Player-Secret': 'forged-secret' },
      { playerId: joined.playerId, intent: { type: 'set_ready', ready: true } }
    );
    expect(forgedAct.status).toBe(403);

    // 5. Valid playerSecret succeeds
    const validAct = await httpReq(
      status.port,
      '/api/arena/action',
      'POST',
      { 'X-Arena-Token': status.token, 'X-Player-Secret': joined.playerSecret },
      { playerId: joined.playerId, intent: { type: 'set_ready', ready: true } }
    );
    expect(validAct.status).toBe(200);
    expect(JSON.parse(validAct.body).outputLines).toEqual(['executed:set_ready']);

    // 6. Real SSE stream receives snapshot push & closes cleanly on kickPlayer
    const sseEvents: string[] = [];
    await new Promise<void>((resolve, reject) => {
      const req = http.get(
        `http://127.0.0.1:${status.port}/api/arena/events?t=${status.token}&pid=${joined.playerId}&ps=${joined.playerSecret}`,
        (res) => {
          expect(res.statusCode).toBe(200);
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            sseEvents.push(chunk);
            const full = sseEvents.join('');
            if (full.includes(': connected') && !full.includes('event: snapshot')) {
              server.pushSnapshot(joined.playerId, { marker: 'fog-filtered-red' });
            }
            if (full.includes('fog-filtered-red') && !full.includes('event: kicked')) {
              server.kickPlayer(joined.playerId, 'Match closed');
            }
          });
          res.on('end', () => resolve());
        }
      );
      req.on('error', reject);
    });
    const combined = sseEvents.join('');
    expect(combined).toContain('fog-filtered-red');
    expect(combined).toContain('event: kicked');
  });
});
