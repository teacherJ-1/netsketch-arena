const nodeCrypto = require('node:crypto');

const RESERVED_SAVE_IDS = new Set([
  'autosave', 'updater-config',
  'con', 'prn', 'aux', 'nul',
  'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
  'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9',
]);
const MAX_SAVE_FILE_BYTES = 16 * 1024 * 1024;
const MAX_SAVE_ID_LEN = 64;

function isValidSaveId(id) {
  if (typeof id !== 'string' || id.length === 0 || id.length > MAX_SAVE_ID_LEN) return false;
  if (!/^[a-zA-Z0-9_-]+$/.test(id) || !/[a-z0-9]/i.test(id)) return false;
  return !RESERVED_SAVE_IDS.has(id.toLowerCase());
}

function computeSha256(text) {
  return nodeCrypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function readVerifiedAutosave(fs, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).size > MAX_SAVE_FILE_BYTES) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  if (
    parsed &&
    typeof parsed === 'object' &&
    parsed.__netsketchAutosaveV2 === true &&
    typeof parsed.payloadJson === 'string'
  ) {
    if (parsed.sha256 !== computeSha256(parsed.payloadJson)) {
      throw new Error('AUTOSAVE_CHECKSUM_MISMATCH');
    }
    return JSON.parse(parsed.payloadJson);
  }
  return parsed;
}

function registerSaveIpc({ ipcMain, fs, path, getSavesDir, atomicWriteText, logger }) {
  ipcMain.handle('saves:getDir', () => getSavesDir());
  ipcMain.handle('saves:list', () => {
    try {
      const dir = getSavesDir();
      return fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.json') && !RESERVED_SAVE_IDS.has(f.slice(0, -5).toLowerCase()))
        .flatMap((file) => {
          try {
            const full = path.join(dir, file);
            if (fs.statSync(full).size > MAX_SAVE_FILE_BYTES) return [];
            return [JSON.parse(fs.readFileSync(full, 'utf8'))];
          } catch (err) {
            logger()?.warn('saves:list', `Skipped invalid save file ${file}: ${err.message}`);
            return [];
          }
        })
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } catch {
      return [];
    }
  });
  ipcMain.handle('saves:write', (_evt, slotObj) => {
    try {
      if (!slotObj || typeof slotObj !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(slotObj))) {
        return { ok: false, error: 'INVALID_SAVE_ID' };
      }
      if (!isValidSaveId(slotObj.id)) return { ok: false, error: 'INVALID_SAVE_ID' };
      const safeId = slotObj.id;
      const serialized = JSON.stringify({ ...slotObj, id: safeId }, null, 2);
      if (Buffer.byteLength(serialized, 'utf8') > MAX_SAVE_FILE_BYTES) {
        return { ok: false, error: 'SAVE_PAYLOAD_TOO_LARGE' };
      }
      const filePath = path.join(getSavesDir(), `${safeId}.json`);
      atomicWriteText(filePath, serialized);
      return { ok: true, id: safeId, filePath };
    } catch (err) {
      logger()?.error('saves:write', err.message);
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('saves:delete', (_evt, id) => {
    try {
      if (!isValidSaveId(id)) return { ok: false, error: 'INVALID_SAVE_ID' };
      const filePath = path.join(getSavesDir(), `${id}.json`);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      return { ok: true };
    } catch (err) {
      logger()?.error('saves:delete', err.message);
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('saves:saveAutosave', (_evt, stateObj) => {
    try {
      const dir = getSavesDir();
      const filePath = path.join(dir, 'autosave.json');
      const bakPath = path.join(dir, 'autosave.json.bak');
      const payloadJson = JSON.stringify(stateObj);
      if (Buffer.byteLength(payloadJson, 'utf8') > MAX_SAVE_FILE_BYTES) {
        return { ok: false, error: 'AUTOSAVE_PAYLOAD_TOO_LARGE' };
      }
      if (fs.existsSync(filePath)) {
        try {
          // Only rotate primary to .bak if primary passes integrity verification
          if (readVerifiedAutosave(fs, filePath) !== null) {
            fs.copyFileSync(filePath, bakPath);
          }
        } catch {
          // Do not overwrite a valid .bak with a corrupted primary file
        }
      }
      const envelope = {
        __netsketchAutosaveV2: true,
        sha256: computeSha256(payloadJson),
        savedAt: Date.now(),
        payloadJson,
      };
      atomicWriteText(filePath, JSON.stringify(envelope, null, 2));
      return { ok: true };
    } catch (err) {
      logger()?.error('saves:saveAutosave', err.message);
      return { ok: false, error: err.message };
    }
  });
  ipcMain.handle('saves:loadAutosave', () => {
    const dir = getSavesDir();
    const filePath = path.join(dir, 'autosave.json');
    const bakPath = path.join(dir, 'autosave.json.bak');
    try {
      return readVerifiedAutosave(fs, filePath);
    } catch (err) {
      logger()?.warn('saves:loadAutosave', `Primary autosave corrupt (${err.message}); attempting .bak recovery`);
      try {
        return readVerifiedAutosave(fs, bakPath);
      } catch {
        return null;
      }
    }
  });
}

module.exports = { registerSaveIpc, computeSha256, readVerifiedAutosave };
