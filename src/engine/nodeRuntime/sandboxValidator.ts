export const MAX_CODE_BYTES = 24 * 1024;
export const MAX_KV_KEYS = 256;
export const MAX_KV_VALUE_BYTES = 64 * 1024;
export const MAX_SEND_PAYLOAD_BYTES = 32 * 1024;
export const MAX_ACTIONS_PER_EVENT = 24;
export const MAX_SENDS_PER_EVENT = 12;

export const RESERVED_KV_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'toString',
  'valueOf',
  'hasOwnProperty',
]);

const FORBIDDEN_TOKEN_RE =
  /\b(window|document|globalThis|self|top|parent|frames|netSketchBridge|postMessage|onmessage|addEventListener|removeEventListener|dispatchEvent|close|fetch|XMLHttpRequest|WebSocket|EventSource|BroadcastChannel|importScripts|localStorage|sessionStorage|indexedDB|caches|navigator|location|process|require|import|eval|Function|Reflect|Proxy|Worker|SharedWorker|WebTransport|RTCPeerConnection|constructor|__proto__|prototype|getPrototypeOf|setPrototypeOf|defineProperty|defineProperties|__defineGetter__|__defineSetter__|__lookupGetter__|__lookupSetter__)\b/;

/**
 * Lexical scanner that strips comments and static string contents while preserving
 * live code inside template literal `${...}` interpolations.
 */
export function stripStringsAndComments(code: string): string {
  let out = '';
  let i = 0;
  const n = code.length;
  const tplBraceDepth: number[] = [];

  const scanTemplateText = () => {
    while (i < n) {
      if (code[i] === '\\') { i += 2; continue; }
      if (code[i] === '`') { i++; break; }
      if (code[i] === '$' && code[i + 1] === '{') {
        i += 2;
        tplBraceDepth.push(0);
        out += ' ( ';
        break;
      }
      i++;
    }
  };

  const prevNonSpace = (s: string): string => {
    for (let k = s.length - 1; k >= 0; k--) {
      if (!/\s/.test(s[k]!)) return s[k]!;
    }
    return '';
  };

  while (i < n) {
    const ch = code[i]!;
    const next = code[i + 1];
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && code[i] !== '\n') i++;
      out += ' ';
      continue;
    }
    // Skip JS RegExp literals (/pattern/flags) so quotes/comment tokens inside regexes cannot blind the scanner
    if (ch === '/' && next !== '/' && next !== '*') {
      const prev = prevNonSpace(out);
      const regexAllowed = !prev || '([{:;,=!?&|+-*~^%<>'.includes(prev);
      if (regexAllowed) {
        let j = i + 1;
        let inClass = false;
        let closed = false;
        while (j < n && code[j] !== '\n' && code[j] !== '\r') {
          const rc = code[j]!;
          if (rc === '\\') { j += 2; continue; }
          if (rc === '[') inClass = true;
          else if (rc === ']') inClass = false;
          else if (rc === '/' && !inClass) { closed = true; j++; break; }
          j++;
        }
        if (closed) {
          while (j < n && /[a-zA-Z]/.test(code[j]!)) j++;
          i = j;
          out += ' /re/ ';
          continue;
        }
      }
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      while (i < n && code[i] !== q) {
        if (code[i] === '\\') i++;
        i++;
      }
      i++;
      out += '""';
      continue;
    }
    if (ch === '`') {
      i++;
      out += '""';
      scanTemplateText();
      continue;
    }
    if (tplBraceDepth.length > 0) {
      if (ch === '{') {
        tplBraceDepth[tplBraceDepth.length - 1] = (tplBraceDepth[tplBraceDepth.length - 1] ?? 0) + 1;
      } else if (ch === '}') {
        const d = tplBraceDepth[tplBraceDepth.length - 1] ?? 0;
        if (d === 0) {
          tplBraceDepth.pop();
          i++;
          out += ' ) ';
          scanTemplateText();
          continue;
        }
        tplBraceDepth[tplBraceDepth.length - 1] = d - 1;
      }
    }
    out += ch;
    i++;
  }
  return out;
}

export function sanitizeCloneableValue(val: unknown, depth = 0): { ok: boolean; value: unknown } {
  if (depth > 8) return { ok: false, value: undefined };
  if (val === null || val === undefined) return { ok: true, value: val };
  const t = typeof val;
  if (t === 'boolean' || t === 'string') return { ok: true, value: val };
  if (t === 'number') return { ok: Number.isFinite(val), value: Number.isFinite(val) ? val : 0 };
  if (t === 'function' || t === 'symbol' || t === 'bigint') return { ok: false, value: undefined };
  if (Array.isArray(val)) {
    const arr: unknown[] = [];
    for (let i = 0; i < Math.min(val.length, 256); i++) {
      const item = sanitizeCloneableValue(val[i], depth + 1);
      if (!item.ok) return { ok: false, value: undefined };
      arr.push(item.value);
    }
    return { ok: true, value: arr };
  }
  if (t === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (RESERVED_KV_KEYS.has(k)) continue;
      const child = sanitizeCloneableValue(v, depth + 1);
      if (!child.ok) return { ok: false, value: undefined };
      out[k] = child.value;
    }
    return { ok: true, value: out };
  }
  return { ok: false, value: undefined };
}

export function validateNodeProgramCode(code: string): { ok: boolean; error?: string } {
  if (typeof code !== 'string') return { ok: false, error: 'Program code must be a string' };
  if (code.length > MAX_CODE_BYTES) return { ok: false, error: `Program exceeds ${MAX_CODE_BYTES} byte limit` };
  const stripped = stripStringsAndComments(code);
  if (/\\u[0-9a-fA-F{]/.test(stripped)) {
    return { ok: false, error: 'Unicode identifier escapes are disallowed in sandboxed node scripts' };
  }
  const bad = stripped.match(FORBIDDEN_TOKEN_RE);
  if (bad) {
    return { ok: false, error: `Disallowed identifier outside strings: ${bad[1]}` };
  }
  const ESCAPE_HELPER_RE = /\b(fromCharCode|fromCodePoint|atob|getOwnPropertyDescriptor|getOwnPropertyDescriptors|getPrototypeOf|setPrototypeOf|Reflect|setTimeout|setInterval|queueMicrotask|WebAssembly|Atomics|SharedArrayBuffer|MessageChannel)\b/;
  const escBad = stripped.match(ESCAPE_HELPER_RE);
  if (escBad) {
    return { ok: false, error: `Disallowed sandbox escape helper: ${escBad[1]}` };
  }
  if (/\[\s*["'`]\s*(?:constructor|__proto__|prototype|__defineGetter__|__defineSetter__|eval|Function)\s*["'`]\s*\]/.test(code)) {
    return { ok: false, error: 'Computed access to prototype/constructor internals is disallowed in sandboxed node scripts' };
  }
  if (/\[\s*""\s*\+\s*""\s*\]/.test(stripped) || /\[[^\]]*["']\s*\+\s*["'][^\]]*\]/.test(code)) {
    return { ok: false, error: 'Computed string-concatenation property access is disallowed in sandboxed node scripts' };
  }
  return { ok: true };
}
