// Two-stage English plaintext recognizer for 128-byte DES challenge recovery.

export const CHALLENGE_BYTES = 128;

const COMMON_ENGLISH_WORDS = new Set([
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'it', 'for', 'not', 'on', 'with',
  'as', 'you', 'do', 'at', 'this', 'but', 'by', 'from', 'they', 'we', 'say', 'her', 'she', 'or',
  'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'is', 'are', 'was', 'were',
  'secret', 'key', 'message', 'cipher', 'des', 'challenge', 'security', 'network', 'plaintext',
  'distributed', 'volunteer', 'computing', 'break', 'found', 'annual', 'summit', 'data', 'safe',
  'congratulations', 'winner', 'code', 'flag', 'crypto', 'strong', 'weak', 'bits', 'hello', 'world',
]);

/** Encode an English sentence to exactly 128 bytes of printable ASCII (space-padded). */
export function encodeChallenge128(sentence: string): Uint8Array {
  const sanitized = sentence.replace(/[^\x20-\x7e]/g, ' ').trim();
  const text = sanitized.length > 0 ? sanitized : 'The secret key challenge proves 56-bit DES is too short for modern distributed computing.';
  const out = new Uint8Array(CHALLENGE_BYTES);
  out.fill(0x20);
  const len = Math.min(text.length, CHALLENGE_BYTES);
  for (let i = 0; i < len; i++) {
    out[i] = text.charCodeAt(i) & 0x7f;
  }
  return out;
}

/** L1 fast filter on the first 8-byte DES block (rejects >99.9% of wrong keys immediately). */
export function isPrintableAsciiBlock(block8: Uint8Array): boolean {
  for (let i = 0; i < 8; i++) {
    const b = block8[i] ?? 0;
    if (b < 0x20 || b > 0x7e) return false;
  }
  return true;
}

export interface PlaintextScoreResult {
  ok: boolean;
  score: number;
  text: string;
}

/** L2 full-message English heuristic scorer across all 128 decrypted bytes. */
export function scoreEnglishPlaintext(bytes: Uint8Array): PlaintextScoreResult {
  if (bytes.length === 0) return { ok: false, score: 0, text: '' };

  let letters = 0;
  let spaces = 0;
  let commonFreqLetters = 0;
  let symbols = 0;
  let raw = '';

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] ?? 0;
    if ((b < 0x20 || b > 0x7e) && b !== 0x0a && b !== 0x0d && b !== 0x09) {
      return { ok: false, score: 0, text: '' };
    }
    raw += String.fromCharCode(b);
    if ((b >= 0x41 && b <= 0x5a) || (b >= 0x61 && b <= 0x7a)) {
      letters++;
      const lower = b | 0x20;
      // ETAOIN SHRDLU cover ~78% of English letters.
      if (
        lower === 0x65 || lower === 0x74 || lower === 0x61 || lower === 0x6f ||
        lower === 0x69 || lower === 0x6e || lower === 0x73 || lower === 0x68 ||
        lower === 0x72 || lower === 0x64 || lower === 0x6c || lower === 0x75
      ) {
        commonFreqLetters++;
      }
    } else if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) {
      spaces++;
    } else if (!(b >= 0x30 && b <= 0x39) && b !== 0x2e && b !== 0x2c && b !== 0x2d && b !== 0x21 && b !== 0x3f && b !== 0x3a && b !== 0x27 && b !== 0x22) {
      symbols++;
    }
  }

  const trimmed = raw.trim();
  if (trimmed.length < 8) return { ok: false, score: 0, text: trimmed };

  const nonSpaceLen = Math.max(1, trimmed.replace(/\s+/g, '').length);
  const letterRatio = letters / nonSpaceLen;
  const freqRatio = letters > 0 ? commonFreqLetters / letters : 0;
  const symbolRatio = symbols / nonSpaceLen;
  const words = trimmed
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0);
  const dictHits = words.filter((w) => COMMON_ENGLISH_WORDS.has(w)).length;
  const dictRatio = words.length > 0 ? dictHits / words.length : 0;

  let score = 0;
  score += Math.min(35, letterRatio * 40);
  score += Math.min(25, freqRatio * 32);
  score += spaces >= 2 ? 15 : spaces * 5;
  score += Math.min(25, dictHits * 7 + dictRatio * 18);
  score -= symbolRatio * 45;

  const ok =
    letterRatio >= 0.55 &&
    freqRatio >= 0.45 &&
    symbolRatio <= 0.15 &&
    spaces >= 1 &&
    (dictHits >= 1 || score >= 68);

  return { ok, score: Math.max(0, Math.min(100, Math.round(score))), text: trimmed };
}
