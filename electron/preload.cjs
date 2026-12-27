const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('netSketchBridge', {
  isElectron: true,
  getHostFingerprint: (hostId) => ipcRenderer.invoke('crypto:hostFingerprint', hostId),
  sealCrypto: (req) => ipcRenderer.invoke('crypto:seal', req),
  openCrypto: (req) => ipcRenderer.invoke('crypto:open', req),
  hashCrypto: (plaintext, hashAlgo) => ipcRenderer.invoke('crypto:hash', plaintext, hashAlgo),
  signHexCrypto: (payloadHex, senderId, receiverId, signatureMode) =>
    ipcRenderer.invoke('crypto:signHex', payloadHex, senderId, receiverId, signatureMode),
  verifyHexCrypto: (payloadHex, senderId, receiverId, signatureMode, signatureHex) =>
    ipcRenderer.invoke('crypto:verifyHex', payloadHex, senderId, receiverId, signatureMode, signatureHex),
  saveTopologyJson: (defaultName, content) => ipcRenderer.invoke('file:saveJson', defaultName, content),
  openTopologyJson: () => ipcRenderer.invoke('file:openJson'),
  saveTextReport: (defaultName, content) => ipcRenderer.invoke('file:saveReport', defaultName, content),
  savePcapBinary: (defaultName, bytes) => ipcRenderer.invoke('file:savePcap', defaultName, bytes),
  getSavesDir: () => ipcRenderer.invoke('saves:getDir'),
  listSaves: () => ipcRenderer.invoke('saves:list'),
  writeSave: (slotObj) => ipcRenderer.invoke('saves:write', slotObj),
  deleteSave: (id) => ipcRenderer.invoke('saves:delete', id),
  saveAutosave: (stateObj) => ipcRenderer.invoke('saves:saveAutosave', stateObj),
  loadAutosave: () => ipcRenderer.invoke('saves:loadAutosave'),
  logEvent: (level, scope, message, meta) => ipcRenderer.invoke('diag:log', level, scope, message, meta),
  getDiagnosticLogs: (limit) => ipcRenderer.invoke('diag:getTail', limit),
  exportDiagnosticBundle: (topologySnapshot) => ipcRenderer.invoke('diag:exportBundle', topologySnapshot),
  getUpdaterStatus: () => ipcRenderer.invoke('updater:getStatus'),
  setUpdateFeedUrl: (url) => ipcRenderer.invoke('updater:setFeedUrl', url),
  checkUpdatesNow: (overrideUrl) => ipcRenderer.invoke('updater:checkNow', overrideUrl),
  downloadAndVerifyUpdate: (downloadUrl, expectedSha256) =>
    ipcRenderer.invoke('updater:downloadAndVerify', downloadUrl, expectedSha256),
  listPluginPacks: () => ipcRenderer.invoke('plugins:list'),
  startLanNodeBridge: (preferredPort) => ipcRenderer.invoke('nodeRuntime:startLanBridge', preferredPort),
  stopLanNodeBridge: () => ipcRenderer.invoke('nodeRuntime:stopLanBridge'),
  getLanNodeBridgeStatus: () => ipcRenderer.invoke('nodeRuntime:getLanBridgeStatus'),
  onLanNodeRequest: (handler) => {
    const listener = (_evt, req) => handler(req);
    ipcRenderer.on('nodeRuntime:lanRequest', listener);
    return () => ipcRenderer.removeListener('nodeRuntime:lanRequest', listener);
  },
  replyLanNodeRequest: (reqId, body) => ipcRenderer.send('nodeRuntime:lanResponse', { reqId, body }),
  startLanArenaServer: (preferredPort) => ipcRenderer.invoke('arena:startServer', preferredPort),
  stopLanArenaServer: () => ipcRenderer.invoke('arena:stopServer'),
  getLanArenaStatus: () => ipcRenderer.invoke('arena:getStatus'),
  pushLanArenaSnapshot: (playerId, snapshot) =>
    ipcRenderer.send('arena:pushSnapshot', { playerId, snapshot }),
  kickLanArenaPlayer: (playerId, reason) =>
    ipcRenderer.send('arena:kickPlayer', { playerId, reason }),
  onLanArenaRequest: (handler) => {
    const listener = (_evt, req) => handler(req);
    ipcRenderer.on('arena:clientRequest', listener);
    return () => ipcRenderer.removeListener('arena:clientRequest', listener);
  },
  replyLanArenaRequest: (reqId, body) => ipcRenderer.send('arena:ipcReply', { reqId, body }),
});
