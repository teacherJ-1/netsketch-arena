import type {
  AutosaveSnapshot,
  CryptoAlgorithm,
  CryptoResult,
  HashAlgo,
  SavedScenarioSlot,
  SignatureMode,
} from '../engine/types';

export interface UpdaterStatusSnapshot {
  currentVersion: string;
  feedUrl: string;
  status: string;
  latestVersion: string;
  downloadUrl: string;
  expectedSha256: string;
  releaseNotes: string;
  lastCheckedAt: number;
  error: string;
}

export interface NetSketchBridge {
  isElectron: boolean;
  getHostFingerprint: (hostId: string) => Promise<{ fingerprint: string }>;
  sealCrypto?: (req: {
    algorithm: CryptoAlgorithm;
    plaintext: string;
    senderId: string;
    receiverId: string;
    signatureMode: SignatureMode;
    hashAlgo: HashAlgo;
  }) => Promise<{
    backend: CryptoResult['backend'];
    actualPrimitive: string;
    envelopeId: string;
    algorithm: CryptoAlgorithm;
    keyBits: number;
    ivHex: string;
    nonceHex: string;
    authTagHex: string;
    wrappedKeyHex: string;
    ciphertextHex: string;
    ciphertextBase64: string;
    hashAlgo: HashAlgo;
    digestHex: string;
    signatureMode: SignatureMode;
    signatureHex: string;
    keyExchangeInfo: string;
  }>;
  openCrypto?: (req: {
    envelopeId: string;
    algorithm?: CryptoAlgorithm;
    senderId: string;
    receiverId: string;
    ciphertextHex: string;
    ivHex: string;
    nonceHex: string;
    authTagHex: string;
    wrappedKeyHex: string;
    signatureMode: SignatureMode;
    signatureHex: string;
    checkReplay: boolean;
  }) => Promise<{
    ok: boolean;
    replayRejected: boolean;
    signatureValid: boolean;
    decryptedText: string;
    error: string;
  }>;
  hashCrypto?: (plaintext: string, hashAlgo: HashAlgo) => Promise<{ hashAlgo: string; digestHex: string }>;
  signHexCrypto?: (
    payloadHex: string,
    senderId: string,
    receiverId: string,
    signatureMode: SignatureMode
  ) => Promise<string>;
  verifyHexCrypto?: (
    payloadHex: string,
    senderId: string,
    receiverId: string,
    signatureMode: SignatureMode,
    signatureHex: string
  ) => Promise<boolean>;
  saveTopologyJson: (
    defaultName: string,
    content: string
  ) => Promise<{ canceled: boolean; filePath?: string }>;
  openTopologyJson: () => Promise<{ canceled: boolean; content?: string; filePath?: string }>;
  saveTextReport?: (
    defaultName: string,
    content: string
  ) => Promise<{ canceled: boolean; filePath?: string }>;
  savePcapBinary?: (
    defaultName: string,
    bytes: Uint8Array
  ) => Promise<{ canceled: boolean; filePath?: string; bytes?: number }>;
  getSavesDir?: () => Promise<string>;
  listSaves?: () => Promise<SavedScenarioSlot[]>;
  writeSave?: (slot: SavedScenarioSlot) => Promise<{ ok: boolean; id: string; filePath?: string }>;
  deleteSave?: (id: string) => Promise<{ ok: boolean }>;
  saveAutosave?: (snap: AutosaveSnapshot) => Promise<{ ok: boolean }>;
  loadAutosave?: () => Promise<AutosaveSnapshot | null>;
  logEvent?: (level: string, scope: string, message: string, meta?: unknown) => Promise<{ ok: boolean }>;
  getDiagnosticLogs?: (
    limit?: number
  ) => Promise<Array<{ ts: string; level: string; scope: string; message: string }>>;
  exportDiagnosticBundle?: (topologySnapshot: unknown) => Promise<{ canceled: boolean; filePath?: string }>;
  getUpdaterStatus?: () => Promise<UpdaterStatusSnapshot>;
  setUpdateFeedUrl?: (url: string) => Promise<{ ok: boolean; error?: string; state?: UpdaterStatusSnapshot }>;
  checkUpdatesNow?: (overrideUrl?: string) => Promise<UpdaterStatusSnapshot | null>;
  downloadAndVerifyUpdate?: (
    downloadUrl: string,
    expectedSha256: string
  ) => Promise<{
    ok: boolean;
    verified: boolean;
    canceled?: boolean;
    filePath?: string;
    bytes?: number;
    error?: string;
  }>;
  listPluginPacks?: () => Promise<Array<{ fileName: string; raw: unknown }>>;
  startLanNodeBridge?: (preferredPort?: number) => Promise<LanNodeBridgeStatus>;
  stopLanNodeBridge?: () => Promise<LanNodeBridgeStatus>;
  getLanNodeBridgeStatus?: () => Promise<LanNodeBridgeStatus>;
  onLanNodeRequest?: (handler: (req: LanNodeBridgeRequest) => void) => () => void;
  replyLanNodeRequest?: (reqId: string, body: unknown) => void;
  startLanArenaServer?: (preferredPort?: number) => Promise<LanArenaServerStatus>;
  stopLanArenaServer?: () => Promise<LanArenaServerStatus>;
  getLanArenaStatus?: () => Promise<LanArenaServerStatus>;
  pushLanArenaSnapshot?: (playerId: string, snapshot: unknown) => void;
  kickLanArenaPlayer?: (playerId: string, reason?: string) => void;
  onLanArenaRequest?: (handler: (req: LanArenaClientRequest) => void) => () => void;
  replyLanArenaRequest?: (reqId: string, body: unknown) => void;
}

export interface LanArenaServerStatus {
  running: boolean;
  port: number;
  token: string;
  addresses: string[];
  joinUrl: string;
  connectedClients: number;
}

export interface LanArenaClientRequest {
  reqId: string;
  kind: 'info' | 'join' | 'action' | 'sync_request' | 'disconnect';
  payload: Record<string, unknown>;
  clientIp: string;
}

export interface LanNodeBridgeStatus {
  running: boolean;
  port: number;
  token: string;
  addresses: string[];
  joinUrl: string;
}

export interface LanNodeBridgeRequest {
  reqId: string;
  action: 'register' | 'poll' | 'actions';
  payload: Record<string, unknown>;
  clientIp: string;
}

declare global {
  const __APP_VERSION__: string;
  interface Window {
    netSketchBridge?: NetSketchBridge;
  }
}
