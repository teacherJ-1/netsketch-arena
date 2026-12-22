import { afterEach, expect, it, vi } from 'vitest';
import * as crypto from '../../src/engine/cryptoEngine';
import { dispatchPacketCore, PacketDispatchRuntime, SendPacketRequest } from '../../src/engine/dispatch/packetDispatchCore';
import { ProtocolRunnerRuntime, runDhcpDoraSequence, runDnsQuerySequence, runHandshakeSequence } from '../../src/engine/dispatch/handshakeRunner';
import { FirewallRule, HostNode, MitmSession, NetworkLink, SimPacket, TcpSession } from '../../src/engine/types';
import { INITIAL_SCORES } from '../../src/store/sessionStore';
import { makeNode } from './testHelpers';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const request: SendPacketRequest = {
  sourceId: 'client', targetId: 'server', protocol: 'HTTPS', srcPort: 42000, dstPort: 443,
  payload: 'GET /index', crypto: 'aes-256-gcm', signatureMode: 'hmac-sha256', deterministicRand: 0.9,
};

function host(id: string, type: HostNode['type'], suffix: number, options: Partial<HostNode> = {}) {
  return makeNode({
    id, name: id, type, ip: '192.168.10.' + suffix,
    mac: '02:00:00:00:00:' + String(suffix).padStart(2, '0'), ...options,
  });
}

function link(sourceId: string, targetId: string): NetworkLink {
  return {
    id: sourceId + '-' + targetId, sourceId, targetId, medium: 'ethernet', active: true,
    bandwidthMbps: 100, latencyMs: 1, lossRate: 0, linkSecurity: 'none', jammed: false,
  };
}

function state<T>(value: T) {
  return {
    get: () => value,
    set(update: T | ((prev: T) => T)) {
      value = update instanceof Function ? update(value) : update;
    },
  };
}

function lab(middle: HostNode, remote = false) {
  const route = (destinationCidr: string, nextHop = '0.0.0.0') => ({
    destinationCidr, nextHop, interfaceName: 'eth0', metric: 1,
  });
  const routes = remote ? [route('0.0.0.0/0', middle.ip)] : [];
  const client = host('client', 'pc', 11, { routes });
  const server = host('server', 'server', 22, remote ? { ip: '192.168.20.22', cidr: '192.168.20.0/24', routes } : {});
  if (remote) middle.routes = [route(client.cidr), route(server.cidr)];
  const nodes = state([client, middle, server]);
  const links = [link(client.id, middle.id), link(middle.id, server.id)];
  const packets = state<SimPacket[]>([]);
  const scores = state({ ...INITIAL_SCORES });
  const sessions = state<TcpSession[]>([]);
  const mitm: MitmSession[] = [];
  const runtime = {
    getNodes: nodes.get, setNodes: nodes.set, getLinks: () => links,
    getWalls: () => [], getVpnTunnels: () => [], getMitmSessions: () => mitm,
    getSubnets: () => [], getLinkLoads: () => ({}), getTick: () => 1, getSpeed: () => 100,
    setScores: scores.set, setPackets: packets.set, setTcpSessions: sessions.set,
    recordEnvelope: vi.fn<PacketDispatchRuntime['recordEnvelope']>(),
    scheduleAutoReply: vi.fn(), pushCallout: vi.fn(), pushEvent: vi.fn(), onPacketObserved: vi.fn(),
    markTopologyDirty: vi.fn(), getDnsPoisonActive: () => false,
    sendPacket: vi.fn<ProtocolRunnerRuntime['sendPacket']>().mockResolvedValue({
      ok: true, blocked: false, dropped: false, summary: '',
    }),
  } satisfies PacketDispatchRuntime & ProtocolRunnerRuntime;
  return {
    runtime, client, server, links, mitm, scores, sessions, packets,
    node: (id: string) => nodes.get().find(n => n.id === id),
    send: (options: Partial<SendPacketRequest> = {}) => dispatchPacketCore({ ...request, ...options }, runtime),
  };
}

it('verifies signed ciphertext, captures the frame and learns LAN addresses while mirroring to SPAN', async () => {
  const l = lab(host('sw', 'switch', 2, { spanMirrorToNodeId: 'probe' }));
  expect((await l.send()).ok).toBe(true);
  const [packet] = l.packets.get();
  expect(packet).toMatchObject({
    deliveredText: request.payload, pathNodeIds: ['client', 'sw', 'server'],
    crypto: { algorithm: request.crypto, signatureValid: true, decryptedPreview: request.payload },
  });
  expect(packet?.crypto.ciphertextHex).toMatch(/^[a-f0-9]+$/i);
  expect(l.runtime.recordEnvelope.mock.calls[0]?.[0]).toBe(packet?.id);
  expect(l.scores.get()).toMatchObject({ blueScore: 5, packetsSent: 1, packetsEncrypted: 1 });
  expect(l.node('client')?.arpTable).toMatchObject([{ ip: l.server.ip, mac: l.server.mac }]);
  expect(l.node('sw')?.macTable).toMatchObject([{ mac: l.client.mac, peerNodeId: 'client', vlanId: 10 }]);
  expect(l.runtime.pushEvent).toHaveBeenCalledWith('blue', 'info', expect.stringContaining('SPAN'),
    `${l.client.ip} → ${l.server.ip} HTTPS`, 'probe');
});

it.each(['router', 'blue_firewall'] as const)('learns only the gateway and commits PAT on %s', async type => {
  const gw = host('gw', type, 1, { natEnabled: true, natPublicIp: '203.0.113.7' });
  const l = lab(gw, true);
  expect(await l.send()).toMatchObject({ ok: true });
  expect(l.node('client')?.arpTable).toMatchObject([{ ip: gw.ip, mac: gw.mac }]);
  expect(l.node('gw')?.natTable).toMatchObject([{
    insideLocal: l.client.ip + ':42000', outsideDst: l.server.ip + ':443', insideGlobal: '203.0.113.7:56000',
  }]);
  expect(l.packets.get()[0]?.natTranslatedIp).toBe('203.0.113.7:56000');
});

function deny(sourceIp: string): FirewallRule {
  return { id: 'deny', enabled: true, action: 'DENY', sourceIp, protocol: 'ANY', port: 'ANY', comment: 'test' };
}

it('allows only the tracked reply through a firewall denying inbound traffic from the server', async () => {
  const fw = host('fw', 'blue_firewall', 1);
  const l = lab(fw, true);
  fw.firewallRules = [deny(l.server.ip)];
  const reply = { sourceId: 'server', targetId: 'client', srcPort: 443, dstPort: 42000, isReply: true };
  expect((await l.send(reply)).blocked).toBe(true);
  expect(l.packets.get()[0]?.blockReason).toMatch(/^ACL_DENY/);
  expect((await l.send({ tcpFlags: 'SYN' })).ok).toBe(true);
  expect(l.node('fw')?.conntrack?.[0]?.state).toBe('SYN_SENT');
  expect(await l.send(reply)).toMatchObject({ ok: true, blocked: false });
  expect(l.packets.get()[0]?.pipelineTrace).toContain('CONNTRACK_ESTABLISHED:fw');
  expect(l.node('fw')?.conntrack?.[0]?.state).toBe('ESTABLISHED');
});

it.each(['ACL_DENY', 'TTL_EXCEEDED', 'IPS_AUTOBLOCK'])('%s leaves the receiver nonce unused', async reason => {
  const open = vi.spyOn(crypto, 'openAndVerifyWireFrame');
  const ttl = reason === 'TTL_EXCEEDED';
  const l = lab(host('hop', ttl ? 'router' : 'switch', 1), ttl);
  if (reason === 'ACL_DENY') l.server.firewallRules = [deny(l.client.ip)];
  if (reason === 'IPS_AUTOBLOCK') l.server.ipsAutoBlock = true;
  const result = await l.send({
    wirePacket: ttl ? { l3: { ttl: 1 } } : undefined,
    attackKind: reason === 'IPS_AUTOBLOCK' ? 'port_scan' : 'none',
  });
  expect(result).toMatchObject({ ok: false, blocked: true });
  expect(open).not.toHaveBeenCalled();
  const [packet] = l.packets.get();
  expect(packet?.blockReason).toMatch(new RegExp('^' + reason + ':'));
  expect(packet?.crypto.verifyError).toBe(packet?.blockReason);
  expect(packet?.deliveredText).toBe('');
  expect(l.node('client')?.arpTable.map(a => a.ip)).not.toContain(l.server.ip);
  if (ttl) expect(packet?.ttl).toBe(0);
  if (reason === 'IPS_AUTOBLOCK') expect(l.node('server')?.firewallRules[0]?.action).toBe('DENY');
  const replayEnvelope = l.runtime.recordEnvelope.mock.calls[0]?.[1];
  if (!replayEnvelope) throw new Error('Missing dropped envelope');
  l.runtime.setNodes(prev => prev.map(n => ({ ...n, firewallRules: [], ipsAutoBlock: false })));
  expect((await l.send({ replayEnvelope })).ok).toBe(true);
  expect(open).toHaveBeenCalledWith(replayEnvelope, true);
  expect(l.packets.get()[0]?.deliveredText).toBe(request.payload);
  expect((await l.send({ replayEnvelope })).blocked).toBe(true);
  expect(l.packets.get()[0]?.blockReason).toMatch(/^REPLAY_REJECTED/);
});

it('warms the CDN then consumes the next request at the edge', async () => {
  const l = lab(host('sw', 'switch', 2));
  l.runtime.setNodes(prev => [...prev, host('edge', 'cdn_edge', 3)]);
  l.links.push(link('sw', 'edge'));
  const query = { targetId: 'edge' };
  expect((await l.send(query)).ok).toBe(true);
  expect(l.packets.get()[0]?.pipelineTrace).toContain('CDN_MISS:edge');
  expect(l.node('edge')?.cdnCachedKeys).toEqual(['edge:HTTPS:GET /index']);
  expect((await l.send(query)).ok).toBe(true);
  expect(l.packets.get()[0]?.pipelineTrace).toContain('CDN_HIT:edge');
  expect(l.packets.get()[0]?.phaseLabel).toContain('CDN HIT');
  expect(l.scores.get().cdnHits).toBe(1);
  expect(l.runtime.scheduleAutoReply).toHaveBeenLastCalledWith(expect.any(Number),
    expect.objectContaining({ sourceId: 'edge', payload: expect.stringContaining('X-Cache: HIT') }));
});

it('rotates across directly attached backends', async () => {
  const l = lab(host('sw', 'switch', 2));
  l.runtime.setNodes(prev => [...prev, host('lb', 'load_balancer', 4), host('second', 'server', 23)]);
  l.links.push(link('lb', 'server'), link('lb', 'second'), link('sw', 'second'));
  for (const targetId of ['server', 'second']) {
    expect((await l.send({ targetId: 'lb' })).ok).toBe(true);
    expect(l.packets.get()[0]?.targetId).toBe(targetId);
  }
  expect(l.node('lb')?.lbCursor).toBe(0);
});

it('rejects a MITM body replacement at the receiver', async () => {
  const l = lab(host('sw', 'switch', 2));
  l.runtime.setNodes(prev => [...prev, host('red', 'red_attacker', 5)]);
  l.mitm.push({
    id: 'm', attackerId: 'red', victimId: 'client', targetId: 'server', active: true,
    tamperEnabled: true, tamperText: '', rule: { action: 'replace_body', value: 'forged' },
  });
  expect((await l.send()).ok).toBe(false);
  expect(l.packets.get()[0]).toMatchObject({ tamperedBy: 'red', deliveredText: '', crypto: { signatureValid: false } });
  expect(l.scores.get().tamperCaught).toBe(1);
  expect(l.runtime.scheduleAutoReply).not.toHaveBeenCalled();
});

it('runs TCP, TLS and teardown with reversed SYN-ACK ports', async () => {
  vi.useFakeTimers();
  const l = lab(host('sw', 'switch', 2));
  const pending = runHandshakeSequence({
    ...request, dstPort: 443, signatureMode: 'hmac-sha256', hashAlgo: 'sha256',
    includeArp: false, includeTls: true, includeTeardown: true, forceDropOnce: false,
  }, l.runtime);
  await vi.runAllTimersAsync();
  await pending;
  const frames = l.runtime.sendPacket.mock.calls.map(([f]) => f);
  expect(frames.slice(0, 3).map(f => f.tcpFlags)).toEqual(['SYN', 'SYN,ACK', 'ACK']);
  expect(frames[1]).toMatchObject({ sourceId: 'server', srcPort: 443, dstPort: frames[0]?.srcPort });
  expect(frames[3]?.phaseLabel).toContain('ClientHello');
  expect(l.sessions.get()[0]?.state).toBe('CLOSED');
  expect(l.runtime.pushCallout).toHaveBeenCalledWith('server', expect.stringContaining('TCP'), 'teal');
});

it('commits a DHCP lease only after the DORA exchange', async () => {
  vi.useFakeTimers();
  const l = lab(host('sw', 'switch', 2));
  const pending = runDhcpDoraSequence('client', l.runtime);
  await vi.advanceTimersByTimeAsync(760);
  expect(l.runtime.markTopologyDirty).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  await pending;
  expect(l.runtime.sendPacket.mock.calls.map(([f]) => f.phaseLabel?.split(' ')[1]))
    .toEqual(['DISCOVER', 'OFFER', 'REQUEST', 'ACK']);
  expect(l.node('client')?.ip).toBe('192.168.10.10');
  expect(l.runtime.markTopologyDirty).toHaveBeenCalledTimes(1);
});

it('aborts DHCP on a failed offer without committing a lease', async () => {
  vi.useFakeTimers();
  const l = lab(host('sw', 'switch', 2));
  l.runtime.sendPacket
    .mockResolvedValueOnce({ ok: true, blocked: false, dropped: false, summary: '' })
    .mockResolvedValueOnce({ ok: false, blocked: true, dropped: false, summary: 'ACL_DENY' });
  const pending = runDhcpDoraSequence('client', l.runtime);
  await vi.runAllTimersAsync();
  await pending;
  expect(l.runtime.sendPacket).toHaveBeenCalledTimes(2);
  expect(l.node('client')?.ip).toBe(l.client.ip);
  expect(l.runtime.markTopologyDirty).not.toHaveBeenCalled();
  expect(l.runtime.pushCallout).toHaveBeenCalledWith('client', expect.stringContaining('DHCP'), 'red');
});

it('queries root and authority and returns the DNS answer', async () => {
  vi.useFakeTimers();
  const l = lab(host('root', 'dns_root', 3));
  const pending = runDnsQuerySequence('client', 'test.example', l.runtime);
  await vi.runAllTimersAsync();
  expect(await pending).toContain('Address: ' + l.server.ip);
  expect(l.runtime.sendPacket.mock.calls.map(([f]) => [f.targetId, f.protocol, f.dstPort]))
    .toEqual([['root', 'DNS', 53], ['server', 'DNS', 53]]);
});

it.each([true, false])('scores a poisoned DNS response with DNSSEC enabled = %s', async dnssecEnabled => {
  vi.useFakeTimers();
  const l = lab(host('root', 'dns_root', 3, { dnssecEnabled }));
  const pending = runDnsQuerySequence('client', 'test.example', {
    ...l.runtime, getDnsPoisonActive: () => true,
  });
  await vi.runAllTimersAsync();
  expect(await pending).toContain(dnssecEnabled ? l.server.ip : '198.51.100.66 [POISONED]');
  expect(l.scores.get()).toMatchObject({
    attacksBlocked: dnssecEnabled ? 1 : 0,
    blueScore: dnssecEnabled ? 20 : 0,
    redScore: dnssecEnabled ? 0 : 25,
  });
});
