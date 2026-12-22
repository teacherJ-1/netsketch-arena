const mask = '[REDACTED]';
const sensitive =
  /password|passwd|secret|token|api[-_]?key|private[-_]?key|authorization|cookie|microScript|scriptState|sessionTable|passphrase|credential|preSharedKey|cdnCachedKeys|keyFingerprint/i;

function scrub(text: string) {
  return text
    .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)/gi, mask)
    .replace(/[a-z]:[\\/]+Users[\\/]+[^\\/"'\r\n]+/gi, '<USER_HOME>')
    .replace(/Bearer\s+[\w.~+/-]+=*/gi, 'Bearer ' + mask)
    .replace(/AKIA[A-Z0-9]{16}|(?:sk_live_|sk_test_|ghp_|gho_|github_pat_|ghs_|AIza)[\w-]{8,}/g, mask)
    .replace(
      /(?:password|passwd|token|secret|api[-_]?key|private[-_]?key|authorization|passphrase)["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^,\s};&]+)/gi,
      mask
    );
}

export function sanitizeDiagnostics(value: unknown, depth = 0): unknown {
  if (depth > 32) return mask;
  if (typeof value === 'string') return scrub(value);
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item: unknown) => sanitizeDiagnostics(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]: [string, unknown]) => [
      scrub(key),
      sensitive.test(key) ? mask : sanitizeDiagnostics(item, depth + 1),
    ])
  );
}
