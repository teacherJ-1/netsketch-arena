import { SimPacket } from './types';

const te = new TextEncoder();

function parseMac(mac: string): Uint8Array {
  const parts = String(mac || '02:00:00:00:00:01').split(':');
  const out = new Uint8Array(6);
  for (let i = 0; i < 6; i++) {
    out[i] = parseInt(parts[i] || '00', 16) & 0xff;
  }
  return out;
}

function parseIpv4(ip: string): Uint8Array {
  const parts = String(ip || '127.0.0.1').split('.');
  const out = new Uint8Array(4);
  for (let i = 0; i < 4; i++) {
    out[i] = parseInt(parts[i] || '0', 10) & 0xff;
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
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

function pseudoHeaderSum(srcIp: Uint8Array, dstIp: Uint8Array, proto: number, l4Len: number): number {
  return (
    (((srcIp[0] ?? 0) << 8) | (srcIp[1] ?? 0)) +
    (((srcIp[2] ?? 0) << 8) | (srcIp[3] ?? 0)) +
    (((dstIp[0] ?? 0) << 8) | (dstIp[1] ?? 0)) +
    (((dstIp[2] ?? 0) << 8) | (dstIp[3] ?? 0)) +
    proto +
    l4Len
  );
}

function parseTcpFlags(flagsStr?: string): number {
  const f = String(flagsStr || 'PSH,ACK').toUpperCase();
  let bits = 0;
  if (f.includes('FIN')) bits |= 0x01;
  if (f.includes('SYN')) bits |= 0x02;
  if (f.includes('RST')) bits |= 0x04;
  if (f.includes('PSH')) bits |= 0x08;
  if (f.includes('ACK')) bits |= 0x10;
  if (f.includes('URG')) bits |= 0x20;
  return bits || 0x18; // default PSH+ACK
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

/** RFC 1035 DNS message builder (12-byte header + label-encoded QNAME + optional A Answer RR). */
function buildDnsPayload(pkt: SimPacket, seqIndex: number): Uint8Array {
  const phase = (pkt.phaseLabel || '').toUpperCase();
  const isResp = Boolean(pkt.isReply) || phase.includes('RESP') || phase.includes('ANSWER') || /ADDRESS:|RESOLVED|->\s*\d+\.\d+\.\d+\.\d+/i.test(pkt.plaintext || '');
  const qnameRaw =
    pkt.wirePacket?.l7?.dns?.qname ||
    pkt.plaintext.match(/\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/i)?.[1] ||
    'api.corp.internal';
  const qname = encodeDnsQname(qnameRaw);
  const qtype = DNS_QTYPE_MAP[pkt.wirePacket?.l7?.dns?.qtype || 'A'] ?? 1;

  const ansLen = isResp ? 16 : 0;
  const msg = new Uint8Array(12 + qname.length + 4 + ansLen);
  const dv = new DataView(msg.buffer);
  dv.setUint16(0, (0x4e53 ^ seqIndex) & 0xffff);
  dv.setUint16(2, isResp ? 0x8180 : 0x0100);
  dv.setUint16(4, 1); // QDCOUNT
  dv.setUint16(6, isResp ? 1 : 0); // ANCOUNT
  msg.set(qname, 12);
  const qOff = 12 + qname.length;
  dv.setUint16(qOff, qtype);
  dv.setUint16(qOff + 2, 1); // QCLASS = IN
  if (isResp) {
    const aOff = qOff + 4;
    msg[aOff] = 0xc0;
    msg[aOff + 1] = 0x0c; // Pointer to QNAME at offset 12
    dv.setUint16(aOff + 2, 1); // TYPE = A
    dv.setUint16(aOff + 4, 1); // CLASS = IN
    dv.setUint32(aOff + 6, 300); // TTL
    dv.setUint16(aOff + 10, 4); // RDLENGTH
    const ipMatch = pkt.plaintext.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/)?.[1] || pkt.srcIp;
    msg.set(parseIpv4(ipMatch), aOff + 12);
  }
  return msg;
}

/** RFC 792 ICMP Type 11 (Time Exceeded) embedding original 20-byte IPv4 header + 8-byte L4 header. */
function buildIcmpTimeExceeded(
  origSrcIp: Uint8Array,
  origDstIp: Uint8Array,
  seqIndex: number
): Uint8Array {
  const origIp = new Uint8Array(20);
  const ipDv = new DataView(origIp.buffer);
  origIp[0] = 0x45;
  ipDv.setUint16(2, 28);
  ipDv.setUint16(4, (0x4e53 + seqIndex) & 0xffff);
  origIp[8] = 1; // Expired TTL
  origIp[9] = 1; // Original ICMP
  origIp.set(origSrcIp, 12);
  origIp.set(origDstIp, 16);
  ipDv.setUint16(10, internetChecksum(origIp));

  const origL4 = new Uint8Array(8);
  const l4Dv = new DataView(origL4.buffer);
  origL4[0] = 8; // Original Echo Request
  l4Dv.setUint16(4, 0x1337);
  l4Dv.setUint16(6, (seqIndex + 1) & 0xffff);
  l4Dv.setUint16(2, internetChecksum(origL4));

  const icmp = new Uint8Array(8 + 20 + 8);
  const dv = new DataView(icmp.buffer);
  icmp[0] = 11; // Time Exceeded
  icmp[1] = 0; // TTL exceeded in transit
  icmp.set(origIp, 8);
  icmp.set(origL4, 28);
  dv.setUint16(2, internetChecksum(icmp));
  return icmp;
}

/** RFC 2328 OSPFv2 Hello (Type 1): 24-byte header + 20-byte Hello body + valid RFC 1071 checksum. */
function buildOspfHello(routerIp: Uint8Array): Uint8Array {
  const pkt = new Uint8Array(44);
  const dv = new DataView(pkt.buffer);
  pkt[0] = 2; // OSPFv2 Version
  pkt[1] = 1; // Type = 1 (Hello)
  dv.setUint16(2, 44);
  pkt.set(routerIp, 4); // Router ID
  // Area ID = 0.0.0.0 (8..11), AuType = 0 (14..15), Auth = 0 (16..23)
  pkt.set([255, 255, 255, 0], 24); // Network Mask
  dv.setUint16(28, 10); // HelloInterval = 10s
  pkt[30] = 0x02; // Options: External routing capability (E-bit)
  pkt[31] = 1; // Rtr Priority
  dv.setUint32(32, 40); // RouterDeadInterval = 40s
  pkt.set(routerIp, 36); // Designated Router
  // Backup Designated Router = 0.0.0.0 (40..43)
  dv.setUint16(12, internetChecksum(pkt));
  return pkt;
}

/** Wraps encrypted wire bytes in a 5-byte TLS Application Data record header (RFC 8446 §5.1). */
function wrapTlsAppDataRecord(wireBytes: Uint8Array): Uint8Array {
  const frag = wireBytes.subarray(0, 1395);
  const out = new Uint8Array(5 + frag.length);
  out[0] = 0x17; // Application Data
  out[1] = 0x03;
  out[2] = 0x03; // Legacy TLS 1.2 record version
  out[3] = (frag.length >> 8) & 0xff;
  out[4] = frag.length & 0xff;
  out.set(frag, 5);
  return out;
}

function buildWirePayload(pkt: SimPacket, seqIndex: number): Uint8Array {
  if (pkt.protocol === 'DNS' && pkt.crypto.algorithm === 'none') {
    return buildDnsPayload(pkt, seqIndex);
  }
  if (pkt.crypto.algorithm !== 'none' && pkt.crypto.ciphertextHex) {
    const iv = hexToBytes(pkt.crypto.ivHex || pkt.crypto.nonceHex || '');
    const ct = hexToBytes(pkt.crypto.ciphertextHex);
    const tag = hexToBytes(pkt.crypto.authTagHex || '');
    const out = new Uint8Array(iv.length + ct.length + tag.length);
    out.set(iv, 0);
    out.set(ct, iv.length);
    out.set(tag, iv.length + ct.length);
    return pkt.protocol === 'HTTPS' ? wrapTlsAppDataRecord(out) : out;
  }
  return te.encode(pkt.plaintext || '');
}

function buildEthernetHeader(
  dstMac: Uint8Array,
  srcMac: Uint8Array,
  etherType: number,
  vlanTag?: number
): Uint8Array {
  const hasVlan = typeof vlanTag === 'number' && vlanTag > 0 && vlanTag <= 4094;
  const hdr = new Uint8Array(hasVlan ? 18 : 14);
  hdr.set(dstMac, 0);
  hdr.set(srcMac, 6);
  let off = 12;
  if (hasVlan) {
    hdr[off] = 0x81;
    hdr[off + 1] = 0x00;
    hdr[off + 2] = (vlanTag! >> 8) & 0x0f;
    hdr[off + 3] = vlanTag! & 0xff;
    off += 4;
  }
  hdr[off] = (etherType >> 8) & 0xff;
  hdr[off + 1] = etherType & 0xff;
  return hdr;
}

const BROADCAST_MAC = new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
const ZERO_MAC = new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);

function buildArpFrame(pkt: SimPacket): Uint8Array {
  const srcMac = parseMac(pkt.srcMac);
  const dstMac = parseMac(pkt.dstMac);
  const srcIp = parseIpv4(pkt.srcIp);
  const dstIp = parseIpv4(pkt.dstIp);
  const phase = pkt.phaseLabel?.toUpperCase() || '';
  const isReply = phase.includes('REPLY') || phase.includes('IS-AT') || Boolean(pkt.isReply);
  // RFC 826: ARP Request uses broadcast Ethernet destination and 00:00:00:00:00:00 target hardware address.
  const eth = buildEthernetHeader(isReply ? dstMac : BROADCAST_MAC, srcMac, 0x0806, pkt.vlanTag);
  const arp = new Uint8Array(28);
  const dv = new DataView(arp.buffer);
  dv.setUint16(0, 1); // Ethernet
  dv.setUint16(2, 0x0800); // IPv4
  arp[4] = 6;
  arp[5] = 4;
  dv.setUint16(6, isReply ? 2 : 1);
  arp.set(srcMac, 8);
  arp.set(srcIp, 14);
  arp.set(isReply ? dstMac : ZERO_MAC, 18);
  arp.set(dstIp, 24);
  const frame = new Uint8Array(eth.length + arp.length);
  frame.set(eth, 0);
  frame.set(arp, eth.length);
  return frame;
}

function parseNatEndpoint(
  natTranslatedIp: string | undefined,
  fallbackIp: string,
  fallbackPort: number
): { ip: string; port: number } {
  if (!natTranslatedIp) return { ip: fallbackIp, port: fallbackPort };
  const [ipPart, portPart] = natTranslatedIp.split(':');
  const parsedPort = portPart ? parseInt(portPart, 10) : NaN;
  return {
    ip: ipPart || fallbackIp,
    port: Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : fallbackPort,
  };
}

function buildIpFrame(pkt: SimPacket, seqIndex: number): Uint8Array {
  const srcMac = parseMac(pkt.srcMac);
  const dstMac = parseMac(pkt.dstMac);
  const natEndpoint = parseNatEndpoint(pkt.natTranslatedIp, pkt.srcIp, pkt.srcPort);
  const srcIp = parseIpv4(natEndpoint.ip);
  const effectiveSrcPort = natEndpoint.port;
  const dstIp = parseIpv4(pkt.dstIp);
  const payload = buildWirePayload(pkt, seqIndex).subarray(0, 1400);

  const isIcmp = pkt.protocol === 'ICMP';
  const isOspf = pkt.protocol === 'OSPF';
  const isUdp =
    pkt.protocol === 'UDP' || pkt.protocol === 'DNS' || pkt.protocol === 'DHCP' || pkt.protocol === 'CoAP';
  const ipProto = isIcmp ? 1 : isOspf ? 89 : isUdp ? 17 : 6;

  let l4: Uint8Array;
  if (isIcmp) {
    const ttlExceeded =
      pkt.blockReason?.startsWith('TTL_EXCEEDED') ||
      /TIME EXCEEDED|TTL/.test(pkt.phaseLabel?.toUpperCase() || '');
    if (ttlExceeded) {
      l4 = buildIcmpTimeExceeded(pkt.isReply ? dstIp : srcIp, pkt.isReply ? srcIp : dstIp, seqIndex);
    } else {
      l4 = new Uint8Array(8 + payload.length);
      const dv = new DataView(l4.buffer);
      l4[0] = pkt.isReply ? 0 : 8;
      l4[1] = 0;
      dv.setUint16(4, 0x1337);
      dv.setUint16(6, (seqIndex + 1) & 0xffff);
      l4.set(payload, 8);
      dv.setUint16(2, internetChecksum(l4));
    }
  } else if (isOspf) {
    l4 = buildOspfHello(srcIp);
  } else if (isUdp) {
    l4 = new Uint8Array(8 + payload.length);
    const dv = new DataView(l4.buffer);
    dv.setUint16(0, effectiveSrcPort & 0xffff);
    dv.setUint16(2, (pkt.dstPort || 53) & 0xffff);
    dv.setUint16(4, l4.length);
    l4.set(payload, 8);
    const csum = internetChecksum(l4, pseudoHeaderSum(srcIp, dstIp, 17, l4.length));
    dv.setUint16(6, csum === 0 ? 0xffff : csum);
  } else {
    l4 = new Uint8Array(20 + payload.length);
    const dv = new DataView(l4.buffer);
    dv.setUint16(0, effectiveSrcPort & 0xffff);
    dv.setUint16(2, (pkt.dstPort || 443) & 0xffff);
    dv.setUint32(4, (pkt.seqNum ?? 1000 + seqIndex * 100) >>> 0);
    dv.setUint32(8, (pkt.ackNum ?? 0) >>> 0);
    l4[12] = 0x50; // Data offset = 5 (20 bytes)
    l4[13] = parseTcpFlags(pkt.tcpFlags);
    dv.setUint16(14, Math.min(65535, Math.max(1024, pkt.windowSize ?? 65535)));
    l4.set(payload, 20);
    const csum = internetChecksum(l4, pseudoHeaderSum(srcIp, dstIp, 6, l4.length));
    dv.setUint16(16, csum);
  }

  const ipHdr = new Uint8Array(20);
  const ipDv = new DataView(ipHdr.buffer);
  ipHdr[0] = 0x45; // IPv4, IHL=5
  ipHdr[1] = 0x00;
  ipDv.setUint16(2, 20 + l4.length);
  ipDv.setUint16(4, (0x4e53 + seqIndex) & 0xffff);
  ipDv.setUint16(6, 0x4000); // DF flag
  ipHdr[8] = Math.max(1, Math.min(255, pkt.ttl || 64));
  ipHdr[9] = ipProto;
  ipHdr.set(srcIp, 12);
  ipHdr.set(dstIp, 16);
  ipDv.setUint16(10, internetChecksum(ipHdr));

  const eth = buildEthernetHeader(dstMac, srcMac, 0x0800, pkt.vlanTag);
  const frame = new Uint8Array(eth.length + ipHdr.length + l4.length);
  frame.set(eth, 0);
  frame.set(ipHdr, eth.length);
  frame.set(l4, eth.length + ipHdr.length);
  return frame;
}

/** Builds a single Ethernet II wire frame (reused by both .pcap export and UI Hex/ASCII dump). */
export function buildPacketWireFrame(pkt: SimPacket, seqIndex = 0): Uint8Array {
  return pkt.protocol === 'ARP' ? buildArpFrame(pkt) : buildIpFrame(pkt, seqIndex);
}

/**
 * Exports captured NetSketch SimPackets into a standard Libpcap 2.4 binary (.pcap) file
 * directly readable by Wireshark, tcpdump, and tshark.
 */
export function exportPacketsToPcap(packets: SimPacket[]): Uint8Array {
  const ordered = [...packets].sort((a, b) => a.timestamp - b.timestamp);
  const records: { header: Uint8Array; frame: Uint8Array }[] = [];
  let totalBytes = 24;

  for (let i = 0; i < ordered.length; i++) {
    const pkt = ordered[i];
    if (!pkt) continue;
    const frame = buildPacketWireFrame(pkt, i);
    const recHdr = new Uint8Array(16);
    const dv = new DataView(recHdr.buffer);
    const tsSec = Math.floor(pkt.timestamp / 1000) >>> 0;
    const tsUsec = ((pkt.timestamp % 1000) * 1000) >>> 0;
    dv.setUint32(0, tsSec, true);
    dv.setUint32(4, tsUsec, true);
    dv.setUint32(8, frame.length, true);
    dv.setUint32(12, frame.length, true);
    records.push({ header: recHdr, frame });
    totalBytes += 16 + frame.length;
  }

  const out = new Uint8Array(totalBytes);
  const gdv = new DataView(out.buffer);
  // Libpcap 2.4 Little-Endian Global Header
  gdv.setUint32(0, 0xa1b2c3d4, true); // Magic
  gdv.setUint16(4, 2, true); // Major version 2
  gdv.setUint16(6, 4, true); // Minor version 4
  gdv.setInt32(8, 0, true); // thiszone
  gdv.setUint32(12, 0, true); // sigfigs
  gdv.setUint32(16, 65535, true); // snaplen
  gdv.setUint32(20, 1, true); // LINKTYPE_ETHERNET (1)

  let offset = 24;
  for (const r of records) {
    out.set(r.header, offset);
    offset += 16;
    out.set(r.frame, offset);
    offset += r.frame.length;
  }
  return out;
}
