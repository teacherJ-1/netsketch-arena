import { sha256 } from '@noble/hashes/sha2.js';

const td = new TextDecoder('utf-8', { fatal: false });
const te = new TextEncoder();

export interface WireByteStats {
  length: number;
  shannonEntropy: number;
  /** Exact Hamming weight (1-bits per byte, 0..8) — core metric of USENIX Security '23 Wu et al. */
  avgPopcount: number;
  printableRatio: number;
  firstNPrintableCount: number;
  maxContiguousPrintable: number;
}

export interface ParsedTlsInfo {
  isTlsRecord: boolean;
  isClientHello: boolean;
  tlsVersion: string;
  sni: string | null;
  alpn: string[];
  cipherCount: number;
  extensionCount: number;
  /** Real computed JA4-style fingerprint: `<proto><ver><sni><cc><ee><alpn>_<cipherHash>_<extHash>` */
  ja4: string;
  looksLikeBrowser: boolean;
}

export interface ParsedQuicInfo {
  isQuicLongHeader: boolean;
  versionHex: string;
  embeddedTls: ParsedTlsInfo | null;
}

const POPCOUNT_LUT = new Uint8Array(256);
for (let i = 0; i < 256; i += 1) {
  let x = i;
  let c = 0;
  while (x > 0) {
    c += x & 1;
    x >>= 1;
  }
  POPCOUNT_LUT[i] = c;
}

function isPrintableAscii(b: number): boolean {
  return b >= 0x20 && b <= 0x7e;
}

function shortSha256Hex(str: string): string {
  const h = sha256(te.encode(str));
  return Array.from(h.slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function computeByteStats(bytes: Uint8Array): WireByteStats {
  const len = bytes.length;
  if (len === 0) {
    return { length: 0, shannonEntropy: 0, avgPopcount: 0, printableRatio: 0, firstNPrintableCount: 0, maxContiguousPrintable: 0 };
  }
  const freq = new Uint32Array(256);
  let totalBits = 0;
  let printable = 0;
  let firstContig = 0;
  let stillLeading = true;
  let curRun = 0;
  let maxRun = 0;

  for (let i = 0; i < len; i += 1) {
    const b = bytes[i]!;
    freq[b] = (freq[b] ?? 0) + 1;
    totalBits += POPCOUNT_LUT[b] ?? 0;
    if (isPrintableAscii(b)) {
      printable += 1;
      if (stillLeading) firstContig += 1;
      curRun += 1;
      if (curRun > maxRun) maxRun = curRun;
    } else {
      stillLeading = false;
      curRun = 0;
    }
  }

  let entropy = 0;
  for (let b = 0; b < 256; b += 1) {
    const c = freq[b] ?? 0;
    if (c > 0) {
      const p = c / len;
      entropy -= p * Math.log2(p);
    }
  }

  return {
    length: len,
    shannonEntropy: Math.round(entropy * 1000) / 1000,
    avgPopcount: Math.round((totalBits / len) * 1000) / 1000,
    printableRatio: Math.round((printable / len) * 1000) / 1000,
    firstNPrintableCount: firstContig,
    maxContiguousPrintable: maxRun,
  };
}

/**
 * Pure binary TLS ClientHello parser & JA4 fingerprint generator.
 * Extracts SNI (ext 0x0000), ALPN (ext 0x0010), CipherSuites, and Extensions strictly from raw bytes.
 */
export function parseTlsClientHello(bytes: Uint8Array, transportProto: 't' | 'q' = 't'): ParsedTlsInfo | null {
  if (bytes.length < 44) return null;
  // TLS Handshake record: 0x16, version 0x03 (0x00..0x04)
  if (bytes[0] !== 0x16 || bytes[1] !== 0x03 || (bytes[2] ?? 9) > 0x04) return null;
  const recLen = ((bytes[3] ?? 0) << 8) | (bytes[4] ?? 0);
  if (recLen < 38 || bytes[5] !== 0x01) {
    return {
      isTlsRecord: true,
      isClientHello: false,
      tlsVersion: '12',
      sni: null,
      alpn: [],
      cipherCount: 0,
      extensionCount: 0,
      ja4: '',
      looksLikeBrowser: false,
    };
  }

  let off = 5 + 4 + 2 + 32; // record(5) + handshakeHdr(4) + legacyVer(2) + clientRandom(32)
  if (off >= bytes.length) return null;
  const sidLen = bytes[off++] ?? 0;
  off += sidLen;
  if (off + 2 > bytes.length) return null;

  const csLen = ((bytes[off] ?? 0) << 8) | (bytes[off + 1] ?? 0);
  off += 2;
  const cipherIds: number[] = [];
  for (let i = 0; i + 1 < csLen && off + 1 < bytes.length; i += 2) {
    cipherIds.push(((bytes[off] ?? 0) << 8) | (bytes[off + 1] ?? 0));
    off += 2;
  }
  if (off >= bytes.length) return null;
  const compLen = bytes[off++] ?? 0;
  off += compLen;

  let sni: string | null = null;
  const alpn: string[] = [];
  const extIds: number[] = [];
  let isTls13 = false;

  if (off + 2 <= bytes.length) {
    const extTotal = ((bytes[off] ?? 0) << 8) | (bytes[off + 1] ?? 0);
    off += 2;
    const end = Math.min(bytes.length, off + extTotal);
    while (off + 4 <= end) {
      const extType = ((bytes[off] ?? 0) << 8) | (bytes[off + 1] ?? 0);
      const extLen = ((bytes[off + 2] ?? 0) << 8) | (bytes[off + 3] ?? 0);
      off += 4;
      const extEnd = Math.min(end, off + extLen);
      extIds.push(extType);

      if (extType === 0x0000 && off + 5 <= extEnd) {
        // SNI extension
        const nameLen = ((bytes[off + 3] ?? 0) << 8) | (bytes[off + 4] ?? 0);
        if (off + 5 + nameLen <= extEnd) {
          sni = td.decode(bytes.slice(off + 5, off + 5 + nameLen));
        }
      } else if (extType === 0x0010 && off + 2 <= extEnd) {
        // ALPN extension
        let aOff = off + 2;
        while (aOff < extEnd) {
          const l = bytes[aOff++] ?? 0;
          if (l > 0 && aOff + l <= extEnd) {
            alpn.push(td.decode(bytes.slice(aOff, aOff + l)));
            aOff += l;
          } else {
            break;
          }
        }
      } else if (extType === 0x002b) {
        for (let k = off + 1; k + 1 < extEnd; k += 2) {
          if (bytes[k] === 0x03 && bytes[k + 1] === 0x04) isTls13 = true;
        }
      }
      off = extEnd;
    }
  }

  const ver = isTls13 ? '13' : '12';
  const sniFlag = sni ? 'd' : 'i';
  const cc = String(Math.min(99, cipherIds.length)).padStart(2, '0');
  const ee = String(Math.min(99, extIds.length)).padStart(2, '0');
  const firstAlpn = alpn[0] ? `${alpn[0][0] ?? '0'}${alpn[0][alpn[0].length - 1] ?? '0'}` : '00';
  const cHash = shortSha256Hex([...cipherIds].sort((a, b) => a - b).join(','));
  const eHash = shortSha256Hex([...extIds].sort((a, b) => a - b).join(','));
  const ja4 = `${transportProto}${ver}${sniFlag}${cc}${ee}${firstAlpn}_${cHash}_${eHash}`;
  const looksLikeBrowser = cipherIds.length >= 10 && extIds.length >= 5 && (alpn.includes('h2') || alpn.includes('h3'));

  return {
    isTlsRecord: true,
    isClientHello: true,
    tlsVersion: ver,
    sni,
    alpn,
    cipherCount: cipherIds.length,
    extensionCount: extIds.length,
    ja4,
    looksLikeBrowser,
  };
}

/** Pure binary RFC 9000 QUIC Long Header parser. */
export function parseQuicInitial(bytes: Uint8Array): ParsedQuicInfo | null {
  if (bytes.length < 24) return null;
  if ((bytes[0]! & 0xc0) !== 0xc0) return null;
  const verHex = Array.from(bytes.slice(1, 5), (b) => b.toString(16).padStart(2, '0')).join('');
  if (verHex !== '00000001' && verHex !== '6b3343cf') return null;
  // Locate embedded TLS ClientHello record (`16 03 01`) inside QUIC Initial payload
  let embeddedTls: ParsedTlsInfo | null = null;
  for (let i = 5; i < Math.min(bytes.length - 44, 64); i += 1) {
    if (bytes[i] === 0x16 && bytes[i + 1] === 0x03 && bytes[i + 2] === 0x01) {
      embeddedTls = parseTlsClientHello(bytes.slice(i), 'q');
      break;
    }
  }
  return { isQuicLongHeader: true, versionHex: verHex, embeddedTls };
}

/** Pure binary HTTP/1.x request header & Host extractor. */
export function parseHttpHostHeader(bytes: Uint8Array): { isHttp: boolean; host: string | null } {
  const head = td.decode(bytes.slice(0, Math.min(bytes.length, 512)));
  const isHttp = /^(GET|POST|HEAD|PUT|DELETE|OPTIONS|CONNECT)\s+\S+\s+HTTP\/1\.[01]/i.test(head);
  if (!isHttp) return { isHttp: false, host: null };
  const m = /\r?\nHost:\s*([^\r\n:]+)/i.exec(head);
  return { isHttp: true, host: m?.[1]?.trim().toLowerCase() ?? null };
}

/** Pure binary RFC 1035 DNS wire query parser. */
export function parseDnsWireQuery(bytes: Uint8Array, transport: string, dstPort: number): { isDns: boolean; qname: string | null } {
  if (transport !== 'UDP' || dstPort !== 53 || bytes.length < 17) return { isDns: false, qname: null };
  const qdcount = ((bytes[4] ?? 0) << 8) | (bytes[5] ?? 0);
  if (qdcount < 1 || qdcount > 8) return { isDns: false, qname: null };
  const labels: string[] = [];
  let off = 12;
  while (off < bytes.length && labels.length < 16) {
    const l = bytes[off++] ?? 0;
    if (l === 0) break;
    if (l > 63 || off + l > bytes.length) return { isDns: false, qname: null };
    labels.push(td.decode(bytes.slice(off, off + l)));
    off += l;
  }
  return labels.length > 0 ? { isDns: true, qname: labels.join('.') } : { isDns: false, qname: null };
}

/** Matches a hex pattern (with optional `??` byte wildcards) at an exact byte offset. */
export function matchHexAtOffset(bytes: Uint8Array, offset: number, hexPattern: string): boolean {
  const clean = hexPattern.replace(/\s+/g, '').toLowerCase();
  if (clean.length < 2 || clean.length % 2 !== 0) return false;
  const patLen = clean.length / 2;
  if (offset < 0 || offset + patLen > bytes.length) return false;
  for (let i = 0; i < patLen; i += 1) {
    const tok = clean.slice(i * 2, i * 2 + 2);
    if (tok === '??') continue;
    const expected = parseInt(tok, 16);
    if (Number.isNaN(expected) || bytes[offset + i] !== expected) return false;
  }
  return true;
}
