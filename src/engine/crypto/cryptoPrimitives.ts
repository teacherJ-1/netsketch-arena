import { sm2, sm3 } from 'sm-crypto';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { sha3_256 } from '@noble/hashes/sha3.js';
import { blake2b } from '@noble/hashes/blake2.js';
import { CryptoAlgorithm, CryptoResult, HashAlgo, SignatureMode } from '../types';
import {
  MAX_LOCAL_CRYPTO_KEYS,
  MAX_LOCAL_NONCE_WINDOW,
  MAX_LOCAL_PAIR_KEYS,
  MAX_LOCAL_TRACKED_HOSTS,
} from '../../config/constants';

export const te = new TextEncoder();
export const td = new TextDecoder();

export interface SealedWireEnvelope {
  backend: CryptoResult['backend'];
  actualPrimitive: string;
  envelopeId: string;
  algorithm: CryptoAlgorithm;
  senderId: string;
  receiverId: string;
  keyBits: number;
  ivHex: string;
  nonceHex: string;
  authTagHex: string;
  wrappedKeyHex: string;
  ciphertextHex: string;
  ciphertextBase64: string;
  hashAlgo: HashAlgo;
  digestHex: string;
  signatureMode: SignatureMode;
  signatureHex: string;
  keyExchangeInfo: string;
}

export interface OpenVerifyOutcome {
  ok: boolean;
  replayRejected: boolean;
  signatureValid: boolean;
  decryptedText: string;
  error: string;
}

export function buildWireSignaturePayload(
  envelope: Pick<SealedWireEnvelope, 'algorithm' | 'senderId' | 'receiverId' | 'ivHex' | 'nonceHex' | 'authTagHex'> & {
    wrappedKeyHex?: string;
  },
  wireBytes: Uint8Array
): Uint8Array<ArrayBuffer> {
  const fields = [
    envelope.algorithm,
    envelope.senderId,
    envelope.receiverId,
    envelope.ivHex,
    envelope.nonceHex,
    envelope.authTagHex,
    envelope.wrappedKeyHex ?? '',
  ];
  const chunks: Uint8Array[] = [te.encode('NetSketch-WireSignature-v2')];
  for (const value of fields) {
    const field = te.encode(value);
    const length = new Uint8Array(4);
    new DataView(length.buffer).setUint32(0, field.length);
    chunks.push(length, field);
  }
  const wireLength = new Uint8Array(4);
  new DataView(wireLength.buffer).setUint32(0, wireBytes.length);
  chunks.push(wireLength, wireBytes);
  const result = new Uint8Array(chunks.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return toArrayBuf(result);
}

export interface LocalKeyRecord {
  binding?: string;
  mode:
    | 'none'
    | 'aes-gcm'
    | 'chacha20-poly1305'
    | 'aes-cbc-hmac'
    | 'aes-ctr-hmac'
    | 'rsa-hybrid'
    | 'x25519-aes-gcm'
    | 'x25519-chacha20'
    | 'sm4-cbc'
    | 'sm2-ecc';
  aesKey?: CryptoKey;
  rawKey?: Uint8Array;
  macKey?: CryptoKey;
  sm4KeyHex?: string;
  smMacKeyHex?: string;
  ephPubKey?: Uint8Array;
  hkdfSalt?: Uint8Array;
  algorithm?: CryptoAlgorithm;
  receiverId?: string;
  plaintextNonEmpty?: boolean;
  usesNonceReplay: boolean;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const trimmed = String(hex ?? '').trim();
  if (trimmed.length > 0 && !/^[0-9a-fA-F]+$/.test(trimmed)) {
    throw new Error('INVALID_HEX_INPUT');
  }
  const clean = trimmed.length % 2 === 0 ? trimmed : `0${trimmed}`;
  const out = new Uint8Array(new ArrayBuffer(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i] ?? 0);
  return btoa(s);
}

export function randomBytes(len: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(len));
  globalThis.crypto.getRandomValues(out);
  return out;
}

export function toArrayBuf(u8: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(u8.byteLength));
  out.set(u8);
  return out;
}

/** Constant-time hex comparison to prevent timing side-channels on MAC checks. */
export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const sm2KeyCache = new Map<string, { publicKey: string; privateKey: string }>();
const ed25519KeyCache = new Map<string, { publicKey: Uint8Array; secretKey: Uint8Array }>();
const x25519KeyCache = new Map<string, { publicKey: Uint8Array; secretKey: Uint8Array }>();
const webKeyCache = new Map<string, { rsa?: CryptoKeyPair; ecdsa?: CryptoKeyPair; ecdh?: CryptoKeyPair }>();
const pairHmacKeys = new Map<string, CryptoKey>();
const localKeyStore = new Map<string, LocalKeyRecord>();
const localSeenNonces = new Map<string, Map<string, true>>();
const electronSm2SigEnvelopes = new Map<string, true>();

export function recordElectronSm2SigEnvelope(envelopeId: string): void {
  lruTouchOrSet(electronSm2SigEnvelopes, envelopeId, true, MAX_LOCAL_CRYPTO_KEYS);
}

export function requiresElectronSm2Sig(envelopeId: string): boolean {
  return electronSm2SigEnvelopes.has(envelopeId);
}

export function getX25519KeyPair(hostId: string) {
  const existing = lruGet(x25519KeyCache, hostId);
  if (existing) return existing;
  return lruTouchOrSet(x25519KeyCache, hostId, x25519.keygen(), MAX_LOCAL_TRACKED_HOSTS);
}

function lruTouchOrSet<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): V {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
    else break;
  }
  return value;
}

function lruGet<K, V>(map: Map<K, V>, key: K): V | undefined {
  if (!map.has(key)) return undefined;
  const val = map.get(key)!;
  map.delete(key);
  map.set(key, val);
  return val;
}

export function lruSetLocalKey(id: string, rec: LocalKeyRecord) {
  lruTouchOrSet(localKeyStore, id, rec, MAX_LOCAL_CRYPTO_KEYS);
}

export function lruGetLocalKey(id: string): LocalKeyRecord | null {
  return localKeyStore.get(id) ?? null;
}

export function getLocalNonceWindow(receiverId: string): Map<string, true> {
  const existing = lruGet(localSeenNonces, receiverId);
  if (existing) return existing;
  const fresh = new Map<string, true>();
  localSeenNonces.set(receiverId, fresh);
  while (localSeenNonces.size > MAX_LOCAL_TRACKED_HOSTS) {
    const evictedHost = localSeenNonces.keys().next().value;
    if (evictedHost === undefined) break;
    localSeenNonces.delete(evictedHost);
    // Fail-closed: cascade-evict local envelope keys whose receiver's replay window was evicted
    for (const [envId, rec] of localKeyStore.entries()) {
      let recReceiver = rec.receiverId;
      if (!recReceiver && rec.binding) {
        try {
          const parsed = JSON.parse(rec.binding) as unknown[];
          if (typeof parsed[2] === 'string') recReceiver = parsed[2];
        } catch {
          // ignore malformed binding
        }
      }
      if (recReceiver === evictedHost) localKeyStore.delete(envId);
    }
  }
  return fresh;
}

export function recordLocalSeenNonce(receiverId: string, nonceHex: string) {
  const win = getLocalNonceWindow(receiverId);
  lruTouchOrSet(win, nonceHex, true, MAX_LOCAL_NONCE_WINDOW);
}

export function _evictLocalKeyForTest(envelopeId: string): void {
  localKeyStore.delete(envelopeId);
}

export function _getLocalCacheSizesForTest() {
  return {
    sm2Keys: sm2KeyCache.size,
    ed25519Keys: ed25519KeyCache.size,
    webKeys: webKeyCache.size,
    pairHmacKeys: pairHmacKeys.size,
    localKeys: localKeyStore.size,
    nonceHosts: localSeenNonces.size,
  };
}

export function getSm2KeyPair(hostId: string) {
  const existing = lruGet(sm2KeyCache, hostId);
  if (existing) return existing;
  return lruTouchOrSet(sm2KeyCache, hostId, sm2.generateKeyPairHex(), MAX_LOCAL_TRACKED_HOSTS);
}

export function getEd25519KeyPair(hostId: string) {
  const existing = lruGet(ed25519KeyCache, hostId);
  if (existing) return existing;
  return lruTouchOrSet(ed25519KeyCache, hostId, ed25519.keygen(), MAX_LOCAL_TRACKED_HOSTS);
}

export async function getWebKeys(hostId: string) {
  const existing = lruGet(webKeyCache, hostId);
  if (existing) return existing;
  return lruTouchOrSet(webKeyCache, hostId, {}, MAX_LOCAL_TRACKED_HOSTS);
}

async function getPairHmacKey(aId: string, bId: string): Promise<CryptoKey> {
  const key = [aId, bId].sort().join('::');
  const existing = lruGet(pairHmacKeys, key);
  if (existing) return existing;
  const generated = await globalThis.crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
  return lruTouchOrSet(pairHmacKeys, key, generated, MAX_LOCAL_PAIR_KEYS);
}

/** Hash routing decoupled from cipher routing so mixing SM3 never downgrades OpenSSL ciphers. */
export async function computeHashDecoupled(
  plaintext: string,
  data: Uint8Array,
  hashAlgo: HashAlgo
): Promise<string> {
  if (hashAlgo === 'sm3') return sm3(plaintext);
  if (typeof window !== 'undefined' && window.netSketchBridge?.hashCrypto) {
    const res = await window.netSketchBridge.hashCrypto(plaintext, hashAlgo);
    return res.digestHex;
  }
  if (hashAlgo === 'sha3-256') return bytesToHex(sha3_256(data));
  if (hashAlgo === 'blake2b512') return bytesToHex(blake2b(data, { dkLen: 64 }));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', toArrayBuf(data));
  return bytesToHex(new Uint8Array(digest));
}

/** Independent wire signing supporting GB/T SM2, Electron OpenSSL, and browser RFC 8032 Ed25519. */
export async function signWireDecoupled(
  wireHex: string,
  wireBytes: Uint8Array<ArrayBuffer>,
  senderId: string,
  receiverId: string,
  signatureMode: SignatureMode,
  bindingPayload?: Uint8Array<ArrayBuffer>
): Promise<string> {
  const signedBytes = bindingPayload ?? wireBytes;
  const signedHex = bindingPayload ? bytesToHex(bindingPayload) : wireHex;
  if (signatureMode === 'none') return '';
  if (signatureMode === 'sm2-sig') {
    const sKp = getSm2KeyPair(senderId);
    return sm2.doSignature(signedHex, sKp.privateKey, { hash: true });
  }
  if (typeof window !== 'undefined' && window.netSketchBridge?.signHexCrypto) {
    return window.netSketchBridge.signHexCrypto(bytesToHex(signedBytes), senderId, receiverId, signatureMode);
  }
  if (signatureMode === 'ed25519') {
    const kp = getEd25519KeyPair(senderId);
    return bytesToHex(ed25519.sign(signedBytes, kp.secretKey));
  }
  if (signatureMode === 'ecdsa-p256') {
    const sKeys = await getWebKeys(senderId);
    if (!sKeys.ecdsa) {
      sKeys.ecdsa = await globalThis.crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign', 'verify']
      );
    }
    const sigBuf = await globalThis.crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      sKeys.ecdsa.privateKey,
      signedBytes
    );
    return bytesToHex(new Uint8Array(sigBuf));
  }
  const macKey = await getPairHmacKey(senderId, receiverId);
  const sigBuf = await globalThis.crypto.subtle.sign('HMAC', macKey, signedBytes);
  return bytesToHex(new Uint8Array(sigBuf));
}

export async function verifyWireDecoupled(
  wireHex: string,
  wireBytes: Uint8Array<ArrayBuffer>,
  senderId: string,
  receiverId: string,
  signatureMode: SignatureMode,
  signatureHex: string,
  bindingPayload?: Uint8Array<ArrayBuffer>
): Promise<boolean> {
  const signedBytes = bindingPayload ?? wireBytes;
  const signedHex = bindingPayload ? bytesToHex(bindingPayload) : wireHex;
  if (signatureMode === 'none') return true;
  if (signatureMode === 'sm2-sig') {
    const sKp = lruGet(sm2KeyCache, senderId);
    if (!sKp) return false;
    return sm2.doVerifySignature(signedHex, signatureHex, sKp.publicKey, { hash: true });
  }
  if (typeof window !== 'undefined' && window.netSketchBridge?.verifyHexCrypto) {
    return window.netSketchBridge.verifyHexCrypto(bytesToHex(signedBytes), senderId, receiverId, signatureMode, signatureHex);
  }
  if (signatureMode === 'ed25519') {
    const kp = lruGet(ed25519KeyCache, senderId);
    if (!kp) return false;
    try {
      return ed25519.verify(hexToBytes(signatureHex), signedBytes, kp.publicKey);
    } catch {
      return false;
    }
  }
  if (signatureMode === 'ecdsa-p256') {
    const sKeys = await getWebKeys(senderId);
    if (!sKeys.ecdsa) return false;
    try {
      return await globalThis.crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        sKeys.ecdsa.publicKey,
        hexToBytes(signatureHex),
        signedBytes
      );
    } catch {
      return false;
    }
  }
  try {
    const macKey = await getPairHmacKey(senderId, receiverId);
    return await globalThis.crypto.subtle.verify('HMAC', macKey, hexToBytes(signatureHex), signedBytes);
  } catch {
    return false;
  }
}
