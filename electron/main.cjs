const { app, BrowserWindow, ipcMain, dialog, session, protocol } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const nodeCrypto = require('node:crypto');
const { createCryptoBackend } = require('./cryptoBackend.cjs');
const { createDiagnosticsLogger } = require('./diagnostics.cjs');
const { createEnterpriseUpdater } = require('./updater.cjs');
const { registerSaveIpc } = require('./ipcSaves.cjs');
const { createLanNodeBridge } = require('./lanNodeBridge.cjs');
const { createLanArenaServer } = require('./lanArenaServer.cjs');
const { APP_ORIGIN, registerAppProtocolScheme, installAppProtocolHandler, isDirActuallyWritable } = require('./appProtocol.cjs');

registerAppProtocolScheme(protocol);

const APP_VERSION = require('../package.json').version;

const DIST_CANDIDATES = [
  path.join(__dirname, '../dist'),
];
const DIST_DIR = DIST_CANDIDATES.find((p) => fs.existsSync(path.join(p, 'index.html'))) || DIST_CANDIDATES[0];

const ICON_CANDIDATES = [
  path.join(DIST_DIR, 'assets/app_icon.ico'),
  path.resolve(__dirname, '../public/assets/app_icon.ico'),
];
const ICON_PATH = ICON_CANDIDATES.find((p) => fs.existsSync(p)) || ICON_CANDIDATES[0];

const cryptoBackend = createCryptoBackend();

function resolvePortableSubdir(subName) {
  if (subName === 'saves' && process.env.NETSKETCH_SAVES_DIR) {
    fs.mkdirSync(process.env.NETSKETCH_SAVES_DIR, { recursive: true });
    return process.env.NETSKETCH_SAVES_DIR;
  }
  // Prefer portable exe dir only when packaged AND genuinely writable (avoids Windows Program Files W_OK false positive).
  const exeDir = path.dirname(app.getPath('exe'));
  if (app.isPackaged) {
    const portableTarget = path.join(exeDir, subName);
    if (isDirActuallyWritable(portableTarget)) return portableTarget;
  }
  const fallback = path.join(app.getPath('userData'), subName);
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
}

function getSavesDir() {
  return resolvePortableSubdir('saves');
}

function getLogsDir() {
  return resolvePortableSubdir('logs');
}

let logger = null;
let updater = null;
let lanBridge = null;
let lanArena = null;

function atomicWriteBuffer(filePath, data) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${nodeCrypto.randomBytes(4).toString('hex')}.tmp`;
  let fd;
  try {
    fd = fs.openSync(tmpPath, 'w');
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    try {
      fs.renameSync(tmpPath, filePath);
    } catch (renameErr) {
      if (renameErr && (renameErr.code === 'EPERM' || renameErr.code === 'EACCES' || renameErr.code === 'EEXIST')) {
        fs.copyFileSync(tmpPath, filePath);
        fs.rmSync(tmpPath, { force: true });
      } else {
        throw renameErr;
      }
    }
  } catch (err) {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch { /* ignore */ } }
    try { fs.rmSync(tmpPath, { force: true }); } catch { /* cleanup best effort */ }
    throw err;
  }
}

function atomicWriteText(filePath, content) {
  atomicWriteBuffer(filePath, Buffer.from(String(content ?? ''), 'utf8'));
}

function atomicWriteBinary(filePath, buf) {
  atomicWriteBuffer(filePath, buf);
}

// Global main-process crash capture (log and fail closed on fatal uncaught exceptions).
process.on('uncaughtException', (err) => {
  logger?.error('main:uncaughtException', err?.message || String(err), { stack: err?.stack?.slice(0, 1200) });
  if (!process.env.NETSKETCH_E2E) {
    if (app.isReady()) app.exit(1);
    else process.exit(1);
  }
});

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  logger?.error('main:unhandledRejection', msg);
});

function registerIpc() {
  // 1. Native OpenSSL / BoringSSL Crypto IPC
  ipcMain.handle('crypto:hostFingerprint', (_evt, hostId) => cryptoBackend.getHostFingerprint(hostId));
  ipcMain.handle('crypto:seal', (_evt, req) => cryptoBackend.seal(req));
  ipcMain.handle('crypto:open', (_evt, req) => cryptoBackend.open(req));
  ipcMain.handle('crypto:hash', (_evt, plaintext, hashAlgo) =>
    cryptoBackend.computeHash(plaintext, hashAlgo)
  );
  ipcMain.handle('crypto:signHex', (_evt, payloadHex, senderId, receiverId, signatureMode) =>
    cryptoBackend.signBuffer(
      Buffer.from(String(payloadHex || ''), 'hex'),
      senderId,
      receiverId,
      signatureMode
    )
  );
  ipcMain.handle('crypto:verifyHex', (_evt, payloadHex, senderId, receiverId, signatureMode, signatureHex) =>
    cryptoBackend.verifyBuffer(
      Buffer.from(String(payloadHex || ''), 'hex'),
      senderId,
      receiverId,
      signatureMode,
      signatureHex
    )
  );

  // 2. Topology JSON / Markdown / Standard Wireshark Binary PCAP Export IPC
  registerSaveIpc({ipcMain, fs, path, getSavesDir, atomicWriteText, logger: () => logger});
  require('./ipcFiles.cjs')({ipcMain, dialog, fs, path, atomicWriteText, atomicWriteBinary, logger});
  ipcMain.handle('diag:log', (_evt, level, scope, message, meta) => {
    logger?.write(level, scope, message, meta);
    return { ok: true };
  });

  ipcMain.handle('diag:getTail', (_evt, limit) => {
    return logger ? logger.readTail(Math.min(400, Number(limit) || 100)) : [];
  });

  ipcMain.handle('diag:exportBundle', async (_evt, topologySnapshot) => {
    try {
      const bundle = logger
        ? logger.buildDiagnosticBundle(topologySnapshot)
        : { exportedAt: new Date().toISOString() };
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const res = await dialog.showSaveDialog({
        title: 'Export sanitized diagnostics',
        defaultPath: `netsketch-diagnostics-${stamp}.json`,
        filters: [{ name: 'NetSketch Diagnostic Bundle JSON', extensions: ['json'] }],
      });
      if (res.canceled || !res.filePath) return { canceled: true };
      atomicWriteText(res.filePath, JSON.stringify(bundle, null, 2));
      logger?.info('diag:exportBundle', 'Exported sanitized diagnostic bundle');
      return { canceled: false, filePath: res.filePath };
    } catch (err) {
      logger?.error('diag:exportBundle', err.message);
      return { canceled: true, error: err.message };
    }
  });

  // 5. Enterprise Private-Feed Auto-Updater IPC
  ipcMain.handle('updater:getStatus', () => (updater ? updater.getStatus() : null));
  ipcMain.handle('updater:setFeedUrl', (_evt, url) => (updater ? updater.setFeedUrl(url) : { ok: false }));
  ipcMain.handle('updater:checkNow', async (_evt, overrideUrl) =>
    updater ? updater.checkForUpdates(overrideUrl) : null
  );
  ipcMain.handle('updater:downloadAndVerify', async () => {
    if (!updater) return { ok: false, verified: false, error: 'Updater service unavailable' };
    try {
      const st = updater.getStatus();
      // Strictly pin download to the manifest URL & hash fetched by updater to prevent IPC SSRF.
      const pinnedUrl = st.downloadUrl;
      const pinnedHash = st.expectedSha256 || st.expectedSha512;
      if (!pinnedUrl || !pinnedHash) {
        return { ok: false, verified: false, error: 'No verified update manifest available; check for updates first.' };
      }
      const buf = await updater.downloadAndVerifyUpdate(pinnedUrl, pinnedHash);
      const parsed = new URL(pinnedUrl);
      const baseName = path.basename(parsed.pathname) || `NetSketch-Arena-update.exe`;
      const res = await dialog.showSaveDialog({
        title: 'Save SHA-256 Verified Update Installer',
        defaultPath: baseName,
      });
      if (res.canceled || !res.filePath) {
        return { ok: true, verified: true, canceled: true, bytes: buf.length };
      }
      atomicWriteBinary(res.filePath, buf);
      logger?.info('updater:downloadAndVerify', `Saved SHA-256 verified update (${buf.length} B)`);
      return { ok: true, verified: true, canceled: false, filePath: res.filePath, bytes: buf.length };
    } catch (err) {
      logger?.warn('updater:downloadAndVerify', err.message || String(err));
      return { ok: false, verified: false, error: err.message || String(err) };
    }
  });

  ipcMain.handle('nodeRuntime:startLanBridge', (_evt, preferredPort) =>
    lanBridge ? lanBridge.start(preferredPort) : { running: false, port: 0, token: '', addresses: [], joinUrl: '' }
  );
  ipcMain.handle('nodeRuntime:stopLanBridge', () =>
    lanBridge ? lanBridge.stop() : { running: false, port: 0, token: '', addresses: [], joinUrl: '' }
  );
  ipcMain.handle('nodeRuntime:getLanBridgeStatus', () =>
    lanBridge ? lanBridge.getStatus() : { running: false, port: 0, token: '', addresses: [], joinUrl: '' }
  );

  ipcMain.handle('arena:startServer', (_evt, preferredPort) =>
    lanArena ? lanArena.start(preferredPort) : { running: false, port: 0, token: '', addresses: [], joinUrl: '', connectedClients: 0 }
  );
  ipcMain.handle('arena:stopServer', () =>
    lanArena ? lanArena.stop() : { running: false, port: 0, token: '', addresses: [], joinUrl: '', connectedClients: 0 }
  );
  ipcMain.handle('arena:getStatus', () =>
    lanArena ? lanArena.getStatus() : { running: false, port: 0, token: '', addresses: [], joinUrl: '', connectedClients: 0 }
  );
  ipcMain.on('arena:pushSnapshot', (_evt, { playerId, snapshot }) => {
    lanArena?.pushSnapshot(playerId, snapshot);
  });
  ipcMain.on('arena:kickPlayer', (_evt, { playerId, reason }) => {
    lanArena?.kickPlayer(playerId, reason);
  });

  ipcMain.handle('plugins:list', () => {
    try {
      const dir = resolvePortableSubdir('plugins');
      const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.netsketch-pack.json') || f.endsWith('.json'))
        .sort((a, b) => a.localeCompare(b));
      if (files.length > 32) {
        logger?.warn('plugins:list', `Truncated plugin list from ${files.length} to 32 packs`);
      }
      const packs = [];
      for (const f of files.slice(0, 32)) {
        try {
          const full = path.join(dir, f);
          const stat = fs.statSync(full);
          if (stat.size > 2 * 1024 * 1024) continue; // cap 2 MB per pack
          packs.push({ fileName: f, raw: JSON.parse(fs.readFileSync(full, 'utf8')) });
        } catch (packErr) {
          logger?.warn('plugins:list', `Skipped invalid extension pack ${f}: ${packErr.message}`);
        }
      }
      return packs;
    } catch {
      return [];
    }
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    title: 'NetSketch Arena',
    backgroundColor: '#FAF5E9',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  // Electron Security Locks: block arbitrary popups and external top-level navigation.
  win.webContents.setWindowOpenHandler(({ url }) => {
    logger?.warn('security:windowOpenBlocked', `Blocked window.open request: ${url}`);
    return { action: 'deny' };
  });
  const blockNonLocalNav = (evt, targetUrl) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    let isAllowedLocal = false;
    try {
      const target = new URL(targetUrl);
      if (devUrl) isAllowedLocal = target.origin === new URL(devUrl).origin;
      else isAllowedLocal = target.origin === APP_ORIGIN;
    } catch { /* malformed target remains blocked */ }
    if (!isAllowedLocal) {
      evt.preventDefault();
      logger?.warn('security:navigationBlocked', `Blocked external navigation: ${targetUrl}`);
    }
  };
  win.webContents.on('will-navigate', blockNonLocalNav);
  win.webContents.on('will-redirect', blockNonLocalNav);

  // Enterprise Crash Recovery: capture renderer crash / OOM and offer safe reload
  win.webContents.on('render-process-gone', (_evt, details) => {
    logger?.error('renderer:gone', `Renderer process terminated: ${details.reason}`, {
      exitCode: details.exitCode,
      reason: details.reason,
    });
    if (details.reason !== 'clean-exit' && !process.env.NETSKETCH_CAPTURE_OUT && !process.env.NETSKETCH_E2E) {
      const choice = dialog.showMessageBoxSync(win, {
        type: 'error',
        title: 'NetSketch Arena Renderer Recovery',
        message: `Renderer process exited unexpectedly (${details.reason})`,
        detail: 'Crash details were written to the local log. Reload to restore the latest autosave.',
        buttons: ['Reload Sandbox', 'Quit App'],
        defaultId: 0,
      });
      if (choice === 0) win.reload();
      else app.quit();
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) win.loadURL(devUrl);
  else {
    const query = process.env.NETSKETCH_E2E ? '?lang=zh&workspace=net-sim' : '';
    win.loadURL(`${APP_ORIGIN}/index.html${query}`);
  }

  const captureOut = process.env.NETSKETCH_CAPTURE_OUT;
  if (captureOut) {
    win.webContents.on('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage();
          fs.mkdirSync(path.dirname(captureOut), { recursive: true });
          fs.writeFileSync(captureOut, img.toPNG());
        } finally {
          app.quit();
        }
      }, 1800);
    });
  }
}

app.whenReady().then(() => {
  installAppProtocolHandler(protocol, DIST_DIR);
  // Deny all browser permission requests (camera, mic, geolocation, notifications, etc.) by default.
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  logger = createDiagnosticsLogger(getLogsDir(), APP_VERSION);
  updater = createEnterpriseUpdater({
    configDir: getSavesDir(),
    currentVersion: APP_VERSION,
    logger,
  });
  logger.info('main:boot', `NetSketch Arena v${APP_VERSION} started`, {
    sandbox: true,
    platform: process.platform,
  });
  lanBridge = createLanNodeBridge({
    ipcMain,
    getTargetWebContents: () => BrowserWindow.getAllWindows()[0]?.webContents ?? null,
    logger,
  });
  lanArena = createLanArenaServer({
    ipcMain,
    getTargetWebContents: () => BrowserWindow.getAllWindows()[0]?.webContents ?? null,
    distDir: DIST_DIR,
    logger,
  });
  registerIpc();
  createWindow();
  app.on('before-quit', () => {
    void lanBridge?.stop();
    void lanArena?.stop();
  });
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  logger?.info('main:shutdown', 'All windows closed');
  if (process.platform !== 'darwin') app.quit();
});
