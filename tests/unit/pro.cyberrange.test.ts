import { describe, it, expect, afterEach } from 'vitest';
import {
  computeShannonEntropy,
  ENTERPRISE_NGFW_DPI_PROFILE,
  evaluateDpiFirewall,
  GFW_CLASS_DPI_PROFILE,
} from '../../src/engine/dpiEngine';
import {
  benchmarkCustomProtocol,
  DEFAULT_CUSTOM_PROTOCOL_TEMPLATES,
} from '../../src/engine/protocols/customProtocolEngine';
import { exportProductionBlueprint } from '../../src/engine/blueprintExporter';
import { executePentestOperation } from '../../src/engine/pentestEngine';
import { createEnterpriseZeroTrustPreset } from '../../src/engine/presets/enterpriseZeroTrust';
import { createGfwDpiLabPreset } from '../../src/engine/presets/gfwDpiLab';
import {
  clearSealedChallengeRuntime,
  createArenaRoom,
  exportSealedBlueChallenge,
  joinArenaPlayer,
  loadSealedChallengeIntoRuntime,
  openArenaWirePayload,
  resolveSealedNodeForEval,
  sanitizeWorldForRole,
  sealArenaWirePayload,
  setTeamConfigDisclosure,
  unlockSealedBlueChallenge,
  verifySealedFlagSubmission,
} from '../../src/engine/arena';
import { ScoreState } from '../../src/engine/types';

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

describe('Enterprise Cyber Range: Protocols, GFW DPI, Blueprint Export, Pentest & Sealed Crypto', () => {
  afterEach(() => {
    clearSealedChallengeRuntime();
  });

  it('evaluates VPN & circumvention protocols accurately against National Stateful DPI (GFW-Class)', () => {
    // 1. Plaintext UDP/53 DNS is poisoned; DoH bypasses DNS poisoning
    const dnsRes = evaluateDpiFirewall({ dpi: GFW_CLASS_DPI_PROFILE, protocol: 'DNS', payload: 'A blocked.example', dstPort: 53 });
    expect(dnsRes.action).toBe('DNS_POISON');
    expect(dnsRes.ruleTriggered).toBe('DPI_DNS_POISON');

    const dohRes = evaluateDpiFirewall({ dpi: GFW_CLASS_DPI_PROFILE, protocol: 'DOH', payload: 'POST /dns-query', dstPort: 443, sniHost: 'dns.google' });
    expect(dohRes.action).toBe('ALLOW');

    // 2. Blocked SNI triggers forged TCP RST
    const sniRes = evaluateDpiFirewall({ dpi: GFW_CLASS_DPI_PROFILE, protocol: 'HTTPS', payload: 'GET /', dstPort: 443, sniHost: 'torproject.org' });
    expect(sniRes.action).toBe('RST_INJECT');
    expect(sniRes.ruleTriggered).toBe('DPI_SNI_RST');

    // 3. Stock WireGuard caught by signature; AmneziaWG bypasses WG signature (though fails strict browser JA4 if enabled)
    const wgRes = evaluateDpiFirewall({ dpi: GFW_CLASS_DPI_PROFILE, protocol: 'WIREGUARD', payload: 'wg-init', dstPort: 51820 });
    expect(wgRes.action).toBe('DROP');
    expect(wgRes.ruleTriggered).toBe('DPI_WIREGUARD_SIG');

    const awgNoJa4 = evaluateDpiFirewall({
      dpi: { ...GFW_CLASS_DPI_PROFILE, ja4StrictFilter: false },
      protocol: 'AMNEZIAWG',
      payload: 'awg-junk',
      dstPort: 51820,
    });
    expect(awgNoJa4.action).toBe('ALLOW');

    // 4. Raw Shadowsocks-2022 caught by high-entropy classifier; VLESS-Reality, TUIC, Trojan, Hysteria2, AnyTLS bypass GFW!
    const ssRes = evaluateDpiFirewall({ dpi: GFW_CLASS_DPI_PROFILE, protocol: 'SHADOWSOCKS', payload: 'ss-stream', dstPort: 8388 });
    expect(ssRes.action).toBe('RST_INJECT');
    expect(ssRes.ruleTriggered).toBe('DPI_HIGH_ENTROPY');

    for (const stealthProto of ['VLESS', 'TUIC', 'HYSTERIA2', 'TROJAN', 'ANYTLS'] as const) {
      const r = evaluateDpiFirewall({
        dpi: GFW_CLASS_DPI_PROFILE,
        protocol: stealthProto,
        payload: 'stream',
        dstPort: 443,
        sniHost: 'cdn.cloudflare.net',
      });
      expect(r.action, `${stealthProto} should pass GFW-Class DPI`).toBe('ALLOW');
    }

    // 5. Mieru passes Entropy + Active Probing when strict browser JA4 is off
    const mieruRes = evaluateDpiFirewall({
      dpi: { ...GFW_CLASS_DPI_PROFILE, ja4StrictFilter: false },
      protocol: 'MIERU',
      payload: 'mux',
      dstPort: 8443,
    });
    expect(mieruRes.action).toBe('ALLOW');

    // 6. Hard QUIC/UDP block stops TUIC & Hysteria2 while TCP VLESS-Reality survives!
    const tuicBlocked = evaluateDpiFirewall({
      dpi: ENTERPRISE_NGFW_DPI_PROFILE, // blockQuicUdp: true
      protocol: 'TUIC',
      payload: 'quic',
      dstPort: 443,
      sniHost: 'cdn.cloudflare.net',
    });
    expect(tuicBlocked.action).toBe('DROP');
    expect(tuicBlocked.ruleTriggered).toBe('DPI_QUIC_UDP_BLOCK');

    const vlessSurvives = evaluateDpiFirewall({
      dpi: ENTERPRISE_NGFW_DPI_PROFILE,
      protocol: 'VLESS',
      payload: 'tcp',
      dstPort: 443,
      sniHost: 'cdn.cloudflare.net',
    });
    expect(vlessSurvives.action).toBe('ALLOW');
  });

  it('benchmarks user-designed Custom Protocols with real Shannon entropy & DPI survival scoring', () => {
    expect(computeShannonEntropy(new Uint8Array(256).fill(0x41))).toBe(0);

    const stealthTemplate = DEFAULT_CUSTOM_PROTOCOL_TEMPLATES[0]!;
    const rawTemplate = DEFAULT_CUSTOM_PROTOCOL_TEMPLATES[1]!;

    const stealthReport = benchmarkCustomProtocol(stealthTemplate, GFW_CLASS_DPI_PROFILE);
    expect(stealthReport.verdict).toBe('PRODUCTION_READY');
    expect(stealthReport.dpiEvasionScore).toBe(100);
    expect(stealthReport.securityScore).toBeGreaterThanOrEqual(85);
    expect(stealthReport.goodputRatio).toBeGreaterThan(0.7);

    const rawReport = benchmarkCustomProtocol(rawTemplate, GFW_CLASS_DPI_PROFILE);
    expect(rawReport.verdict).toBe('BLOCKED_BY_DPI');
    expect(rawReport.shannonEntropyBits).toBeGreaterThan(7.5);
    expect(rawReport.dpiEvasionScore).toBeLessThan(100);
  });

  it('exports real production nftables, Suricata, Nginx, FRR, WireGuard, and Xray configs while excluding sealedBlue nodes', () => {
    const zt = createEnterpriseZeroTrustPreset();
    const gfw = createGfwDpiLabPreset();

    const nft = exportProductionBlueprint({ format: 'nftables', nodes: zt.nodes, subnets: zt.subnets });
    expect(nft.content).toContain('table inet netsketch_filter');
    expect(nft.content).toContain('203.0.113.66');

    const suri = exportProductionBlueprint({ format: 'suricata', nodes: gfw.nodes, subnets: gfw.subnets });
    expect(suri.content).toContain('tls.sni');
    expect(suri.content).toContain('51820');

    const nginx = exportProductionBlueprint({ format: 'nginx', nodes: zt.nodes, subnets: zt.subnets });
    expect(nginx.content).toContain('ssl_protocols TLSv1.3');

    const frr = exportProductionBlueprint({ format: 'frr', nodes: gfw.nodes, subnets: gfw.subnets });
    expect(frr.content).toContain('router bgp 65200');
    expect(frr.content).toContain('rpki');

    const wg = exportProductionBlueprint({ format: 'wireguard', nodes: gfw.nodes, subnets: gfw.subnets });
    expect(wg.content).toContain('ListenPort = 51820');

    const xray = exportProductionBlueprint({ format: 'xray', nodes: gfw.nodes, subnets: gfw.subnets });
    expect(xray.content).toContain('"realitySettings"');

    // Sealed Blue nodes MUST NOT leak into exported production blueprints
    const sealedNodes = zt.nodes.map((n) => (n.team === 'blue' ? { ...n, sealedBlue: true } : n));
    const nftSealed = exportProductionBlueprint({ format: 'nftables', nodes: sealedNodes, subnets: zt.subnets });
    expect(nftSealed.content).not.toContain('203.0.113.66');
  });

  it('executes enterprise Red Team pentest kill chains (WAF block, Honeypot trap, Lateral Pivot, Covert Tunnel)', () => {
    const zt = createEnterpriseZeroTrustPreset();

    // 1. Direct SQLi against DMZ API is blocked by Core/Edge WAF rule
    const blockedSqli = executePentestOperation(
      { technique: 'sqli_dump', attackerId: 'zt-red-kali', targetId: 'zt-dmz-api' },
      zt.nodes
    );
    expect(blockedSqli.ok).toBe(false);
    expect(blockedSqli.blocked).toBe(true);

    // 2. Touching Honeypot triggers immediate quarantine
    const trap = executePentestOperation(
      { technique: 'cred_spray', attackerId: 'zt-red-kali', targetId: 'zt-honeypot' },
      zt.nodes
    );
    expect(trap.ok).toBe(false);
    expect(trap.ipsQuarantineAttacker).toBe(true);

    // 3. Compromised DMZ Pivot bypasses Core NGFW external IP ACL and extracts Vault Flag!
    const pivotedNodes = zt.nodes.map((n) => (n.id === 'zt-dmz-api' ? { ...n, redPivotActive: true } : n));
    const lateral = executePentestOperation(
      { technique: 'lateral_pivot', attackerId: 'zt-red-kali', targetId: 'zt-vault-db', pivotNodeId: 'zt-dmz-api' },
      pivotedNodes
    );
    expect(lateral.ok).toBe(true);
    expect(lateral.flagExtracted).toBe('FLAG{NETSKETCH_ZERO_TRUST_BREACHED}');

    // 4. Covert tunnel exfil over VLESS evades GFW DPI; Shadowsocks gets blocked
    const gfw = createGfwDpiLabPreset();
    const okTunnel = executePentestOperation(
      { technique: 'covert_exfil', attackerId: 'gfw-client-pc', targetId: 'gfw-overseas-vps', exfilProtocol: 'VLESS', sniHost: 'cdn.cloudflare.net' },
      gfw.nodes
    );
    expect(okTunnel.ok).toBe(true);

    const blockedTunnel = executePentestOperation(
      { technique: 'covert_exfil', attackerId: 'gfw-client-pc', targetId: 'gfw-overseas-vps', exfilProtocol: 'SHADOWSOCKS' },
      gfw.nodes
    );
    expect(blockedTunnel.ok).toBe(false);
    expect(blockedTunnel.blockedBy).toBe('Border-GFW-DPI');
  });

  it('protects Blue config even AFTER match ends unless Blue explicitly enables config disclosure', () => {
    const zt = createEnterpriseZeroTrustPreset();
    let room = createArenaRoom({
      roomName: 'Confidential Enterprise Match',
      presetId: zt.id,
      mode: 'team',
      hostPlayerId: 'h-b',
      hostName: 'BlueCISO',
      hostRole: 'blue',
      config: { fogOfWar: true },
    });
    const j = joinArenaPlayer(room, { id: 'p-r', name: 'RedLead', preferredRole: 'red', clientIp: '192.168.1.50' });
    if (!j.ok) throw new Error(j.error);
    room = { ...j.room, phase: 'ended' };

    const snapBefore = sanitizeWorldForRole({
      room,
      viewerRole: 'red',
      viewerPlayerId: 'p-r',
      activePresetId: zt.id,
      subnets: zt.subnets,
      nodes: zt.nodes,
      links: zt.links,
      walls: [],
      packets: [],
      mitmSessions: [],
      scores: ZERO_SCORES,
      slaDeliveryRate: 1,
    });
    // Even after ENDED, Blue's NGFW ACL/DPI/Flag stay strictly encrypted/redacted!
    expect(snapBefore.fogActive).toBe(true);
    const ngfwBefore = snapBefore.nodes.find((n) => n.id === 'zt-core-ngfw')!;
    expect(ngfwBefore.firewallRules).toHaveLength(0);
    expect(ngfwBefore.dpiConfig).toBeUndefined();
    expect(JSON.stringify(snapBefore.nodes)).not.toContain('FLAG{NETSKETCH_ZERO_TRUST_BREACHED}');

    // Once Blue explicitly clicks "Disclose Config", Red can inspect the blueprint for post-mortem
    const disclosedRoom = setTeamConfigDisclosure(room, 'blue', true);
    const snapAfter = sanitizeWorldForRole({
      room: disclosedRoom,
      viewerRole: 'red',
      viewerPlayerId: 'p-r',
      activePresetId: zt.id,
      subnets: zt.subnets,
      nodes: zt.nodes,
      links: zt.links,
      walls: [],
      packets: [],
      mitmSessions: [],
      scores: ZERO_SCORES,
      slaDeliveryRate: 1,
    });
    expect(snapAfter.fogActive).toBe(false);
    expect(snapAfter.nodes.find((n) => n.id === 'zt-core-ngfw')!.dpiConfig?.enabled).toBe(true);
  });

  it('encrypts LAN wire payloads with HKDF-SHA256 + XChaCha20-Poly1305 and rejects tampering/wrong keys', () => {
    const env = sealArenaWirePayload('tok-128bit', 'player-1', 'NS-ROOM', { secret: 'blue-acl-rule' });
    const decoded = openArenaWirePayload<{ secret: string }>('tok-128bit', 'player-1', 'NS-ROOM', env);
    expect(decoded.secret).toBe('blue-acl-rule');

    expect(() => openArenaWirePayload('wrong-token', 'player-1', 'NS-ROOM', env)).toThrow();
    expect(() => openArenaWirePayload('tok-128bit', 'player-1', 'WRONG-AAD', env)).toThrow();
    const tampered = { ...env, ctB64: 'AAAA' + env.ctB64.slice(4) };
    expect(() => openArenaWirePayload('tok-128bit', 'player-1', 'NS-ROOM', tampered)).toThrow();
  });

  it('seals cross-network Blue Challenge with Scrypt + XChaCha20-Poly1305, hides all secrets from file/UI, runs black-box defense, and unlocks ONLY with Master Key', () => {
    const zt = createEnterpriseZeroTrustPreset();
    const masterKey = 'Corp-ZeroTrust-Master#2026!';

    const pkg = exportSealedBlueChallenge({
      title: 'Fortune-500 Blind Pentest',
      author: 'Blue-CISO',
      description: 'Try breaching our Zero-Trust KMS without seeing our defense config.',
      masterKey,
      blueprint: {
        nodes: zt.nodes,
        links: zt.links,
        walls: [],
        subnets: zt.subnets,
        customProtocols: DEFAULT_CUSTOM_PROTOCOL_TEMPLATES,
      },
    });

    // 1. Exported JSON file leaks ZERO Blue ACLs, WAF regexes, DPI rules, or plaintext Flag!
    const rawFile = JSON.stringify(pkg);
    expect(rawFile).not.toContain('FLAG{NETSKETCH_ZERO_TRUST_BREACHED}');
    expect(rawFile).not.toContain('UNION');
    expect(rawFile).not.toContain('c2.redteam.io');
    expect(rawFile).not.toContain('Block direct external WAN');
    expect(pkg.publicWorld.nodes.filter((n) => n.team === 'blue').every((n) => n.sealedBlue)).toBe(true);

    // 2. Flag commitment verifies genuine Flag without storing plaintext
    expect(verifySealedFlagSubmission(pkg, 'FLAG{NETSKETCH_ZERO_TRUST_BREACHED}')).toBe(true);
    expect(verifySealedFlagSubmission(pkg, 'FLAG{WRONG_FLAG}')).toBe(false);

    // 3. Loading into isolated black-box runtime enforces Blue's REAL hidden ACL/WAF/Honeypot against Red!
    expect(loadSealedChallengeIntoRuntime(pkg)).toBe(true);
    const blindSqli = executePentestOperation(
      { technique: 'sqli_dump', attackerId: 'zt-red-kali', targetId: 'zt-dmz-api' },
      pkg.publicWorld.nodes,
      resolveSealedNodeForEval
    );
    expect(blindSqli.ok).toBe(false);
    expect(blindSqli.blocked).toBe(true);

    // 4. Wrong Master Key or tampered ciphertext FAILS authentication
    expect(unlockSealedBlueChallenge(pkg, 'Wrong-Passphrase-123').ok).toBe(false);
    const tamperedPkg = {
      ...pkg,
      masterEncryptedBlueprint: {
        ...pkg.masterEncryptedBlueprint,
        ciphertextB64: 'ZZZZ' + pkg.masterEncryptedBlueprint.ciphertextB64.slice(4),
      },
    };
    expect(unlockSealedBlueChallenge(tamperedPkg, masterKey).ok).toBe(false);

    // 5. Exact Master Key decrypts and restores the complete Blue blueprint!
    const unlocked = unlockSealedBlueChallenge(pkg, masterKey);
    expect(unlocked.ok).toBe(true);
    if (!unlocked.ok) throw new Error(unlocked.error);
    expect(unlocked.blueprint.nodes.find((n) => n.id === 'zt-core-ngfw')?.dpiConfig?.enabled).toBe(true);
    expect(JSON.stringify(unlocked.blueprint.nodes)).toContain('FLAG{NETSKETCH_ZERO_TRUST_BREACHED}');
  });
});
