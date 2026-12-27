import { SimPacket } from './types';
import { buildIpv6PacketBytes } from './pcapIpv6';
import {
  buildIcmpTimeExceeded,
  buildOspfHello,
  buildWirePayload,
  internetChecksum,
  parseIpv4,
} from './pcapPayloads';

export { internetChecksum };

function parseMac(mac: string): Uint8Array {
  const parts = String(mac || '02:00:00:00:00:01').split(':');
  const out = new Uint8Array(6);
  for (let i = 0; i < 6; i++) {
    out[i] = parseInt(parts[i] || '00', 16) & 0xff;
  }
  return out;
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
  if (flagsStr === undefined || flagsStr === '') return 0x18;
  const f = flagsStr.trim().toUpperCase();
  if (f === 'NONE' || f === 'NULL' || f === '0') return 0x00;
  let bits = 0;
  if (f.includes('FIN')) bits |= 0x01;
  if (f.includes('SYN')) bits |= 0x02;
  if (f.includes('RST')) bits |= 0x04;
  if (f.includes('PSH')) bits |= 0x08;
  if (f.includes('ACK')) bits |= 0x10;
  if (f.includes('URG')) bits |= 0x20;
  if (f.includes('ECE')) bits |= 0x40;
  if (f.includes('CWR')) bits |= 0x80;
  return bits;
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
  const eth = buildEthernetHeader(isReply ? dstMac : BROADCAST_MAC, srcMac, 0x0806, pkt.vlanTag);
  const arp = new Uint8Array(28);
  const dv = new DataView(arp.buffer);
  dv.setUint16(0, 1);
  dv.setUint16(2, 0x0800);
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
  const lastColon = natTranslatedIp.lastIndexOf(':');
  const isBracketV6 = natTranslatedIp.startsWith('[');
  if (isBracketV6) {
    const close = natTranslatedIp.indexOf(']');
    if (close > 0) {
      const ipPart = natTranslatedIp.slice(1, close);
      const portPart = natTranslatedIp.slice(close + 2);
      const parsedPort = portPart ? parseInt(portPart, 10) : NaN;
      return {
        ip: ipPart || fallbackIp,
        port: Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : fallbackPort,
      };
    }
  }
  if (lastColon > 0 && !natTranslatedIp.slice(0, lastColon).includes(':')) {
    const ipPart = natTranslatedIp.slice(0, lastColon);
    const parsedPort = parseInt(natTranslatedIp.slice(lastColon + 1), 10);
    return {
      ip: ipPart || fallbackIp,
      port: Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : fallbackPort,
    };
  }
  return { ip: natTranslatedIp || fallbackIp, port: fallbackPort };
}

const UDP_PROTOCOLS = new Set([
  'UDP', 'DNS', 'DHCP', 'CoAP', 'QUIC', 'HTTP3', 'WIREGUARD', 'AMNEZIAWG', 'HYSTERIA2', 'TUIC', 'VXLAN',
]);

function buildIpFrame(pkt: SimPacket, seqIndex: number): Uint8Array {
  const srcMac = parseMac(pkt.srcMac);
  const dstMac = parseMac(pkt.dstMac);
  const natEndpoint = parseNatEndpoint(pkt.natTranslatedIp, pkt.srcIp, pkt.srcPort);
  const srcIp = parseIpv4(natEndpoint.ip);
  const effectiveSrcPort = natEndpoint.port;
  const dstIp = parseIpv4(pkt.dstIp);
  const payload = buildWirePayload(pkt, seqIndex);

  const isIcmp = pkt.protocol === 'ICMP';
  const isOspf = pkt.protocol === 'OSPF';
  const isGre = pkt.protocol === 'GRE';
  const isIpsec = pkt.protocol === 'IPSEC';
  const isUdp = UDP_PROTOCOLS.has(pkt.protocol);
  const ipProto = isIcmp ? 1 : isOspf ? 89 : isGre ? 47 : isIpsec ? 50 : isUdp ? 17 : 6;

  let l4: Uint8Array;
  if (isIcmp) {
    const ttlExceeded =
      pkt.blockReason?.startsWith('TTL_EXCEEDED') ||
      /TIME EXCEEDED|TTL/.test(pkt.phaseLabel?.toUpperCase() || '');
    if (ttlExceeded) {
      l4 = buildIcmpTimeExceeded(srcIp, dstIp, seqIndex);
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
  } else if (isGre) {
    // RFC 2784 GRE (Protocol Type 0x0800) wrapping a valid inner IPv4 packet so Wireshark dissects cleanly.
    const innerIp = new Uint8Array(20 + payload.length);
    const innerDv = new DataView(innerIp.buffer);
    innerIp[0] = 0x45;
    innerDv.setUint16(2, Math.min(65535, innerIp.length));
    innerDv.setUint16(4, (0x6772 + seqIndex) & 0xffff);
    innerDv.setUint16(6, 0x4000);
    innerIp[8] = 64;
    innerIp[9] = 59; // IPv4 No Next Header / raw inner payload
    innerIp.set(srcIp, 12);
    innerIp.set(dstIp, 16);
    innerDv.setUint16(10, internetChecksum(innerIp.subarray(0, 20)));
    innerIp.set(payload, 20);
    l4 = new Uint8Array(4 + innerIp.length);
    l4[2] = 0x08;
    l4[3] = 0x00;
    l4.set(innerIp, 4);
  } else if (isIpsec) {
    // RFC 4303 IPsec ESP: 8B header (SPI + Seq) + payload + 4B-aligned padding + 2B trailer + 12B ICV.
    const padLen = (4 - ((payload.length + 2) % 4)) % 4;
    const icvLen = 12;
    l4 = new Uint8Array(8 + payload.length + padLen + 2 + icvLen);
    const dv = new DataView(l4.buffer);
    dv.setUint32(0, 0x10203040);
    dv.setUint32(4, (seqIndex + 1) >>> 0);
    l4.set(payload, 8);
    for (let i = 0; i < padLen; i += 1) l4[8 + payload.length + i] = i + 1;
    l4[8 + payload.length + padLen] = padLen;
    l4[8 + payload.length + padLen + 1] = 59; // Next Header: No Next Header
    for (let i = 0; i < icvLen; i += 1) {
      l4[8 + payload.length + padLen + 2 + i] = (0xa5 ^ (seqIndex + i * 17)) & 0xff;
    }
  } else if (isUdp) {
    l4 = new Uint8Array(8 + payload.length);
    const dv = new DataView(l4.buffer);
    dv.setUint16(0, effectiveSrcPort & 0xffff);
    dv.setUint16(2, (pkt.dstPort ?? 53) & 0xffff);
    dv.setUint16(4, Math.min(65535, l4.length));
    l4.set(payload, 8);
    const csum = internetChecksum(l4, pseudoHeaderSum(srcIp, dstIp, 17, l4.length));
    dv.setUint16(6, csum === 0 ? 0xffff : csum);
  } else {
    l4 = new Uint8Array(20 + payload.length);
    const dv = new DataView(l4.buffer);
    dv.setUint16(0, effectiveSrcPort & 0xffff);
    dv.setUint16(2, (pkt.dstPort ?? 443) & 0xffff);
    dv.setUint32(4, (pkt.seqNum ?? 1000 + seqIndex * 100) >>> 0);
    dv.setUint32(8, (pkt.ackNum ?? 0) >>> 0);
    l4[12] = 0x50;
    l4[13] = parseTcpFlags(pkt.tcpFlags);
    dv.setUint16(14, Math.min(65535, Math.max(0, pkt.windowSize ?? 65535)));
    l4.set(payload, 20);
    const csum = internetChecksum(l4, pseudoHeaderSum(srcIp, dstIp, 6, l4.length));
    dv.setUint16(16, csum);
  }

  const ipHdr = new Uint8Array(20);
  const ipDv = new DataView(ipHdr.buffer);
  ipHdr[0] = 0x45;
  ipHdr[1] = 0x00;
  ipDv.setUint16(2, Math.min(65535, 20 + l4.length));
  ipDv.setUint16(4, (0x4e53 + seqIndex) & 0xffff);
  ipDv.setUint16(6, 0x4000);
  ipHdr[8] = Math.max(0, Math.min(255, pkt.ttl ?? 64));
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
  if (pkt.protocol === 'ARP') return buildArpFrame(pkt);
  if (pkt.srcIp.includes(':') || pkt.dstIp.includes(':')) {
    const srcMac = parseMac(pkt.srcMac);
    const dstMac = parseMac(pkt.dstMac);
    const payload = buildWirePayload(pkt, seqIndex);
    const natEndpoint = parseNatEndpoint(pkt.natTranslatedIp, pkt.srcIp, pkt.srcPort);
    const ttlExceeded =
      Boolean(pkt.blockReason?.startsWith('TTL_EXCEEDED')) ||
      /TIME EXCEEDED|TTL/.test(pkt.phaseLabel?.toUpperCase() || '');
    const ipv6Bytes = buildIpv6PacketBytes({
      srcIpv6: natEndpoint.ip,
      dstIpv6: pkt.dstIp,
      ttl: pkt.ttl ?? 64,
      protocol: pkt.protocol,
      srcPort: natEndpoint.port,
      dstPort: pkt.dstPort,
      tcpFlagsBits: parseTcpFlags(pkt.tcpFlags),
      seqNum: pkt.seqNum ?? 1000 + seqIndex * 100,
      ackNum: pkt.ackNum ?? 0,
      windowSize: pkt.windowSize ?? 65535,
      isReply: pkt.isReply,
      ttlExceeded,
      seqIndex,
      payload,
      internetChecksum,
    });
    const eth = buildEthernetHeader(dstMac, srcMac, 0x86dd, pkt.vlanTag);
    const frame = new Uint8Array(eth.length + ipv6Bytes.length);
    frame.set(eth, 0);
    frame.set(ipv6Bytes, eth.length);
    return frame;
  }
  return buildIpFrame(pkt, seqIndex);
}

/**
 * Exports captured NetSketch SimPackets into a standard Libpcap 2.4 binary (.pcap) file.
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
  gdv.setUint32(0, 0xa1b2c3d4, true);
  gdv.setUint16(4, 2, true);
  gdv.setUint16(6, 4, true);
  gdv.setInt32(8, 0, true);
  gdv.setUint32(12, 0, true);
  gdv.setUint32(16, 65535, true);
  gdv.setUint32(20, 1, true);

  let offset = 24;
  for (const r of records) {
    out.set(r.header, offset);
    offset += 16;
    out.set(r.frame, offset);
    offset += r.frame.length;
  }
  return out;
}
