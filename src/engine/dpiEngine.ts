import { AppProtocol, CustomProtocolSpec, DpiFirewallConfig, HostNode } from './types';
import { computeByteStats, ParsedQuicInfo, ParsedTlsInfo, WireByteStats } from './dpi/wireParser';
import { bytesToHexPreview, synthesizeProtocolWireFrame } from './dpi/wireSynthesizer';
import {
  clearDpiRuntimeState,
  DEFAULT_USENIX_CONFIG,
  getDpiBlackholeEntries,
  inspectWireBytesWithDpi,
  validateCustomDpiScript,
} from './dpi/gfwUsenixEngine';

export { clearDpiRuntimeState, DEFAULT_USENIX_CONFIG, getDpiBlackholeEntries, validateCustomDpiScript };
export { computeByteStats, parseTlsClientHello, parseQuicInitial, matchHexAtOffset } from './dpi/wireParser';
export { synthesizeProtocolWireFrame, buildTlsClientHelloBytes, bytesToHexPreview } from './dpi/wireSynthesizer';

export const GFW_CLASS_DPI_PROFILE: DpiFirewallConfig = {
  enabled: true,
  profileName: 'National Stateful DPI (USENIX-23 GFW)',
  sniInspection: true,
  blockedSniPatterns: ['blocked.example', 'vpn-panel.internal', 'shadow-relay.net', 'torproject.org'],
  ja4StrictFilter: true,
  ja4BlockedPrefixes: [],
  entropyFilter: true,
  entropyThreshold: 7.82,
  usenix: { ...DEFAULT_USENIX_CONFIG },
  activeProbing: true,
  blackholeDurationTicks: 180,
  blockQuicUdp: false,
  blockWireguardSig: true,
  dnsPoisoning: true,
  poisonedRedirectIp: '198.18.0.66',
  detectTlsInTls: false,
  customRules: [],
  customScript: '',
};

export const ENTERPRISE_NGFW_DPI_PROFILE: DpiFirewallConfig = {
  enabled: true,
  profileName: 'Fortune-500 Zero-Trust NGFW',
  sniInspection: true,
  blockedSniPatterns: ['c2.redteam.io', 'pastebin.evil', 'exfil.attacker.net'],
  ja4StrictFilter: false,
  ja4BlockedPrefixes: [],
  entropyFilter: true,
  entropyThreshold: 7.88,
  usenix: { ...DEFAULT_USENIX_CONFIG },
  activeProbing: true,
  blackholeDurationTicks: 120,
  blockQuicUdp: true,
  blockWireguardSig: true,
  dnsPoisoning: false,
  detectTlsInTls: false,
  customRules: [],
  customScript: '',
};

/** Exact Shannon entropy H(X) in bits/byte (0.0 .. 8.0) computed over raw bytes. */
export function computeShannonEntropy(bytes: Uint8Array): number {
  return computeByteStats(bytes).shannonEntropy;
}

export interface DpiEvalInput {
  firewallNodeId?: string;
  dpi: DpiFirewallConfig;
  protocol: AppProtocol;
  payload: string;
  sniHost?: string;
  dstPort: number;
  srcIp?: string;
  dstIp?: string;
  tick?: number;
  wireBytes?: Uint8Array;
  transportOverride?: 'TCP' | 'UDP' | 'RAW';
  customProtocol?: CustomProtocolSpec;
  targetNode?: HostNode;
  targetHasHttpsDecoy?: boolean;
  stateless?: boolean;
}

export interface DpiEvalResult {
  action: 'ALLOW' | 'RST_INJECT' | 'DROP' | 'DNS_POISON' | 'THROTTLE_QOS';
  ruleTriggered?: string;
  detail: string;
  poisonedIp?: string;
  measuredEntropy: number;
  byteStats: WireByteStats;
  parsedTls: ParsedTlsInfo | null;
  parsedQuic: ParsedQuicInfo | null;
  hexPreview: string;
  flowPacketCount: number;
  checks: Array<{ rule: string; passed: boolean; detail: string }>;
}

/**
 * Evaluates a packet/flow through the pure byte-level USENIX Security '23 GFW & Programmable DPI Engine.
 * Synthesizes authentic protocol wire bytes when raw `wireBytes` are not directly supplied, and NEVER
 * cheats by checking protocol names inside the firewall!
 */
export function evaluateDpiFirewall(input: DpiEvalInput): DpiEvalResult {
  const synth = input.wireBytes
    ? {
        bytes: input.wireBytes,
        transport: input.transportOverride ?? (input.protocol === 'UDP' || input.protocol === 'DNS' || input.protocol === 'WIREGUARD' || input.protocol === 'AMNEZIAWG' || input.protocol === 'TUIC' || input.protocol === 'HYSTERIA2' || input.protocol === 'QUIC' || input.protocol === 'HTTP3' ? ('UDP' as const) : ('TCP' as const)),
        dstPort: input.dstPort,
        hexPreview: bytesToHexPreview(input.wireBytes),
      }
    : synthesizeProtocolWireFrame({
        protocol: input.protocol,
        payload: input.payload,
        dstPort: input.dstPort,
        sniHost: input.sniHost,
        customProtocol: input.customProtocol,
      });

  const hasCustomDecoyFallback =
    input.customProtocol !== undefined
      ? input.customProtocol.activeProbeFallback === 'decoy_https_reality'
      : input.targetHasHttpsDecoy;

  const res = inspectWireBytesWithDpi({
    firewallNodeId: input.firewallNodeId,
    dpi: input.dpi,
    bytes: synth.bytes,
    transport: synth.transport,
    srcIp: input.srcIp ?? '10.66.0.10',
    dstIp: input.dstIp ?? input.targetNode?.ip ?? '198.51.200.1',
    dstPort: synth.dstPort || input.dstPort,
    tick: input.tick,
    targetNode: input.targetNode,
    hasCustomDecoyFallback,
    stateless: input.stateless ?? !input.firewallNodeId,
  });

  return { ...res, hexPreview: synth.hexPreview };
}

/** Evaluates byte-level Stateful DPI across every traversed hop on a live packet path. */
export function evaluatePathDpi(params: {
  pathNodeIds: string[];
  worldNodes: HostNode[];
  protocol: AppProtocol;
  payload: string;
  dstPort: number;
  srcIp?: string;
  targetNode?: HostNode;
  tick?: number;
  sniHost?: string;
  customProtocol?: CustomProtocolSpec;
  vpnRanges?: Array<[number, number]>;
  stateless?: boolean;
}): {
  blocked: boolean;
  droppedByNodeId?: string;
  dropReason?: string;
  poisonedIp?: string;
  extraLatencyMs: number;
  traces: string[];
} {
  const traces: string[] = [];
  let extraLatencyMs = 0;
  for (let hopIdx = 0; hopIdx < params.pathNodeIds.length; hopIdx++) {
    const hopId = params.pathNodeIds[hopIdx]!;
    const hopNode = params.worldNodes.find((n) => n.id === hopId);
    if (!hopNode?.dpiConfig?.enabled) continue;
    // If this hop sits strictly inside an encrypted Site-to-Site VPN tunnel, DPI sees only outer tunnel ciphertext.
    const insideVpn = Boolean(params.vpnRanges?.some(([s, e]) => hopIdx > s && hopIdx < e));
    const effectiveProto: AppProtocol = insideVpn ? 'IPSEC' : params.protocol;
    const res = evaluateDpiFirewall({
      firewallNodeId: hopNode.id,
      dpi: hopNode.dpiConfig,
      protocol: effectiveProto,
      payload: insideVpn ? 'ESP_ENCRYPTED_TUNNEL_PAYLOAD' : params.payload,
      dstPort: insideVpn ? 4500 : params.dstPort,
      srcIp: params.srcIp,
      dstIp: params.targetNode?.ip,
      targetNode: params.targetNode,
      tick: params.tick,
      sniHost: insideVpn ? undefined : params.sniHost,
      customProtocol: insideVpn ? undefined : params.customProtocol,
      stateless: params.stateless ?? false,
    });
    if (res.action === 'THROTTLE_QOS') {
      extraLatencyMs += 120;
      traces.push(`[DPI@${hopNode.name}] THROTTLE_QOS (+120ms) — ${res.detail}`);
      continue;
    }
    if (res.action === 'DNS_POISON') {
      traces.push(`[DPI@${hopNode.name}] DNS_POISON (${res.poisonedIp || '198.18.0.66'}) — ${res.detail}`);
      return {
        blocked: true,
        droppedByNodeId: hopNode.id,
        dropReason: `${res.ruleTriggered || 'DPI_DNS_POISON'}: ${res.detail}`,
        poisonedIp: res.poisonedIp || '198.18.0.66',
        extraLatencyMs,
        traces,
      };
    }
    if (res.action !== 'ALLOW') {
      traces.push(`[DPI@${hopNode.name}] ${res.action} — ${res.detail}`);
      return {
        blocked: true,
        droppedByNodeId: hopNode.id,
        dropReason: `${res.ruleTriggered || 'DPI_BLOCK'}: ${res.detail}`,
        extraLatencyMs,
        traces,
      };
    }
    traces.push(
      `[DPI@${hopNode.name}] ALLOW (pop=${res.byteStats.avgPopcount.toFixed(2)}, H=${res.measuredEntropy.toFixed(2)} b/B${res.parsedTls?.ja4 ? `, JA4=${res.parsedTls.ja4.slice(0, 14)}…` : ''})`
    );
  }
  return { blocked: false, extraLatencyMs, traces };
}
