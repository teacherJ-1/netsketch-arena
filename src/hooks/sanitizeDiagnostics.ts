const REDACTED_KEY_RE =
  /(secret|token|password|passwd|apikey|api_key|privatekey|private_key|authorization|masterkey|master_key|wrappedkey|joinurl|cookie|microscript|scriptstate|sessiontable)/i;

function scrubString(input: string): string {
  return input
    .replace(/[A-Za-z]:(?:\\+|\/+)Users(?:\\+|\/+)[^\\/\r\n"']+?(?=[\\/]|$)/gi, '<USER_HOME>')
    .replace(/\/Users\/[^/\r\n"']+?(?=\/|$)/g, '<USER_HOME>')
    .replace(/\/home\/[^/\r\n"']+?(?=\/|$)/g, '<USER_HOME>')
    .replace(/([?&](?:t|ps|token|secret)=)[^&#\s"']+/gi, '$1[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/(sk_live_|sk_test_|ghp_|gho_|AIza)[A-Za-z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/\b(?:github_pat_|ghs_)[A-Za-z0-9_]{10,}/g, '[REDACTED]')
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED]')
    .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?-----END [^-]*PRIVATE KEY-----/g, '[REDACTED]');
}

/**
 * Recursively sanitizes diagnostic payloads for safe browser export:
 * handles circular refs (ancestor tracking), BigInt, Error, Windows/macOS/Linux paths,
 * AWS/Bearer/PEM secrets, and sensitive session/script keys.
 */
export function sanitizeDiagnostics(
  value: unknown,
  ancestors = new Set<object>(),
  depth = 0
): unknown {
  if (depth > 16) return '[MaxDepth]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'function' || typeof value === 'symbol') return String(value);
  if (value instanceof Error) {
    return {
      name: scrubString(value.name || 'Error'),
      message: scrubString(value.message || ''),
      stack: scrubString(value.stack || ''),
    };
  }
  if (typeof value !== 'object') return String(value);
  if (ancestors.has(value)) return '[Circular]';
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => sanitizeDiagnostics(item, ancestors, depth + 1));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACTED_KEY_RE.test(k) ? '[REDACTED]' : sanitizeDiagnostics(v, ancestors, depth + 1);
    }
    return out;
  } finally {
    ancestors.delete(value);
  }
}

export const sanitizeDiagnosticsValue = sanitizeDiagnostics;
