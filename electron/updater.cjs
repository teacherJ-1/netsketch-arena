const fs = require('node:fs');
const path = require('node:path');
const nodeCrypto = require('node:crypto');

function compareSemver(a, b) {
  const pa = String(a || '0.0.0')
    .replace(/^v/, '')
    .split('.')
    .map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '0.0.0')
    .replace(/^v/, '')
    .split('.')
    .map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

function parseSimpleYamlManifest(text) {
  const out = {};
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(/^\s*([a-zA-Z0-9_-]+)\s*:\s*(.+?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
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
  if (actual.length !== exp.length) return false;
  return nodeCrypto.timingSafeEqual(Buffer.from(actual, 'utf8'), Buffer.from(exp, 'utf8'));
}

/**
 * Enterprise-grade Auto-Updater supporting private intranet JSON/YAML update feeds
 * (air-gapped safe, SHA-256 verification, atomic config persistence, zero crashes when offline).
 */
function createEnterpriseUpdater({ configDir, currentVersion, logger, fetchImpl, allowInsecureIntranetHttp = false }) {
  function allowed(value) {
    try {
      const { protocol, hostname } = new URL(value);
      if (protocol === 'https:') return true;
      if (protocol !== 'http:') return false;
      if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
      return allowInsecureIntranetHttp === true && require('node:net').isIPv4(hostname)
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
      const chunks = [];
      let size = 0;
      for await (const chunk of res.body ?? [Buffer.from(await res.text())]) {
        size += chunk.byteLength;
        if (size > 256 * 1024) throw new Error('UPDATE_MANIFEST_TOO_LARGE');
        chunks.push(chunk);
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
        if (!allowed(resolved)) {
          throw new Error('Resolved download URL in update manifest must use HTTP or HTTPS');
        }
        safeDownloadUrl = resolved;
      }

      state.latestVersion = latestVersion;
      state.downloadUrl = safeDownloadUrl;
      state.expectedSha256 = String(manifest.sha256 || '');
      state.releaseNotes = String(manifest.releaseNotes || '');
      state.lastCheckedAt = Date.now();

      if (compareSemver(latestVersion, currentVersion) > 0) {
        state.status = 'update_available';
        logger?.info('updater', `New version available: ${latestVersion}`, { currentVersion });
      } else {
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

  async function downloadAndVerifyUpdate(downloadUrl, expectedSha256) {
    if (!/^[a-f0-9]{64}$/i.test(expectedSha256 || '')) throw new Error('UPDATE_SHA256_REQUIRED');
    const url = new URL(downloadUrl);
    if (!allowed(url)) {
      throw new Error('INSECURE_UPDATE_DOWNLOAD_URL');
    }
    const res = await doFetch(url, { method: 'GET', redirect: 'error' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!verifyBufferSha256(buf, expectedSha256)) throw new Error('UPDATE_SHA256_MISMATCH');
    return buf;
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
