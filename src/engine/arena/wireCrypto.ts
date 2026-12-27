import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

const te = new TextEncoder();
const td = new TextDecoder();

export interface ArenaWireEnvelope {
  v: 1;
  alg: 'xchacha20-poly1305';
  nonceHex: string;
  ctB64: string;
}

function randomBytes(len: number): Uint8Array {
  const out = new Uint8Array(len);
  globalThis.crypto.getRandomValues(out);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i]!.toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0) throw new Error('Invalid hex length');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function deriveWireKey(roomToken: string, playerSecret: string): Uint8Array {
  const ikm = te.encode(`${roomToken}:${playerSecret}`);
  const salt = te.encode('netsketch-lan-arena-salt-v1');
  const info = te.encode('xchacha20poly1305-wire-key');
  return hkdf(sha256, ikm, salt, info, 32);
}

/**
 * Encrypts & authenticates a LAN Arena payload (SSE snapshot or client intent) using
 * HKDF-SHA256 + XChaCha20-Poly1305 with a fresh 192-bit random nonce and AAD binding.
 * Works identically over plain LAN HTTP (`http://192.168.x.x`), Electron, and offline browsers.
 */
export function sealArenaWirePayload(
  roomToken: string,
  playerSecret: string,
  aad: string,
  payload: unknown
): ArenaWireEnvelope {
  const key = deriveWireKey(roomToken, playerSecret);
  const nonce = randomBytes(24);
  const plain = te.encode(JSON.stringify(payload));
  const ct = xchacha20poly1305(key, nonce, te.encode(aad)).encrypt(plain);
  return {
    v: 1,
    alg: 'xchacha20-poly1305',
    nonceHex: bytesToHex(nonce),
    ctB64: bytesToBase64(ct),
  };
}

/**
 * Authenticates & decrypts a LAN Arena wire envelope; throws on wrong key, AAD mismatch, or tampering.
 */
export function openArenaWirePayload<T>(
  roomToken: string,
  playerSecret: string,
  aad: string,
  envelope: ArenaWireEnvelope,
  seenNonces?: Set<string>
): T {
  if (envelope.v !== 1 || envelope.alg !== 'xchacha20-poly1305') {
    throw new Error('Unsupported arena wire envelope version');
  }
  if (typeof envelope.nonceHex !== 'string' || !/^[0-9a-fA-F]{48}$/.test(envelope.nonceHex)) {
    throw new Error('INVALID_NONCE_HEX: Expected strict 48-char hex nonce');
  }
  const nonceKey = envelope.nonceHex.toLowerCase();
  if (seenNonces?.has(nonceKey)) {
    throw new Error('REPLAY_REJECTED: Duplicate LAN arena wire nonce');
  }
  const key = deriveWireKey(roomToken, playerSecret);
  const nonce = hexToBytes(envelope.nonceHex);
  const ct = base64ToBytes(envelope.ctB64);
  const plain = xchacha20poly1305(key, nonce, te.encode(aad)).decrypt(ct);
  if (seenNonces) {
    seenNonces.add(nonceKey);
    if (seenNonces.size > 1024) {
      const oldest = seenNonces.values().next().value;
      if (oldest !== undefined) seenNonces.delete(oldest);
    }
  }
  return JSON.parse(td.decode(plain)) as T;
}
