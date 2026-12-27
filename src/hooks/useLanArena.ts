import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ArenaClientIntent,
  ArenaMatchMode,
  ArenaRole,
  ArenaRoomState,
  ArenaVictoryConfig,
  createArenaRoom,
  joinArenaPlayer,
  sealArenaWirePayload,
  tickArenaOneSecond,
} from '../engine/arena';
import { SCENARIO_PRESETS } from '../engine/presets';
import { useArenaStore } from '../store/arenaStore';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useSimRuntimeStore } from '../store/simRuntimeStore';
import { bi } from '../i18n';
import { ArenaHostOps, executeAuthoritativeArenaIntent } from './arenaIntentExecutor';
import {
  applyClientSnapshot,
  ArenaActionResult,
  BcMessage,
  buildPlayerSnapshot,
  joinBroadcastRoom,
  joinElectronLanRoom,
  sendBroadcastAction,
  sendElectronLanAction,
} from './lanArenaBroadcast';

/**
 * Dual-transport LAN Red-vs-Blue Arena coordinator:
 * - In Electron Desktop: hosts a zero-dependency LAN HTTP + SSE server (`0.0.0.0:<port>`).
 * - In Web Browser / Dev Mode: uses same-origin `BroadcastChannel` for instant multi-tab duels.
 */
export function useLanArena(ops: Omit<ArenaHostOps, 'onKickClient'>) {
  const opsRef = useRef(ops);
  opsRef.current = ops;
  const bcRef = useRef<BroadcastChannel | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const bcPendingRef = useRef<Map<string, (msg: BcMessage) => void>>(new Map());
  // Host-only secret store for per-player E2EE keys (never serialized into public room.players).
  const playerSecretsRef = useRef<Map<string, string>>(new Map());
  const intentQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const runSerializedIntent = useCallback(
    <T,>(task: () => Promise<T>): Promise<T> => {
      const next = intentQueueRef.current.then(task, task);
      intentQueueRef.current = next.catch(() => {});
      return next;
    },
    []
  );

  const broadcastSnapshotsToAll = useCallback((overrideRoom?: ArenaRoomState) => {
    const arena = useArenaStore.getState();
    const room = overrideRoom ?? arena.room;
    if (arena.sessionMode !== 'host' || !room) return;

    const hostFog = room.config.fogOfWar && arena.localRole !== 'spectator' && room.phase !== 'ended';
    if (arena.fogActive !== hostFog) arena.setFogActive(hostFog);

    for (const p of room.players) {
      if (p.isHost || !p.connected) continue;
      const snap = buildPlayerSnapshot(room, p.role, p.id);
      if (arena.transport === 'electron-lan') {
        const secret = playerSecretsRef.current.get(p.id);
        if (!secret) continue;
        const e2ee = sealArenaWirePayload(arena.serverStatus.token, secret, room.roomId, snap);
        window.netSketchBridge?.pushLanArenaSnapshot?.(p.id, { e2ee, roomId: room.roomId });
      } else {
        bcRef.current?.postMessage({ type: 'bc_snapshot', targetPlayerId: p.id, snapshot: snap } satisfies BcMessage);
      }
    }
  }, []);

  const kickClient = useCallback((playerId: string, reason: string) => {
    playerSecretsRef.current.delete(playerId);
    const arena = useArenaStore.getState();
    if (arena.transport === 'electron-lan') {
      window.netSketchBridge?.kickLanArenaPlayer?.(playerId, reason);
    } else {
      bcRef.current?.postMessage({ type: 'bc_kicked', targetPlayerId: playerId, reason } satisfies BcMessage);
    }
  }, []);

  const createRoom = useCallback(
    async (params: {
      roomName: string;
      presetId: string;
      mode: ArenaMatchMode;
      hostName: string;
      hostRole: ArenaRole;
      config: Partial<ArenaVictoryConfig>;
    }) => {
      const preset = SCENARIO_PRESETS.find((p) => p.id === params.presetId);
      if (preset) opsRef.current.loadPreset(preset);

      const hostPlayerId = `host-${Math.random().toString(36).slice(2, 6)}`;
      const room = createArenaRoom({
        roomName: params.roomName,
        presetId: params.presetId,
        mode: params.mode,
        hostPlayerId,
        hostName: params.hostName,
        hostRole: params.hostRole,
        config: params.config,
      });

      const bridge = window.netSketchBridge;
      if (bridge?.startLanArenaServer) {
        const status = await bridge.startLanArenaServer(47892);
        useArenaStore.getState().setHostSession({
          room,
          localPlayerId: hostPlayerId,
          localRole: params.hostRole,
          transport: 'electron-lan',
          serverStatus: status,
        });
      } else {
        const token = Math.random().toString(36).slice(2, 12);
        bcRef.current?.close();
        bcRef.current = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`netsketch-arena-${room.roomId}`) : null;
        const base = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
        useArenaStore.getState().setHostSession({
          room,
          localPlayerId: hostPlayerId,
          localRole: params.hostRole,
          transport: 'broadcast-tab',
          serverStatus: {
            running: true,
            port: 0,
            token,
            addresses: ['same-browser-tabs'],
            joinUrl: `${base}?localArena=${encodeURIComponent(room.roomId)}&t=${token}`,
            connectedClients: 0,
          },
        });
      }
      useSessionStore
        .getState()
        .showToast(bi(`Arena room ${room.roomId} is live! Share the link to invite players.`, `对抗房间 ${room.roomId} 已开启！分享链接邀请局域网玩家入房。`), 'success');
    },
    []
  );

  const stopOrLeaveArena = useCallback(async () => {
    const arena = useArenaStore.getState();
    if (arena.sessionMode === 'host') {
      if (arena.transport === 'electron-lan') {
        await window.netSketchBridge?.stopLanArenaServer?.();
      } else {
        for (const p of arena.room?.players ?? []) {
          if (!p.isHost) kickClient(p.id, 'Room closed by host');
        }
      }
    } else if (arena.sessionMode === 'client' && arena.transport === 'broadcast-tab' && arena.localPlayerId) {
      bcRef.current?.postMessage({ type: 'bc_disconnect', playerId: arena.localPlayerId } satisfies BcMessage);
    }
    sseRef.current?.close();
    sseRef.current = null;
    bcRef.current?.close();
    bcRef.current = null;
    playerSecretsRef.current.clear();
    arena.resetArena();
  }, [kickClient]);

  const runHostIntent = useCallback(
    async (playerId: string, intent: ArenaClientIntent): Promise<ArenaActionResult> =>
      runSerializedIntent(async () => {
        const cur = useArenaStore.getState();
        if (!cur.room) return { ok: false, error: 'Room closed' };
        const res = await executeAuthoritativeArenaIntent({
          room: cur.room,
          playerId,
          intent,
          ops: { ...opsRef.current, onKickClient: kickClient },
        });
        if (res.ok) {
          cur.setRoom(res.nextRoom);
          broadcastSnapshotsToAll(res.nextRoom);
        }
        return { ok: res.ok, error: res.error, outputLines: res.outputLines };
      }),
    [broadcastSnapshotsToAll, kickClient, runSerializedIntent]
  );

  const sendIntent = useCallback(
    async (intent: ArenaClientIntent): Promise<ArenaActionResult> => {
      const arena = useArenaStore.getState();
      if (arena.sessionMode === 'host' && arena.room) {
        const res = await runHostIntent(arena.localPlayerId, intent);
        if (!res.ok) useSessionStore.getState().showToast(res.error || 'Action blocked', 'error');
        return res;
      }

      if (arena.sessionMode === 'client') {
        if (arena.transport === 'electron-lan') {
          return sendElectronLanAction({
            token: arena.clientToken,
            playerId: arena.localPlayerId,
            playerSecret: arena.localPlayerSecret,
            intent,
            onErrorToast: (msg) => useSessionStore.getState().showToast(msg, 'error'),
          });
        }
        if (bcRef.current) {
          return sendBroadcastAction({
            channel: bcRef.current,
            pending: bcPendingRef.current,
            token: arena.clientToken,
            playerId: arena.localPlayerId,
            intent,
            onErrorToast: (msg) => useSessionStore.getState().showToast(msg, 'error'),
          });
        }
      }
      return { ok: false, error: 'No active arena session' };
    },
    [runHostIntent]
  );

  const joinRemoteRoom = useCallback(async (params: { name: string; preferredRole: ArenaRole }) => {
    const arena = useArenaStore.getState();
    arena.setLastError(null);

    if (arena.transport === 'electron-lan') {
      sseRef.current?.close();
      const es = await joinElectronLanRoom({
        token: arena.clientToken,
        name: params.name,
        preferredRole: params.preferredRole,
        onSnapshot: applyClientSnapshot,
        onKicked: (reason) => {
          useSessionStore.getState().showToast(reason, 'error');
          useArenaStore.getState().resetArena();
        },
        onJoined: ({ playerId, playerSecret, role, snapshot }) => {
          arena.setClientJoined({ playerId, playerSecret, role, room: snapshot.room, fogActive: snapshot.fogActive });
          applyClientSnapshot(snapshot);
        },
        onError: (err) => arena.setLastError(err),
        defaultKickMsg: bi('Disconnected from room', '已离开对抗房间'),
      });
      if (!es) return false;
      sseRef.current = es;
      return true;
    }

    if (typeof BroadcastChannel === 'undefined') {
      arena.setLastError('BroadcastChannel unavailable');
      return false;
    }
    bcRef.current?.close();
    const { channel, promise } = joinBroadcastRoom({
      channelId: arena.clientChannelId,
      token: arena.clientToken,
      name: params.name,
      preferredRole: params.preferredRole,
      pending: bcPendingRef.current,
      getLocalPlayerId: () => useArenaStore.getState().localPlayerId,
      onSnapshot: applyClientSnapshot,
      onKicked: (reason) => {
        useSessionStore.getState().showToast(reason, 'error');
        useArenaStore.getState().resetArena();
      },
      onJoined: ({ playerId, role, snapshot }) => {
        arena.setClientJoined({ playerId, playerSecret: 'local', role, room: snapshot.room, fogActive: snapshot.fogActive });
        applyClientSnapshot(snapshot);
      },
      onError: (err) => arena.setLastError(err),
      timeoutMsg: bi('Host tab not responding (keep host tab open).', '房主标签页未响应（请保持房主页面打开）。'),
    });
    bcRef.current = channel;
    return promise;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('t') || '';
    if (params.get('arena') === '1' && token) {
      useArenaStore.getState().setClientPendingJoin({ transport: 'electron-lan', clientToken: token, clientChannelId: '' });
    } else if (params.get('localArena') && token) {
      useArenaStore.getState().setClientPendingJoin({
        transport: 'broadcast-tab',
        clientToken: token,
        clientChannelId: params.get('localArena') || '',
      });
    }
  }, []);

  const sessionMode = useArenaStore((s) => s.sessionMode);
  const transport = useArenaStore((s) => s.transport);
  const topologyRevision = useTopologyStore((s) => s.topologyRevision);
  const latestPacketId = useSessionStore((s) => s.packets[0]?.id ?? '');

  useEffect(() => {
    if (sessionMode !== 'host') return;
    const timer = setInterval(() => {
      const arena = useArenaStore.getState();
      if (!arena.room) return;
      const next = tickArenaOneSecond(arena.room, {
        scores: useSessionStore.getState().scores,
        slaDeliveryRate: useSimRuntimeStore.getState().slaDeliveryRate,
      });
      if (next !== arena.room) {
        arena.setRoom(next);
        broadcastSnapshotsToAll(next);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [sessionMode, broadcastSnapshotsToAll]);

  useEffect(() => {
    if (sessionMode === 'host') broadcastSnapshotsToAll();
  }, [sessionMode, topologyRevision, latestPacketId, broadcastSnapshotsToAll]);

  useEffect(() => {
    if (sessionMode !== 'host') return;

    const handleIncomingJoin = (playerId: string, name: string, preferredRole: ArenaRole, clientIp: string) => {
      const arena = useArenaStore.getState();
      if (!arena.room) return { ok: false, error: 'Room closed' };
      const joined = joinArenaPlayer(arena.room, { id: playerId, name, preferredRole, clientIp });
      if (!joined.ok) return { ok: false, error: joined.error };
      arena.setRoom(joined.room);
      const snap = buildPlayerSnapshot(joined.room, joined.assignedRole, playerId);
      broadcastSnapshotsToAll(joined.room);
      return { ok: true, role: joined.assignedRole, snapshot: snap };
    };

    const handleDisconnect = (playerId: string) => {
      const arena = useArenaStore.getState();
      if (!arena.room) return;
      const next = {
        ...arena.room,
        players: arena.room.players.map((p) => (p.id === playerId ? { ...p, connected: false } : p)),
        revision: arena.room.revision + 1,
      };
      arena.setRoom(next);
      broadcastSnapshotsToAll(next);
    };

    if (transport === 'electron-lan' && window.netSketchBridge?.onLanArenaRequest) {
      return window.netSketchBridge.onLanArenaRequest(async (req) => {
        const reply = (body: unknown) => window.netSketchBridge?.replyLanArenaRequest?.(req.reqId, body);
        try {
          const arena = useArenaStore.getState();
          if (req.kind === 'info') {
            reply({ ok: Boolean(arena.room), roomName: arena.room?.roomName ?? '', mode: arena.room?.mode ?? 'team', phase: arena.room?.phase ?? 'idle', locked: arena.room?.locked ?? false, playerCount: arena.room?.players.filter((p) => p.connected).length ?? 0 });
          } else if (req.kind === 'join') {
            const pid = String(req.payload.playerId);
            const pSecret = String(req.payload.playerSecret || '');
            if (pSecret) playerSecretsRef.current.set(pid, pSecret);
            const joinRes = handleIncomingJoin(pid, String(req.payload.name || 'Player'), (req.payload.preferredRole as ArenaRole) || 'red', req.clientIp);
            if (!joinRes.ok) playerSecretsRef.current.delete(pid);
            reply(joinRes);
          } else if (req.kind === 'action') {
            reply(!arena.room || !req.payload?.intent || typeof req.payload.intent !== 'object'
              ? { ok: false, error: 'Room unavailable or malformed intent' }
              : await runHostIntent(String(req.payload.playerId), req.payload.intent as ArenaClientIntent));
          } else if (req.kind === 'sync_request') {
            const pid = String(req.payload?.playerId || '');
            let activeRoom = arena.room;
            if (activeRoom && pid && activeRoom.players.some((p) => p.id === pid && !p.connected)) {
              activeRoom = { ...activeRoom, players: activeRoom.players.map((p) => (p.id === pid ? { ...p, connected: true, lastSeenAt: Date.now() } : p)), revision: activeRoom.revision + 1 };
              arena.setRoom(activeRoom);
            }
            broadcastSnapshotsToAll(activeRoom ?? undefined);
            reply({ ok: true });
          } else if (req.kind === 'disconnect') {
            handleDisconnect(String(req.payload.playerId));
            reply({ ok: true });
          } else {
            reply({ ok: false, error: 'Unknown LAN arena IPC request kind' });
          }
        } catch (err) {
          reply({ ok: false, error: err instanceof Error ? err.message : 'Host arena request failed' });
        }
      });
    }

    if (transport === 'broadcast-tab' && bcRef.current) {
      const ch = bcRef.current;
      ch.onmessage = async (e: MessageEvent<BcMessage>) => {
        const m = e.data;
        const arena = useArenaStore.getState();
        if (!m || !arena.room) return;
        if (m.type === 'bc_join') {
          if (m.token !== arena.serverStatus.token) {
            ch.postMessage({ type: 'bc_join_reply', reqId: m.reqId, ok: false, error: 'Invalid token' } satisfies BcMessage);
            return;
          }
          ch.postMessage({ type: 'bc_join_reply', reqId: m.reqId, ...handleIncomingJoin(m.playerId, m.name, m.preferredRole, '127.0.0.1') } satisfies BcMessage);
        } else if (m.type === 'bc_action') {
          if (m.token !== arena.serverStatus.token) {
            ch.postMessage({ type: 'bc_action_reply', reqId: m.reqId, ok: false, error: 'Invalid token' } satisfies BcMessage);
            return;
          }
          const res = await runHostIntent(m.playerId, m.intent);
          ch.postMessage({
            type: 'bc_action_reply',
            reqId: m.reqId,
            ok: res.ok,
            error: res.error,
            outputLines: res.outputLines,
          } satisfies BcMessage);
        } else if (m.type === 'bc_disconnect') {
          handleDisconnect(m.playerId);
        }
      };
      return () => {
        ch.onmessage = null;
      };
    }
    return undefined;
  }, [sessionMode, transport, broadcastSnapshotsToAll, runHostIntent]);

  return useMemo(
    () => ({ createRoom, joinRemoteRoom, sendIntent, stopOrLeaveArena }),
    [createRoom, joinRemoteRoom, sendIntent, stopOrLeaveArena]
  );
}
