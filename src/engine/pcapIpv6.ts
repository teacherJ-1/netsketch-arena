import { parseIpv6ToBigInt } from './ipv6';

const UDP_V6_PROTOCOLS = new Set([
  'UDP', 'DNS', 'DHCP', 'CoAP', 'QUIC', 'HTTP3', 'WIREGUARD', 'AMNEZIAWG', 'HYSTERIA2', 'TUIC', 'VXLAN',
]);

/** Converts IPv6 address (or IPv4-mapped `::ffff:a.b.c.d` when given an IPv4 string) to 16 bytes. */
export function ipv6StringToBytes(ip: string): Uint8Array {
  const out = new Uint8Array(16);
  const target = ip;
  if (!ip.includes(':') && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip.trim())) {
    const p = ip.trim().split('.').map((x) => Number(x) & 0xff);
    out[10] = 0xff;
    out[11] = 0xff;
    out[12] = p[0] ?? 0;
    out[13] = p[1] ?? 0;
    out[14] = p[2] ?? 0;
    out[15] = p[3] ?? 0;
    return out;
  }
  const val = parseIpv6ToBigInt(target) ?? 1n;
  let cur = val;
  for (let i = 15; i >= 0; i--) {
    out[i] = Number(cur & 0xffn);
    cur >>= 8n;
  }
  return out;
}

function ipv6PseudoHeaderSum(
  srcIp: Uint8Array,
  dstIp: Uint8Array,
  nextHeader: number,
  l4Len: number
): number {
  let sum = nextHeader + (l4Len >>> 16) + (l4Len & 0xffff);
  for (let i = 0; i < 16; i += 2) {
    sum += ((srcIp[i] ?? 0) << 8) | (srcIp[i + 1] ?? 0);
    sum += ((dstIp[i] ?? 0) << 8) | (dstIp[i + 1] ?? 0);
  }
  return sum;
}

/**
 * RFC 8200 IPv6 (40-byte header, EtherType 0x86DD) + RFC 4443 ICMPv6 + OSPFv3/GRE/ESP/UDP/TCP builder.
 */
export function buildIpv6PacketBytes(params: {
  srcIpv6: string;
  dstIpv6: string;
  ttl: number;
  protocol: string;
  srcPort: number;
  dstPort: number;
  tcpFlagsBits: number;
  seqNum: number;
  ackNum: number;
  windowSize: number;
  isReply?: boolean;
  ttlExceeded?: boolean;
  seqIndex: number;
  payload: Uint8Array;
  internetChecksum: (buf: Uint8Array, extraPseudoSum?: number) => number;
}): Uint8Array {
  const {
    srcIpv6,
    dstIpv6,
    ttl,
    protocol,
    srcPort,
    dstPort,
    tcpFlagsBits,
    seqNum,
    ackNum,
    windowSize,
    isReply,
    ttlExceeded,
    seqIndex,
    payload,
    internetChecksum,
  } = params;
  const srcIp = ipv6StringToBytes(srcIpv6);
  const dstIp = ipv6StringToBytes(dstIpv6);

  const isIcmp = protocol === 'ICMP';
  const isOspf = protocol === 'OSPF';
  const isGre = protocol === 'GRE';
  const isIpsec = protocol === 'IPSEC';
  const isUdp = UDP_V6_PROTOCOLS.has(protocol);
  const nextHdr = isIcmp ? 58 : isOspf ? 89 : isGre ? 47 : isIpsec ? 50 : isUdp ? 17 : 6;

  let l4: Uint8Array;
  if (isIcmp) {
    if (ttlExceeded) {
      // RFC 4443 ICMPv6 Time Exceeded (Type 3, Code 0)
      l4 = new Uint8Array(8 + Math.min(payload.length, 48));
      const dv = new DataView(l4.buffer);
      l4[0] = 3;
      l4[1] = 0;
      l4.set(payload.subarray(0, 48), 8);
      dv.setUint16(2, internetChecksum(l4, ipv6PseudoHeaderSum(srcIp, dstIp, 58, l4.length)));
    } else {
      l4 = new Uint8Array(8 + payload.length);
      const dv = new DataView(l4.buffer);
      l4[0] = isReply ? 129 : 128;
      l4[1] = 0;
      dv.setUint16(4, 0x1337);
      dv.setUint16(6, (seqIndex + 1) & 0xffff);
      l4.set(payload, 8);
      dv.setUint16(2, internetChecksum(l4, ipv6PseudoHeaderSum(srcIp, dstIp, 58, l4.length)));
    }
  } else if (isOspf) {
    // RFC 5340 OSPFv3 16-byte header + 20-byte Hello
    l4 = new Uint8Array(36);
    const dv = new DataView(l4.buffer);
    l4[0] = 3; // OSPFv3
    l4[1] = 1; // Hello
    dv.setUint16(2, 36);
    l4.set(srcIp.subarray(12, 16), 4);
    dv.setUint16(12, internetChecksum(l4, ipv6PseudoHeaderSum(srcIp, dstIp, 89, l4.length)));
  } else if (isGre) {
    l4 = new Uint8Array(4 + payload.length);
    l4[2] = 0x86;
    l4[3] = 0xdd;
    l4.set(payload, 4);
  } else if (isIpsec) {
    l4 = new Uint8Array(8 + payload.length);
    const dv = new DataView(l4.buffer);
    dv.setUint32(0, 0x10203040);
    dv.setUint32(4, (seqIndex + 1) >>> 0);
    l4.set(payload, 8);
  } else if (isUdp) {
    l4 = new Uint8Array(8 + payload.length);
    const dv = new DataView(l4.buffer);
    dv.setUint16(0, srcPort & 0xffff);
    dv.setUint16(2, (dstPort ?? 53) & 0xffff);
    dv.setUint16(4, l4.length);
    l4.set(payload, 8);
    const csum = internetChecksum(l4, ipv6PseudoHeaderSum(srcIp, dstIp, 17, l4.length));
    dv.setUint16(6, csum === 0 ? 0xffff : csum);
  } else {
    l4 = new Uint8Array(20 + payload.length);
    const dv = new DataView(l4.buffer);
    dv.setUint16(0, srcPort & 0xffff);
    dv.setUint16(2, (dstPort ?? 443) & 0xffff);
    dv.setUint32(4, seqNum >>> 0);
    dv.setUint32(8, ackNum >>> 0);
    l4[12] = 0x50;
    l4[13] = tcpFlagsBits;
    dv.setUint16(14, Math.min(65535, Math.max(0, windowSize)));
    l4.set(payload, 20);
    dv.setUint16(16, internetChecksum(l4, ipv6PseudoHeaderSum(srcIp, dstIp, 6, l4.length)));
  }

  const ipv6Hdr = new Uint8Array(40);
  const dv = new DataView(ipv6Hdr.buffer);
  dv.setUint32(0, 0x60000000);
  dv.setUint16(4, l4.length);
  ipv6Hdr[6] = nextHdr;
  ipv6Hdr[7] = Math.max(0, Math.min(255, ttl ?? 64));
  ipv6Hdr.set(srcIp, 8);
  ipv6Hdr.set(dstIp, 24);

  const out = new Uint8Array(40 + l4.length);
  out.set(ipv6Hdr, 0);
  out.set(l4, 40);
  return out;
}
