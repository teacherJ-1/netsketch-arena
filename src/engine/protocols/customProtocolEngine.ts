import { CustomProtocolSpec, DpiFirewallConfig, ProtocolBenchmarkReport } from '../types';
import { evaluateDpiFirewall, GFW_CLASS_DPI_PROFILE, synthesizeProtocolWireFrame } from '../dpiEngine';

export const DEFAULT_CUSTOM_PROTOCOL_TEMPLATES: CustomProtocolSpec[] = [
  {
    id: 'proto-phantom-reality',
    name: 'PhantomTLS-v1 (Reality+SMUX)',
    author: 'NetSketch Lab',
    transport: 'TCP',
    defaultPort: 443,
    cipher: 'tls13-aes-256-gcm',
    handshakeRtts: 1,
    headerOverheadBytes: 26,
    paddingStrategy: 'tls_record_mimic',
    multiplexing: 'smux',
    mimicry: 'tls13_chrome_sni',
    sniDomain: 'cdn.cloudflare.net',
    activeProbeFallback: 'decoy_https_reality',
    antiReplay: true,
    forwardSecrecy: true,
    magicPrefixHex: '160303',
    notes: 'Combines TLS 1.3 record framing, Chrome JA4 mimicry, SMUX stream multiplexing, and Reality decoy fallback.',
  },
  {
    id: 'proto-raw-aead-udp',
    name: 'FastRawUDP-0RTT (Unmasked)',
    author: 'NetSketch Lab',
    transport: 'UDP',
    defaultPort: 51888,
    cipher: 'chacha20-poly1305',
    handshakeRtts: 0,
    headerOverheadBytes: 20,
    paddingStrategy: 'none',
    multiplexing: 'none',
    mimicry: 'none',
    activeProbeFallback: 'silent_drop',
    antiReplay: true,
    forwardSecrecy: false,
    notes: 'Minimal overhead 0-RTT AEAD UDP tunnel; fast goodput but high wire entropy (>7.9 bits/B) triggers GFW entropy DPI.',
  },
  {
    id: 'proto-quic-camo',
    name: 'QuicCamo-H3 (0-RTT Stealth)',
    author: 'NetSketch Lab',
    transport: 'UDP',
    defaultPort: 443,
    cipher: 'tls13-chacha20',
    handshakeRtts: 0,
    headerOverheadBytes: 40,
    paddingStrategy: 'random_uniform',
    multiplexing: 'quic_streams',
    mimicry: 'http3_quic',
    sniDomain: 'www.microsoft.com',
    activeProbeFallback: 'decoy_https_reality',
    antiReplay: true,
    forwardSecrecy: true,
    notes: 'QUIC/HTTP3 0-RTT stealth protocol with randomized packet padding; defeats GFW unless carrier hard-blocks UDP/443.',
  },
];

/**
 * Builds a genuine cryptographically-sealed binary wire frame for a CustomProtocolSpec
 * using our exact RFC 8446 TLS 1.3 / RFC 9000 QUIC / XChaCha20-Poly1305 wire synthesizer.
 */
export function buildCustomProtocolWireSample(spec: CustomProtocolSpec, samplePayloadBytes = 512): Uint8Array {
  const samplePayload = 'A'.repeat(Math.max(16, samplePayloadBytes));
  return synthesizeProtocolWireFrame({
    protocol: 'CUSTOM',
    payload: samplePayload,
    dstPort: spec.defaultPort,
    sniHost: spec.sniDomain,
    customProtocol: spec,
  }).bytes;
}

/**
 * Benchmarks a user-designed CustomProtocolSpec for wire efficiency, latency, real Shannon entropy,
 * cryptographic strength, and survival against the pure byte-level USENIX '23 GFW / NGFW engine.
 */
export function benchmarkCustomProtocol(
  spec: CustomProtocolSpec,
  dpiConfig: DpiFirewallConfig = GFW_CLASS_DPI_PROFILE,
  baseLinkRttMs = 42
): ProtocolBenchmarkReport {
  const payloadBytes = 1024;
  const synth = synthesizeProtocolWireFrame({
    protocol: 'CUSTOM',
    payload: 'P'.repeat(payloadBytes),
    dstPort: spec.defaultPort,
    sniHost: spec.sniDomain,
    customProtocol: spec,
  });
  // Avoid double-counting outer header overhead already framed by synthesizeProtocolWireFrame.
  const wireBytes = Math.max(synth.bytes.length, payloadBytes + Math.max(0, Math.min(256, spec.headerOverheadBytes)));
  const goodputRatio = Math.min(1, Math.round((payloadBytes / Math.max(1, wireBytes)) * 1000) / 1000);
  const overheadPercent = Math.round(((wireBytes - payloadBytes) / payloadBytes) * 1000) / 10;

  const transportRtt = spec.transport === 'TCP' ? 1 : 0;
  const firstByteLatencyMs = Math.round(
    (transportRtt + Math.max(0, spec.handshakeRtts)) * baseLinkRttMs + (spec.multiplexing !== 'none' ? 2 : 6)
  );

  let securityScore = 0;
  if (spec.cipher !== 'none') {
    securityScore += 45;
    if (
      spec.cipher === 'tls13-aes-256-gcm' ||
      spec.cipher === 'tls13-chacha20' ||
      spec.cipher === 'x25519-aes-256-gcm' ||
      spec.cipher === 'wireguard-noise' ||
      spec.cipher === 'aes-256-gcm' ||
      spec.cipher === 'chacha20-poly1305' ||
      spec.cipher === 'sm4-cbc' ||
      spec.cipher === 'sm2-ecc' ||
      spec.cipher === 'rsa-2048-oaep'
    ) {
      securityScore += 20;
    }
    if (spec.forwardSecrecy) securityScore += 15;
    if (spec.antiReplay) securityScore += 10;
    if (spec.activeProbeFallback === 'decoy_https_reality') securityScore += 10;
  }
  securityScore = Math.min(100, securityScore);

  const dpiRes = evaluateDpiFirewall({
    dpi: dpiConfig,
    protocol: 'CUSTOM',
    payload: `SNI=${spec.sniDomain || ''}`,
    sniHost: spec.sniDomain,
    dstPort: spec.defaultPort,
    wireBytes: synth.bytes,
    transportOverride: synth.transport,
    customProtocol: spec,
    stateless: true,
  });
  const shannonEntropyBits = dpiRes.measuredEntropy;

  const passedCount = dpiRes.checks.filter((c) => c.passed).length;
  const totalChecks = Math.max(1, dpiRes.checks.length);
  const dpiEvasionScore =
    dpiRes.action === 'ALLOW'
      ? 100
      : Math.max(0, Math.round((passedCount / totalChecks) * 75));

  const verdict: ProtocolBenchmarkReport['verdict'] =
    dpiRes.action !== 'ALLOW'
      ? 'BLOCKED_BY_DPI'
      : securityScore >= 80 && goodputRatio >= 0.7
        ? 'PRODUCTION_READY'
        : 'HARDEN_RECOMMENDED';

  const activeProbeCheck = dpiRes.checks.find((c) => c.rule.toLowerCase().includes('probe'));
  return {
    protocolName: spec.name,
    wireBytes,
    payloadBytes,
    goodputRatio,
    overheadPercent,
    firstByteLatencyMs,
    shannonEntropyBits,
    securityScore,
    dpiEvasionScore,
    activeProbeSurvived: activeProbeCheck ? activeProbeCheck.passed : spec.activeProbeFallback === 'decoy_https_reality',
    dpiChecks: dpiRes.checks,
    verdict,
  };
}
