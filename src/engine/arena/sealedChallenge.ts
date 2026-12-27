import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { CustomProtocolSpec, HostNode, NetworkLink, RfWall, SubnetZone } from '../types';

const te = new TextEncoder();
const td = new TextDecoder();

/** Scrypt parameters balancing strong offline brute-force resistance with crisp interactive UX (~150ms). */
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, dkLen: 32 };
const MAX_SCRYPT_N = 65536;
const MAX_SCRYPT_R = 16;
const MAX_SCRYPT_P = 4;

export interface SealedBlueBlueprintData {
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  subnets: SubnetZone[];
  customProtocols: CustomProtocolSpec[];
}

export interface SealedChallengePackage {
  format: 'netsketch-sealed-challenge';
  version: 1;
  challengeId: string;
  title: string;
  author: string;
  createdAt: number;
  description: string;
  /** Redacted public world loaded into Red's UI: Blue internals/ACLs/DPI/WAF/Flag are completely absent */
  publicWorld: {
    subnets: SubnetZone[];
    nodes: HostNode[];
    links: NetworkLink[];
    walls: RfWall[];
  };
  /** Salted SHA-256 commitment of the primary Crown Jewel Flag (never exposes plaintext Flag) */
  flagCommitment: {
    saltHex: string;
    hashHex: string;
  } | null;
  /** Optional list of salted SHA-256 commitments for multi-Flag challenges */
  flagCommitments?: Array<{
    saltHex: string;
    hashHex: string;
  }>;
  /**
   * Master-Key encrypted Blue Blueprint (Scrypt + XChaCha20-Poly1305 + canonical AAD).
   * Cannot be decrypted without the Blue owner's Master Key.
   */
  masterEncryptedBlueprint: {
    kdf: 'scrypt';
    kdfParams: { N: number; r: number; p: number };
    saltHex: string;
    alg: 'xchacha20-poly1305';
    nonceHex: string;
    aad: string;
    ciphertextB64: string;
  };
  /**
   * Local-evaluation UI-isolation capsule for offline black-box play (obfuscated away from
   * React UI/stores; note that true cryptographic blindness requires authoritative host/server evaluation).
   */
  blackBoxCapsule: {
    nonceHex: string;
    ciphertextB64: string;
  };
}

function randomBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  globalThis.crypto.getRandomValues(out);
  return out;
}

function bytesToHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = String(hex || '').trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    throw new Error('Invalid hexadecimal encoding');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function toB64(b: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(b).toString('base64');
  let s = '';
  for (let i = 0; i < b.length; i += 1) s += String.fromCharCode(b[i]!);
  return btoa(s);
}

function fromB64(s: string): Uint8Array {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64'));
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function deriveCapsuleKey(challengeId: string, createdAt: number): Uint8Array {
  return sha256(te.encode(`netsketch-sealed-eval-v1|${challengeId}|${createdAt}`));
}

function extractAllFlags(nodes: HostNode[]): string[] {
  const found = new Set<string>();
  for (const n of nodes) {
    for (const rt of n.serviceConfig?.httpRoutes ?? []) {
      const matches = rt.responseBody.match(/FLAG\{[A-Za-z0-9_-]+\}/g);
      if (matches) {for (const flag of matches) found.add(flag);}
    }
  }
  return Array.from(found);
}

/**
 * Strips ALL sensitive Blue configuration from a node so the public challenge world contains
 * zero ACLs, zero DPI/GFW rules, zero WAF signatures, zero honeypot hints, zero internal routes,
 * zero BGP/DNS/VPN/LB internals, and zero Flag text.
 */
export function redactNodeForSealedChallenge(node: HostNode): HostNode {
  if (node.team === 'red') return { ...node };
  return {
    ...node,
    sealedBlue: true,
    routes: [],
    bgpTable: undefined,
    bgpPeers: undefined,
    ospfLsdb: undefined,
    macTable: undefined,
    dnatRules: undefined,
    overlayTunnels: undefined,
    dnsRecords: undefined,
    tlsCert: undefined,
    trustedCaIds: undefined,
    lbPoolNodeIds: undefined,
    vpnPeerNodeId: undefined,
    spanMirrorToNodeId: undefined,
    interfaces: node.interfaces?.map((nic) => ({
      ...nic,
      inboundAclIds: undefined,
      outboundAclIds: undefined,
    })),
    firewallRules: [],
    customIdsRules: [],
    dpiConfig: undefined,
    serviceConfig: undefined,
    honeypot: false,
    idsEnabled: false,
    ipsAutoBlock: false,
    daiEnabled: false,
    synCookieEnabled: false,
    rpkiEnabled: false,
    microScript: undefined,
    scriptState: undefined,
    sessionTable: [],
    conntrack: [],
    arpTable: [],
    natTable: [],
    logs: ['[SEALED] Blue architecture hidden during black-box challenge.'],
    services: [],
  };
}

/**
 * Exports a Blue Team architecture into a cryptographically sealed cross-network challenge file.
 * The full blueprint is encrypted under `masterKey` using Scrypt + XChaCha20-Poly1305 + AAD.
 */
export function exportSealedBlueChallenge(params: {
  title: string;
  author: string;
  description: string;
  masterKey: string;
  blueprint: SealedBlueBlueprintData;
}): SealedChallengePackage {
  if (params.masterKey.trim().length < 6) {
    throw new Error('Master key must be at least 6 characters');
  }
  const challengeId = `NSC-${bytesToHex(randomBytes(4)).toUpperCase()}`;
  const createdAt = Date.now();
  const salt = randomBytes(16);
  const nonce = randomBytes(24);
  const authorClean = params.author.trim() || 'Blue-Architect';
  const aad = `netsketch-sealed-v1|${challengeId}|${authorClean}`;

  const masterDk = scrypt(te.encode(params.masterKey), salt, SCRYPT_PARAMS);
  const blueprintBytes = te.encode(JSON.stringify(params.blueprint));
  const masterCt = xchacha20poly1305(masterDk, nonce, te.encode(aad)).encrypt(blueprintBytes);

  // Separate opaque black-box simulation capsule (only Blue evaluation rules, never shown in UI)
  const capNonce = randomBytes(24);
  const capKey = deriveCapsuleKey(challengeId, createdAt);
  const blueEvalNodes = params.blueprint.nodes.filter((n) => n.team !== 'red');
  const capCt = xchacha20poly1305(capKey, capNonce, te.encode(challengeId)).encrypt(
    te.encode(JSON.stringify({ nodes: blueEvalNodes, walls: params.blueprint.walls }))
  );

  const flags = extractAllFlags(params.blueprint.nodes);
  const flagCommitments = flags.map((flag) => {
    const fSaltHex = bytesToHex(randomBytes(16));
    const fHash = sha256(te.encode(`${fSaltHex}:${flag}`));
    return { saltHex: fSaltHex, hashHex: bytesToHex(fHash) };
  });
  const flagCommitment = flagCommitments[0] ?? null;

  return {
    format: 'netsketch-sealed-challenge',
    version: 1,
    challengeId,
    title: params.title.trim() || 'Sealed Blue Defense Challenge',
    author: authorClean,
    createdAt,
    description: params.description.trim(),
    publicWorld: {
      subnets: params.blueprint.subnets.map((s) => ({ ...s })),
      nodes: params.blueprint.nodes.map(redactNodeForSealedChallenge),
      links: params.blueprint.links.map((l) => ({ ...l })),
      walls: [], // Hide all RF shield walls in sealed public view
    },
    flagCommitment,
    flagCommitments: flagCommitments.length > 0 ? flagCommitments : undefined,
    masterEncryptedBlueprint: {
      kdf: 'scrypt',
      kdfParams: { N: SCRYPT_PARAMS.N, r: SCRYPT_PARAMS.r, p: SCRYPT_PARAMS.p },
      saltHex: bytesToHex(salt),
      alg: 'xchacha20-poly1305',
      nonceHex: bytesToHex(nonce),
      aad,
      ciphertextB64: toB64(masterCt),
    },
    blackBoxCapsule: {
      nonceHex: bytesToHex(capNonce),
      ciphertextB64: toB64(capCt),
    },
  };
}

/**
 * Verifies the Blue owner's Master Key and decrypts the full editable blueprint.
 * Fails immediately with authentication error if the Master Key is wrong or file was tampered with.
 */
export function unlockSealedBlueChallenge(
  pkg: SealedChallengePackage,
  masterKey: string
): { ok: true; blueprint: SealedBlueBlueprintData } | { ok: false; error: string } {
  try {
    if (pkg.format !== 'netsketch-sealed-challenge' || pkg.version !== 1) {
      return { ok: false, error: 'Invalid sealed challenge format' };
    }
    const mb = pkg.masterEncryptedBlueprint;
    const { N, r, p } = mb.kdfParams ?? {};
    const isPow2 = typeof N === 'number' && Number.isInteger(N) && N >= 1024 && N <= MAX_SCRYPT_N && (N & (N - 1)) === 0;
    if (!isPow2 || !Number.isInteger(r) || r < 1 || r > MAX_SCRYPT_R || !Number.isInteger(p) || p < 1 || p > MAX_SCRYPT_P) {
      return { ok: false, error: 'Unsupported or unsafe Scrypt KDF parameters in challenge file' };
    }
    const canonicalAad = `netsketch-sealed-v1|${pkg.challengeId}|${pkg.author.trim()}`;
    if (mb.aad !== canonicalAad) {
      return { ok: false, error: 'Challenge metadata AAD binding mismatch (file metadata was tampered)' };
    }
    const salt = hexToBytes(mb.saltHex);
    const nonce = hexToBytes(mb.nonceHex);
    const ct = fromB64(mb.ciphertextB64);
    const dk = scrypt(te.encode(masterKey), salt, { N, r, p, dkLen: 32 });
    const plain = xchacha20poly1305(dk, nonce, te.encode(canonicalAad)).decrypt(ct);
    const blueprint = JSON.parse(td.decode(plain)) as SealedBlueBlueprintData;
    return { ok: true, blueprint };
  } catch {
    return {
      ok: false,
      error: 'Master Key verification failed (AEAD tag mismatch — wrong key or tampered challenge file)',
    };
  }
}

/**
 * Opens ONLY the internal black-box evaluation capsule (for module-isolated packet/pentest evaluation).
 * Never exposed to UI components or state stores.
 */
export function openBlackBoxEvalCapsule(pkg: SealedChallengePackage): { nodes: HostNode[]; walls: RfWall[] } | null {
  try {
    const key = deriveCapsuleKey(pkg.challengeId, pkg.createdAt);
    const nonce = hexToBytes(pkg.blackBoxCapsule.nonceHex);
    const ct = fromB64(pkg.blackBoxCapsule.ciphertextB64);
    const plain = xchacha20poly1305(key, nonce, te.encode(pkg.challengeId)).decrypt(ct);
    return JSON.parse(td.decode(plain)) as { nodes: HostNode[]; walls: RfWall[] };
  } catch {
    return null;
  }
}

/** Constant-time Flag verification against salted SHA-256 commitment(s). */
export function verifySealedFlagSubmission(pkg: SealedChallengePackage, candidateFlag: string): boolean {
  const commitments = pkg.flagCommitments?.length
    ? pkg.flagCommitments
    : pkg.flagCommitment
      ? [pkg.flagCommitment]
      : [];
  if (commitments.length === 0) return false;
  const trimmed = candidateFlag.trim();
  let matched = false;
  for (const c of commitments) {
    try {
      const expected = hexToBytes(c.hashHex);
      const actual = sha256(te.encode(`${c.saltHex}:${trimmed}`));
      if (expected.length !== actual.length) continue;
      let diff = 0;
      for (let i = 0; i < expected.length; i += 1) diff |= expected[i]! ^ actual[i]!;
      if (diff === 0) matched = true;
    } catch {
      continue;
    }
  }
  return matched;
}
