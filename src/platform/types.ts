import type {
  CustomProtocolSpec,
  DpiFirewallConfig,
  ScenarioPreset,
} from '../engine/types';
import type { SealedWireEnvelope } from '../engine/cryptoEngine';

export type WorkspaceId =
  | 'hub'
  | 'net-sim'
  | 'crypto-lab'
  | 'dpi-range'
  | 'pvp-arena'
  | 'compute-grid';

export interface PlatformCapabilities {
  readonly nativeOpenSslCrypto: boolean;
  readonly lanArenaServer: boolean;
  readonly lanNodeBridge: boolean;
  readonly autoUpdater: boolean;
  readonly nativeFileSystem: boolean;
}

export type WorkspaceArtifact =
  | {
      schema: 'ns-artifact/v1';
      kind: 'topology-map';
      id: string;
      name: string;
      sourceWorkspace: WorkspaceId;
      createdAt: number;
      payload: ScenarioPreset;
    }
  | {
      schema: 'ns-artifact/v1';
      kind: 'custom-protocol';
      id: string;
      name: string;
      sourceWorkspace: WorkspaceId;
      createdAt: number;
      payload: CustomProtocolSpec;
    }
  | {
      schema: 'ns-artifact/v1';
      kind: 'dpi-profile';
      id: string;
      name: string;
      sourceWorkspace: WorkspaceId;
      createdAt: number;
      payload: DpiFirewallConfig;
    }
  | {
      schema: 'ns-artifact/v1';
      kind: 'crypto-envelope';
      id: string;
      name: string;
      sourceWorkspace: WorkspaceId;
      createdAt: number;
      payload: SealedWireEnvelope;
    };

export interface IPlatformServices {
  readonly kind: 'electron' | 'web';
  readonly capabilities: PlatformCapabilities;
  readWorkspaceStorage<T>(workspaceId: WorkspaceId, key: string, fallback: T): T;
  writeWorkspaceStorage<T>(workspaceId: WorkspaceId, key: string, value: T): boolean;
  removeWorkspaceStorage(workspaceId: WorkspaceId, key: string): void;
}
