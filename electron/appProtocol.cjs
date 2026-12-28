const fs = require('node:fs');
const path = require('node:path');

const APP_ORIGIN = 'app://netsketch';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

// Main application document CSP: forbids 'unsafe-eval' in the renderer DOM (MS-013).
const APP_CSP =
  "default-src 'self' app: blob: data:; script-src 'self' app: blob:; style-src 'self' app: 'unsafe-inline'; img-src 'self' app: data: blob:; worker-src 'self' app: blob:; connect-src 'self' app: http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*";

function registerAppProtocolScheme(protocol) {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'app',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);
}

function installAppProtocolHandler(protocol, distDir) {
  const resolvedDist = path.resolve(distDir);
  protocol.handle('app', async (request) => {
    try {
      const url = new URL(request.url);
      let reqPath = decodeURIComponent(url.pathname || '/');
      if (reqPath === '/' || reqPath === '') reqPath = '/index.html';
      const normalized = path.normalize(reqPath).replace(/^([/\\])+/, '');
      const fullPath = path.resolve(resolvedDist, normalized);
      if (fullPath !== resolvedDist && !fullPath.startsWith(`${resolvedDist}${path.sep}`)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        return new Response('Not Found', { status: 404 });
      }
      const ext = path.extname(fullPath).toLowerCase();
      const body = await fs.promises.readFile(fullPath);
      const headers = {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
      };
      if (ext === '.html') {
        headers['Content-Security-Policy'] = APP_CSP;
      }
      return new Response(body, { status: 200, headers });
    } catch {
      return new Response('Internal Server Error', { status: 500 });
    }
  });
}

function isDirActuallyWritable(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.ns-write-probe-${process.pid}-${Date.now()}.tmp`);
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  APP_ORIGIN,
  APP_CSP,
  registerAppProtocolScheme,
  installAppProtocolHandler,
  isDirActuallyWritable,
};
