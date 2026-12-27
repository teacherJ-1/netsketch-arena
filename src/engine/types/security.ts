import type { AppProtocol } from './packet';

export type CryptoAlgorithm =
  | 'none'
  | 'aes-256-gcm'
  | 'aes-128-cbc-hmac'
  | 'chacha20-poly1305'
  | 'sm4-cbc'
  | 'sm2-ecc'
  | 'rsa-2048-oaep'
  | 'x25519-aes-256-gcm'
  | 'tls13-aes-256-gcm'
  | 'tls13-chacha20'
  | 'wireguard-noise'
  | 'wpa3-sae'
  | 'zigbee-ccm'
  | '5g-nea2'
  | 'ble-sc';

export type SignatureMode = 'none' | 'ed25519' | 'ecdsa-p256' | 'sm2-sig' | 'hmac-sha256';
export type HashAlgo = 'sha256' | 'sha3-256' | 'blake2b512' | 'sm3';

export interface FirewallRule {
  id: string;
  action: 'ALLOW' | 'DENY' | 'RATE_LIMIT' | 'MIRROR_SPAN';
  direction?: 'IN' | 'OUT' | 'BOTH';
  sourceIp: string;
  dstIp?: string;
  protocol: AppProtocol | 'ANY';
  port: number | 'ANY' | `${number}-${number}`;
  connState?: 'ANY' | 'NEW' | 'ESTABLISHED';
  enabled: boolean;
  comment: string;
}

export interface CustomIdsRule {
  id: string;
  name: string;
  enabled: boolean;
  matchPhase: 'header' | 'payload' | 'uri' | 'any';
  pattern: string;
  action: 'alert' | 'drop' | 'quarantine_src' | 'redirect_honeypot';
  honeypotNodeId?: string;
}

export interface HttpServiceRoute {
  id: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'ANY';
  path: string;
  statusCode: number;
  requireAuthHeader?: boolean;
  issueSessionCookie?: boolean;
  sessionUsername?: string;
  sessionRole?: string;
  vulnerableSqli?: boolean;
  responseHeaders?: Record<string, string>;
  responseBody: string;
}

export interface HostSessionEntry {
  token: string;
  username: string;
  role: string;
  issuedAt: number;
  expiresAt: number;
  sourceIp: string;
}

export interface HostServiceConfig {
  httpRoutes?: HttpServiceRoute[];
  dnsRecords?: Array<{ domain: string; qtype: 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX'; value: string }>;
  autoReplyIcmp?: boolean;
}

export interface TlsCertificate {
  subjectCn: string; // e.g. '*.globalcloud.com'
  issuerCaId: string; // Root/Intermediate CA node ID or 'trusted-root-ca'
  validFromTick: number;
  validToTick: number;
  revoked?: boolean;
  fingerprint?: string;
  pinnedFingerprint?: string; // Enable Certificate Pinning against rogue CA MITM!
}

export type DpiAction = 'ALLOW' | 'DROP' | 'RST_INJECT' | 'THROTTLE_QOS' | 'ACTIVE_PROBE' | 'BLACKHOLE_DST';

export interface CustomDpiRule {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  transport: 'ANY' | 'TCP' | 'UDP' | 'RAW';
  dstPort?: number;
  /** Optional raw byte offset + hex pattern (supports ?? wildcards, e.g. "01000000" or "c0????0001") */
  byteOffset?: number;
  hexPattern?: string;
  /** Optional ASCII/UTF-8 regex matched against packet bytes */
  asciiRegex?: string;
  minLength?: number;
  maxLength?: number;
  minEntropy?: number;
  maxEntropy?: number;
  minPopcount?: number;
  maxPopcount?: number;
  ja4Prefix?: string;
  minFlowPackets?: number;
  action: DpiAction;
  comment?: string;
}

export interface UsenixExemptionConfig {
  /** Ex1: Avg bit popcount per byte window for fully-encrypted random traffic (Wu et al. USENIX '23: 3.4 .. 4.6) */
  popcountMin: number;
  popcountMax: number;
  /** Ex2: First N bytes all printable ASCII (0x20..0x7E) -> exempt (default 6) */
  firstNPrintable: number;
  /** Ex3: Overall printable ASCII ratio > threshold -> exempt (default 0.50) */
  printableRatioMin: number;
  /** Ex4: Contiguous printable ASCII run >= N bytes -> exempt (default 20) */
  contiguousPrintableMin: number;
  /** Ex5: Standard TLS (16 03 01..03) or HTTP verb prefix -> exempt (default true) */
  exemptStandardTlsHttp: boolean;
}

export interface DpiFirewallConfig {
  enabled: boolean;
  profileName?: string;
  /** Inspect real parsed TLS ClientHello SNI / HTTP Host and inject forged TCP RST */
  sniInspection: boolean;
  blockedSniPatterns: string[];
  /** Enforce browser JA4 TLS ClientHello fingerprints parsed from raw bytes */
  ja4StrictFilter: boolean;
  ja4BlockedPrefixes?: string[];
  /** USENIX Security '23 byte-level fully-encrypted traffic detector (Popcount + Exemptions #1-#5 + Entropy) */
  entropyFilter: boolean;
  entropyThreshold: number; // e.g. 7.82 bits/byte
  usenix?: UsenixExemptionConfig;
  /** Real active probing against destination HostNode services/httpRoutes/tlsCert -> blackholes exposed proxies */
  activeProbing: boolean;
  blackholeDurationTicks?: number;
  /** Detect QUIC RFC 9000 Initial long headers (0xC0 00 00 00 01) on UDP */
  blockQuicUdp: boolean;
  /** Detect WireGuard Type 1 Initiation bytes (0x01 00 00 00, len=148) on UDP */
  blockWireguardSig: boolean;
  /** Detect & poison plaintext UDP/53 DNS wire queries */
  dnsPoisoning: boolean;
  poisonedRedirectIp?: string;
  /** Detect TLS-in-TLS double handshake burst patterns across multi-packet flow history */
  detectTlsInTls?: boolean;
  /** Unlimited user-defined byte-offset / JA4 / entropy / flow DPI rules */
  customRules?: CustomDpiRule[];
  /** Optional sandboxed JS DPI inspector: function body receiving (bytes, stats, tls, flow, meta) */
  customScript?: string;
}

export interface CustomProtocolSpec {
  id: string;
  name: string;
  author?: string;
  transport: 'TCP' | 'UDP' | 'ICMP_TUNNEL' | 'DNS_TUNNEL';
  defaultPort: number;
  cipher: CryptoAlgorithm;
  handshakeRtts: number; // 0..3
  headerOverheadBytes: number; // 0..256
  paddingStrategy: 'none' | 'fixed_64' | 'random_uniform' | 'tls_record_mimic';
  multiplexing: 'none' | 'smux' | 'quic_streams';
  mimicry: 'none' | 'tls13_chrome_sni' | 'http3_quic' | 'https_websocket' | 'dns_over_https';
  sniDomain?: string;
  activeProbeFallback: 'reset' | 'silent_drop' | 'decoy_https_reality';
  antiReplay: boolean;
  forwardSecrecy: boolean;
  magicPrefixHex?: string;
  notes?: string;
}

export interface ProtocolBenchmarkReport {
  protocolName: string;
  wireBytes: number;
  payloadBytes: number;
  goodputRatio: number; // 0..1
  overheadPercent: number;
  firstByteLatencyMs: number;
  shannonEntropyBits: number; // real 0..8 bits/byte
  securityScore: number; // 0..100
  dpiEvasionScore: number; // 0..100
  activeProbeSurvived: boolean;
  dpiChecks: Array<{
    rule: string;
    passed: boolean;
    detail: string;
  }>;
  verdict: 'PRODUCTION_READY' | 'HARDEN_RECOMMENDED' | 'BLOCKED_BY_DPI';
}

export interface MitmRule {
  protocol?: AppProtocol | 'ANY';
  port?: number | 'ANY';
  keyword?: string;
  action: 'replace_body' | 'inject_header' | 'strip_tls' | 'sniff_only';
  value?: string;
}

export interface MitmSession {
  id: string;
  attackerId: string;
  victimId: string;
  targetId: string;
  active: boolean;
  tamperEnabled: boolean;
  tamperText: string;
  rule?: MitmRule;
}

export interface CryptoResult {
  backend: 'node-openssl' | 'webcrypto-ts' | 'sm-crypto-gb';
  actualPrimitive?: string;
  envelopeId?: string;
  algorithm: CryptoAlgorithm;
  keyBits: number;
  ivHex: string;
  nonceHex?: string;
  authTagHex: string;
  wrappedKeyHex?: string;
  ciphertextHex: string;
  ciphertextBase64: string;
  decryptedPreview: string;
  hashAlgo: HashAlgo;
  digestHex: string;
  signatureMode: SignatureMode;
  signatureHex: string;
  signatureValid: boolean;
  verifyError?: string;
  keyExchangeInfo: string;
}
