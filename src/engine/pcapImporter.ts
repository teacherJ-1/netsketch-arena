import type { AppProtocol, HostNode, SimPacket } from './types';
import { evaluateDpiFirewall } from './dpiEngine';
import { safeRegexTest } from './dpi/dpiScriptVm';
import { isIpInCidr } from './subnet';

export interface ImportedPcapFrame {
  index: number;
  timestampMs: number;
  capturedLen: number;
  originalLen: number;
  vlanId?: number;
  ipVersion: 4 | 6 | 0;
  srcMac: string;
  dstMac: string;
  srcIp: string;
  dstIp: string;
  srcPort: number;
  dstPort: number;
  protocol: AppProtocol;
  ttl: number;
  tcpFlags?: string;
  payloadText: string;
  l7Bytes: Uint8Array;
  rawBytes: Uint8Array;
}

export interface PcapImportResult {
  ok: boolean;
  error?: string;
  linkType: number;
  frames: ImportedPcapFrame[];
}

const MAX_PCAP_BYTES = 16 * 1024 * 1024;
const td = new TextDecoder('utf-8', { fatal: false });

function fmtMac(bytes: Uint8Array, off: number): string {
  const parts: string[] = [];
  for (let i = 0; i < 6; i++) parts.push((bytes[off + i] ?? 0).toString(16).padStart(2, '0'));
  return parts.join(':');
}

function fmtIpv4(bytes: Uint8Array, off: number): string {
  return `${bytes[off] ?? 0}.${bytes[off + 1] ?? 0}.${bytes[off + 2] ?? 0}.${bytes[off + 3] ?? 0}`;
}

function fmtIpv6(bytes: Uint8Array, off: number): string {
  const groups: string[] = [];
  for (let i = 0; i < 16; i += 2) {
    const val = ((bytes[off + i] ?? 0) << 8) | (bytes[off + i + 1] ?? 0);
    groups.push(val.toString(16));
  }
  return groups.join(':');
}

function decodeTcpFlags(bits: number): string {
  const names: string[] = [];
  if (bits & 0x02) names.push('SYN');
  if (bits & 0x10) names.push('ACK');
  if (bits & 0x08) names.push('PSH');
  if (bits & 0x01) names.push('FIN');
  if (bits & 0x04) names.push('RST');
  if (bits & 0x20) names.push('URG');
  return names.join(',') || 'NONE';
}

function inferProtocol(etherType: number, ipProto: number, srcPort: number, dstPort: number): AppProtocol {
  if (etherType === 0x0806) return 'ARP';
  if (ipProto === 1 || ipProto === 58) return 'ICMP';
  if (ipProto === 47) return 'GRE';
  if (ipProto === 50) return 'IPSEC';
  if (ipProto === 89) return 'OSPF';
  const ports = [srcPort, dstPort].filter((p) => p > 0);
  if (ports.includes(53)) return 'DNS';
  if (ports.includes(67) || ports.includes(68)) return 'DHCP';
  if (ports.includes(22)) return 'SSH';
  if (ports.includes(80) || ports.includes(8080)) return 'HTTP';
  if (ports.includes(443) || ports.includes(8443)) return ipProto === 17 ? 'QUIC' : 'HTTPS';
  if (ports.includes(179)) return 'BGP';
  if (ports.includes(51820)) return 'WIREGUARD';
  return ipProto === 17 ? 'UDP' : 'TCP';
}

function decodePacketFrame(
  pkt: Uint8Array,
  linkType: number,
  index: number,
  timestampMs: number,
  origLen: number
): ImportedPcapFrame {
  let l3Off = 0;
  let etherType = 0x0800;
  let srcMac = '00:00:00:00:00:00';
  let dstMac = '00:00:00:00:00:00';
  let vlanId: number | undefined;

  if (linkType === 1 && pkt.length >= 14) {
    dstMac = fmtMac(pkt, 0);
    srcMac = fmtMac(pkt, 6);
    etherType = ((pkt[12] ?? 0) << 8) | (pkt[13] ?? 0);
    l3Off = 14;
    if ((etherType === 0x8100 || etherType === 0x88a8) && pkt.length >= 18) {
      vlanId = (((pkt[14] ?? 0) & 0x0f) << 8) | (pkt[15] ?? 0);
      etherType = ((pkt[16] ?? 0) << 8) | (pkt[17] ?? 0);
      l3Off = 18;
    }
  } else if (linkType === 113 && pkt.length >= 16) {
    // Linux cooked capture (SLL v1)
    srcMac = fmtMac(pkt, 6);
    etherType = ((pkt[14] ?? 0) << 8) | (pkt[15] ?? 0);
    l3Off = 16;
  } else if (linkType === 101 && pkt.length >= 1) {
    // Raw IP (IPv4 or IPv6)
    const ver = (pkt[0]! >> 4) & 0x0f;
    etherType = ver === 6 ? 0x86dd : 0x0800;
    l3Off = 0;
  } else if (linkType === 0 && pkt.length >= 4) {
    // BSD loopback (AF_INET=2, AF_INET6=24/28/30)
    const fam = pkt[0] || pkt[3] || 2;
    etherType = fam === 2 ? 0x0800 : 0x86dd;
    l3Off = 4;
  }

  let ipVersion: 4 | 6 | 0 = 0;
  let srcIp = '0.0.0.0';
  let dstIp = '0.0.0.0';
  let ipProto = 0;
  let ttl = 64;
  let l4Off = l3Off;
  let ipEndOff = pkt.length;

  if (etherType === 0x0806 && pkt.length >= l3Off + 28) {
    srcMac = fmtMac(pkt, l3Off + 8);
    srcIp = fmtIpv4(pkt, l3Off + 14);
    dstMac = fmtMac(pkt, l3Off + 18);
    dstIp = fmtIpv4(pkt, l3Off + 24);
    l4Off = l3Off + 28;
  } else if (etherType === 0x0800 && pkt.length >= l3Off + 20) {
    ipVersion = 4;
    const rawIhl = ((pkt[l3Off] ?? 0x45) & 0x0f) * 4;
    const ihl = rawIhl >= 20 && l3Off + rawIhl <= pkt.length ? rawIhl : 20;
    const totalLen = ((pkt[l3Off + 2] ?? 0) << 8) | (pkt[l3Off + 3] ?? 0);
    if (totalLen >= ihl && l3Off + totalLen <= pkt.length) ipEndOff = l3Off + totalLen;
    ttl = pkt[l3Off + 8] ?? 0;
    ipProto = pkt[l3Off + 9] ?? 0;
    srcIp = fmtIpv4(pkt, l3Off + 12);
    dstIp = fmtIpv4(pkt, l3Off + 16);
    l4Off = l3Off + ihl;
  } else if (etherType === 0x86dd && pkt.length >= l3Off + 40) {
    ipVersion = 6;
    const payloadLen = ((pkt[l3Off + 4] ?? 0) << 8) | (pkt[l3Off + 5] ?? 0);
    if (l3Off + 40 + payloadLen <= pkt.length) ipEndOff = l3Off + 40 + payloadLen;
    ipProto = pkt[l3Off + 6] ?? 0;
    ttl = pkt[l3Off + 7] ?? 0;
    srcIp = fmtIpv6(pkt, l3Off + 8);
    dstIp = fmtIpv6(pkt, l3Off + 24);
    l4Off = l3Off + 40;
  }

  let srcPort = 0;
  let dstPort = 0;
  let tcpFlags: string | undefined;
  let payloadOff = l4Off;

  if (ipProto === 6 && pkt.length >= l4Off + 20) {
    srcPort = ((pkt[l4Off] ?? 0) << 8) | (pkt[l4Off + 1] ?? 0);
    dstPort = ((pkt[l4Off + 2] ?? 0) << 8) | (pkt[l4Off + 3] ?? 0);
    const rawOff = (((pkt[l4Off + 12] ?? 0x50) >> 4) & 0x0f) * 4;
    const dataOff = rawOff >= 20 && l4Off + rawOff <= pkt.length ? rawOff : 20;
    tcpFlags = decodeTcpFlags(pkt[l4Off + 13] ?? 0);
    payloadOff = l4Off + dataOff;
  } else if (ipProto === 17 && pkt.length >= l4Off + 8) {
    srcPort = ((pkt[l4Off] ?? 0) << 8) | (pkt[l4Off + 1] ?? 0);
    dstPort = ((pkt[l4Off + 2] ?? 0) << 8) | (pkt[l4Off + 3] ?? 0);
    payloadOff = l4Off + 8;
  }

  const payloadBytes = payloadOff < ipEndOff ? pkt.subarray(payloadOff, ipEndOff) : new Uint8Array(0);
  const payloadText = td.decode(payloadBytes).replace(/[^\x20-\x7e\r\n\t]/g, '.').slice(0, 1024);

  return {
    index,
    timestampMs,
    capturedLen: pkt.length,
    originalLen: origLen,
    vlanId,
    ipVersion,
    srcMac,
    dstMac,
    srcIp,
    dstIp,
    srcPort,
    dstPort,
    protocol: inferProtocol(etherType, ipProto, srcPort, dstPort),
    ttl,
    tcpFlags,
    payloadText,
    l7Bytes: new Uint8Array(payloadBytes),
    rawBytes: new Uint8Array(pkt),
  };
}

function parsePcapNgBytes(buffer: Uint8Array, view: DataView, maxFrames: number): PcapImportResult {
  if (buffer.byteLength < 28) {
    return { ok: false, error: 'PCAPNG file too short', linkType: 0, frames: [] };
  }
  const bomLE = view.getUint32(8, true);
  const littleEndian = bomLE === 0x1a2b3c4d;
  if (!littleEndian && view.getUint32(8, false) !== 0x1a2b3c4d) {
    return { ok: false, error: 'Invalid PCAPNG byte-order magic', linkType: 0, frames: [] };
  }

  const ifaceLinkTypes: number[] = [];
  const frames: ImportedPcapFrame[] = [];
  let off = 0;
  let index = 0;

  while (off + 12 <= buffer.byteLength && frames.length < maxFrames) {
    const blockType = view.getUint32(off, littleEndian);
    const blockLen = view.getUint32(off + 4, littleEndian);
    if (blockLen < 12 || off + blockLen > buffer.byteLength) break;

    if (blockType === 0x00000001 && blockLen >= 20) {
      // Interface Description Block (IDB)
      ifaceLinkTypes.push(view.getUint16(off + 8, littleEndian));
    } else if (blockType === 0x00000006 && blockLen >= 32) {
      // Enhanced Packet Block (EPB)
      const ifaceId = view.getUint32(off + 8, littleEndian);
      const tsHigh = view.getUint32(off + 12, littleEndian);
      const tsLow = view.getUint32(off + 16, littleEndian);
      const capLen = view.getUint32(off + 20, littleEndian);
      const origLen = view.getUint32(off + 24, littleEndian);
      const dataStart = off + 28;
      if (capLen > 0 && dataStart + capLen <= off + blockLen - 4) {
        const tsUsec = tsHigh * 4294967296 + tsLow;
        const linkType = ifaceLinkTypes[ifaceId] ?? 1;
        frames.push(
          decodePacketFrame(buffer.subarray(dataStart, dataStart + capLen), linkType, index++, Math.floor(tsUsec / 1000), origLen)
        );
      }
    }
    off += blockLen;
  }

  return { ok: true, linkType: ifaceLinkTypes[0] ?? 1, frames };
}

/**
 * Parses standard libpcap (.pcap, LE/BE, μs/ns) AND Wireshark default .pcapng captures
 * (Ethernet, 802.1Q, Linux SLL, Raw IP, Loopback) into structured frames.
 */
export function importPcapBytes(buffer: Uint8Array, maxFrames = 500): PcapImportResult {
  if (buffer.byteLength > MAX_PCAP_BYTES) {
    return { ok: false, error: 'PCAP file exceeds 16 MB safety limit', linkType: 0, frames: [] };
  }
  if (buffer.byteLength < 24) {
    return { ok: false, error: 'PCAP file too short (< 24 bytes global header)', linkType: 0, frames: [] };
  }
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const magicLE = view.getUint32(0, true);
  if (magicLE === 0x0a0d0d0a) {
    return parsePcapNgBytes(buffer, view, maxFrames);
  }
  let littleEndian: boolean;
  let nanoScale: boolean;
  if (magicLE === 0xa1b2c3d4) { littleEndian = true; nanoScale = false; }
  else if (magicLE === 0xd4c3b2a1) { littleEndian = false; nanoScale = false; }
  else if (magicLE === 0xa1b23c4d) { littleEndian = true; nanoScale = true; }
  else if (magicLE === 0x4d3cb2a1) { littleEndian = false; nanoScale = true; }
  else {
    return { ok: false, error: `Unsupported PCAP magic: 0x${magicLE.toString(16)}`, linkType: 0, frames: [] };
  }

  const linkType = view.getUint32(20, littleEndian);
  const frames: ImportedPcapFrame[] = [];
  let off = 24;
  let index = 0;

  while (off + 16 <= buffer.byteLength && frames.length < maxFrames) {
    const tsSec = view.getUint32(off, littleEndian);
    const tsSub = view.getUint32(off + 4, littleEndian);
    const inclLen = view.getUint32(off + 8, littleEndian);
    const origLen = view.getUint32(off + 12, littleEndian);
    off += 16;
    if (inclLen === 0 || off + inclLen > buffer.byteLength) break;
    const pkt = buffer.subarray(off, off + inclLen);
    off += inclLen;
    const timestampMs = tsSec * 1000 + Math.floor(nanoScale ? tsSub / 1e6 : tsSub / 1e3);
    frames.push(decodePacketFrame(pkt, linkType, index++, timestampMs, origLen));
  }

  return { ok: true, linkType, frames };
}

function portMatchesAcl(rulePort: number | 'ANY' | `${number}-${number}`, dstPort: number): boolean {
  if (rulePort === 'ANY') return true;
  if (typeof rulePort === 'number') return rulePort === dstPort;
  const [lo, hi] = rulePort.split('-').map(Number);
  return Number.isFinite(lo) && Number.isFinite(hi) && dstPort >= lo! && dstPort <= hi!;
}

function inspectImportedFrameAgainstDefenses(
  frame: ImportedPcapFrame,
  inspectors: HostNode[]
): { status: SimPacket['status']; blockedBy?: string; blockReason?: string } {
  for (const node of inspectors) {
    // 1. Ordered Firewall ACL evaluation (first matching ALLOW/DENY wins)
    for (const r of node.firewallRules) {
      if (!r.enabled || (r.action !== 'ALLOW' && r.action !== 'DENY')) continue;
      const srcOk = !r.sourceIp || r.sourceIp === 'ANY' || r.sourceIp === frame.srcIp || isIpInCidr(frame.srcIp, r.sourceIp);
      const dstOk = !r.dstIp || r.dstIp === 'ANY' || r.dstIp === frame.dstIp || isIpInCidr(frame.dstIp, r.dstIp);
      const protoOk = r.protocol === 'ANY' || r.protocol === frame.protocol;
      const portOk = portMatchesAcl(r.port, frame.dstPort);
      if (srcOk && dstOk && protoOk && portOk) {
        if (r.action === 'ALLOW') break;
        return {
          status: 'blocked',
          blockedBy: node.id,
          blockReason: `ACL_DENY (${node.name}): ${r.comment || r.id}`,
        };
      }
    }
    // 2. WAF / Custom IDS regex rules (ReDoS-guarded; alert-only rules do not drop traffic)
    if (node.idsEnabled && node.customIdsRules?.length) {
      for (const rule of node.customIdsRules) {
        if (!rule.enabled || rule.action === 'alert') continue;
        if (safeRegexTest(rule.pattern, frame.payloadText)) {
          return {
            status: 'blocked',
            blockedBy: node.id,
            blockReason: `WAF_IDS (${node.name}): matched "${rule.name}"`,
          };
        }
      }
    }
    // 3. Carrier / NGFW Stateful DPI check on stripped L7 application bytes (never raw L2/L3 headers)
    if (node.dpiConfig?.enabled && frame.l7Bytes.length > 0) {
      const dpiRes = evaluateDpiFirewall({
        firewallNodeId: node.id,
        dpi: node.dpiConfig,
        protocol: frame.protocol,
        dstPort: frame.dstPort,
        payload: frame.payloadText,
        srcIp: frame.srcIp,
        dstIp: frame.dstIp,
        wireBytes: frame.l7Bytes,
        stateless: true,
      });
      if (dpiRes.action !== 'ALLOW') {
        return {
          status: 'blocked',
          blockedBy: node.id,
          blockReason: `DPI_${dpiRes.action} (${node.name}): ${dpiRes.detail}`,
        };
      }
    }
  }
  return { status: 'delivered' };
}

/**
 * Converts parsed PCAP/PCAPNG frames into SimPacket entries and replays them against active
 * topology firewalls, WAF/IDS signatures, and Stateful DPI policies so real threats flag immediately.
 */
export function importedFramesToSimPackets(frames: ImportedPcapFrame[], nodes: HostNode[]): SimPacket[] {
  const now = Date.now();
  const inspectors = nodes.filter(
    (n) =>
      n.status !== 'offline' &&
      n.status !== 'quarantined' &&
      (n.firewallRules.some((r) => r.enabled) ||
        (n.idsEnabled && (n.customIdsRules?.length ?? 0) > 0) ||
        Boolean(n.dpiConfig?.enabled))
  );

  return frames.map((f, idx) => {
    const text = f.payloadText || `${f.protocol} ${f.srcIp}:${f.srcPort} -> ${f.dstIp}:${f.dstPort}`;
    const hex = Array.from(f.rawBytes.subarray(0, 4096))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const verdict = inspectImportedFrameAgainstDefenses(f, inspectors);
    return {
      id: `pcap-${now}-${idx}`,
      timestamp: f.timestampMs || now,
      sourceId: nodes.find((n) => n.ip === f.srcIp)?.id ?? f.srcIp,
      targetId: nodes.find((n) => n.ip === f.dstIp)?.id ?? f.dstIp,
      srcIp: f.srcIp,
      dstIp: f.dstIp,
      srcMac: f.srcMac,
      dstMac: f.dstMac,
      srcPort: f.srcPort,
      dstPort: f.dstPort,
      medium: 'ethernet',
      protocol: f.protocol,
      tcpFlags: f.tcpFlags,
      vlanTag: f.vlanId,
      plaintext: text,
      deliveredText: verdict.status === 'delivered' ? text : '[BLOCKED BY SANDBOX DEFENSE REPLAY]',
      crypto: {
        backend: 'webcrypto-ts',
        algorithm: 'none',
        keyBits: 0,
        ivHex: '',
        authTagHex: '',
        ciphertextHex: hex,
        ciphertextBase64: '',
        decryptedPreview: text,
        hashAlgo: 'sha256',
        digestHex: '',
        signatureMode: 'none',
        signatureHex: '',
        signatureValid: true,
        keyExchangeInfo: 'Imported from .pcap/.pcapng capture',
      },
      pathNodeIds: [],
      hopIndex: 0,
      progress: 1,
      status: verdict.status,
      blockedBy: verdict.blockedBy,
      blockReason: verdict.blockReason,
      interceptedBy: [],
      attackerReadable: true,
      attackKind: 'none',
      ttl: f.ttl,
      sizeBytes: f.originalLen || f.capturedLen || f.rawBytes.length,
    };
  });
}
