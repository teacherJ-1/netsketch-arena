const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');

function compareSemver(a, b) {
  const parse = (v) => {
    const clean = String(v || '0.0.0').trim().replace(/^v/i, '');
    const [core, pre = ''] = clean.split('-', 2);
    const nums = core.split('.').map((x) => parseInt(x, 10) || 0);
    return { nums, pre };
  };
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i++) {
    if ((pa.nums[i] || 0) > (pb.nums[i] || 0)) return 1;
    if ((pa.nums[i] || 0) < (pb.nums[i] || 0)) return -1;
  }
  if (!pa.pre && pb.pre) return 1;
  if (pa.pre && !pb.pre) return -1;
  if (pa.pre !== pb.pre) return pa.pre > pb.pre ? 1 : -1;
  return 0;
}

function parseSimpleYamlManifest(text) {
  const out = {};
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    if (/^\s*#/.test(rawLine)) continue;
    const line = rawLine.replace(/\s+#.*$/, '');
    const m = line.match(/^\s*([a-zA-Z0-9_-]+)\s*:\s*(.+?)\s*$/);
    if (m && !(m[1] in out)) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
  return {
    version: out.version || '',
    url: out.path || out.url || '',
    sha256: out.sha256 || '',
    sha512: out.sha512 || '',
    releaseNotes: out.releaseNotes || '',
  };
}

function verifyBufferSha256(buf, expectedHex) {
  if (!expectedHex) return false;
  const actual = nodeCrypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
  const exp = String(expectedHex).trim().toLowerCase();
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(exp, 'utf8');
  return a.length === b.length && nodeCrypto.timingSafeEqual(a, b);
}

function verifyHashDigest(digestStr, expectedStr) {
  const cleanExp = String(expectedStr || '').trim();
  const cleanAct = String(digestStr || '').trim();
  if (!cleanExp || !cleanAct) return false;
  const isB64 = /^[A-Za-z0-9+/]{86}==$/.test(cleanExp);
  const a = isB64 ? Buffer.from(cleanAct, 'base64') : Buffer.from(cleanAct.toLowerCase(), 'hex');
  const b = isB64 ? Buffer.from(cleanExp, 'base64') : Buffer.from(cleanExp.toLowerCase(), 'hex');
  return a.length > 0 && a.length === b.length && nodeCrypto.timingSafeEqual(a, b);
}

/**
 * Enterprise-grade Auto-Updater supporting private intranet JSON/YAML update feeds
 * (air-gapped safe, SHA-256 verification, atomic config persistence, zero crashes when offline).
 */
const DEFAULT_MAX_UPDATE_BYTES = 512 * 1024 * 1024; // 512 MB cap on verified update downloads

function createEnterpriseUpdater({
  configDir,
  currentVersion,
  logger,
  fetchImpl,
  allowInsecureIntranetHttp = false,
  maxDownloadBytes = DEFAULT_MAX_UPDATE_BYTES,
}) {
  function allowed(value, requireHttps = false) {
    try {
      const { protocol, hostname } = new URL(value);
      if (protocol === 'https:') return true;
      if (requireHttps || protocol !== 'http:') return false;
      if (allowInsecureIntranetHttp !== true) return false;
      if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
      return require('node:net').isIPv4(hostname)
        && /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(hostname);
    } catch { return false; }
  }
  const configPath = path.join(configDir, 'updater-config.json');
  const doFetch = fetchImpl || globalThis.fetch;

  let state = {
    currentVersion,
    feedUrl: process.env.NETSKETCH_UPDATE_URL || '',
    status: 'idle', // 'idle' | 'checking' | 'up_to_date' | 'update_available' | 'error' | 'disabled'
    latestVersion: '',
    downloadUrl: '',
    expectedSha256: '',
    expectedSha512: '',
    releaseNotes: '',
    lastCheckedAt: 0,
    error: '',
  };

  function loadConfig() {
    try {
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (typeof parsed.feedUrl === 'string') {
          state.feedUrl = parsed.feedUrl;
        }
      }
    } catch {
      // ignore corrupted config
    }
  }

  function saveConfig() {
    try {
      fs.mkdirSync(configDir, { recursive: true });
      const tmp = `${configPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify({ feedUrl: state.feedUrl, updatedAt: Date.now() }, null, 2),
        'utf8'
      );
      fs.renameSync(tmp, configPath);
    } catch (err) {
      logger?.warn('updater', 'Failed to persist updater config', { error: err.message });
    }
  }

  loadConfig();

  function setFeedUrl(url) {
    const clean = String(url || '').trim();
    if (clean && !allowed(clean)) {
      return { ok: false, error: 'Update feed URL must start with http:// or https://' };
    }
    state.feedUrl = clean;
    state.error = '';
    state.status = clean ? 'idle' : 'disabled';
    saveConfig();
    logger?.info('updater', 'Updated private feed URL', { configured: Boolean(clean) });
    return { ok: true, state: { ...state } };
  }

  async function checkForUpdates(overrideFeedUrl) {
    const targetUrl = String(overrideFeedUrl !== undefined ? overrideFeedUrl : state.feedUrl).trim();
    if (!targetUrl) {
      state.status = 'disabled';
      state.error = 'No private/enterprise update feed configured (air-gapped offline mode)';
      state.lastCheckedAt = Date.now();
      return { ...state };
    }
    if (!allowed(targetUrl)) {
      state.status = 'error';
      state.error = 'Invalid update feed URL (only HTTP/HTTPS allowed)';
      return { ...state };
    }

    state.status = 'checking';
    state.error = '';
    let timeout;
    try {
      const controller = new AbortController();
      timeout = setTimeout(() => controller.abort(), 8000);
      const res = await doFetch(targetUrl, {
        method: 'GET', redirect: 'error',
        headers: { 'User-Agent': `NetSketchArena/${currentVersion}` },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const manifestContentLen = Number(res.headers?.get?.('content-length'));
      if (Number.isFinite(manifestContentLen) && manifestContentLen > 256 * 1024) {
        throw new Error('UPDATE_MANIFEST_TOO_LARGE');
      }
      const chunks = [];
      let size = 0;
      if (res.body && typeof res.body[Symbol.asyncIterator] === 'function') {
        for await (const chunk of res.body) {
          const b = Buffer.from(chunk);
          size += b.byteLength;
          if (size > 256 * 1024) throw new Error('UPDATE_MANIFEST_TOO_LARGE');
          chunks.push(b);
        }
      } else {
        const txt = await res.text();
        const b = Buffer.from(txt, 'utf8');
        if (b.byteLength > 256 * 1024) throw new Error('UPDATE_MANIFEST_TOO_LARGE');
        chunks.push(b);
      }
      const rawText = Buffer.concat(chunks).toString('utf8');
      let manifest;
      if (rawText.trim().startsWith('{')) {
        manifest = JSON.parse(rawText);
      } else {
        manifest = parseSimpleYamlManifest(rawText);
      }

      const latestVersion = String(manifest.version || '').trim();
      if (!latestVersion) {
        throw new Error('Update manifest is missing required version field');
      }

      const rawDownloadUrl = String(manifest.url || manifest.downloadUrl || '').trim();
      let safeDownloadUrl = '';
      if (rawDownloadUrl) {
        // Reject explicit non-HTTP(S) schemes (e.g. file://, smb://, javascript:); allow safe relative paths against targetUrl
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawDownloadUrl) && !/^https?:\/\//i.test(rawDownloadUrl)) {
          throw new Error(`Update manifest uses unsupported download protocol (HTTP/HTTPS only): ${rawDownloadUrl.split(':')[0]}:`);
        }
        const resolved = new URL(rawDownloadUrl, targetUrl).toString();
        const feedWasHttps = new URL(targetUrl).protocol === 'https:';
        if (!allowed(resolved, feedWasHttps)) {
          throw new Error('Resolved download URL in update manifest must use HTTPS (or allowed intranet HTTP)');
        }
        safeDownloadUrl = resolved;
      }

      state.latestVersion = latestVersion;
      state.releaseNotes = String(manifest.releaseNotes || '');
      state.lastCheckedAt = Date.now();

      if (compareSemver(latestVersion, currentVersion) > 0) {
        state.downloadUrl = safeDownloadUrl;
        state.expectedSha256 = String(manifest.sha256 || '');
        state.expectedSha512 = String(manifest.sha512 || '');
        state.status = 'update_available';
        logger?.info('updater', `New version available: ${latestVersion}`, { currentVersion });
      } else {
        // Clear download target when not newer so stale/downgrade URLs can never be downloaded
        state.downloadUrl = '';
        state.expectedSha256 = '';
        state.expectedSha512 = '';
        state.status = 'up_to_date';
        logger?.info('updater', `Already up to date (${currentVersion})`);
      }
      return { ...state };
    } catch (err) {
      state.status = 'error';
      state.lastCheckedAt = Date.now();
      state.error = `Update check failed: ${err.message || String(err)}`;
      logger?.warn('updater', 'Update check failed', { error: err.message });
      return { ...state };
    } finally {
      if (typeof timeout !== 'undefined') clearTimeout(timeout);
    }
  }

  async function downloadAndVerifyUpdate(downloadUrl, expectedHash) {
    const cleanHash = String(expectedHash || '').trim();
    const isSha256Hex = /^[a-f0-9]{64}$/i.test(cleanHash);
    const isSha512B64 = /^[A-Za-z0-9+/]{86}==$/.test(cleanHash);
    const isSha512Hex = /^[a-f0-9]{128}$/i.test(cleanHash);
    if (!isSha256Hex && !isSha512B64 && !isSha512Hex) throw new Error('UPDATE_SHA256_REQUIRED');
    const url = new URL(downloadUrl);
    if (!allowed(url)) {
      throw new Error('INSECURE_UPDATE_DOWNLOAD_URL');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    try {
      const res = await doFetch(url, { method: 'GET', redirect: 'error', signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentLen = Number(res.headers?.get?.('content-length'));
      if (Number.isFinite(contentLen) && contentLen > maxDownloadBytes) {
        throw new Error('UPDATE_PACKAGE_TOO_LARGE');
      }
      const hashAlg = isSha256Hex ? 'sha256' : 'sha512';
      const hasher = nodeCrypto.createHash(hashAlg);
      const chunks = [];
      let total = 0;
      if (res.body && typeof res.body[Symbol.asyncIterator] === 'function') {
        for await (const chunk of res.body) {
          const b = Buffer.from(chunk);
          total += b.byteLength;
          if (total > maxDownloadBytes) throw new Error('UPDATE_PACKAGE_TOO_LARGE');
          hasher.update(b);
          chunks.push(b);
        }
      } else {
        const b = Buffer.from(await res.arrayBuffer());
        if (b.byteLength > maxDownloadBytes) throw new Error('UPDATE_PACKAGE_TOO_LARGE');
        hasher.update(b);
        chunks.push(b);
      }
      const digest = isSha512B64 ? hasher.digest('base64') : hasher.digest('hex');
      if (!verifyHashDigest(digest, cleanHash)) throw new Error('UPDATE_SHA256_MISMATCH');
      return Buffer.concat(chunks);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    getStatus: () => ({ ...state }),
    setFeedUrl,
    checkForUpdates,
    downloadAndVerifyUpdate,
    verifyBufferSha256,
  };
}

module.exports = {
  createEnterpriseUpdater,
  compareSemver,
  parseSimpleYamlManifest,
  verifyBufferSha256,
};
