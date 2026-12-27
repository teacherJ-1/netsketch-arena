const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');
const {
  SEC_HEADERS,
  pickLanIpv4Addresses,
  timingSafeMatch,
  parseNamedCookie,
  parseCookieToken,
  readJsonBody,
} = require('./lanHttpUtils.cjs');

const MAX_BODY_BYTES = 64 * 1024;
const IPC_TIMEOUT_MS = 6000;
const MAX_SSE_CLIENTS = 32;

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/**
 * Zero-dependency LAN Red-vs-Blue Multiplayer Arena HTTP + SSE Server.
 * - Serves the built NetSketch Arena web bundle (`distDir`) to any browser on the LAN.
 * - Authenticates room joins with a 128-bit room token and issues per-player secrets bound to client IP.
 * - Streams per-player Fog-of-War redacted world snapshots over SSE (`text/event-stream`).
 */
function createLanArenaServer({ ipcMain, getTargetWebContents, distDir, logger }) {
  const resolvedDist = path.resolve(distDir);
  let server = null;
  let port = 0;
  let token = '';
  let addresses = [];
  let reqSeq = 0;
  const pendingIpc = new Map();
  // playerId -> { secret, clientIp, res, disconnectedAt }
  const sessions = new Map();
  let pendingJoins = 0;
  let keepaliveTimer = null;

  function pruneDisconnectedSessions() {
    const now = Date.now();
    for (const [pid, sess] of sessions.entries()) {
      if (!sess.res && sess.disconnectedAt && now - sess.disconnectedAt > 30_000) {
        sessions.delete(pid);
      }
    }
  }

  ipcMain.on('arena:ipcReply', (_evt, msg) => {
    if (!msg || typeof msg.reqId !== 'string') return;
    const entry = pendingIpc.get(msg.reqId);
    if (!entry) return;
    clearTimeout(entry.timer);
    pendingIpc.delete(msg.reqId);
    entry.resolve(msg.body ?? {});
  });

  function dispatchToHost(kind, payload, clientIp) {
    return new Promise((resolve, reject) => {
      const wc = getTargetWebContents();
      if (!wc || wc.isDestroyed()) {
        reject(new Error('Arena host window unavailable'));
        return;
      }
      const reqId = `arena-req-${++reqSeq}`;
      const timer = setTimeout(() => {
        pendingIpc.delete(reqId);
        reject(new Error('Arena host renderer timed out'));
      }, IPC_TIMEOUT_MS);
      pendingIpc.set(reqId, { resolve, timer });
      wc.send('arena:clientRequest', { reqId, kind, payload, clientIp });
    });
  }

  function pushSnapshot(playerId, snapshot) {
    const sess = sessions.get(playerId);
    if (!sess?.res || sess.res.writableEnded) return false;
    // Drop snapshot on stalled client to prevent unbounded socket buffer memory growth.
    if (sess.res.writableLength > 256 * 1024) return false;
    try {
      sess.res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
      return true;
    } catch {
      return false;
    }
  }

  function kickPlayer(playerId, reason = 'Removed by host') {
    const sess = sessions.get(playerId);
    if (!sess) return;
    if (sess.res && !sess.res.writableEnded) {
      try {
        sess.res.write(`event: kicked\ndata: ${JSON.stringify({ reason })}\n\n`);
        sess.res.end();
      } catch {
        // ignore broken pipe
      }
    }
    sessions.delete(playerId);
  }

  function serveStatic(reqPath, res, extraHeaders = {}) {
    let decoded;
    try {
      decoded = decodeURIComponent(reqPath);
    } catch {
      res.writeHead(400, { ...SEC_HEADERS, 'Content-Type': 'text/plain' });
      res.end('Bad Request');
      return;
    }
    const cleanRel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
    const targetPath = path.resolve(resolvedDist, cleanRel);
    if (targetPath !== resolvedDist && !targetPath.startsWith(`${resolvedDist}${path.sep}`)) {
      res.writeHead(403, { ...SEC_HEADERS, 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
      res.writeHead(404, { ...SEC_HEADERS, 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(targetPath).toLowerCase();
    res.writeHead(200, {
      ...SEC_HEADERS,
      ...extraHeaders,
      'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=300',
    });
    const stream = fs.createReadStream(targetPath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { ...SEC_HEADERS, 'Content-Type': 'text/plain' });
      }
      if (!res.writableEnded) res.end('Read error');
    });
    stream.pipe(res);
  }

  function getStatus() {
    const active = Boolean(server && server.listening);
    const primaryIp = addresses[0] || '127.0.0.1';
    const joinUrl = active ? `http://${primaryIp}:${port}/?arena=1&t=${token}` : '';
    return {
      running: active,
      port: active ? port : 0,
      token: active ? token : '',
      addresses: active ? addresses : [],
      joinUrl,
      connectedClients: sessions.size,
    };
  }

  async function start(preferredPort = 47892) {
    if (server && server.listening) return getStatus();
    token = nodeCrypto.randomBytes(16).toString('hex');
    addresses = pickLanIpv4Addresses();

    const nextServer = http.createServer(async (req, res) => {
      try {
        const parsed = new URL(req.url || '/', 'http://localhost');
        const rawIp = String(req.socket.remoteAddress || '127.0.0.1').replace(/^::ffff:/, '');

        if (parsed.pathname.startsWith('/api/arena/')) {
          const headerToken = req.headers['x-arena-token'];
          const providedToken =
            (Array.isArray(headerToken) ? headerToken[0] : headerToken) ||
            parsed.searchParams.get('t') ||
            parseCookieToken(req.headers.cookie);
          if (!timingSafeMatch(token, providedToken)) {
            res.writeHead(403, { ...SEC_HEADERS, 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Invalid arena room token' }));
            return;
          }

          if (req.method === 'GET' && parsed.pathname === '/api/arena/info') {
            const reply = await dispatchToHost('info', {}, rawIp);
            res.writeHead(200, { ...SEC_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(reply));
            return;
          }

          if (req.method === 'POST' && parsed.pathname === '/api/arena/join') {
            pruneDisconnectedSessions();
            if (sessions.size + pendingJoins >= MAX_SSE_CLIENTS) {
              res.writeHead(429, { ...SEC_HEADERS, 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'Room server capacity reached' }));
              return;
            }
            pendingJoins += 1;
            try {
              const body = await readJsonBody(req, MAX_BODY_BYTES);
              const playerId = `p-${nodeCrypto.randomBytes(4).toString('hex')}`;
              const playerSecret = nodeCrypto.randomBytes(16).toString('hex');
              const reply = await dispatchToHost(
                'join',
                {
                  playerId,
                  playerSecret,
                  name: String(body.name || 'Player').slice(0, 24),
                  preferredRole: String(body.preferredRole || 'red'),
                },
                rawIp
              );
              if (!reply.ok) {
                res.writeHead(403, { ...SEC_HEADERS, 'Content-Type': 'application/json' });
                res.end(JSON.stringify(reply));
                return;
              }
              sessions.set(playerId, { secret: playerSecret, clientIp: rawIp, res: null, disconnectedAt: Date.now() });
              res.writeHead(200, {
                ...SEC_HEADERS,
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                'Set-Cookie': `ns_arena_ps=${playerSecret}; HttpOnly; SameSite=Strict; Path=/api/arena/`,
              });
              res.end(JSON.stringify({ ...reply, playerId, playerSecret }));
              return;
            } finally {
              pendingJoins = Math.max(0, pendingJoins - 1);
            }
          }

          if (req.method === 'GET' && parsed.pathname === '/api/arena/events') {
            const pid = parsed.searchParams.get('pid') || '';
            const ps = parseNamedCookie(req.headers.cookie, 'ns_arena_ps') || parsed.searchParams.get('ps') || '';
            const sess = sessions.get(pid);
            if (!sess || !timingSafeMatch(sess.secret, ps) || sess.clientIp !== rawIp) {
              res.writeHead(403, { ...SEC_HEADERS, 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'Unauthorized SSE session' }));
              return;
            }
            if (sess.res && !sess.res.writableEnded) {
              try { sess.res.end(); } catch { /* replace old stream */ }
            }
            res.writeHead(200, {
              ...SEC_HEADERS,
              'Content-Type': 'text/event-stream; charset=utf-8',
              'Cache-Control': 'no-cache, no-transform',
              Connection: 'keep-alive',
              'X-Accel-Buffering': 'no',
            });
            res.write(': connected\n\n');
            sess.res = res;
            sess.disconnectedAt = 0;
            void dispatchToHost('sync_request', { playerId: pid }, rawIp).catch(() => {});
            req.on('close', () => {
              const cur = sessions.get(pid);
              if (cur && cur.res === res) {
                cur.res = null;
                cur.disconnectedAt = Date.now();
                void dispatchToHost('disconnect', { playerId: pid }, rawIp).catch(() => {});
              }
            });
            return;
          }

          if (req.method === 'POST' && parsed.pathname === '/api/arena/action') {
            const body = await readJsonBody(req, MAX_BODY_BYTES);
            const pid = String(body.playerId || '');
            const ps = String(req.headers['x-player-secret'] || parseNamedCookie(req.headers.cookie, 'ns_arena_ps') || body.playerSecret || '');
            const sess = sessions.get(pid);
            if (!sess || !timingSafeMatch(sess.secret, ps) || sess.clientIp !== rawIp) {
              res.writeHead(403, { ...SEC_HEADERS, 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false, error: 'Unauthorized player session' }));
              return;
            }
            const reply = await dispatchToHost('action', { playerId: pid, intent: body.intent }, rawIp);
            res.writeHead(200, { ...SEC_HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(JSON.stringify(reply));
            return;
          }

          res.writeHead(404, { ...SEC_HEADERS, 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Unknown arena API endpoint' }));
          return;
        }

        if (req.method === 'GET') {
          const qToken = parsed.searchParams.get('t') || parseCookieToken(req.headers.cookie);
          if (!timingSafeMatch(token, qToken)) {
            res.writeHead(403, { ...SEC_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Forbidden: invalid or missing LAN Arena room link token.');
            return;
          }
          const isHtmlEntry = parsed.pathname === '/' || parsed.pathname.toLowerCase() === '/index.html';
          serveStatic(
            parsed.pathname,
            res,
            isHtmlEntry ? { 'Set-Cookie': `ns_arena_t=${token}; HttpOnly; SameSite=Strict; Path=/` } : {}
          );
          return;
        }

        res.writeHead(405, { ...SEC_HEADERS, 'Content-Type': 'text/plain' });
        res.end('Method not allowed');
      } catch (err) {
        if (!res.headersSent) {
          res.writeHead(400, { ...SEC_HEADERS, 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message || 'Bad request' }));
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
    keepaliveTimer = setInterval(() => {
      pruneDisconnectedSessions();
      for (const sess of sessions.values()) {
        if (sess.res && !sess.res.writableEnded) {
          try { sess.res.write(': ping\n\n'); } catch { /* ignore */ }
        }
      }
    }, 15_000);
    logger?.info('arena:lanStart', `LAN Red-vs-Blue Arena listening on port ${port}`);
    return getStatus();
  }

  async function stop() {
    if (keepaliveTimer) {
      clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
    for (const [id, entry] of pendingIpc.entries()) {
      clearTimeout(entry.timer);
      entry.resolve({ ok: false, error: 'Arena server stopped' });
      pendingIpc.delete(id);
    }
    for (const pid of Array.from(sessions.keys())) {
      kickPlayer(pid, 'Arena room closed by host');
    }
    if (!server) return getStatus();
    const s = server;
    server = null;
    port = 0;
    token = '';
    await new Promise((resolve) => {
      if (typeof s.closeAllConnections === 'function') s.closeAllConnections();
      s.close(() => resolve());
    });
    logger?.info('arena:lanStop', 'LAN Red-vs-Blue Arena stopped');
    return getStatus();
  }

  return { start, stop, getStatus, pushSnapshot, kickPlayer };
}

module.exports = { createLanArenaServer };
