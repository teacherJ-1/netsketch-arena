const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const MAX_LOG_BYTES = 2 * 1024 * 1024; // 2 MB per rotating file
const MAX_ROTATED_FILES = 5;
const SENSITIVE_KEY_RE =
  /(password|passwd|token|secret|apikey|api_key|privatekey|private_key|authorization|masterkey|master_key|wrappedkey|sharedsecret|derivedkey|sessionkey|joinurl|cookie)/i;

function atomicWriteSync(filePath, content) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, filePath);
}

/**
 * Scrub sensitive personal paths (single or escaped backslashes), plaintext secrets,
 * and keys from diagnostic bundles before exporting for enterprise support.
 */
function sanitizeString(input) {
  if (typeof input !== 'string') return input;
  return (
    input
      // Mask Windows/Unix user home paths (handles \, \\, or forward-slash file:/// URLs, including spaces)
      .replace(/[A-Za-z]:(?:\\+|\/+)Users(?:\\+|\/+)[^\\/\r\n"']+?(?=[\\/]|$)/gi, '<USER_HOME>')
      .replace(/\/Users\/[^/\r\n"']+?(?=\/|$)/g, '<USER_HOME>')
      .replace(/\/home\/[^/\r\n"']+?(?=\/|$)/g, '<USER_HOME>')
      // Mask LAN query tokens (?t=..., &ps=...)
      .replace(/([?&](?:t|ps|token|secret)=)[^&#\s"']+/gi, '$1<REDACTED>')
      // Mask Bearer tokens, sk_live keys, GitHub/Google API keys
      .replace(/(sk_live_|sk_test_|ghp_|gho_|AIza)[A-Za-z0-9_-]{8,}/g, '<REDACTED_SECRET>')
      .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer <REDACTED>')
      .replace(/\b(?:github_pat_|ghs_)[A-Za-z0-9_]{10,}/g, '<REDACTED_SECRET>')
      .replace(/\bAKIA[0-9A-Z]{16}\b/g, '<REDACTED_SECRET>')
      .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?-----END [^-]*PRIVATE KEY-----/g, '<REDACTED_PRIVATE_KEY>')
      .replace(
        /("?(?:[a-zA-Z0-9_-]*(?:password|passwd|token|secret|apiKey|api_key|privateKey|private_key|authorization|masterKey))"?\s*[:=]\s*)"([^"]*)"/gi,
        '$1"<REDACTED>"'
      )
      .replace(
        /("?(?:[a-zA-Z0-9_-]*(?:password|passwd|token|secret|apiKey|api_key|privateKey|private_key|authorization|masterKey))"?\s*[:=]\s*)([^",\s}]+)/gi,
        '$1<REDACTED>'
      )
  );
}

/**
 * Recursive structured sanitizer for log metadata:
 * - Traverses objects/arrays directly (NEVER regex-mutates JSON strings or risks JSON.parse failure.)
 * - Uses an active ancestor set so DAG shared references are preserved while true cycles become '[Circular]'
 */
function sanitizeValue(val, ancestors = new Set(), depth = 0) {
  if (val === null || val === undefined) return val;
  const t = typeof val;
  if (t === 'string') return sanitizeString(val);
  if (t === 'number' || t === 'boolean') return val;
  if (t === 'bigint') return val.toString();
  if (t === 'function' || t === 'symbol') return String(val);

  if (depth > 8) return '[MaxDepth]';

  if (val instanceof Error) {
    return {
      name: sanitizeString(val.name || 'Error'),
      message: sanitizeString(val.message || ''),
      stack: sanitizeString(val.stack || ''),
    };
  }

  if (ancestors.has(val)) return '[Circular]';
  ancestors.add(val);
  try {
    if (Array.isArray(val)) {
      return val.map((item) => sanitizeValue(item, ancestors, depth + 1));
    }

    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '<REDACTED>';
      } else {
        out[k] = sanitizeValue(v, ancestors, depth + 1);
      }
    }
    return out;
  } finally {
    ancestors.delete(val);
  }
}

function sanitizeTopologyForDiagnostics(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const nodes = Array.isArray(snapshot.nodes)
    ? snapshot.nodes.map((n) => ({
        id: n.id,
        name: sanitizeString(n.name),
        type: n.type,
        team: n.team,
        ip: n.ip,
        cidr: n.cidr,
        vlanId: n.vlanId,
        asNumber: n.asNumber,
        status: n.status,
        x: Math.round(n.x || 0),
        y: Math.round(n.y || 0),
        routeCount: Array.isArray(n.routes) ? n.routes.length : 0,
        firewallRuleCount: Array.isArray(n.firewallRules) ? n.firewallRules.length : 0,
        bgpCount: Array.isArray(n.bgpTable) ? n.bgpTable.length : 0,
      }))
    : [];
  const links = Array.isArray(snapshot.links)
    ? snapshot.links.map((l) => ({
        id: l.id,
        sourceId: l.sourceId,
        targetId: l.targetId,
        medium: l.medium,
        active: l.active,
        jammed: l.jammed,
        portMode: l.portMode,
        stpState: l.stpState,
      }))
    : [];
  const subnets = Array.isArray(snapshot.subnets)
    ? snapshot.subnets.map((s) => ({
        id: s.id,
        name: sanitizeString(s.name),
        cidr: s.cidr,
        vlanId: s.vlanId,
        asNumber: s.asNumber,
      }))
    : [];
  return {
    activePresetId: sanitizeString(snapshot.activePresetId || ''),
    subnetCount: subnets.length,
    nodeCount: nodes.length,
    linkCount: links.length,
    wallCount: Array.isArray(snapshot.walls) ? snapshot.walls.length : 0,
    subnets,
    nodes,
    links,
    scores: snapshot.scores || null,
  };
}

/**
 * Pure Node.js structured rotating JSONL logger (zero heavy deps, directly unit-testable).
 */
function createDiagnosticsLogger(logDir, appVersion = require('../package.json').version) {
  const dir = logDir;
  const activeLogFile = path.join(dir, 'netsketch.jsonl');

  function ensureDir() {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }

  function rotateIfNeeded() {
    try {
      if (!fs.existsSync(activeLogFile)) return;
      const st = fs.statSync(activeLogFile);
      if (st.size < MAX_LOG_BYTES) return;
      for (let i = MAX_ROTATED_FILES - 1; i >= 1; i--) {
        const older = path.join(dir, `netsketch.${i}.jsonl`);
        const next = path.join(dir, `netsketch.${i + 1}.jsonl`);
        if (fs.existsSync(older)) {
          if (i + 1 >= MAX_ROTATED_FILES) fs.unlinkSync(older);
          else fs.renameSync(older, next);
        }
      }
      fs.renameSync(activeLogFile, path.join(dir, 'netsketch.1.jsonl'));
    } catch {
      // Never throw from logger rotation
    }
  }

  function write(level, scope, message, meta = null) {
    try {
      ensureDir();
      rotateIfNeeded();
      const entry = {
        ts: new Date().toISOString(),
        level: String(level || 'info').toLowerCase(),
        scope: String(scope || 'app'),
        message: sanitizeString(String(message || '')),
        meta: meta !== null && meta !== undefined ? sanitizeValue(meta) : undefined,
      };
      fs.appendFileSync(activeLogFile, `${JSON.stringify(entry)}\n`, 'utf8');
      return entry;
    } catch {
      return null;
    }
  }

  function readTail(limit = 200) {
    try {
      if (!fs.existsSync(activeLogFile)) return [];
      const raw = fs.readFileSync(activeLogFile, 'utf8');
      const lines = raw.split(/\r?\n/).filter(Boolean);
      return lines.slice(-limit).map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return { ts: '', level: 'info', scope: 'raw', message: sanitizeString(line) };
        }
      });
    } catch {
      return [];
    }
  }

  function buildDiagnosticBundle(topologySnapshot = null) {
    return {
      schema: 'netsketch-diagnostic-bundle/v1',
      exportedAt: new Date().toISOString(),
      appVersion,
      runtime: {
        platform: process.platform,
        arch: process.arch,
        osRelease: os.release(),
        nodeVersion: process.versions.node,
        electronVersion: process.versions.electron || 'node-only',
        chromeVersion: process.versions.chrome || 'n/a',
        uptimeSec: Math.round(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      },
      sanitizedTopology: sanitizeTopologyForDiagnostics(topologySnapshot),
      recentLogs: readTail(400),
    };
  }

  return {
    logDir: dir,
    activeLogFile,
    info: (scope, msg, meta) => write('info', scope, msg, meta),
    warn: (scope, msg, meta) => write('warn', scope, msg, meta),
    error: (scope, msg, meta) => write('error', scope, msg, meta),
    write,
    readTail,
    buildDiagnosticBundle,
    atomicWriteSync,
  };
}

module.exports = {
  createDiagnosticsLogger,
  sanitizeString,
  sanitizeValue,
  sanitizeTopologyForDiagnostics,
};
