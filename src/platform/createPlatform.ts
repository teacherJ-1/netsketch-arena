import type { IPlatformServices, WorkspaceId } from './types';

function makeNamespacedKey(workspaceId: WorkspaceId, key: string): string {
  return `netsketch_ws_${workspaceId}_${key}`;
}

export function createPlatformServices(): IPlatformServices {
  const isElectron = typeof window !== 'undefined' && Boolean(window.netSketchBridge?.isElectron);

  return {
    kind: isElectron ? 'electron' : 'web',
    capabilities: {
      nativeOpenSslCrypto: Boolean(isElectron && window.netSketchBridge?.sealCrypto),
      lanArenaServer: Boolean(isElectron && window.netSketchBridge?.startLanArenaServer),
      lanNodeBridge: Boolean(isElectron && window.netSketchBridge?.startLanNodeBridge),
      autoUpdater: Boolean(isElectron && window.netSketchBridge?.checkUpdatesNow),
      nativeFileSystem: Boolean(isElectron && window.netSketchBridge?.saveTopologyJson),
    },
    readWorkspaceStorage<T>(workspaceId: WorkspaceId, key: string, fallback: T): T {
      try {
        if (typeof localStorage === 'undefined') return fallback;
        const raw = localStorage.getItem(makeNamespacedKey(workspaceId, key));
        if (raw === null) return fallback;
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    },
    writeWorkspaceStorage<T>(workspaceId: WorkspaceId, key: string, value: T): boolean {
      try {
        if (typeof localStorage === 'undefined') return false;
        localStorage.setItem(makeNamespacedKey(workspaceId, key), JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    removeWorkspaceStorage(workspaceId: WorkspaceId, key: string): void {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(makeNamespacedKey(workspaceId, key));
        }
      } catch {
        // ignore storage errors
      }
    },
  };
}

let cachedServices: IPlatformServices | null = null;

export function getPlatformServices(): IPlatformServices {
  if (!cachedServices) cachedServices = createPlatformServices();
  return cachedServices;
}
