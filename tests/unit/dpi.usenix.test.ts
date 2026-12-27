import { describe, it, expect, afterEach } from 'vitest';
import {
  buildTlsClientHelloBytes,
  clearDpiRuntimeState,
  computeByteStats,
  DEFAULT_USENIX_CONFIG,
  evaluateDpiFirewall,
  getDpiBlackholeEntries,
  GFW_CLASS_DPI_PROFILE,
  matchHexAtOffset,
  parseTlsClientHello,
  synthesizeProtocolWireFrame,
  validateCustomDpiScript,
} from '../../src/engine/dpiEngine';
import { createGfwDpiLabPreset } from '../../src/engine/presets/gfwDpiLab';

describe('Real Byte-Level USENIX-23 GFW & Fully Programmable DPI Engine', () => {
  afterEach(() => {
    clearDpiRuntimeState();
  });

  it('parses real binary TLS 1.3 ClientHello SNI, ALPN, and computes real JA4 fingerprints from raw bytes', () => {
    const chromeBytes = buildTlsClientHelloBytes({
      sni: 'api.github.com',
      alpn: ['h2', 'http/1.1'],
      browserProfile: 'chrome_131',
    });
    const chromeTls = parseTlsClientHello(chromeBytes, 't');
    expect(chromeTls).not.toBeNull();
    expect(chromeTls!.sni).toBe('api.github.com');
    expect(chromeTls!.alpn).toEqual(['h2', 'http/1.1']);
    expect(chromeTls!.looksLikeBrowser).toBe(true);
    expect(chromeTls!.ja4.startsWith('t13d15')).toBe(true);

    const nonBrowserBytes = buildTlsClientHelloBytes({
      sni: 'dns.quad9.net',
      alpn: ['dot'],
      browserProfile: 'minimal_nonbrowser',
    });
    const nonBrowserTls = parseTlsClientHello(nonBrowserBytes, 't');
    expect(nonBrowserTls!.looksLikeBrowser).toBe(false);
    expect(nonBrowserTls!.ja4).not.toBe(chromeTls!.ja4);

    // Strict JA4 filter accepts raw Chrome bytes and rejects raw non-browser bytes (zero protocol-name lookup!)
    const allowRes = evaluateDpiFirewall({
      dpi: { ...GFW_CLASS_DPI_PROFILE, activeProbing: false },
      protocol: 'TCP',
      payload: '',
      dstPort: 443,
      wireBytes: chromeBytes,
      transportOverride: 'TCP',
    });
    expect(allowRes.action).toBe('ALLOW');

    const blockRes = evaluateDpiFirewall({
      dpi: { ...GFW_CLASS_DPI_PROFILE, activeProbing: false },
      protocol: 'TCP',
      payload: '',
      dstPort: 853,
      wireBytes: nonBrowserBytes,
      transportOverride: 'TCP',
    });
    expect(blockRes.action).toBe('DROP');
    expect(blockRes.ruleTriggered).toBe('DPI_JA4_MISMATCH');
  });

  it('executes exact USENIX Security 2023 Popcount + Exemptions #1-#5 dynamically on raw bytes (not hardcoded!)', () => {
    const rawSs = synthesizeProtocolWireFrame({ protocol: 'SHADOWSOCKS', payload: 'secret', dstPort: 8388 }).bytes;
    const stats = computeByteStats(rawSs);
    expect(stats.avgPopcount).toBeGreaterThanOrEqual(3.4);
    expect(stats.avgPopcount).toBeLessThanOrEqual(4.6);

    const baseDpi = { ...GFW_CLASS_DPI_PROFILE, ja4StrictFilter: false, activeProbing: false };

    // 1. Raw uniform ciphertext triggers USENIX '23 detector -> RST_INJECT
    const caught = evaluateDpiFirewall({
      dpi: baseDpi,
      protocol: 'TCP',
      payload: '',
      dstPort: 8388,
      wireBytes: rawSs,
      transportOverride: 'TCP',
    });
    expect(caught.action).toBe('RST_INJECT');
    expect(caught.ruleTriggered).toBe('DPI_HIGH_ENTROPY');

    // 2. Prepending 6 printable ASCII bytes ("HELLO!") to the EXACT SAME ciphertext satisfies USENIX Ex2 -> ALLOW!
    const prefixed = new Uint8Array(6 + rawSs.length);
    prefixed.set(new TextEncoder().encode('HELLO!'), 0);
    prefixed.set(rawSs, 6);
    const bypassed = evaluateDpiFirewall({
      dpi: baseDpi,
      protocol: 'TCP',
      payload: '',
      dstPort: 8388,
      wireBytes: prefixed,
      transportOverride: 'TCP',
    });
    expect(bypassed.action).toBe('ALLOW');

    // 3. Tightening user-editable USENIX Ex2 parameter (`firstNPrintable: 12`) catches the exact same 6-byte prefixed packet!
    const tightened = evaluateDpiFirewall({
      dpi: { ...baseDpi, usenix: { ...DEFAULT_USENIX_CONFIG, firstNPrintable: 12 } },
      protocol: 'TCP',
      payload: '',
      dstPort: 8388,
      wireBytes: prefixed,
      transportOverride: 'TCP',
    });
    expect(tightened.action).toBe('RST_INJECT');
  });

  it('performs real Active Probing against target HostNode config and dynamically blackholes exposed proxies', () => {
    const lab = createGfwDpiLabPreset();
    const vpsWithDecoy = lab.nodes.find((n) => n.id === 'gfw-overseas-vps')!;
    const vpsWithoutDecoy = {
      ...vpsWithDecoy,
      serviceConfig: undefined,
      tlsCert: undefined,
      services: [{ port: 443, protocol: 'TCP' as const, service: 'raw-proxy', state: 'OPEN' as const, banner: '' }],
    };

    // With genuine HTTPS decoy route -> survives Active Probing
    const ok = evaluateDpiFirewall({
      firewallNodeId: 'fw-probe-test',
      dpi: GFW_CLASS_DPI_PROFILE,
      protocol: 'VLESS',
      payload: 'stream',
      sniHost: 'cdn.cloudflare.net',
      dstPort: 443,
      targetNode: vpsWithDecoy,
      tick: 10,
      stateless: false,
    });
    expect(ok.action).toBe('ALLOW');

    // Without decoy route/cert -> REAL Active Probing exposes VLESS server & blackholes 198.51.200.1:443!
    const exposed = evaluateDpiFirewall({
      firewallNodeId: 'fw-probe-test',
      dpi: GFW_CLASS_DPI_PROFILE,
      protocol: 'VLESS',
      payload: 'stream',
      sniHost: 'cdn.cloudflare.net',
      dstPort: 443,
      targetNode: vpsWithoutDecoy,
      tick: 12,
      stateless: false,
    });
    expect(exposed.action).toBe('DROP');
    expect(exposed.ruleTriggered).toBe('DPI_ACTIVE_PROBE_FAIL');
    expect(getDpiBlackholeEntries('fw-probe-test', 15)).toHaveLength(1);

    // Subsequent packet to blackholed IP:port is immediately dropped by dynamic blackhole
    const blackholed = evaluateDpiFirewall({
      firewallNodeId: 'fw-probe-test',
      dpi: GFW_CLASS_DPI_PROFILE,
      protocol: 'HTTPS',
      payload: 'normal',
      sniHost: 'cdn.cloudflare.net',
      dstPort: 443,
      targetNode: vpsWithDecoy,
      tick: 20,
      stateless: false,
    });
    expect(blackholed.action).toBe('DROP');
    expect(blackholed.ruleTriggered).toBe('DPI_DYNAMIC_BLACKHOLE');
  });

  it('supports unlimited custom byte-offset hex rules (with ?? wildcards) and sandboxed custom JS DPI scripts', () => {
    const awgBytes = synthesizeProtocolWireFrame({ protocol: 'AMNEZIAWG', payload: 'tunnel', dstPort: 51820 }).bytes;
    expect(matchHexAtOffset(awgBytes, 0, '41??472d')).toBe(true);

    // Custom byte-offset rule catches AmneziaWG's "AWG-" header
    const customRuleDpi = {
      ...GFW_CLASS_DPI_PROFILE,
      ja4StrictFilter: false,
      activeProbing: false,
      customRules: [
        {
          id: 'r-awg',
          name: 'Catch AmneziaWG Header',
          enabled: true,
          priority: 1,
          transport: 'UDP' as const,
          byteOffset: 0,
          hexPattern: '41??472d',
          action: 'BLACKHOLE_DST' as const,
        },
      ],
    };
    const caughtAwg = evaluateDpiFirewall({
      firewallNodeId: 'fw-custom',
      dpi: customRuleDpi,
      protocol: 'AMNEZIAWG',
      payload: 'tunnel',
      dstPort: 51820,
      tick: 5,
      stateless: false,
    });
    expect(caughtAwg.action).toBe('DROP');
    expect(caughtAwg.ruleTriggered).toBe('CUSTOM_DPI:Catch AmneziaWG Header');

    // Sandboxed JS DPI inspector catches Mieru's "MI" magic prefix dynamically
    const jsScript = `if (bytes[0] === 0x4d && bytes[1] === 0x49) return { action: 'RST_INJECT', reason: 'Caught Mieru via JS' }; return { action: 'ALLOW' };`;
    expect(validateCustomDpiScript(jsScript).ok).toBe(true);
    const caughtMieru = evaluateDpiFirewall({
      dpi: { ...GFW_CLASS_DPI_PROFILE, ja4StrictFilter: false, activeProbing: false, customScript: jsScript },
      protocol: 'MIERU',
      payload: 'mux',
      dstPort: 8443,
    });
    expect(caughtMieru.action).toBe('RST_INJECT');
    expect(caughtMieru.ruleTriggered).toBe('DPI_CUSTOM_SCRIPT');

    // Sandbox rejects malicious host-escape tokens
    expect(validateCustomDpiScript('return globalThis.fetch("http://evil")').ok).toBe(false);
    expect(validateCustomDpiScript('return ({}).constructor.constructor("return 1")()').ok).toBe(false);
  });
});
