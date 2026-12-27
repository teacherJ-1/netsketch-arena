const http = require('node:http');
const os = require('node:os');
const nodeCrypto = require('node:crypto');
const { buildLanNodeHtml } = require('./lanNodePage.cjs');

const MAX_BODY_BYTES = 32 * 1024;
const IPC_TIMEOUT_MS = 5000;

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

function timingSafeTokenMatch(expected, actual) {
  if (!expected || typeof actual !== 'string') return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  return a.length === b.length && nodeCrypto.timingSafeEqual(a, b);
}

const BRIDGE_SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  // Allow 'unsafe-eval' solely for the sandboxed blob: Web Worker executing validated user node scripts
  'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; connect-src 'self'",
};

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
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

function createLanNodeBridge({ ipcMain, getTargetWebContents, logger }) {
  let server = null;
  let port = 0;
  let token = '';
  let addresses = [];
  let reqSeq = 0;
  const pendingIpc = new Map();
  // nodeId -> { clientIp, secret } for strict per-node ownership enforcement on LAN
  const nodeOwners = new Map();

  ipcMain.on('nodeRuntime:lanResponse', (_evt, msg) => {
    if (!msg || typeof msg.reqId !== 'string') return;
    const entry = pendingIpc.get(msg.reqId);
    if (!entry) return;
    clearTimeout(entry.timer);
    pendingIpc.delete(msg.reqId);
    entry.resolve(msg.body ?? {});
  });

  function dispatchToRenderer(action, payload, clientIp) {
    return new Promise((resolve, reject) => {
      const wc = getTargetWebContents();
      if (!wc || wc.isDestroyed()) {
        reject(new Error('Sandbox window unavailable'));
        return;
      }
      const reqId = `lan-node-${++reqSeq}`;
      const timer = setTimeout(() => {
        pendingIpc.delete(reqId);
        reject(new Error('Sandbox renderer timed out'));
      }, IPC_TIMEOUT_MS);
      pendingIpc.set(reqId, { resolve, timer });
      wc.send('nodeRuntime:lanRequest', { reqId, action, payload, clientIp });
    });
  }

  function getStatus() {
    const active = Boolean(server && server.listening);
    const primaryIp = addresses[0] || '127.0.0.1';
    const joinUrl = active ? `http://${primaryIp}:${port}/?t=${token}` : '';
    return {
      running: active,
      port: active ? port : 0,
      token: active ? token : '',
      addresses: active ? addresses : [],
      joinUrl,
    };
  }

  async function start(preferredPort = 0) {
    if (server && server.listening) return getStatus();
    token = nodeCrypto.randomBytes(16).toString('hex');
    addresses = pickLanIpv4Addresses();
    const html = buildLanNodeHtml(token);

    const nextServer = http.createServer(async (req, res) => {
      try {
        const parsed = new URL(req.url || '/', 'http://localhost');
        if (req.method === 'GET' && parsed.pathname === '/') {
          const queryToken = parsed.searchParams.get('t') || '';
          if (!timingSafeTokenMatch(token, queryToken)) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Forbidden: invalid or missing session token.');
            return;
          }
          res.writeHead(200, {
            ...BRIDGE_SEC_HEADERS,
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end(html);
          return;
        }

        if (req.method === 'POST' && parsed.pathname.startsWith('/api/')) {
          const headerToken = req.headers['x-bridge-token'];
          if (!timingSafeTokenMatch(token, Array.isArray(headerToken) ? headerToken[0] : headerToken)) {
            res.writeHead(403, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Invalid bridge token' }));
            return;
          }
          const action = parsed.pathname.slice('/api/'.length);
          if (action !== 'register' && action !== 'poll' && action !== 'actions') {
            res.writeHead(404, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Unknown endpoint' }));
            return;
          }
          const body = await readJsonBody(req);
          const rawIp = String(req.socket.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '');
          const nodeId = typeof body.nodeId === 'string' ? body.nodeId.trim() : '';
          if (action === 'register') {
            if (!nodeId) {
              res.writeHead(400, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'Missing nodeId' }));
              return;
            }
            const existing = nodeOwners.get(nodeId);
            if (!existing && nodeOwners.size >= 64) {
              res.writeHead(429, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'LAN node bridge capacity reached (max 64 devices)' }));
              return;
            }
            if (existing && existing.clientIp !== rawIp) {
              res.writeHead(403, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'Node ID already registered by another host' }));
              return;
            }
            const reply = await dispatchToRenderer(action, body, rawIp);
            if (reply && reply.ok) {
              const secret = existing?.secret || nodeCrypto.randomBytes(16).toString('hex');
              nodeOwners.set(nodeId, { clientIp: rawIp, secret });
              res.writeHead(200, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
              res.end(JSON.stringify({ ...reply, nodeSecret: secret }));
              return;
            }
            res.writeHead(200, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(reply));
            return;
          }
          const owner = nodeOwners.get(nodeId);
          const sentSecret = Array.isArray(req.headers['x-node-secret'])
            ? req.headers['x-node-secret'][0]
            : req.headers['x-node-secret'];
          if (!owner || owner.clientIp !== rawIp || !sentSecret || !timingSafeTokenMatch(owner.secret, sentSecret)) {
            res.writeHead(403, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Unauthorized LAN node session' }));
            return;
          }
          const reply = await dispatchToRenderer(action, body, rawIp);
          res.writeHead(200, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify(reply));
          return;
        }

        res.writeHead(404, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'text/plain' });
        res.end('Not found');
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(400, { ...BRIDGE_SEC_HEADERS, 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message || 'Bad request' }));
        }
      }
    });

    const listenOnce = (p) =>
      new Promise((resolve, reject) => {
        nextServer.once('error', reject);
        nextServer.listen(p, '0.0.0.0', () => {
          nextServer.removeListener('error', reject);
          resolve();
        });
      });

    try {
      await listenOnce(Number.isInteger(preferredPort) && preferredPort >= 0 ? preferredPort : 0);
    } catch {
      await listenOnce(0);
    }

    const addr = nextServer.address();
    port = typeof addr === 'object' && addr ? addr.port : 0;
    server = nextServer;
    logger?.info('nodeRuntime:lanStart', `LAN Programmable Node Bridge listening on port ${port}`);
    return getStatus();
  }

  async function stop() {
    for (const [id, entry] of pendingIpc.entries()) {
      clearTimeout(entry.timer);
      entry.resolve({ error: 'Bridge stopped' });
      pendingIpc.delete(id);
    }
    nodeOwners.clear();
    if (!server) return getStatus();
    const s = server;
    server = null;
    port = 0;
    token = '';
    if (typeof s.closeAllConnections === 'function') s.closeAllConnections();
    await new Promise((resolve) => s.close(() => resolve()));
    logger?.info('nodeRuntime:lanStop', 'LAN Programmable Node Bridge stopped');
    return getStatus();
  }

  return { start, stop, getStatus };
}

module.exports = { createLanNodeBridge };
