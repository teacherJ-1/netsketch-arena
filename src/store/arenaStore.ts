import { create } from 'zustand';
import { ArenaRole, ArenaRoomState } from '../engine/arena';
import type { LanArenaServerStatus } from '../types/electronApi';

export type ArenaSessionMode = 'off' | 'host' | 'client';
export type ArenaTransportKind = 'electron-lan' | 'broadcast-tab';

const EMPTY_SERVER: LanArenaServerStatus = {
  running: false,
  port: 0,
  token: '',
  addresses: [],
  joinUrl: '',
  connectedClients: 0,
};

export interface ArenaStoreState {
  sessionMode: ArenaSessionMode;
  transport: ArenaTransportKind;
  serverStatus: LanArenaServerStatus;
  room: ArenaRoomState | null;
  localPlayerId: string;
  localPlayerSecret: string;
  localRole: ArenaRole;
  fogActive: boolean;
  clientToken: string;
  clientChannelId: string;
  joinPromptPending: boolean;
  modalOpen: boolean;
  lastError: string | null;

  setModalOpen: (open: boolean) => void;
  setLastError: (err: string | null) => void;
  setServerStatus: (st: LanArenaServerStatus) => void;
  setHostSession: (params: {
    room: ArenaRoomState;
    localPlayerId: string;
    localRole: ArenaRole;
    transport: ArenaTransportKind;
    serverStatus: LanArenaServerStatus;
  }) => void;
  setClientPendingJoin: (params: {
    transport: ArenaTransportKind;
    clientToken: string;
    clientChannelId: string;
  }) => void;
  setClientJoined: (params: {
    playerId: string;
    playerSecret: string;
    role: ArenaRole;
    room: ArenaRoomState;
    fogActive: boolean;
  }) => void;
  setRoom: (room: ArenaRoomState | null) => void;
  setFogActive: (active: boolean) => void;
  setLocalRole: (role: ArenaRole) => void;
  resetArena: () => void;
}

export const useArenaStore = create<ArenaStoreState>((set) => ({
  sessionMode: 'off',
  transport: 'electron-lan',
  serverStatus: EMPTY_SERVER,
  room: null,
  localPlayerId: '',
  localPlayerSecret: '',
  localRole: 'spectator',
  fogActive: false,
  clientToken: '',
  clientChannelId: '',
  joinPromptPending: false,
  modalOpen: false,
  lastError: null,

  setModalOpen: (modalOpen) => set({ modalOpen }),
  setLastError: (lastError) => set({ lastError }),
  setServerStatus: (serverStatus) => set({ serverStatus }),
  setHostSession: ({ room, localPlayerId, localRole, transport, serverStatus }) =>
    set({
      sessionMode: 'host',
      transport,
      serverStatus,
      room,
      localPlayerId,
      localPlayerSecret: '',
      localRole,
      fogActive: room.config.fogOfWar && localRole !== 'spectator' && room.phase !== 'ended',
      joinPromptPending: false,
      lastError: null,
    }),
  setClientPendingJoin: ({ transport, clientToken, clientChannelId }) =>
    set({
      sessionMode: 'client',
      transport,
      clientToken,
      clientChannelId,
      joinPromptPending: true,
      modalOpen: true,
      lastError: null,
    }),
  setClientJoined: ({ playerId, playerSecret, role, room, fogActive }) =>
    set({
      sessionMode: 'client',
      localPlayerId: playerId,
      localPlayerSecret: playerSecret,
      localRole: role,
      room,
      fogActive,
      joinPromptPending: false,
      lastError: null,
    }),
  setRoom: (room) => set({ room }),
  setFogActive: (fogActive) => set({ fogActive }),
  setLocalRole: (localRole) => set({ localRole }),
  resetArena: () =>
    set({
      sessionMode: 'off',
      serverStatus: EMPTY_SERVER,
      room: null,
      localPlayerId: '',
      localPlayerSecret: '',
      localRole: 'spectator',
      fogActive: false,
      clientToken: '',
      clientChannelId: '',
      joinPromptPending: false,
      lastError: null,
    }),
}));
