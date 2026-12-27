import {
  ArenaClientIntent,
  ArenaRole,
  ArenaRoomState,
  ArenaWireEnvelope,
  ArenaWorldSnapshot,
  openArenaWirePayload,
  sanitizeWorldForRole,
} from '../engine/arena';
import { useArenaStore } from '../store/arenaStore';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useSimRuntimeStore } from '../store/simRuntimeStore';

export function applyClientSnapshot(snap: ArenaWorldSnapshot): void {
  const arena = useArenaStore.getState();
  arena.setRoom(snap.room);
  arena.setFogActive(snap.fogActive);
  const me = snap.room.players.find((p) => p.id === snap.viewerPlayerId);
  if (me) arena.setLocalRole(me.role);

  useTopologyStore.setState({
    activePresetId: snap.activePresetId,
    subnets: snap.subnets,
    nodes: snap.nodes,
    manualLinks: snap.links,
    walls: snap.walls,
  });
  useSessionStore.setState({
    packets: snap.packets,
    mitmSessions: snap.mitmSessions,
    scores: snap.scores,
  });
  useSimRuntimeStore.setState({ slaDeliveryRate: snap.slaDeliveryRate });
}

export function buildPlayerSnapshot(
  room: ArenaRoomState,
  viewerRole: ArenaRole,
  viewerPlayerId: string
): ArenaWorldSnapshot {
  const topo = useTopologyStore.getState();
  const session = useSessionStore.getState();
  return sanitizeWorldForRole({
    room,
    viewerRole,
    viewerPlayerId,
    activePresetId: topo.activePresetId,
    subnets: topo.subnets,
    nodes: topo.nodes,
    links: topo.manualLinks,
    walls: topo.walls,
    packets: session.packets,
    mitmSessions: session.mitmSessions,
    scores: session.scores,
    slaDeliveryRate: useSimRuntimeStore.getState().slaDeliveryRate,
  });
}

export type BcMessage =
  | { type: 'bc_join'; reqId: string; token: string; playerId: string; name: string; preferredRole: ArenaRole }
  | { type: 'bc_join_reply'; reqId: string; ok: boolean; error?: string; role?: ArenaRole; snapshot?: ArenaWorldSnapshot }
  | { type: 'bc_action'; reqId: string; token: string; playerId: string; intent: ArenaClientIntent }
  | { type: 'bc_action_reply'; reqId: string; ok: boolean; error?: string; outputLines?: string[] }
  | { type: 'bc_snapshot'; targetPlayerId: string; snapshot: ArenaWorldSnapshot }
  | { type: 'bc_kicked'; targetPlayerId: string; reason: string }
  | { type: 'bc_disconnect'; playerId: string };

export interface ArenaActionResult {
  ok: boolean;
  error?: string;
  outputLines?: string[];
}

export async function sendElectronLanAction(params: {
  token: string;
  playerId: string;
  playerSecret: string;
  intent: ArenaClientIntent;
  onErrorToast: (msg: string) => void;
}): Promise<ArenaActionResult> {
  try {
    const resp = await fetch('/api/arena/action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Arena-Token': params.token,
        'X-Player-Secret': params.playerSecret,
      },
      body: JSON.stringify({ playerId: params.playerId, intent: params.intent }),
    });
    const data = (await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }))) as ArenaActionResult;
    if (!resp.ok || !data.ok) {
      const err = data.error || `HTTP ${resp.status}: Action denied`;
      params.onErrorToast(err);
      return { ok: false, error: err };
    }
    return data;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'LAN Arena network error';
    params.onErrorToast(msg);
    return { ok: false, error: msg };
  }
}

export async function joinElectronLanRoom(params: {
  token: string;
  name: string;
  preferredRole: ArenaRole;
  onSnapshot: (snap: ArenaWorldSnapshot) => void;
  onKicked: (reason: string) => void;
  onJoined: (data: { playerId: string; playerSecret: string; role: ArenaRole; snapshot: ArenaWorldSnapshot }) => void;
  onError: (err: string) => void;
  defaultKickMsg: string;
}): Promise<EventSource | null> {
  try {
    const res = await fetch('/api/arena/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Arena-Token': params.token },
      body: JSON.stringify({ name: params.name, preferredRole: params.preferredRole }),
    });
    const data = (await res.json()) as {
      ok: boolean;
      error?: string;
      playerId?: string;
      playerSecret?: string;
      role?: ArenaRole;
      snapshot?: ArenaWorldSnapshot;
    };
    if (!data.ok || !data.playerId || !data.playerSecret || !data.snapshot) {
      params.onError(data.error || 'Failed to join LAN room');
      return null;
    }
    params.onJoined({
      playerId: data.playerId,
      playerSecret: data.playerSecret,
      role: data.role ?? data.snapshot.viewerRole,
      snapshot: data.snapshot,
    });
    // Player secret is carried via the HttpOnly ns_arena_ps cookie set by /api/arena/join (avoids URL leakage)
    const url = `/api/arena/events?t=${encodeURIComponent(params.token)}&pid=${encodeURIComponent(data.playerId)}`;
    const es = new EventSource(url);
    const seenNonces = new Set<string>();
    const MAX_SEEN_NONCES = 2048;
    const secret = data.playerSecret;
    es.addEventListener('snapshot', (ev) => {
      try {
        const raw = JSON.parse((ev as MessageEvent<string>).data) as
          | { e2ee?: ArenaWireEnvelope; roomId?: string };
        // Refuse plaintext downgrade: LAN SSE snapshots MUST carry an authenticated XChaCha20-Poly1305 e2ee envelope
        if (!raw || !raw.e2ee || typeof raw.roomId !== 'string') return;
        const snap = openArenaWirePayload<ArenaWorldSnapshot>(params.token, secret, raw.roomId, raw.e2ee, seenNonces);
        while (seenNonces.size > MAX_SEEN_NONCES) {
          const oldest = seenNonces.values().next().value;
          if (oldest === undefined) break;
          seenNonces.delete(oldest);
        }
        params.onSnapshot(snap);
      } catch {
        /* ignore malformed, replayed, or unauthenticated frame */
      }
    });
    es.addEventListener('kicked', (ev) => {
      es.close();
      let reason = params.defaultKickMsg;
      try {
        const info = JSON.parse((ev as MessageEvent<string>).data || '{}') as { reason?: string };
        if (info.reason) reason = info.reason;
      } catch {
        /* fallback to defaultKickMsg */
      }
      params.onKicked(reason);
    });
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) {
        params.onError('LAN Arena connection closed by host');
      }
    };
    return es;
  } catch (err) {
    params.onError(err instanceof Error ? err.message : 'Network error');
    return null;
  }
}

export function sendBroadcastAction(params: {
  channel: BroadcastChannel;
  pending: Map<string, (msg: BcMessage) => void>;
  token: string;
  playerId: string;
  intent: ArenaClientIntent;
  onErrorToast: (msg: string) => void;
}): Promise<ArenaActionResult> {
  const { channel, pending, token, playerId, intent, onErrorToast } = params;
  const reqId = `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(reqId);
      resolve({ ok: false, error: 'Host tab timed out' });
    }, 4000);
    pending.set(reqId, (msg) => {
      clearTimeout(timer);
      if (msg.type === 'bc_action_reply') {
        if (!msg.ok) onErrorToast(msg.error || 'Action denied');
        resolve({ ok: msg.ok, error: msg.error, outputLines: msg.outputLines });
      }
    });
    channel.postMessage({
      type: 'bc_action',
      reqId,
      token,
      playerId,
      intent,
    } satisfies BcMessage);
  });
}

export function joinBroadcastRoom(params: {
  channelId: string;
  token: string;
  name: string;
  preferredRole: ArenaRole;
  pending: Map<string, (msg: BcMessage) => void>;
  getLocalPlayerId: () => string;
  onSnapshot: (snap: ArenaWorldSnapshot) => void;
  onKicked: (reason: string) => void;
  onJoined: (data: { playerId: string; role: ArenaRole; snapshot: ArenaWorldSnapshot }) => void;
  onError: (err: string) => void;
  timeoutMsg: string;
}): { channel: BroadcastChannel; promise: Promise<boolean> } {
  const {
    channelId,
    token,
    name,
    preferredRole,
    pending,
    getLocalPlayerId,
    onSnapshot,
    onKicked,
    onJoined,
    onError,
    timeoutMsg,
  } = params;
  const ch = new BroadcastChannel(`netsketch-arena-${channelId}`);
  const playerId = `tab-${Math.random().toString(36).slice(2, 6)}`;
  const reqId = `join-${Date.now()}`;

  ch.onmessage = (e: MessageEvent<BcMessage>) => {
    const m = e.data;
    if (!m) return;
    if ((m.type === 'bc_join_reply' || m.type === 'bc_action_reply') && pending.has(m.reqId)) {
      const fn = pending.get(m.reqId);
      pending.delete(m.reqId);
      fn?.(m);
      return;
    }
    if (m.type === 'bc_snapshot' && m.targetPlayerId === getLocalPlayerId()) {
      onSnapshot(m.snapshot);
    } else if (m.type === 'bc_kicked' && m.targetPlayerId === getLocalPlayerId()) {
      ch.close();
      onKicked(m.reason);
    }
  };

  const promise = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(reqId);
      onError(timeoutMsg);
      resolve(false);
    }, 3000);
    pending.set(reqId, (msg) => {
      clearTimeout(timer);
      if (msg.type === 'bc_join_reply' && msg.ok && msg.snapshot) {
        onJoined({ playerId, role: msg.role ?? msg.snapshot.viewerRole, snapshot: msg.snapshot });
        resolve(true);
      } else {
        onError(msg.type === 'bc_join_reply' ? msg.error || 'Join rejected' : 'Join failed');
        resolve(false);
      }
    });
    ch.postMessage({
      type: 'bc_join',
      reqId,
      token,
      playerId,
      name,
      preferredRole,
    } satisfies BcMessage);
  });

  return { channel: ch, promise };
}
