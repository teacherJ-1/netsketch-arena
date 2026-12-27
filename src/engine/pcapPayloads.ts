import { SimPacket } from './types';
import { ipv6StringToBytes } from './pcapIpv6';

const te = new TextEncoder();

export function parseIpv4(ip: string): Uint8Array {
  const parts = String(ip || '127.0.0.1').split('.');
  const out = new Uint8Array(4);
  for (let i = 0; i < 4; i++) {
    out[i] = parseInt(parts[i] || '0', 10) & 0xff;
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Standard RFC 1071 16-bit one's-complement Internet Checksum */
export function internetChecksum(buf: Uint8Array, extraPseudoSum = 0): number {
  let sum = extraPseudoSum;
  for (let i = 0; i < buf.length - 1; i += 2) {
    sum += ((buf[i] ?? 0) << 8) | (buf[i + 1] ?? 0);
  }
  if (buf.length % 2 === 1) {
    sum += (buf[buf.length - 1] ?? 0) << 8;
  }
  while (sum >>> 16) {
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  return ~sum & 0xffff;
}

function encodeDnsQname(domain: string): Uint8Array {
  const clean = domain.trim().replace(/\.$/, '') || 'example.internal';
  const labels = clean.split('.').filter(Boolean);
  const bytes: number[] = [];
  for (const label of labels) {
    const encoded = te.encode(label).subarray(0, 63);
    bytes.push(encoded.length);
    for (let i = 0; i < encoded.length; i++) bytes.push(encoded[i] ?? 0);
  }
  bytes.push(0);
  return new Uint8Array(bytes);
}

const DNS_QTYPE_MAP: Record<string, number> = { A: 1, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 };

/** RFC 1035 DNS message builder (12-byte header + QNAME + typed Answer RR: A/AAAA/CNAME/MX/TXT). */
export function buildDnsPayload(pkt: SimPacket, seqIndex: number): Uint8Array {
  const phase = (pkt.phaseLabel || '').toUpperCase();
  const isResp =
    Boolean(pkt.isReply) ||
    phase.includes('RESP') ||
    phase.includes('ANSWER') ||
    /ADDRESS:|RESOLVED|->\s*\d+\.\d+\.\d+\.\d+/i.test(pkt.plaintext || '');
  const qnameRaw =
    pkt.wirePacket?.l7?.dns?.qname ||
    pkt.plaintext.match(/\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/i)?.[1] ||
    'api.corp.internal';
  const qname = encodeDnsQname(qnameRaw);
  const qtypeName = pkt.wirePacket?.l7?.dns?.qtype || 'A';
  const qtype = DNS_QTYPE_MAP[qtypeName] ?? 1;

  let rdata: Uint8Array = new Uint8Array(0);
  if (isResp) {
    if (qtype === 28) {
      const v6Match =
        pkt.plaintext.match(/\b([0-9a-f:]{2,}:[0-9a-f:]+)\b/i)?.[1] ||
        (pkt.srcIp.includes(':') ? pkt.srcIp : '2001:db8::1');
      rdata = ipv6StringToBytes(v6Match);
    } else if (qtype === 16) {
      const txtBytes = te.encode((pkt.plaintext || 'v=spf1 -all').slice(0, 200));
      rdata = new Uint8Array(1 + txtBytes.length);
      rdata[0] = txtBytes.length;
      rdata.set(txtBytes, 1);
    } else if (qtype === 5) {
      rdata = encodeDnsQname(`cdn.${qnameRaw}`);
    } else if (qtype === 15) {
      const mxHost = encodeDnsQname(`mail.${qnameRaw}`);
      rdata = new Uint8Array(2 + mxHost.length);
      rdata[1] = 10;
      rdata.set(mxHost, 2);
    } else {
      const ipMatch =
        pkt.plaintext.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/)?.[1] ||
        (pkt.srcIp.includes(':') ? '127.0.0.1' : pkt.srcIp);
      rdata = parseIpv4(ipMatch);
    }
  }

  const ansLen = isResp ? 12 + rdata.length : 0;
  const msg = new Uint8Array(12 + qname.length + 4 + ansLen);
  const dv = new DataView(msg.buffer);
  dv.setUint16(0, (0x4e53 ^ seqIndex) & 0xffff);
  dv.setUint16(2, isResp ? 0x8180 : 0x0100);
  dv.setUint16(4, 1);
  dv.setUint16(6, isResp ? 1 : 0);
  msg.set(qname, 12);
  const qOff = 12 + qname.length;
  dv.setUint16(qOff, qtype);
  dv.setUint16(qOff + 2, 1);
  if (isResp) {
    const aOff = qOff + 4;
    msg[aOff] = 0xc0;
    msg[aOff + 1] = 0x0c;
    dv.setUint16(aOff + 2, qtype);
    dv.setUint16(aOff + 4, 1);
    dv.setUint32(aOff + 6, 300);
    dv.setUint16(aOff + 10, rdata.length);
    msg.set(rdata, aOff + 12);
  }
  return msg;
}

/** RFC 792 ICMP Type 11 (Time Exceeded) embedding original 20-byte IPv4 header + 8-byte L4 header. */
export function buildIcmpTimeExceeded(
  origSrcIp: Uint8Array,
  origDstIp: Uint8Array,
  seqIndex: number
): Uint8Array {
  const origIp = new Uint8Array(20);
  const ipDv = new DataView(origIp.buffer);
  origIp[0] = 0x45;
  ipDv.setUint16(2, 28);
  ipDv.setUint16(4, (0x4e53 + seqIndex) & 0xffff);
  origIp[8] = 1;
  origIp[9] = 1;
  origIp.set(origSrcIp, 12);
  origIp.set(origDstIp, 16);
  ipDv.setUint16(10, internetChecksum(origIp));

  const origL4 = new Uint8Array(8);
  const l4Dv = new DataView(origL4.buffer);
  origL4[0] = 8;
  l4Dv.setUint16(4, 0x1337);
  l4Dv.setUint16(6, (seqIndex + 1) & 0xffff);
  l4Dv.setUint16(2, internetChecksum(origL4));

  const icmp = new Uint8Array(8 + 20 + 8);
  const dv = new DataView(icmp.buffer);
  icmp[0] = 11;
  icmp[1] = 0;
  icmp.set(origIp, 8);
  icmp.set(origL4, 28);
  dv.setUint16(2, internetChecksum(icmp));
  return icmp;
}

/** RFC 2328 OSPFv2 Hello (Type 1): 24-byte header + 20-byte Hello body + valid RFC 1071 checksum. */
export function buildOspfHello(routerIp: Uint8Array): Uint8Array {
  const pkt = new Uint8Array(44);
  const dv = new DataView(pkt.buffer);
  pkt[0] = 2;
  pkt[1] = 1;
  dv.setUint16(2, 44);
  pkt.set(routerIp, 4);
  pkt.set([255, 255, 255, 0], 24);
  dv.setUint16(28, 10);
  pkt[30] = 0x02;
  pkt[31] = 1;
  dv.setUint32(32, 40);
  pkt.set(routerIp, 36);
  dv.setUint16(12, internetChecksum(pkt));
  return pkt;
}

/** Wraps encrypted wire bytes in a 5-byte TLS Application Data record header (RFC 8446 §5.1). */
export function wrapTlsAppDataRecord(wireBytes: Uint8Array): Uint8Array {
  const frag = wireBytes.subarray(0, 1395);
  const out = new Uint8Array(5 + frag.length);
  out[0] = 0x17;
  out[1] = 0x03;
  out[2] = 0x03;
  out[3] = (frag.length >> 8) & 0xff;
  out[4] = frag.length & 0xff;
  out.set(frag, 5);
  return out;
}

export function buildWirePayload(pkt: SimPacket, seqIndex: number): Uint8Array {
  if (pkt.protocol === 'DNS' && pkt.crypto.algorithm === 'none') {
    return buildDnsPayload(pkt, seqIndex);
  }
  if (pkt.crypto.algorithm !== 'none' && pkt.crypto.ciphertextHex) {
    const isTls13 = pkt.crypto.algorithm.startsWith('tls13');
    const iv = isTls13 ? new Uint8Array(0) : hexToBytes(pkt.crypto.ivHex || pkt.crypto.nonceHex || '');
    const tag = hexToBytes(pkt.crypto.authTagHex || '');
    const maxCtLen = Math.max(0, 1395 - iv.length - tag.length);
    const ct = hexToBytes(pkt.crypto.ciphertextHex).subarray(0, maxCtLen);
    const out = new Uint8Array(iv.length + ct.length + tag.length);
    out.set(iv, 0);
    out.set(ct, iv.length);
    out.set(tag, iv.length + ct.length);
    return pkt.protocol === 'HTTPS' ? wrapTlsAppDataRecord(out) : out;
  }
  return te.encode(pkt.plaintext || '').subarray(0, 1400);
}
