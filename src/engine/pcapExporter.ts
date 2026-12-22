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

function buildWirePayload(pkt: SimPacket): Uint8Array {
  if (pkt.crypto.algorithm !== 'none' && pkt.crypto.ciphertextHex) {
    const iv = hexToBytes(pkt.crypto.ivHex || pkt.crypto.nonceHex || '');
    const ct = hexToBytes(pkt.crypto.ciphertextHex);
    const tag = hexToBytes(pkt.crypto.authTagHex || '');
    const out = new Uint8Array(iv.length + ct.length + tag.length);
    out.set(iv, 0);
    out.set(ct, iv.length);
    out.set(tag, iv.length + ct.length);
    return out;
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

function buildArpFrame(pkt: SimPacket): Uint8Array {
  const srcMac = parseMac(pkt.srcMac);
  const dstMac = parseMac(pkt.dstMac);
  const srcIp = parseIpv4(pkt.srcIp);
  const dstIp = parseIpv4(pkt.dstIp);
  const eth = buildEthernetHeader(dstMac, srcMac, 0x0806, pkt.vlanTag);
  const arp = new Uint8Array(28);
  const dv = new DataView(arp.buffer);
  dv.setUint16(0, 1); // Ethernet
  dv.setUint16(2, 0x0800); // IPv4
  arp[4] = 6;
  arp[5] = 4;
  const phase = pkt.phaseLabel?.toUpperCase() || '';
  dv.setUint16(6, phase.includes('REPLY') || phase.includes('IS-AT') ? 2 : 1);
  arp.set(srcMac, 8);
  arp.set(srcIp, 14);
  arp.set(dstMac, 18);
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
  const payload = buildWirePayload(pkt).subarray(0, 1400);

  const isIcmp = pkt.protocol === 'ICMP';
  const isOspf = pkt.protocol === 'OSPF';
  const isUdp =
    pkt.protocol === 'UDP' || pkt.protocol === 'DNS' || pkt.protocol === 'DHCP' || pkt.protocol === 'CoAP';
  const ipProto = isIcmp ? 1 : isOspf ? 89 : isUdp ? 17 : 6;

  let l4: Uint8Array;
  if (isIcmp) {
    l4 = new Uint8Array(8 + payload.length);
    const dv = new DataView(l4.buffer);
    const ttlExceeded = pkt.blockReason?.startsWith('TTL_EXCEEDED') || /TIME EXCEEDED|TTL/.test(pkt.phaseLabel?.toUpperCase() || '');
    l4[0] = ttlExceeded ? 11 : pkt.isReply ? 0 : 8;
    l4[1] = 0;
    dv.setUint16(4, 0x1337);
    dv.setUint16(6, (seqIndex + 1) & 0xffff);
    l4.set(payload, 8);
    dv.setUint16(2, internetChecksum(l4));
  } else if (isOspf) {
    // Always construct a valid 24-byte RFC 2328 OSPFv2 Header regardless of payload length.
    l4 = new Uint8Array(24 + payload.length);
    const dv = new DataView(l4.buffer);
    l4[0] = 2; // OSPFv2 Version = 2
    l4[1] = 4; // Type = 4 (Link State Update)
    dv.setUint16(2, l4.length); // Packet Length
    l4.set(srcIp, 4); // Router ID (4 bytes)
    // Area ID = 0.0.0.0 (bytes 8.11), AuType = 0 (bytes 14.15), Auth = 0 (bytes 16.23)
    l4.set(payload, 24);
    dv.setUint16(12, internetChecksum(l4));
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
    // Real 20-byte TCP header + RFC 793 pseudo-header checksum (uses PAT port when NAT active.)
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

  // Real 20-byte IPv4 header + RFC 1071 header checksum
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

/**
 * Exports captured NetSketch SimPackets into a standard Libpcap 2.4 binary (.pcap) file
 * directly readable by Wireshark, tcpdump, and tshark.
 */
export function exportPacketsToPcap(packets: SimPacket[]): Uint8Array {
  // Sort chronologically (oldest first, matching real Wireshark capture order)
  const ordered = [...packets].sort((a, b) => a.timestamp - b.timestamp);
  const records: { header: Uint8Array; frame: Uint8Array }[] = [];
  let totalBytes = 24; // 24-byte Libpcap Global Header

  for (let i = 0; i < ordered.length; i++) {
    const pkt = ordered[i];
    if (!pkt) continue;
    const frame = pkt.protocol === 'ARP' ? buildArpFrame(pkt) : buildIpFrame(pkt, i);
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
