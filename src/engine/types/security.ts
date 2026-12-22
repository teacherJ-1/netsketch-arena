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
  port: number | 'ANY';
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
