import {
  bytesToHex,
  DesCipherMode,
  desDecrypt,
  desDecryptFirstBlockWithSubkeys,
  desEncrypt,
  desGenerateSubkeys,
  desKey56ToBytes,
  hexToBytes,
} from '../crypto/desCore';
import {
  encodeChallenge128,
  isPrintableAsciiBlock,
  PlaintextScoreResult,
  scoreEnglishPlaintext,
} from '../crypto/plaintextScorer';
import { DesSearchBatchRequest, DesSearchBatchResult, DesSearchCandidate } from './types';

const MAX_BATCH_KEYS = 65536;
const MAX_CANDIDATES = 16;
const MAX_CIPHERTEXT_HEX = 8192;

function parseHexBigInt56(hex: string): bigint {
  const clean = String(hex ?? '').trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]{1,16}$/.test(clean)) {
    throw new Error('Invalid 56-bit hex key');
  }
  return BigInt(`0x${clean}`) & 0x00ffffffffffffffn;
}

function fnv1aUpdateBytes(hash: number, bytes: Uint8Array): number {
  let h = hash >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i] ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function fnv1aHex(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function hexToAscii(hex: string): string {
  const bytes = hexToBytes(hex);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i] ?? 0);
  }
  return out;
}

export function asciiToHex(text: string): string {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    out[i] = text.charCodeAt(i) & 0xff;
  }
  return bytesToHex(out);
}

export interface NodeCryptoToolkit {
  desKey56ToBytesHex: (key56Hex: string) => string;
  desEncrypt: (plaintextHex: string, key56Hex: string, mode?: DesCipherMode, ivHex?: string) => string;
  desDecrypt: (ciphertextHex: string, key56Hex: string, mode?: DesCipherMode, ivHex?: string) => string;
  desSearchBatch: (req: DesSearchBatchRequest) => DesSearchBatchResult;
  encodeChallenge128Hex: (sentence: string) => string;
  isPrintableAsciiHex: (hex: string) => boolean;
  scoreEnglish: (text: string) => PlaintextScoreResult;
  fnv1a: (input: string) => string;
  hexToAscii: (hex: string) => string;
  asciiToHex: (text: string) => string;
}

export function createNodeCryptoToolkit(): NodeCryptoToolkit {
  return Object.freeze({
    desKey56ToBytesHex(key56Hex: string): string {
      const k56 = parseHexBigInt56(key56Hex);
      return bytesToHex(desKey56ToBytes(k56));
    },

    desEncrypt(
      plaintextHex: string,
      key56Hex: string,
      mode: DesCipherMode = 'CBC',
      ivHex = '0000000000000000'
    ): string {
      const pt = hexToBytes(String(plaintextHex ?? '').slice(0, MAX_CIPHERTEXT_HEX));
      const key8 = desKey56ToBytes(parseHexBigInt56(key56Hex));
      const iv = hexToBytes(ivHex);
      return bytesToHex(desEncrypt(pt, key8, mode, iv));
    },

    desDecrypt(
      ciphertextHex: string,
      key56Hex: string,
      mode: DesCipherMode = 'CBC',
      ivHex = '0000000000000000'
    ): string {
      const ct = hexToBytes(String(ciphertextHex ?? '').slice(0, MAX_CIPHERTEXT_HEX));
      const key8 = desKey56ToBytes(parseHexBigInt56(key56Hex));
      const iv = hexToBytes(ivHex);
      return bytesToHex(desDecrypt(ct, key8, mode, iv));
    },

    desSearchBatch(req: DesSearchBatchRequest): DesSearchBatchResult {
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const ct = hexToBytes(String(req.ciphertextHex ?? '').slice(0, MAX_CIPHERTEXT_HEX));
      if (ct.length < 8) {
        return { tested: 0, durationMs: 1, sampleHash: '811c9dc5', candidates: [] };
      }
      const mode: DesCipherMode = req.mode === 'ECB' ? 'ECB' : 'CBC';
      const iv = req.ivHex ? hexToBytes(req.ivHex) : new Uint8Array(8);
      const prefix = parseHexBigInt56(req.keyPrefix56Hex);
      const rawStart = Number.isFinite(req.startOffset) ? Math.floor(req.startOffset) : 0;
      const rawCount = Number.isFinite(req.count) ? Math.floor(req.count) : 1;
      const start = Math.max(0, rawStart);
      const count = Math.max(1, Math.min(MAX_BATCH_KEYS, rawCount));
      const minScore = req.minScore ?? 60;

      const key8 = new Uint8Array(8);
      const subkeys = new Uint32Array(32);
      const block0 = new Uint8Array(8);
      const last = count - 1;
      const mid = last >>> 1;
      let sampleHash = 0x811c9dc5;
      const candidates: DesSearchCandidate[] = [];

      for (let i = 0; i < count; i++) {
        // Addition avoids key collisions when keyPrefix56Hex is non-aligned.
        const k56 = (prefix + BigInt(start + i)) & 0x00ffffffffffffffn;
        desKey56ToBytes(k56, key8);
        desGenerateSubkeys(key8, subkeys);
        desDecryptFirstBlockWithSubkeys(ct, subkeys, mode, iv, block0);

        if (i === 0 || i === mid || i === last) {
          sampleHash = fnv1aUpdateBytes(sampleHash, block0);
        }

        if (isPrintableAsciiBlock(block0)) {
          const full = desDecrypt(ct, key8, mode, iv);
          const scored = scoreEnglishPlaintext(full);
          if ((minScore <= 0 || scored.ok || scored.score >= minScore) && candidates.length < MAX_CANDIDATES) {
            candidates.push({
              key56Hex: k56.toString(16).padStart(14, '0'),
              key64Hex: bytesToHex(key8),
              firstBlockHex: bytesToHex(block0),
              plaintext: scored.text,
              score: scored.score,
            });
          }
        }
      }

      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        tested: count,
        durationMs: Math.max(1, Math.round(t1 - t0)),
        sampleHash: sampleHash.toString(16).padStart(8, '0'),
        candidates,
      };
    },

    encodeChallenge128Hex(sentence: string): string {
      return bytesToHex(encodeChallenge128(sentence));
    },

    isPrintableAsciiHex(hex: string): boolean {
      const bytes = hexToBytes(hex);
      for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i] ?? 0;
        if (b < 0x20 || b > 0x7e) return false;
      }
      return bytes.length > 0;
    },

    scoreEnglish(text: string): PlaintextScoreResult {
      const bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff;
      return scoreEnglishPlaintext(bytes);
    },

    fnv1a: fnv1aHex,
    hexToAscii,
    asciiToHex,
  });
}
