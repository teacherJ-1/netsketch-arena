const RESERVED_SAVE_IDS = new Set(['autosave', 'updater-config']);

function registerSaveIpc({ ipcMain, fs, path, getSavesDir, atomicWriteText, logger }) {
  ipcMain.handle('saves:getDir', () => getSavesDir());
  ipcMain.handle('saves:list', () => {
    try {
      const dir = getSavesDir();
      return fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !RESERVED_SAVE_IDS.has(f.slice(0, -5))).flatMap((file) => {
        try { return [JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))]; }
        catch (err) { logger()?.warn('saves:list', `Skipped invalid save file ${file}: ${err.message}`); return []; }
      }).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } catch { return []; }
  });
  ipcMain.handle('saves:write', (_evt, slotObj) => {
    try {
      if (!slotObj || typeof slotObj !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(slotObj))) return { ok: false, error: 'INVALID_SAVE_ID' };
      const safeId = typeof slotObj.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(slotObj.id) ? slotObj.id : '';
      if (!/[a-z0-9]/i.test(safeId) || RESERVED_SAVE_IDS.has(safeId.toLowerCase())) return { ok: false, error: 'INVALID_SAVE_ID' };
      const filePath = path.join(getSavesDir(), `${safeId}.json`);
      atomicWriteText(filePath, JSON.stringify({ ...slotObj, id: safeId }, null, 2));
      return { ok: true, id: safeId, filePath };
    } catch (err) { logger()?.error('saves:write', err.message); return { ok: false, error: err.message }; }
  });
  ipcMain.handle('saves:delete', (_evt, id) => {
    try {
      const safeId = typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id) ? id : '';
      if (!/[a-z0-9]/i.test(safeId) || RESERVED_SAVE_IDS.has(safeId.toLowerCase())) return { ok: false, error: 'INVALID_SAVE_ID' };
      const filePath = path.join(getSavesDir(), `${safeId}.json`);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      return { ok: true };
    } catch (err) { logger()?.error('saves:delete', err.message); return { ok: false, error: err.message }; }
  });
  ipcMain.handle('saves:saveAutosave', (_evt, stateObj) => {
    try { atomicWriteText(path.join(getSavesDir(), 'autosave.json'), JSON.stringify(stateObj, null, 2)); return { ok: true }; }
    catch (err) { logger()?.error('saves:saveAutosave', err.message); return { ok: false, error: err.message }; }
  });
  ipcMain.handle('saves:loadAutosave', () => {
    try { const filePath = path.join(getSavesDir(), 'autosave.json'); return fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, 'utf8')) : null; }
    catch { return null; }
  });
}

module.exports = { registerSaveIpc };
