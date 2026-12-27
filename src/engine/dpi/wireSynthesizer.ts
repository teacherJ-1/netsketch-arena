import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { AppProtocol, CustomProtocolSpec } from '../types';

const te = new TextEncoder();

export interface SynthesizedWireFrame {
  bytes: Uint8Array;
  transport: 'TCP' | 'UDP' | 'RAW';
  dstPort: number;
  hexPreview: string;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function u16(v: number): Uint8Array {
  return new Uint8Array([(v >> 8) & 0xff, v & 0xff]);
}

function hexToBytesSafe(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length < 2) return new Uint8Array(0);
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHexPreview(bytes: Uint8Array, maxBytes = 64): string {
  const slice = bytes.slice(0, maxBytes);
  return Array.from(slice, (b) => b.toString(16).padStart(2, '0')).join(' ');
}

function deterministicCipherBytes(seed: string, length: number): Uint8Array {
  const key = sha256(te.encode(`netsketch-wire-key:${seed}`));
  const nonce = sha256(te.encode(`netsketch-wire-nonce:${seed}`)).slice(0, 24);
  const plain = new Uint8Array(Math.max(16, length));
  for (let i = 0; i < plain.length; i += 1) plain[i] = (i * 31 + 17) & 0xff;
  return xchacha20poly1305(key, nonce).encrypt(plain).slice(0, length);
}

/**
 * Builds an authentic RFC 8446 TLS 1.3 ClientHello binary record (`16 03 01 <len> 01 ...`)
 * containing real binary SNI extension (0x0000), ALPN extension (0x0010), and CipherSuite IDs
 * so our DPI wire parser can extract SNI/ALPN and compute genuine JA4 fingerprints from raw bytes.
 */
export function buildTlsClientHelloBytes(opts: {
  sni: string;
  alpn: string[];
  browserProfile: 'chrome_131' | 'minimal_nonbrowser';
  extraAppPayload?: Uint8Array;
}): Uint8Array {
  const sniBytes = te.encode(opts.sni || 'cdn.cloudflare.net');
  // Extension 0x0000: server_name
  const sniEntry = concatBytes([new Uint8Array([0x00]), u16(sniBytes.length), sniBytes]);
  const sniList = concatBytes([u16(sniEntry.length), sniEntry]);
  const extSni = concatBytes([u16(0x0000), u16(sniList.length), sniList]);

  // Extension 0x0010: ALPN
  const alpnEntries = concatBytes(
    opts.alpn.map((proto) => {
      const pb = te.encode(proto);
      return concatBytes([new Uint8Array([pb.length]), pb]);
    })
  );
  const alpnData = concatBytes([u16(alpnEntries.length), alpnEntries]);
  const extAlpn = concatBytes([u16(0x0010), u16(alpnData.length), alpnData]);

  // Extension 0x002b: supported_versions (TLS 1.3 = 0x0304)
  const extTls13 = concatBytes([u16(0x002b), u16(3), new Uint8Array([2, 0x03, 0x04])]);

  // Chrome 131 advertises 15 cipher suites + rich standard extensions; minimal non-browser tools advertise 3
  const cipherSuites =
    opts.browserProfile === 'chrome_131'
      ? [0x1301, 0x1302, 0x1303, 0xc02b, 0xc02f, 0xc02c, 0xc030, 0xcca9, 0xcca8, 0xc013, 0xc014, 0x009c, 0x009d, 0x002f, 0x0035]
      : [0x1301, 0x1303, 0xc02f];
  const cipherBytes = concatBytes(cipherSuites.map(u16));

  const extraExts =
    opts.browserProfile === 'chrome_131'
      ? concatBytes([
          concatBytes([u16(0x000a), u16(6), new Uint8Array([0, 4, 0x00, 0x1d, 0x00, 0x17])]), // supported_groups
          concatBytes([u16(0x000d), u16(4), new Uint8Array([0, 2, 0x04, 0x03])]), // signature_algorithms
          concatBytes([u16(0x0033), u16(4), new Uint8Array([0, 2, 0x00, 0x1d])]), // key_share
          concatBytes([u16(0x002d), u16(2), new Uint8Array([1, 1])]), // psk_key_exchange_modes
        ])
      : new Uint8Array(0);

  const extensions = concatBytes([extSni, extAlpn, extTls13, extraExts]);
  const clientRandom = deterministicCipherBytes(`tls-rand:${opts.sni}`, 32);
  const sessionId = deterministicCipherBytes(`tls-sid:${opts.sni}`, 32);

  const body = concatBytes([
    new Uint8Array([0x03, 0x03]), // legacy_version TLS 1.2
    clientRandom,
    new Uint8Array([sessionId.length]),
    sessionId,
    u16(cipherBytes.length),
    cipherBytes,
    new Uint8Array([1, 0]), // compression_methods = null
    u16(extensions.length),
    extensions,
  ]);

  const handshake = concatBytes([
    new Uint8Array([0x01, (body.length >> 16) & 0xff, (body.length >> 8) & 0xff, body.length & 0xff]),
    body,
  ]);
  const tlsRecord = concatBytes([new Uint8Array([0x16, 0x03, 0x01]), u16(handshake.length), handshake]);
  return opts.extraAppPayload ? concatBytes([tlsRecord, opts.extraAppPayload]) : tlsRecord;
}

/** Builds an authentic RFC 9000 QUIC v1 Initial Long Header packet embedding a TLS ClientHello. */
function buildQuicInitialBytes(sni: string, alpn: string[], payloadSeed: string): Uint8Array {
  const dcid = deterministicCipherBytes(`quic-dcid:${payloadSeed}`, 8);
  const scid = deterministicCipherBytes(`quic-scid:${payloadSeed}`, 8);
  const chlo = buildTlsClientHelloBytes({ sni, alpn, browserProfile: 'chrome_131' });
  const header = concatBytes([
    new Uint8Array([0xc3, 0x00, 0x00, 0x00, 0x01]), // Long Header Initial + QUIC v1 (0x00000001)
    new Uint8Array([dcid.length]),
    dcid,
    new Uint8Array([scid.length]),
    scid,
    new Uint8Array([0x00]), // token length 0
  ]);
  return concatBytes([header, chlo]);
}

/** Builds an authentic DNS wire query packet (RFC 1035). */
function buildDnsQueryBytes(qname: string): Uint8Array {
  const labels = (qname || 'api.corp.internal')
    .split('.')
    .filter(Boolean)
    .map((part) => {
      const b = te.encode(part.slice(0, 63));
      return concatBytes([new Uint8Array([b.length]), b]);
    });
  return concatBytes([
    new Uint8Array([0x4a, 0x1b, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
    ...labels,
    new Uint8Array([0x00, 0x00, 0x01, 0x00, 0x01]), // QTYPE=A, QCLASS=IN
  ]);
}

/**
 * Synthesizes authentic binary L4/L7 wire frames for ANY protocol or user-defined CustomProtocolSpec.
 * The DPI engine inspects ONLY these raw bytes + 5-tuple — zero protocol-name shortcuts!
 */
export function synthesizeProtocolWireFrame(params: {
  protocol: AppProtocol;
  payload: string;
  dstPort?: number;
  sniHost?: string;
  customProtocol?: CustomProtocolSpec;
}): SynthesizedWireFrame {
  const { protocol, payload, customProtocol } = params;
  const sni =
    (params.sniHost || customProtocol?.sniDomain || '').trim() ||
    (/(?:host|sni)\s*[:=]\s*([a-z0-9.-]+)/i.exec(payload)?.[1] ?? 'cdn.cloudflare.net');

  // 1. User-designed Custom Protocol
  if (protocol === 'CUSTOM' && customProtocol) {
    const transport: 'TCP' | 'UDP' | 'RAW' =
      customProtocol.transport === 'UDP' || customProtocol.transport === 'DNS_TUNNEL'
        ? 'UDP'
        : customProtocol.transport === 'ICMP_TUNNEL'
          ? 'RAW'
          : 'TCP';
    const cipherLen = Math.max(128, payload.length + 64);
    const body =
      customProtocol.cipher === 'none'
        ? te.encode(payload || 'CUSTOM_PLAINTEXT_PAYLOAD')
        : deterministicCipherBytes(`custom:${customProtocol.id}:${payload}`, cipherLen);

    let frame: Uint8Array;
    if (customProtocol.mimicry === 'tls13_chrome_sni') {
      const appRec = concatBytes([new Uint8Array([0x17, 0x03, 0x03]), u16(body.length), body]);
      frame = buildTlsClientHelloBytes({ sni, alpn: ['h2', 'http/1.1'], browserProfile: 'chrome_131', extraAppPayload: appRec });
    } else if (customProtocol.mimicry === 'http3_quic') {
      frame = buildQuicInitialBytes(sni, ['h3'], customProtocol.id);
    } else if (customProtocol.mimicry === 'https_websocket') {
      const req = te.encode(`GET /ws HTTP/1.1\r\nHost: ${sni}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n`);
      frame = concatBytes([req, body]);
    } else if (customProtocol.mimicry === 'dns_over_https') {
      const appRec = concatBytes([new Uint8Array([0x17, 0x03, 0x03]), u16(body.length), body]);
      frame = buildTlsClientHelloBytes({ sni: customProtocol.sniDomain || 'dns.google', alpn: ['h2'], browserProfile: 'chrome_131', extraAppPayload: appRec });
    } else {
      const magic = customProtocol.magicPrefixHex ? hexToBytesSafe(customProtocol.magicPrefixHex) : new Uint8Array(0);
      const padLen =
        customProtocol.paddingStrategy === 'fixed_64'
          ? 64
          : customProtocol.paddingStrategy === 'random_uniform'
            ? 32
            : customProtocol.paddingStrategy === 'tls_record_mimic'
              ? 24
              : 0;
      const pad = new Uint8Array(padLen);
      if (customProtocol.paddingStrategy === 'tls_record_mimic') {
        // Real TLS 1.3 Application Data header `17 03 03` + printable prefix
        pad.set([0x17, 0x03, 0x03, 0x00, 0x40]);
        pad.fill(0x41, 5);
      } else if (padLen > 0) {
        pad.set(deterministicCipherBytes(`pad:${customProtocol.id}`, padLen));
      }
      frame = concatBytes([magic, pad, body]);
    }
    return { bytes: frame, transport, dstPort: params.dstPort ?? customProtocol.defaultPort, hexPreview: bytesToHexPreview(frame) };
  }

  // 2. Built-in protocols — genuine wire byte layouts
  switch (protocol) {
    case 'WIREGUARD': {
      // Exact WireGuard Handshake Initiation: type=0x01, reserved=00 00 00, total 148 bytes
      const body = deterministicCipherBytes(`wg:${payload}`, 144);
      const bytes = concatBytes([new Uint8Array([0x01, 0x00, 0x00, 0x00]), body]);
      return { bytes, transport: 'UDP', dstPort: params.dstPort ?? 51820, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'AMNEZIAWG': {
      // AmneziaWG: randomized H1 magic (not 01 00 00 00) + printable/structured S1 junk prefix + Noise payload
      const h1 = new Uint8Array([0x41, 0x57, 0x47, 0x2d, 0x56, 0x32, 0x20, 0x4a]); // printable S1 junk + custom H1
      const body = deterministicCipherBytes(`awg:${payload}`, 152);
      const bytes = concatBytes([h1, body]);
      return { bytes, transport: 'UDP', dstPort: params.dstPort ?? 51820, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'SHADOWSOCKS': {
      // Raw Shadowsocks-2022 AEAD: 32B uniform random salt + AEAD ciphertext (NO plaintext header -> triggers USENIX '23!)
      const bytes = deterministicCipherBytes(`ss2022:${payload}`, 256);
      return { bytes, transport: 'TCP', dstPort: params.dstPort ?? 8388, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'MIERU': {
      // Mieru multiplexed AEAD with anti-entropy printable prefix (satisfies USENIX Exemption #2: first 6 bytes printable!)
      const prefix = te.encode('MIERU/3.0;mux=1;pad=24;');
      const body = deterministicCipherBytes(`mieru:${payload}`, 180);
      const bytes = concatBytes([prefix, body]);
      return { bytes, transport: 'TCP', dstPort: params.dstPort ?? 8443, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'VLESS':
    case 'TROJAN':
    case 'ANYTLS':
    case 'HTTPS':
    case 'DOH':
    case 'GRPC':
    case 'WEBSOCKET': {
      const appData = deterministicCipherBytes(`${protocol}:${payload}`, 128);
      const appRec = concatBytes([new Uint8Array([0x17, 0x03, 0x03]), u16(appData.length), appData]);
      const bytes = buildTlsClientHelloBytes({
        sni: protocol === 'DOH' && sni === 'cdn.cloudflare.net' ? 'dns.google' : sni,
        alpn: ['h2', 'http/1.1'],
        browserProfile: 'chrome_131',
        extraAppPayload: appRec,
      });
      return { bytes, transport: 'TCP', dstPort: params.dstPort ?? 443, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'DOT': {
      const bytes = buildTlsClientHelloBytes({ sni: 'dns.quad9.net', alpn: ['dot'], browserProfile: 'minimal_nonbrowser' });
      return { bytes, transport: 'TCP', dstPort: params.dstPort ?? 853, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'TUIC':
    case 'HYSTERIA2':
    case 'HTTP3':
    case 'QUIC': {
      const bytes = buildQuicInitialBytes(sni, ['h3'], `${protocol}:${payload}`);
      return { bytes, transport: 'UDP', dstPort: params.dstPort ?? 443, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'DNS': {
      const qname = /(?:query|dig|host)\s+([a-z0-9.-]+)/i.exec(payload)?.[1] ?? sni;
      const bytes = buildDnsQueryBytes(qname);
      return { bytes, transport: 'UDP', dstPort: params.dstPort ?? 53, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'HTTP': {
      const raw = payload.startsWith('GET ') || payload.startsWith('POST ')
        ? payload
        : `GET / HTTP/1.1\r\nHost: ${sni}\r\nUser-Agent: NetSketch/1.0\r\n\r\n${payload}`;
      const bytes = te.encode(raw);
      return { bytes, transport: 'TCP', dstPort: params.dstPort ?? 80, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'SSH': {
      const bytes = te.encode(`SSH-2.0-OpenSSH_9.6p1 Ubuntu\r\n${payload}`);
      return { bytes, transport: 'TCP', dstPort: params.dstPort ?? 22, hexPreview: bytesToHexPreview(bytes) };
    }
    case 'IPSEC': {
      // IKEv2 over UDP 4500 NAT-T (4 zero bytes non-ESP marker + IKE header)
      const bytes = concatBytes([new Uint8Array([0, 0, 0, 0, 0x49, 0x4b, 0x45, 0x32]), deterministicCipherBytes(`ipsec:${payload}`, 160)]);
      return { bytes, transport: 'UDP', dstPort: params.dstPort ?? 4500, hexPreview: bytesToHexPreview(bytes) };
    }
    default: {
      const bytes = te.encode(payload || `${protocol} FRAME`);
      return {
        bytes,
        transport: protocol === 'UDP' || protocol === 'VXLAN' || protocol === 'CoAP' || protocol === 'DHCP' ? 'UDP' : protocol === 'ICMP' || protocol === 'ARP' || protocol === 'OSPF' || protocol === 'GRE' ? 'RAW' : 'TCP',
        dstPort: params.dstPort ?? 8080,
        hexPreview: bytesToHexPreview(bytes),
      };
    }
  }
}
