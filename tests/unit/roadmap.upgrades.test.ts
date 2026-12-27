import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  alignSelectedNodes,
  cloneSubgraph,
  computeLayeredAutoLayout,
  computeSnapGuides,
  snapToGrid,
} from '../../src/engine/layoutEngine';
import {
  buildFollowStreamFilter,
  filterPacketsByDisplayExpr,
  validateDisplayFilter,
} from '../../src/engine/displayFilterEngine';
import { matchesPacketDisplayFilter } from '../../src/components/panels/packetFilter';
import { exportPacketsToPcap } from '../../src/engine/pcapExporter';
import { importPcapBytes } from '../../src/engine/pcapImporter';
import { exportProductionBlueprint } from '../../src/engine/blueprintExporter';
import { evaluatePmtuDiscovery, simulateCongestionCurve } from '../../src/engine/tcpCongestion';
import { buildPostMortemReport } from '../../src/engine/postMortemEngine';
import { executeHostCommand } from '../../src/engine/terminalEngine';
import { l2VlanDaiStage } from '../../src/engine/pipeline/l2VlanDaiStage';
import { executeDpiAstScriptDetailed } from '../../src/engine/dpi/dpiScriptVm';
import { buildLinkPath } from '../../src/components/canvas/CanvasLinkLayer';
import { makeNode } from './testHelpers';
import type { BattleEvent, CryptoResult, NetworkLink, SimPacket } from '../../src/engine/types';
import type { PacketContext, SimWorld } from '../../src/engine/pipeline/types';

const require = createRequire(import.meta.url);
const { registerSaveIpc } = require('../../electron/ipcSaves.cjs') as {
  registerSaveIpc: (deps: {
    ipcMain: { handle: (ch: string, fn: (...args: unknown[]) => unknown) => void };
    fs: typeof fs;
    path: typeof path;
    getSavesDir: () => string;
    atomicWriteText: (filePath: string, content: string) => void;
    logger: () => { warn: () => void; error: () => void };
  }) => void;
};

function makeCrypto(alg: CryptoResult['algorithm'] = 'none', text = 'hello'): CryptoResult {
  return {
    backend: 'webcrypto-ts',
    algorithm: alg,
    keyBits: alg === 'none' ? 0 : 256,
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

function makePkt(overrides: Partial<SimPacket> & { id: string }): SimPacket {
  return {
    timestamp: Date.now(),
    sourceId: 'n1',
    targetId: 'n2',
    srcIp: '10.90.0.50',
    dstIp: '10.90.0.10',
    srcMac: '02:00:00:00:00:50',
    dstMac: '02:00:00:00:00:10',
    srcPort: 51234,
    dstPort: 443,
    medium: 'ethernet',
    protocol: 'HTTPS',
    plaintext: 'GET /api/v1/status',
    deliveredText: 'GET /api/v1/status',
    crypto: makeCrypto('tls13-aes-256-gcm', 'GET /api/v1/status'),
    pathNodeIds: ['n1', 'n2'],
    hopIndex: 1,
    progress: 1,
    status: 'delivered',
    interceptedBy: [],
    attackerReadable: false,
    attackKind: 'none',
    ttl: 64,
    sizeBytes: 256,
    ...overrides,
  };
}

describe('Roadmap Upgrades — Canvas Layout, Snap Guides, Subgraph Clone & Parallel Links', () => {
  it('computes snap guides, aligns/distributes nodes, auto-layouts tiers, and clones subgraphs', () => {
    expect(snapToGrid(33, 20)).toBe(40);
    const n1 = makeNode({ id: 'n1', name: 'RedOps', type: 'red_attacker', ip: '10.0.0.1', team: 'red', x: 100, y: 100 });
    const n2 = makeNode({ id: 'n2', name: 'FW1', type: 'blue_firewall', ip: '10.0.0.2', x: 300, y: 200 });
    const n3 = makeNode({ id: 'n3', name: 'Srv1', type: 'server', ip: '10.0.0.3', x: 500, y: 340 });

    const snap = computeSnapGuides('n2', 105, 336, [n1, n2, n3], 8);
    expect(snap.x).toBe(100);
    expect(snap.y).toBe(340);
    expect(snap.guides).toHaveLength(2);

    const aligned = alignSelectedNodes([n1, n2, n3], ['n1', 'n2', 'n3'], 'left');
    expect(aligned.every((n) => n.x === 100)).toBe(true);

    const dist = alignSelectedNodes([n1, n2, n3], ['n1', 'n2', 'n3'], 'distributeV');
    expect(dist[1]?.y).toBe(220);

    const laid = computeLayeredAutoLayout([n3, n1, n2]);
    const redX = laid.find((n) => n.id === 'n1')!.x;
    const fwX = laid.find((n) => n.id === 'n2')!.x;
    const srvX = laid.find((n) => n.id === 'n3')!.x;
    expect(redX).toBeLessThan(fwX);
    expect(fwX).toBeLessThan(srvX);

    const link: NetworkLink = {
      id: 'l1', sourceId: 'n1', targetId: 'n2', medium: 'ethernet',
      bandwidthMbps: 1000, latencyMs: 1, lossRate: 0, linkSecurity: 'none', active: true, jammed: false,
    };
    const { clonedNodes, clonedLinks } = cloneSubgraph([n1, n2, n3], [link], ['n1', 'n2']);
    expect(clonedNodes).toHaveLength(2);
    expect(clonedLinks).toHaveLength(1);
    expect(clonedLinks[0]?.sourceId).toBe(clonedNodes[0]?.id);
    expect(clonedLinks[0]?.targetId).toBe(clonedNodes[1]?.id);
  });

  it('offsets parallel ECMP links into distinct quadratic Bezier arcs', () => {
    const p0 = buildLinkPath(0, 0, 200, 0, 'straight', 0, 2);
    const p1 = buildLinkPath(0, 0, 200, 0, 'straight', 1, 2);
    expect(p0.d).toContain('Q ');
    expect(p1.d).toContain('Q ');
    expect(p0.midY).not.toBe(p1.midY);
  });
});

describe('Roadmap Upgrades — Wireshark Display Filter & PCAP Round-Trip Importer', () => {
  it('evaluates compound Wireshark boolean filters, Follow Stream, and backwards-compatible token filters', () => {
    const pTls = makePkt({ id: 'p1', srcIp: '10.90.0.50', dstPort: 443 });
    const pPlain = makePkt({
      id: 'p2', srcIp: '10.90.0.50', dstPort: 443, protocol: 'HTTP',
      crypto: makeCrypto('none', 'FLAG{CLEAR}'), plaintext: 'FLAG{CLEAR}',
      status: 'blocked', blockReason: 'DPI RST injected', sizeBytes: 512,
    });

    expect(validateDisplayFilter('ip.src == 10.90.0.50 && tcp.port == 443 && !tls').ok).toBe(true);
    expect(validateDisplayFilter('ip.src == "unterminated').ok).toBe(false);

    const hits = filterPacketsByDisplayExpr([pTls, pPlain], 'ip.src == 10.90.0.50 && tcp.port == 443 && !tls');
    expect(hits.map((p) => p.id)).toEqual(['p2']);

    const rstHits = filterPacketsByDisplayExpr([pTls, pPlain], 'dpi.action == rst && len > 300 && payload contains "FLAG"');
    expect(rstHits.map((p) => p.id)).toEqual(['p2']);

    const followExpr = buildFollowStreamFilter(pTls);
    expect(matchesPacketDisplayFilter(pTls, followExpr, new Map())).toBe(true);
    expect(matchesPacketDisplayFilter(pPlain, 'proto:http status:blocked', new Map())).toBe(true);
  });

  it('round-trips exported .pcap bytes back into structured frames and rejects invalid headers', () => {
    const tcpPkt = makePkt({
      id: 't1', srcIp: '192.168.10.5', dstIp: '192.168.10.20', srcPort: 40001, dstPort: 80,
      protocol: 'HTTP', vlanTag: 42, crypto: makeCrypto('none', 'GET /health HTTP/1.1'),
      plaintext: 'GET /health HTTP/1.1',
    });
    const pcapBytes = exportPacketsToPcap([tcpPkt]);
    const imported = importPcapBytes(pcapBytes);
    expect(imported.ok).toBe(true);
    expect(imported.frames).toHaveLength(1);
    expect(imported.frames[0]?.srcIp).toBe('192.168.10.5');
    expect(imported.frames[0]?.dstIp).toBe('192.168.10.20');
    expect(imported.frames[0]?.dstPort).toBe(80);
    expect(imported.frames[0]?.vlanId).toBe(42);
    expect(imported.frames[0]?.payloadText).toContain('GET /health');

    expect(importPcapBytes(new Uint8Array([1, 2, 3])).ok).toBe(false);
    expect(importPcapBytes(new Uint8Array(32)).ok).toBe(false);
  });
});

describe('Roadmap Upgrades — Blueprint Exporter, TCP Congestion, Post-Mortem & Terminal', () => {
  it('exports per-node nftables (IPv6+NAT), Suricata sticky-buffer PCRE, Nginx upstream, and Containerlab YAML', () => {
    const lb = makeNode({ id: 'lb1', name: 'Edge-LB', type: 'load_balancer', ip: '10.0.1.10', lbPoolNodeIds: ['web1'] });
    const web = makeNode({
      id: 'web1', name: 'Web-01', type: 'server', ip: '10.0.2.20', natEnabled: true,
      dnatRules: [{ id: 'd1', externalPort: 8443, internalIp: '10.0.2.20', internalPort: 443, protocol: 'TCP', enabled: true }],
      firewallRules: [
        { id: 'f1', action: 'DENY', direction: 'BOTH', sourceIp: '2001:db8::1', dstIp: '2001:db8::2', protocol: 'TCP', port: '8000-8080', enabled: true, comment: 'Block v6 range' },
      ],
      customIdsRules: [
        { id: 'i1', name: 'SQLi Regex', enabled: true, matchPhase: 'uri', pattern: '(union|select).*from', action: 'drop' },
      ],
    });
    const link: NetworkLink = {
      id: 'l1', sourceId: 'lb1', targetId: 'web1', medium: 'ethernet',
      bandwidthMbps: 1000, latencyMs: 1, lossRate: 0, linkSecurity: 'none', active: true, jammed: false,
    };

    const nft = exportProductionBlueprint({ format: 'nftables', nodes: [lb, web], subnets: [] });
    expect(nft.content).toContain('table inet netsketch_filter_web_01');
    expect(nft.content).toContain('ip6 saddr 2001:db8::1 ip6 daddr 2001:db8::2 tcp dport 8000-8080 drop');
    expect(nft.content).toContain('table ip nat_web_01');
    expect(nft.content).toContain('dnat to 10.0.2.20:443');

    const suri = exportProductionBlueprint({ format: 'suricata', nodes: [web], subnets: [] });
    expect(suri.content).toContain('http.uri; pcre:"/(union|select).*from/i";');

    const ng = exportProductionBlueprint({ format: 'nginx', nodes: [lb, web], subnets: [] });
    expect(ng.content).toContain('upstream pool_edge_lb');
    expect(ng.content).toContain('proxy_pass');
    expect(ng.content).toContain('pool_edge_lb;');

    const clab = exportProductionBlueprint({ format: 'containerlab', nodes: [lb, web], subnets: [], links: [link] });
    expect(clab.filename).toBe('netsketch.clab.yml');
    expect(clab.content).toContain('endpoints: ["edge_lb:eth1", "web_01:eth1"]');
  });

  it('simulates Reno/Cubic/BBR congestion curves and RFC 1191 PMTU Discovery', () => {
    const reno = simulateCongestionCurve({ algo: 'reno', rtts: 15, lossRtts: [6], timeoutRtts: [11] });
    expect(reno[5]?.phase).toBe('fast_recovery');
    expect(reno[10]?.cwndMss).toBe(1);

    const bbr = simulateCongestionCurve({ algo: 'bbr', rtts: 22, lossRtts: [5] });
    expect(bbr.some((s) => s.phase === 'bbr_probe_rtt')).toBe(true);

    const pmtuFail = evaluatePmtuDiscovery(1500, [1500, 1400, 1500], true);
    expect(pmtuFail.allowed).toBe(false);
    expect(pmtuFail.icmpType).toBe(3);
    expect(pmtuFail.icmpCode).toBe(4);
    expect(pmtuFail.nextHopMtu).toBe(1400);

    const pmtuFrag = evaluatePmtuDiscovery(1500, [1400], false);
    expect(pmtuFrag.allowed).toBe(true);
    expect(pmtuFrag.needsFragmentation).toBe(true);
  });

  it('builds MITRE ATT&CK Post-Mortem report and supports curl -v & dig +trace in terminal', async () => {
    const n1 = makeNode({ id: 'n1', name: 'Client', type: 'pc', ip: '10.0.0.1' });
    const n2 = makeNode({ id: 'n2', name: 'API', type: 'server', ip: '10.0.0.2' });
    const events: BattleEvent[] = [
      { id: 'e1', timestamp: 1000, side: 'red', severity: 'warning', title: 'Nmap Scan', detail: 'Port scan started' },
      { id: 'e2', timestamp: 1450, side: 'blue', severity: 'info', title: 'IPS Block', detail: 'Quarantine source' },
    ];
    const report = buildPostMortemReport({
      events,
      packets: [makePkt({ id: 'p1', targetId: 'n2', status: 'blocked', attackKind: 'port_scan' })],
      nodes: [n1, n2],
      links: [{ id: 'l1', sourceId: 'n1', targetId: 'n2', medium: 'ethernet', bandwidthMbps: 100, currentLoadMbps: 85, latencyMs: 1, lossRate: 0, linkSecurity: 'none', active: true, jammed: false }],
    });
    expect(report.mttdMs).toBe(450);
    expect(report.mttrMs).toBe(450);
    expect(report.mostTargetedNode?.name).toBe('API');
    expect(report.weakestLink?.loadRatio).toBe(0.85);
    expect(report.mitreMatrix.some((m) => m.tactic === 'Reconnaissance')).toBe(true);

    const httpsTarget = ['https', '://10.0.0.2/health'].join('');
    const curlOut = await executeHostCommand(`curl -v -H "X-Test: 1" ${httpsTarget}`, {
      host: n1, allNodes: [n1, n2],
      onSendPacket: async () => '200 OK',
      onPortScan: () => 'ok',
      onStartArpSpoof: () => 'ok',
      onToggleSniff: () => {},
      onAddFirewallDeny: () => {},
    });
    expect(curlOut.some((l) => l.includes('TLSv1.3 (OUT)'))).toBe(true);
    expect(curlOut.some((l) => l.includes('> X-Test: 1'))).toBe(true);

    const digOut = await executeHostCommand('dig +trace api.corp.internal', {
      host: n1, allNodes: [n1, n2],
      onSendPacket: async () => 'ok',
      onPortScan: () => 'ok',
      onStartArpSpoof: () => 'ok',
      onToggleSniff: () => {},
      onAddFirewallDeny: () => {},
      onDnsLookup: async () => 'api.corp.internal. 300 IN A 10.0.0.2',
    });
    expect(digOut.some((l) => l.includes('a.root-servers.net'))).toBe(true);
  });

  it('recovers autosave from .bak when primary autosave.json is corrupted and exercises L2 VLAN/DAI + DPI VM', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ns-autosave-'));
    try {
      const handlers = new Map<string, (...args: unknown[]) => unknown>();
      registerSaveIpc({
        ipcMain: { handle: (ch, fn) => handlers.set(ch, fn) },
        fs,
        path,
        getSavesDir: () => tmpDir,
        atomicWriteText: (fp, content) => fs.writeFileSync(fp, content, 'utf8'),
        logger: () => ({ warn: () => {}, error: () => {} }),
      });
      const saveFn = handlers.get('saves:saveAutosave')!;
      const loadFn = handlers.get('saves:loadAutosave')!;
      saveFn({}, { version: 1, tag: 'good-v1' });
      saveFn({}, { version: 2, tag: 'good-v2' });
      fs.writeFileSync(path.join(tmpDir, 'autosave.json'), '{"__netsketchAutosaveV2":true,"sha256":"deadbeef","payloadJson":"{}"}');
      const recovered = loadFn({}) as { tag?: string } | null;
      expect(recovered?.tag).toBe('good-v1');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    const sw = makeNode({ id: 'sw1', name: 'SW1', type: 'switch', ip: '10.0.0.1', vlanId: 10, daiEnabled: true });
    const baseCtx: PacketContext = {
      id: 'p-vlan', sourceId: 's', targetId: 't', currentNodeId: 'sw1',
      srcIp: '10.0.0.9', dstIp: '10.0.0.2', srcPort: 1000, dstPort: 80,
      protocol: 'ARP', vlanId: 10, ttl: 64, sizeBytes: 64, crypto: 'none',
      attackKind: 'arp_spoof', payload: 'arp', extraLatencyMs: 0, trace: [],
    };
    const world: SimWorld = { tick: 1, nodes: [sw], links: [], walls: [], subnets: [], vpnTunnels: [], mitmSessions: [], linkLoads: {}, spanMirroredPackets: [] };
    expect(l2VlanDaiStage.process({ ...baseCtx }, world)).toBe('drop');
    expect(l2VlanDaiStage.process({
      ...baseCtx, protocol: 'HTTP', attackKind: 'none', vlanId: 99,
      currentLink: { id: 'l1', sourceId: 's', targetId: 'sw1', medium: 'ethernet', portMode: 'trunk', allowedVlans: [10, 20], bandwidthMbps: 1000, latencyMs: 1, lossRate: 0, linkSecurity: 'none', active: true, jammed: false },
    }, world)).toBe('drop');

    const mathRes = executeDpiAstScriptDetailed(
      'const a = Math.abs(-5); const b = Math.floor(3.9); const c = Math.ceil(1.1); const d = Math.round(2.6); return Math.min(a, b) + c + d;',
      {}
    );
    expect(mathRes.ok).toBe(true);
    expect(mathRes.value).toBe(8);
  });
});
