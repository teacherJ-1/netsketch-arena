const os = require('node:os');
const nodeCrypto = require('node:crypto');

const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

function pickLanIpv4Addresses() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const addr of entries) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      const priority = addr.address.startsWith('192.168.')
        ? 0
        : addr.address.startsWith('10.')
          ? 1
          : addr.address.startsWith('172.')
            ? 2
            : 3;
      candidates.push({ address: addr.address, priority });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates.map((c) => c.address);
}

function timingSafeMatch(expected, actual) {
  if (!expected || typeof actual !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  return a.length === b.length && nodeCrypto.timingSafeEqual(a, b);
}

function parseNamedCookie(cookieHeader, name) {
  if (typeof cookieHeader !== 'string' || !name) return '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === name) {
      return part.slice(idx + 1).trim();
    }
  }
  return '';
}

function parseCookieToken(cookieHeader) {
  return parseNamedCookie(cookieHeader, 'ns_arena_t');
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

module.exports = {
  SEC_HEADERS,
  pickLanIpv4Addresses,
  timingSafeMatch,
  parseNamedCookie,
  parseCookieToken,
  readJsonBody,
};
