import { CustomDpiRule, DpiAction, DpiFirewallConfig, HostNode, UsenixExemptionConfig } from '../types';
import { executeDpiAstScriptDetailed, safeRegexTest, validateDpiAstScript } from './dpiScriptVm';
import {
  computeByteStats,
  matchHexAtOffset,
  ParsedQuicInfo,
  ParsedTlsInfo,
  parseDnsWireQuery,
  parseHttpHostHeader,
  parseQuicInitial,
  parseTlsClientHello,
  WireByteStats,
} from './wireParser';

export const DEFAULT_USENIX_CONFIG: UsenixExemptionConfig = {
  popcountMin: 3.4,
  popcountMax: 4.6,
  firstNPrintable: 6,
  printableRatioMin: 0.5,
  contiguousPrintableMin: 20,
  exemptStandardTlsHttp: true,
};

export interface DpiFlowRecord {
  key: string;
  packetCount: number;
  byteCount: number;
  packetLengths: number[];
  firstSeenTick: number;
  lastSeenTick: number;
}

interface FirewallRuntimeState {
  flows: Map<string, DpiFlowRecord>;
  blackholes: Map<string, number>; // `${dstIp}:${dstPort}` -> expiresAtTick
}

const MAX_FLOWS_PER_FW = 512;
const MAX_BLACKHOLES_PER_FW = 256;
const firewallStates = new Map<string, FirewallRuntimeState>();

function getFwState(fwId: string): FirewallRuntimeState {
  let st = firewallStates.get(fwId);
  if (!st) {
    st = { flows: new Map(), blackholes: new Map() };
    firewallStates.set(fwId, st);
  }
  return st;
}

export function clearDpiRuntimeState(fwId?: string): void {
  if (fwId) firewallStates.delete(fwId);
  else firewallStates.clear();
}

export function getDpiBlackholeEntries(fwId: string, currentTick: number): Array<{ endpoint: string; expiresAtTick: number }> {
  const st = firewallStates.get(fwId);
  if (!st) return [];
  const out: Array<{ endpoint: string; expiresAtTick: number }> = [];
  for (const [ep, exp] of st.blackholes.entries()) {
    if (exp > currentTick) out.push({ endpoint: ep, expiresAtTick: exp });
  }
  return out;
}

function recordFlow(fwId: string, flowKey: string, pktLen: number, tick: number): DpiFlowRecord {
  const st = getFwState(fwId);
  let rec = st.flows.get(flowKey);
  if (!rec) {
    rec = { key: flowKey, packetCount: 0, byteCount: 0, packetLengths: [], firstSeenTick: tick, lastSeenTick: tick };
    st.flows.set(flowKey, rec);
    if (st.flows.size > MAX_FLOWS_PER_FW) {
      const oldest = st.flows.keys().next().value;
      if (oldest !== undefined) st.flows.delete(oldest);
    }
  }
  rec.packetCount += 1;
  rec.byteCount += pktLen;
  rec.packetLengths = [...rec.packetLengths.slice(-15), pktLen];
  rec.lastSeenTick = tick;
  return rec;
}

function addBlackhole(fwId: string, endpoint: string, expiresAtTick: number): void {
  const st = getFwState(fwId);
  st.blackholes.set(endpoint, expiresAtTick);
  if (st.blackholes.size > MAX_BLACKHOLES_PER_FW) {
    const oldest = st.blackholes.keys().next().value;
    if (oldest !== undefined) st.blackholes.delete(oldest);
  }
}

export function validateCustomDpiScript(code: string): { ok: boolean; error?: string } {
  const res = validateDpiAstScript(code);
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

function runSandboxedDpiScript(
  code: string,
  bytes: Uint8Array,
  stats: WireByteStats,
  tls: ParsedTlsInfo | null,
  flow: DpiFlowRecord,
  meta: { transport: string; srcIp: string; dstIp: string; dstPort: number; isQuic: boolean; dnsQname: string | null }
): { action?: DpiAction; reason?: string; runtimeError?: string } | null {
  const res = executeDpiAstScriptDetailed(code, {
    bytes: new Uint8Array(bytes),
    stats: { ...stats },
    tls: tls ? { ...tls } : null,
    flow: { ...flow, packetLengths: [...flow.packetLengths] },
    meta: { ...meta },
  });
  if (!res.ok) {
    return { runtimeError: res.error || 'Custom DPI script execution failed' };
  }
  const raw = res.value;
  if (raw && typeof raw === 'object' && 'action' in raw) {
    const act = String((raw as { action?: unknown }).action) as DpiAction;
    if (['ALLOW', 'DROP', 'RST_INJECT', 'THROTTLE_QOS', 'ACTIVE_PROBE', 'BLACKHOLE_DST'].includes(act)) {
      return { action: act, reason: String((raw as { reason?: unknown }).reason || 'Custom DPI script verdict') };
    }
  }
  return null;
}

const td = new TextDecoder('utf-8', { fatal: false });

function matchesCustomRule(
  rule: CustomDpiRule,
  bytes: Uint8Array,
  stats: WireByteStats,
  tls: ParsedTlsInfo | null,
  flow: DpiFlowRecord,
  transport: string,
  dstPort: number
): boolean {
  if (!rule.enabled) return false;
  if (rule.transport !== 'ANY' && rule.transport !== transport) return false;
  if (rule.dstPort !== undefined && rule.dstPort > 0 && rule.dstPort !== dstPort) return false;
  if (rule.minLength !== undefined && stats.length < rule.minLength) return false;
  if (rule.maxLength !== undefined && stats.length > rule.maxLength) return false;
  if (rule.minEntropy !== undefined && stats.shannonEntropy < rule.minEntropy) return false;
  if (rule.maxEntropy !== undefined && stats.shannonEntropy > rule.maxEntropy) return false;
  if (rule.minPopcount !== undefined && stats.avgPopcount < rule.minPopcount) return false;
  if (rule.maxPopcount !== undefined && stats.avgPopcount > rule.maxPopcount) return false;
  if (rule.minFlowPackets !== undefined && flow.packetCount < rule.minFlowPackets) return false;
  if (rule.ja4Prefix && (!tls?.ja4 || !tls.ja4.startsWith(rule.ja4Prefix))) return false;
  if (rule.hexPattern && !matchHexAtOffset(bytes, rule.byteOffset ?? 0, rule.hexPattern)) return false;
  if (rule.asciiRegex) {
    const txt = td.decode(bytes.slice(0, Math.min(bytes.length, 1024)));
    if (!safeRegexTest(rule.asciiRegex, txt, false)) return false;
  }
  return true;
}

/**
 * Real Active Probing against the actual destination HostNode:
 * Verifies whether the destination genuinely serves an HTTPS/HTTP decoy route or valid TLS certificate
 * on `dstPort` (or has Reality/HTTPS decoy fallback configured in benchmark mode).
 */
function runRealActiveProbe(params: {
  targetNode?: HostNode;
  dstPort: number;
  tick?: number;
  hasCustomDecoyFallback?: boolean;
}): { survived: boolean; detail: string } {
  const { targetNode, dstPort, hasCustomDecoyFallback } = params;
  const tick = params.tick ?? 1;
  if (targetNode) {
    const openSvc = targetNode.services.find((s) => s.state === 'OPEN' && s.port === dstPort);
    const isWebPort = dstPort === 443 || dstPort === 80 || dstPort === 8080 || dstPort === 8443;
    const hasHttpDecoy = Boolean(openSvc && isWebPort && (targetNode.serviceConfig?.httpRoutes?.length ?? 0) > 0);
    const cert = targetNode.tlsCert;
    const certValid = Boolean(
      openSvc &&
        cert &&
        !cert.revoked &&
        (cert.validToTick === undefined || tick <= cert.validToTick) &&
        (cert.validFromTick === undefined || tick >= cert.validFromTick)
    );
    const hasDecoyBanner = Boolean(openSvc && /nginx|reality|decoy|masquerade|doh|caddy|apache|cloudflare/i.test(`${openSvc.service} ${openSvc.banner}`));
    if (hasHttpDecoy || certValid || hasDecoyBanner) {
      return {
        survived: true,
        detail: `Active probe to ${targetNode.ip}:${dstPort} received genuine HTTPS/Reality decoy (${openSvc?.banner || targetNode.name})`,
      };
    }
    return {
      survived: false,
      detail: `Active probe to ${targetNode.ip}:${dstPort} exposed non-decoy proxy (no valid decoy service/cert on port ${dstPort} of ${targetNode.name})`,
    };
  }
  if (hasCustomDecoyFallback === true) {
    return { survived: true, detail: 'Active probe returned genuine HTTPS/Reality decoy response' };
  }
  if (hasCustomDecoyFallback === false) {
    return { survived: false, detail: 'Active probe failed: server reset or silently dropped probe without HTTPS decoy' };
  }
  return { survived: true, detail: 'Active probe passed (standard server decoy)' };
}

export interface PureWireDpiInput {
  firewallNodeId?: string;
  dpi: DpiFirewallConfig;
  bytes: Uint8Array;
  transport: 'TCP' | 'UDP' | 'RAW';
  srcIp: string;
  dstIp: string;
  dstPort: number;
  tick?: number;
  targetNode?: HostNode;
  hasCustomDecoyFallback?: boolean;
  /** True only for standalone benchmark / synthetic inspection where stateful flow mutation shouldn't persist */
  stateless?: boolean;
}

export interface PureWireDpiResult {
  action: 'ALLOW' | 'RST_INJECT' | 'DROP' | 'DNS_POISON' | 'THROTTLE_QOS';
  ruleTriggered?: string;
  detail: string;
  poisonedIp?: string;
  measuredEntropy: number;
  byteStats: WireByteStats;
  parsedTls: ParsedTlsInfo | null;
  parsedQuic: ParsedQuicInfo | null;
  checks: Array<{ rule: string; passed: boolean; detail: string }>;
  flowPacketCount: number;
}

/**
 * Pure Byte-Level Stateful DPI & USENIX Security '23 GFW Engine.
 * NEVER reads `protocol` names or catalog flags — inspects ONLY `bytes`, 5-tuple, flow history,
 * user-defined byte/JA4/entropy rules, sandboxed custom DPI scripts, and real destination probes!
 */
export function inspectWireBytesWithDpi(input: PureWireDpiInput): PureWireDpiResult {
  const { dpi, bytes, transport, srcIp, dstIp, dstPort, targetNode, hasCustomDecoyFallback } = input;
  const tick = input.tick ?? 1;
  const fwId = input.firewallNodeId ?? 'default-dpi';
  const checks: Array<{ rule: string; passed: boolean; detail: string }> = [];

  const byteStats = computeByteStats(bytes);
  const parsedQuic = transport === 'UDP' ? parseQuicInitial(bytes) : null;
  const parsedTls = parsedQuic?.embeddedTls ?? (transport === 'TCP' ? parseTlsClientHello(bytes, 't') : null);
  const parsedHttp = transport === 'TCP' ? parseHttpHostHeader(bytes) : { isHttp: false, host: null };
  const parsedDns = parseDnsWireQuery(bytes, transport, dstPort);

  const flowKey = `${srcIp}->${dstIp}:${dstPort}/${transport}`;
  const flow = input.stateless
    ? { key: flowKey, packetCount: 1, byteCount: bytes.length, packetLengths: [bytes.length], firstSeenTick: tick, lastSeenTick: tick }
    : recordFlow(fwId, flowKey, bytes.length, tick);

  if (!dpi.enabled) {
    return { action: 'ALLOW', detail: 'DPI disabled', measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
  }

  // 0. Dynamic IP:Port Blackhole Check (populated by prior Active Probing / Blackhole rules)
  const endpointKey = `${dstIp}:${dstPort}`;
  if (!input.stateless) {
    const exp = getFwState(fwId).blackholes.get(endpointKey);
    if (exp && exp > tick) {
      checks.push({ rule: 'DYNAMIC_BLACKHOLE', passed: false, detail: `Endpoint ${endpointKey} dynamically blackholed until T+${exp}` });
      return { action: 'DROP', ruleTriggered: 'DPI_DYNAMIC_BLACKHOLE', detail: `Endpoint ${endpointKey} is in dynamic DPI blackhole (expires T+${exp})`, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
  }

  // 1. User Custom Byte-Level / JA4 / Entropy / Flow Rules (sorted by priority)
  const sortedRules = [...(dpi.customRules ?? [])].sort((a, b) => a.priority - b.priority);
  for (const rule of sortedRules) {
    if (!matchesCustomRule(rule, bytes, byteStats, parsedTls, flow, transport, dstPort)) continue;
    if (rule.action === 'ALLOW') {
      checks.push({ rule: `CUSTOM:${rule.name}`, passed: true, detail: `Matched custom ALLOW rule "${rule.name}"` });
      return { action: 'ALLOW', ruleTriggered: `CUSTOM:${rule.name}`, detail: `Allowed by custom DPI rule "${rule.name}"`, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
    if (rule.action === 'ACTIVE_PROBE') {
      const probe = runRealActiveProbe({ targetNode, dstPort, tick, hasCustomDecoyFallback });
      if (!probe.survived) {
        if (!input.stateless) addBlackhole(fwId, endpointKey, tick + (dpi.blackholeDurationTicks ?? 180));
        checks.push({ rule: `CUSTOM:${rule.name}`, passed: false, detail: `Custom ACTIVE_PROBE failed: ${probe.detail}` });
        return { action: 'DROP', ruleTriggered: `CUSTOM_DPI:${rule.name}`, detail: probe.detail, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
      }
      checks.push({ rule: `CUSTOM:${rule.name}`, passed: true, detail: `Custom ACTIVE_PROBE survived: ${probe.detail}` });
      continue;
    }
    if (rule.action === 'BLACKHOLE_DST' && !input.stateless) {
      addBlackhole(fwId, endpointKey, tick + (dpi.blackholeDurationTicks ?? 180));
    }
    const mapped = rule.action === 'RST_INJECT' ? 'RST_INJECT' : rule.action === 'THROTTLE_QOS' ? 'THROTTLE_QOS' : 'DROP';
    checks.push({ rule: `CUSTOM:${rule.name}`, passed: false, detail: `Matched custom DPI rule "${rule.name}" -> ${rule.action}` });
    return { action: mapped, ruleTriggered: `CUSTOM_DPI:${rule.name}`, detail: `Custom DPI rule "${rule.name}" triggered ${rule.action}`, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
  }

  // 2. User Sandboxed Custom JS DPI Inspector Script (Zero Ceiling!)
  if (dpi.customScript && dpi.customScript.trim().length > 0) {
    const verdict = runSandboxedDpiScript(dpi.customScript, bytes, byteStats, parsedTls, flow, {
      transport,
      srcIp,
      dstIp,
      dstPort,
      isQuic: Boolean(parsedQuic?.isQuicLongHeader),
      dnsQname: parsedDns.qname,
    });
    if (verdict?.runtimeError) {
      checks.push({ rule: 'CUSTOM_JS_INSPECTOR', passed: true, detail: `Custom JS DPI script error (fail-open): ${verdict.runtimeError}` });
    } else if (verdict?.action && verdict.action !== 'ALLOW') {
      if (verdict.action === 'ACTIVE_PROBE') {
        const probe = runRealActiveProbe({ targetNode, dstPort, tick, hasCustomDecoyFallback });
        if (!probe.survived) {
          if (!input.stateless) addBlackhole(fwId, endpointKey, tick + (dpi.blackholeDurationTicks ?? 180));
          checks.push({ rule: 'CUSTOM_JS_INSPECTOR', passed: false, detail: `Script ACTIVE_PROBE failed: ${probe.detail}` });
          return { action: 'DROP', ruleTriggered: 'DPI_CUSTOM_SCRIPT', detail: probe.detail, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
        }
        checks.push({ rule: 'CUSTOM_JS_INSPECTOR', passed: true, detail: `Script ACTIVE_PROBE survived: ${probe.detail}` });
      } else {
        if (verdict.action === 'BLACKHOLE_DST' && !input.stateless) {
          addBlackhole(fwId, endpointKey, tick + (dpi.blackholeDurationTicks ?? 180));
        }
        const mapped = verdict.action === 'RST_INJECT' ? 'RST_INJECT' : verdict.action === 'THROTTLE_QOS' ? 'THROTTLE_QOS' : 'DROP';
        checks.push({ rule: 'CUSTOM_JS_INSPECTOR', passed: false, detail: verdict.reason || 'Blocked by custom JS DPI script' });
        return { action: mapped, ruleTriggered: 'DPI_CUSTOM_SCRIPT', detail: verdict.reason || 'Custom DPI script blocked packet', measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
      }
    } else {
      checks.push({ rule: 'CUSTOM_JS_INSPECTOR', passed: true, detail: 'Custom JS DPI inspector returned ALLOW' });
    }
  }

  // 3. Plaintext UDP/53 DNS Wire Poisoning (parsed directly from RFC 1035 wire query)
  if (dpi.dnsPoisoning && parsedDns.isDns) {
    const poisonedIp = dpi.poisonedRedirectIp || '198.18.0.66';
    checks.push({ rule: 'DNS_WIRE_POISON', passed: false, detail: `RFC 1035 UDP/53 query for "${parsedDns.qname}" poisoned -> ${poisonedIp}` });
    return { action: 'DNS_POISON', ruleTriggered: 'DPI_DNS_POISON', detail: `DPI injected forged A record ${poisonedIp} for "${parsedDns.qname}"`, poisonedIp, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
  }

  // 4. Real Binary TLS SNI & HTTP Host Inspection -> Forged TCP RST
  const parsedSni = (parsedTls?.sni || parsedHttp.host || '').toLowerCase();
  if (dpi.sniInspection) {
    const hit = dpi.blockedSniPatterns.find((p) => p.trim() && parsedSni.includes(p.trim().toLowerCase()));
    if (hit) {
      checks.push({ rule: 'BINARY_SNI_RST', passed: false, detail: `Parsed wire SNI/Host "${parsedSni}" matched "${hit}" -> forged TCP RST` });
      return { action: 'RST_INJECT', ruleTriggered: 'DPI_SNI_RST', detail: `Stateful DPI injected TCP RST on parsed wire SNI "${parsedSni}"`, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
    checks.push({ rule: 'BINARY_SNI_RST', passed: true, detail: parsedSni ? `Parsed wire SNI "${parsedSni}" clean` : 'No blocked SNI in wire frame' });
  }

  // 5. Exact WireGuard Type 1 Initiation Byte Signature (`01 00 00 00` at offset 0, len == 148, UDP)
  if (dpi.blockWireguardSig) {
    const isWgInit = transport === 'UDP' && bytes.length === 148 && matchHexAtOffset(bytes, 0, '01000000');
    if (isWgInit) {
      checks.push({ rule: 'WIREGUARD_BYTE_SIG', passed: false, detail: 'Matched exact WireGuard Type-1 Initiation bytes (01 00 00 00 @ offset 0, 148B UDP)' });
      return { action: 'DROP', ruleTriggered: 'DPI_WIREGUARD_SIG', detail: 'DPI matched exact WireGuard 01 00 00 00 (148B) wire header', measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
    checks.push({ rule: 'WIREGUARD_BYTE_SIG', passed: true, detail: 'No 01 00 00 00 (148B) WireGuard initiation header' });
  }

  // 6. Exact RFC 9000 QUIC Long Header Block (`0xC0..` + version `00 00 00 01` / `6b 33 43 cf` on UDP)
  if (dpi.blockQuicUdp) {
    if (parsedQuic?.isQuicLongHeader) {
      checks.push({ rule: 'QUIC_LONG_HEADER', passed: false, detail: `Matched RFC 9000 QUIC v${parsedQuic.versionHex} Initial Long Header on UDP/${dstPort}` });
      return { action: 'DROP', ruleTriggered: 'DPI_QUIC_UDP_BLOCK', detail: `Carrier DPI dropped RFC 9000 QUIC Long Header (0x${parsedQuic.versionHex})`, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
    checks.push({ rule: 'QUIC_LONG_HEADER', passed: true, detail: 'No QUIC Initial Long Header detected' });
  }

  // 7. USENIX Security '23 Exact Fully-Encrypted Traffic Detector (Wu et al.: Popcount + Exemptions #1-#5)
  if (dpi.entropyFilter) {
    const ux = { ...DEFAULT_USENIX_CONFIG, ...(dpi.usenix ?? {}) };
    const ex1Popcount = byteStats.avgPopcount < ux.popcountMin || byteStats.avgPopcount > ux.popcountMax;
    const ex2FirstN = byteStats.firstNPrintableCount >= ux.firstNPrintable;
    const ex3Ratio = byteStats.printableRatio > ux.printableRatioMin;
    const ex4Contig = byteStats.maxContiguousPrintable >= ux.contiguousPrintableMin;
    const ex5Proto =
      ux.exemptStandardTlsHttp &&
      (Boolean(parsedTls?.isTlsRecord) ||
        (bytes.length >= 5 && bytes[0] === 0x17 && bytes[1] === 0x03 && (bytes[2] ?? 0) >= 0x01 && (bytes[2] ?? 0) <= 0x03) ||
        Boolean(parsedQuic?.isQuicLongHeader) ||
        parsedHttp.isHttp ||
        matchHexAtOffset(bytes, 0, '5353482d')); // SSH-

    const exempted = ex1Popcount || ex2FirstN || ex3Ratio || ex4Contig || ex5Proto;
    const entropyThresh = Number.isFinite(dpi.entropyThreshold) ? dpi.entropyThreshold : 7.82;
    const hitsEntropyThresh = !ex5Proto && byteStats.length >= 48 && byteStats.shannonEntropy >= entropyThresh && byteStats.printableRatio < ux.printableRatioMin;
    if ((!exempted && byteStats.length >= 24) || (hitsEntropyThresh && !ex2FirstN && !ex4Contig)) {
      const reason = `USENIX-23 hit: popcount=${byteStats.avgPopcount.toFixed(2)} in [${ux.popcountMin},${ux.popcountMax}], H=${byteStats.shannonEntropy.toFixed(2)} b/B (thresh=${entropyThresh.toFixed(2)}), firstPrintable=${byteStats.firstNPrintableCount}<${ux.firstNPrintable}, printableRatio=${(byteStats.printableRatio * 100).toFixed(0)}%, maxRun=${byteStats.maxContiguousPrintable}<${ux.contiguousPrintableMin}`;
      checks.push({ rule: 'USENIX_23_ENCRYPTED', passed: false, detail: reason });
      // TCP streams receive forged RST; UDP has no TCP RST so drop directly.
      const act = transport === 'UDP' ? 'DROP' : 'RST_INJECT';
      return { action: act, ruleTriggered: 'DPI_HIGH_ENTROPY', detail: `GFW USENIX-23 Classifier ${act === 'DROP' ? 'dropped' : 'reset'} fully-encrypted stream (${reason})`, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
    const exTag = ex5Proto ? 'Ex5:TLS/HTTP/SSH' : ex2FirstN ? `Ex2:First${ux.firstNPrintable}ASCII` : ex4Contig ? `Ex4:Run>=${ux.contiguousPrintableMin}` : ex3Ratio ? 'Ex3:>50%ASCII' : 'Ex1:PopcountOutOfBand';
    checks.push({ rule: 'USENIX_23_ENCRYPTED', passed: true, detail: `Exempted (${exTag} · popcount=${byteStats.avgPopcount.toFixed(2)}, H=${byteStats.shannonEntropy.toFixed(2)} b/B)` });
  }

  // 7b. TLS-in-TLS Nested Tunnel Fingerprinting (respects outer TLS record boundary so normal ClientHello + AppData never false-positives)
  if (dpi.detectTlsInTls && parsedTls?.isTlsRecord) {
    const outerRecLen = ((bytes[3] ?? 0) << 8) | (bytes[4] ?? 0);
    const outerEnd = Math.min(bytes.length, 5 + outerRecLen);
    // Detect a nested TLS Handshake ClientHello (`16 03 01..03 .. 01`) embedded INSIDE outer payload or inside trailing AppData payload
    let nestedRecordMarker = false;
    for (let k = 6; k + 5 < bytes.length && k < 512; k++) {
      if (k === outerEnd) continue; // normal sibling record boundary (e.g. AppData immediately following ClientHello)
      if (
        bytes[k] === 0x16 &&
        bytes[k + 1] === 0x03 &&
        ((bytes[k + 2] ?? 0) === 0x01 || (bytes[k + 2] ?? 0) === 0x03) &&
        bytes[k + 5] === 0x01
      ) {
        nestedRecordMarker = true;
        break;
      }
    }
    const hasInnerTlsLengthBurst =
      flow.packetLengths.length >= 3 &&
      flow.packetLengths.slice(-3).filter((len) => len >= 420 && len <= 650).length >= 3;
    if (nestedRecordMarker || hasInnerTlsLengthBurst) {
      checks.push({ rule: 'TLS_IN_TLS_NESTING', passed: false, detail: 'Detected nested TLS-in-TLS framing signature / uniform inner handshake packet sizes' });
      return { action: transport === 'UDP' ? 'DROP' : 'RST_INJECT', ruleTriggered: 'DPI_TLS_IN_TLS', detail: 'DPI flagged nested TLS-in-TLS proxy tunnel signature', measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
    checks.push({ rule: 'TLS_IN_TLS_NESTING', passed: true, detail: 'No nested TLS-in-TLS framing anomaly' });
  }

  // 8. Real Binary JA4 Fingerprint Enforcement (computed from parsed TLS ClientHello)
  if (dpi.ja4StrictFilter && parsedTls?.isClientHello) {
    const blockedPrefix = (dpi.ja4BlockedPrefixes ?? []).find((p) => p && parsedTls.ja4.startsWith(p));
    if (blockedPrefix || !parsedTls.looksLikeBrowser) {
      checks.push({ rule: 'JA4_BINARY_FILTER', passed: false, detail: `Parsed JA4 "${parsedTls.ja4}" (ciphers=${parsedTls.cipherCount}, exts=${parsedTls.extensionCount}) rejected by strict browser filter` });
      return { action: 'DROP', ruleTriggered: 'DPI_JA4_MISMATCH', detail: `Strict JA4 rejected non-browser TLS ClientHello (${parsedTls.ja4})`, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
    checks.push({ rule: 'JA4_BINARY_FILTER', passed: true, detail: `Browser JA4 verified (${parsedTls.ja4})` });
  } else if (dpi.ja4StrictFilter && !parsedTls?.isClientHello && !parsedHttp.isHttp && !parsedDns.isDns && transport === 'TCP' && dstPort !== 22 && dstPort !== 80) {
    checks.push({ rule: 'JA4_BINARY_FILTER', passed: false, detail: `Non-TLS encrypted TCP stream on port ${dstPort} rejected by strict browser JA4 allowlist` });
    return { action: 'DROP', ruleTriggered: 'DPI_JA4_MISMATCH', detail: `Strict JA4 allowlist dropped non-TLS TCP stream on port ${dstPort}`, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
  }

  // 9. Real Active Probing against destination HostNode's actual services/httpRoutes/tlsCert
  if (dpi.activeProbing && (parsedTls?.isClientHello || parsedQuic?.isQuicLongHeader || (dstPort !== 80 && dstPort !== 53 && dstPort !== 22 && byteStats.shannonEntropy >= 6.5))) {
    const probe = runRealActiveProbe({ targetNode, dstPort, tick, hasCustomDecoyFallback });
    if (!probe.survived) {
      if (!input.stateless) addBlackhole(fwId, endpointKey, tick + (dpi.blackholeDurationTicks ?? 180));
      checks.push({ rule: 'REAL_ACTIVE_PROBE', passed: false, detail: probe.detail });
      return { action: 'DROP', ruleTriggered: 'DPI_ACTIVE_PROBE_FAIL', detail: probe.detail, measuredEntropy: byteStats.shannonEntropy, byteStats, parsedTls, parsedQuic, checks, flowPacketCount: flow.packetCount };
    }
    checks.push({ rule: 'REAL_ACTIVE_PROBE', passed: true, detail: probe.detail });
  }

  return {
    action: 'ALLOW',
    detail: `Wire DPI passed (${checks.length} engines · popcount=${byteStats.avgPopcount.toFixed(2)} · H=${byteStats.shannonEntropy.toFixed(2)} b/B${parsedTls?.ja4 ? ` · JA4=${parsedTls.ja4}` : ''})`,
    measuredEntropy: byteStats.shannonEntropy,
    byteStats,
    parsedTls,
    parsedQuic,
    checks,
    flowPacketCount: flow.packetCount,
  };
}
