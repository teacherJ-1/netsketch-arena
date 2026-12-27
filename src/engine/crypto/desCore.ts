import { IP_TABLE, FP_TABLE, PC1_TABLE, PC2_TABLE, KEY_SHIFTS, SP_TABLES } from './desTables';

export type DesCipherMode = 'ECB' | 'CBC';

function popcount7(v: number): number {
  let c = 0;
  let x = v & 0x7f;
  while (x > 0) {
    c += x & 1;
    x >>>= 1;
  }
  return c;
}

/** Expand a 56-bit effective DES key into 8 bytes with FIPS 46-3 odd parity in each LSB. */
export function desKey56ToBytes(key56: bigint, out?: Uint8Array): Uint8Array {
  const buf = out ?? new Uint8Array(8);
  const masked = key56 & 0x00ffffffffffffffn;
  for (let i = 0; i < 8; i++) {
    const shift = BigInt((7 - i) * 7);
    const sevenBits = Number((masked >> shift) & 0x7fn);
    const parity = (popcount7(sevenBits) & 1) === 0 ? 1 : 0;
    buf[i] = (sevenBits << 1) | parity;
  }
  return buf;
}

/** Extract the 56 effective key bits from an 8-byte DES key (ignoring parity LSBs). */
export function desBytesToKey56(key8: Uint8Array): bigint {
  let out = 0n;
  for (let i = 0; i < 8; i++) {
    out = (out << 7n) | BigInt(((key8[i] ?? 0) >>> 1) & 0x7f);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return hex;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length % 2 !== 0) {
    throw new Error('Invalid hex string length');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function getBit64(hi: number, lo: number, bit1Indexed: number): number {
  if (bit1Indexed <= 32) {
    return (hi >>> (32 - bit1Indexed)) & 1;
  }
  return (lo >>> (64 - bit1Indexed)) & 1;
}

function permute64(hi: number, lo: number, table: Uint8Array): [number, number] {
  let outHi = 0;
  let outLo = 0;
  for (let i = 0; i < 32; i++) {
    if (getBit64(hi, lo, table[i]!) !== 0) {
      outHi |= 1 << (31 - i);
    }
  }
  for (let i = 0; i < 32; i++) {
    if (getBit64(hi, lo, table[32 + i]!) !== 0) {
      outLo |= 1 << (31 - i);
    }
  }
  return [outHi >>> 0, outLo >>> 0];
}

function rotl28(val: number, shift: number): number {
  return (((val << shift) | (val >>> (28 - shift))) & 0x0fffffff) >>> 0;
}

/** Generate 16 round subkeys packed as 32 uint32 words: [kHi0, kLo0, ..., kHi15, kLo15] (24 bits each). */
export function desGenerateSubkeys(key8: Uint8Array, out?: Uint32Array): Uint32Array {
  const subkeys = out ?? new Uint32Array(32);
  const kHi =
    (((key8[0] ?? 0) << 24) | ((key8[1] ?? 0) << 16) | ((key8[2] ?? 0) << 8) | (key8[3] ?? 0)) >>> 0;
  const kLo =
    (((key8[4] ?? 0) << 24) | ((key8[5] ?? 0) << 16) | ((key8[6] ?? 0) << 8) | (key8[7] ?? 0)) >>> 0;

  let c = 0;
  let d = 0;
  for (let i = 0; i < 28; i++) {
    if (getBit64(kHi, kLo, PC1_TABLE[i]!) !== 0) c |= 1 << (27 - i);
    if (getBit64(kHi, kLo, PC1_TABLE[28 + i]!) !== 0) d |= 1 << (27 - i);
  }
  c >>>= 0;
  d >>>= 0;

  for (let round = 0; round < 16; round++) {
    const sh = KEY_SHIFTS[round]!;
    c = rotl28(c, sh);
    d = rotl28(d, sh);

    let skHi = 0;
    let skLo = 0;
    for (let i = 0; i < 24; i++) {
      const p1 = PC2_TABLE[i]!;
      const b1 = p1 <= 28 ? (c >>> (28 - p1)) & 1 : (d >>> (56 - p1)) & 1;
      if (b1 !== 0) skHi |= 1 << (23 - i);

      const p2 = PC2_TABLE[24 + i]!;
      const b2 = p2 <= 28 ? (c >>> (28 - p2)) & 1 : (d >>> (56 - p2)) & 1;
      if (b2 !== 0) skLo |= 1 << (23 - i);
    }
    subkeys[round * 2] = skHi >>> 0;
    subkeys[round * 2 + 1] = skLo >>> 0;
  }
  return subkeys;
}

function feistel(r: number, skHi: number, skLo: number): number {
  const s0 = ((((r & 1) << 5) | ((r >>> 27) & 0x1f)) ^ ((skHi >>> 18) & 0x3f)) & 0x3f;
  const s1 = (((r >>> 23) & 0x3f) ^ ((skHi >>> 12) & 0x3f)) & 0x3f;
  const s2 = (((r >>> 19) & 0x3f) ^ ((skHi >>> 6) & 0x3f)) & 0x3f;
  const s3 = (((r >>> 15) & 0x3f) ^ (skHi & 0x3f)) & 0x3f;
  const s4 = (((r >>> 11) & 0x3f) ^ ((skLo >>> 18) & 0x3f)) & 0x3f;
  const s5 = (((r >>> 7) & 0x3f) ^ ((skLo >>> 12) & 0x3f)) & 0x3f;
  const s6 = (((r >>> 3) & 0x3f) ^ ((skLo >>> 6) & 0x3f)) & 0x3f;
  const s7 = (((((r & 0x1f) << 1) | ((r >>> 31) & 1)) ^ (skLo & 0x3f)) & 0x3f);
  return (
    (SP_TABLES[0]![s0]! |
      SP_TABLES[1]![s1]! |
      SP_TABLES[2]![s2]! |
      SP_TABLES[3]![s3]! |
      SP_TABLES[4]![s4]! |
      SP_TABLES[5]![s5]! |
      SP_TABLES[6]![s6]! |
      SP_TABLES[7]![s7]!) >>> 0
  );
}

export function desProcessBlock(
  input: Uint8Array,
  inOffset: number,
  subkeys: Uint32Array,
  encrypt: boolean,
  out: Uint8Array,
  outOffset: number
): void {
  const hi =
    (((input[inOffset] ?? 0) << 24) |
      ((input[inOffset + 1] ?? 0) << 16) |
      ((input[inOffset + 2] ?? 0) << 8) |
      (input[inOffset + 3] ?? 0)) >>> 0;
  const lo =
    (((input[inOffset + 4] ?? 0) << 24) |
      ((input[inOffset + 5] ?? 0) << 16) |
      ((input[inOffset + 6] ?? 0) << 8) |
      (input[inOffset + 7] ?? 0)) >>> 0;

  let [l, r] = permute64(hi, lo, IP_TABLE);

  if (encrypt) {
    for (let round = 0; round < 16; round++) {
      const f = feistel(r, subkeys[round * 2]!, subkeys[round * 2 + 1]!);
      const nextR = (l ^ f) >>> 0;
      l = r;
      r = nextR;
    }
  } else {
    for (let round = 15; round >= 0; round--) {
      const f = feistel(r, subkeys[round * 2]!, subkeys[round * 2 + 1]!);
      const nextR = (l ^ f) >>> 0;
      l = r;
      r = nextR;
    }
  }

  // Final preoutput swap (R16 || L16) before FP.
  const [outHi, outLo] = permute64(r, l, FP_TABLE);
  out[outOffset] = (outHi >>> 24) & 0xff;
  out[outOffset + 1] = (outHi >>> 16) & 0xff;
  out[outOffset + 2] = (outHi >>> 8) & 0xff;
  out[outOffset + 3] = outHi & 0xff;
  out[outOffset + 4] = (outLo >>> 24) & 0xff;
  out[outOffset + 5] = (outLo >>> 16) & 0xff;
  out[outOffset + 6] = (outLo >>> 8) & 0xff;
  out[outOffset + 7] = outLo & 0xff;
}

export function desEncrypt(
  plaintext: Uint8Array,
  key8: Uint8Array,
  mode: DesCipherMode = 'CBC',
  iv?: Uint8Array
): Uint8Array {
  if (plaintext.length === 0 || plaintext.length % 8 !== 0) {
    throw new Error('DES input length must be a positive multiple of 8 bytes');
  }
  const subkeys = desGenerateSubkeys(key8);
  const out = new Uint8Array(plaintext.length);
  const blockBuf = new Uint8Array(8);
  let prev = iv && iv.length === 8 ? iv : new Uint8Array(8);

  for (let off = 0; off < plaintext.length; off += 8) {
    if (mode === 'CBC') {
      for (let j = 0; j < 8; j++) blockBuf[j] = (plaintext[off + j] ?? 0) ^ (prev[j] ?? 0);
      desProcessBlock(blockBuf, 0, subkeys, true, out, off);
      prev = out.subarray(off, off + 8);
    } else {
      desProcessBlock(plaintext, off, subkeys, true, out, off);
    }
  }
  return out;
}

export function desDecrypt(
  ciphertext: Uint8Array,
  key8: Uint8Array,
  mode: DesCipherMode = 'CBC',
  iv?: Uint8Array
): Uint8Array {
  if (ciphertext.length === 0 || ciphertext.length % 8 !== 0) {
    throw new Error('DES ciphertext length must be a positive multiple of 8 bytes');
  }
  const subkeys = desGenerateSubkeys(key8);
  const out = new Uint8Array(ciphertext.length);
  let prev = iv && iv.length === 8 ? iv : new Uint8Array(8);

  for (let off = 0; off < ciphertext.length; off += 8) {
    desProcessBlock(ciphertext, off, subkeys, false, out, off);
    if (mode === 'CBC') {
      for (let j = 0; j < 8; j++) out[off + j] = (out[off + j] ?? 0) ^ (prev[j] ?? 0);
      prev = ciphertext.subarray(off, off + 8);
    }
  }
  return out;
}

/** Fast first-block decryption for L1 printable-ASCII pruning during keyspace search. */
export function desDecryptFirstBlockWithSubkeys(
  ciphertext: Uint8Array,
  subkeys: Uint32Array,
  mode: DesCipherMode,
  iv: Uint8Array,
  out8: Uint8Array
): void {
  desProcessBlock(ciphertext, 0, subkeys, false, out8, 0);
  if (mode === 'CBC') {
    for (let j = 0; j < 8; j++) {
      out8[j] = (out8[j] ?? 0) ^ (iv[j] ?? 0);
    }
  }
}
