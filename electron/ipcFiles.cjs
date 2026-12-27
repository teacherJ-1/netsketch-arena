module.exports = function registerFiles({ipcMain, dialog, fs, path, atomicWriteText, atomicWriteBinary, logger}) {
  ipcMain.handle('file:saveJson', async (_evt, defaultName, content) => {
    try {
      const res = await dialog.showSaveDialog({
        title: 'Export topology configuration',
        defaultPath: defaultName || 'netsketch-topology.json',
        filters: [{ name: 'NetSketch Topology JSON', extensions: ['json'] }],
      });
      if (res.canceled || !res.filePath) return { canceled: true };
      atomicWriteText(res.filePath, String(content ?? ''));
      logger?.info('file:saveJson', 'Exported topology JSON');
      return { canceled: false, filePath: res.filePath };
    } catch (err) {
      logger?.error('file:saveJson', err.message);
      return { canceled: true, error: err.message };
    }
  });

  const MAX_IMPORT_JSON_BYTES = 16 * 1024 * 1024;
  ipcMain.handle('file:openJson', async () => {
    try {
      const res = await dialog.showOpenDialog({
        title: 'Import Topology Configuration',
        properties: ['openFile'],
        filters: [{ name: 'NetSketch Topology JSON', extensions: ['json'] }],
      });
      if (res.canceled || !res.filePaths.length) return { canceled: true };
      const stat = fs.statSync(res.filePaths[0]);
      if (stat.size > MAX_IMPORT_JSON_BYTES) {
        return { canceled: true, error: 'Topology JSON exceeds 16 MB size limit' };
      }
      return {
        canceled: false,
        content: fs.readFileSync(res.filePaths[0], 'utf8'),
        filePath: res.filePaths[0],
      };
    } catch (err) {
      logger?.error('file:openJson', err.message);
      return { canceled: true, error: err.message };
    }
  });

  ipcMain.handle('file:saveReport', async (_evt, defaultName, content) => {
    try {
      const res = await dialog.showSaveDialog({
        title: 'Export Network & Security Audit Report',
        defaultPath: defaultName || 'NetSketch-Audit-Report.md',
        filters: [{ name: 'Markdown Report', extensions: ['md'] }],
      });
      if (res.canceled || !res.filePath) return { canceled: true };
      atomicWriteText(res.filePath, String(content ?? ''));
      return { canceled: false, filePath: res.filePath };
    } catch (err) {
      logger?.error('file:saveReport', err.message);
      return { canceled: true, error: err.message };
    }
  });

  ipcMain.handle('file:savePcap', async (_evt, defaultName, byteArray) => {
    try {
      const buf = Buffer.from(
        byteArray instanceof Uint8Array ? byteArray : Array.isArray(byteArray) ? byteArray : []
      );
      if (process.env.NETSKETCH_DEMO_PCAP_OUT) {
        const outPath = process.env.NETSKETCH_DEMO_PCAP_OUT;
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        atomicWriteBinary(outPath, buf);
        logger?.info('file:savePcap', `Exported Wireshark .pcap (${buf.length} bytes)`);
        return { canceled: false, filePath: outPath, bytes: buf.length };
      }
      const res = await dialog.showSaveDialog({
        title: 'Export Wireshark Packet Capture',
        defaultPath: defaultName || 'netsketch-capture.pcap',
        filters: [{ name: 'Wireshark / Libpcap Capture', extensions: ['pcap'] }],
      });
      if (res.canceled || !res.filePath) return { canceled: true };
      atomicWriteBinary(res.filePath, buf);
      logger?.info('file:savePcap', `Exported Wireshark .pcap (${buf.length} bytes)`);
      return { canceled: false, filePath: res.filePath, bytes: buf.length };
    } catch (err) {
      logger?.error('file:savePcap', err.message);
      return { canceled: true, error: err.message };
    }
  });

}
