import { ScoreState } from '../types';
import {
  ArenaChatMessage,
  ArenaEndReason,
  ArenaMatchMode,
  ArenaPlayer,
  ArenaRole,
  ArenaRoomState,
  ArenaVictoryConfig,
  ArenaVictoryResult,
  DEFAULT_ARENA_CONFIG,
} from './types';

function makeVictory(winner: 'red' | 'blue' | 'draw', reason: ArenaEndReason, detail = ''): ArenaVictoryResult {
  const map: Record<ArenaEndReason, [string, string]> = {
    red_breach_plaintext: [
      `Red Team breached confidentiality (${detail || 'plaintext leak threshold exceeded'}).`,
      `红方击穿机密性防线（${detail || '明文敏感载荷泄露达到上限'}）。`,
    ],
    red_breach_flag: [
      `Red Team exfiltrated the Crown Jewel Flag / privileged vault (${detail || 'flag captured'}).`,
      `红方成功窃取核心靶标 Flag / 攻破高权接口（${detail || '靶标失守'}）。`,
    ],
    red_breach_sla: [
      `Red Team collapsed Blue service SLA continuously (${detail || 'availability breached'}).`,
      `红方持续打穿蓝方可用性 SLA 红线（${detail || '服务不可用'}）。`,
    ],
    blue_timeout_hold: [
      'Match timer expired — Blue Team held the defense and secured the network!',
      '实战倒计时结束 —— 蓝方成功守住核心防线！',
    ],
    red_surrender: [
      'Red Team surrendered — Blue Team wins the match!',
      '红方主动认输 —— 蓝方获胜！',
    ],
    blue_surrender: [
      'Blue Team surrendered — Red Team wins the match!',
      '蓝方主动认输 —— 红方获胜！',
    ],
    host_ended: [
      'Host referee concluded the match.',
      '房主裁判已提前结束本局对抗。',
    ],
  };
  const [summaryEn, summaryZh] = map[reason];
  return { winner, reason, endedAt: Date.now(), summaryEn, summaryZh };
}

export function createArenaRoom(params: {
  roomId?: string;
  roomName: string;
  presetId: string;
  mode: ArenaMatchMode;
  hostPlayerId: string;
  hostName: string;
  hostRole: ArenaRole;
  config?: Partial<ArenaVictoryConfig>;
}): ArenaRoomState {
  const now = Date.now();
  const config: ArenaVictoryConfig = { ...DEFAULT_ARENA_CONFIG, ...(params.config ?? {}) };
  return {
    roomId: params.roomId || `NS-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    roomName: params.roomName.trim().slice(0, 48) || 'NetSketch Red vs Blue Room',
    presetId: params.presetId,
    mode: params.mode,
    phase: 'prep',
    locked: false,
    paused: false,
    countdownSec: 0,
    prepRemainingSec: config.prepDurationSec,
    remainingSec: config.durationSec,
    slaBelowStreakSec: 0,
    flagCaptured: false,
    disclosure: { bluePublic: false, redPublic: false },
    config,
    players: [
      {
        id: params.hostPlayerId,
        name: params.hostName.trim().slice(0, 24) || 'Host',
        role: params.hostRole,
        ready: false,
        isHost: true,
        connected: true,
        joinedAt: now,
        lastSeenAt: now,
        clientIp: '127.0.0.1',
      },
    ],
    chat: [],
    announcement: null,
    victory: null,
    revision: 1,
  };
}

export function canTakeRole(room: ArenaRoomState, role: ArenaRole, excludePlayerId?: string): boolean {
  if (role === 'spectator' || room.mode === 'team') return true;
  const occupied = room.players.some(
    (p) => p.connected && p.id !== excludePlayerId && p.role === role
  );
  return !occupied;
}

export function joinArenaPlayer(
  room: ArenaRoomState,
  player: { id: string; name: string; preferredRole: ArenaRole; clientIp: string }
): { ok: true; room: ArenaRoomState; assignedRole: ArenaRole } | { ok: false; error: string } {
  const existing = room.players.find((p) => p.id === player.id);
  const now = Date.now();
  if (existing) {
    const nextPlayers = room.players.map((p) =>
      p.id === player.id ? { ...p, connected: true, lastSeenAt: now, name: player.name.slice(0, 24) || p.name } : p
    );
    return {
      ok: true,
      room: { ...room, players: nextPlayers, revision: room.revision + 1 },
      assignedRole: existing.role,
    };
  }
  if (room.locked) {
    return { ok: false, error: 'Room is locked by the host' };
  }
  // Prune stale disconnected non-host players (>2 min) before enforcing 24-player cap.
  const activePlayers = room.players.filter(
    (p) => p.isHost || p.connected || now - p.lastSeenAt < 120_000
  );
  if (activePlayers.length >= 24) {
    return { ok: false, error: 'Room player capacity reached (max 24)' };
  }
  const roomPruned = activePlayers.length === room.players.length ? room : { ...room, players: activePlayers };
  let assignedRole: ArenaRole = player.preferredRole;
  if (!canTakeRole(roomPruned, assignedRole)) {
    if (assignedRole === 'red' && canTakeRole(roomPruned, 'blue')) assignedRole = 'blue';
    else if (assignedRole === 'blue' && canTakeRole(roomPruned, 'red')) assignedRole = 'red';
    else assignedRole = 'spectator';
  }
  const next: ArenaPlayer = {
    id: player.id,
    name: player.name.trim().slice(0, 24) || `Player-${player.id.slice(-4)}`,
    role: assignedRole,
    ready: false,
    isHost: false,
    connected: true,
    joinedAt: now,
    lastSeenAt: now,
    clientIp: player.clientIp,
  };
  return {
    ok: true,
    room: { ...roomPruned, players: [...activePlayers, next], revision: room.revision + 1 },
    assignedRole,
  };
}

export function updatePlayerRole(
  room: ArenaRoomState,
  playerId: string,
  role: ArenaRole,
  byHostOverride = false
): { ok: true; room: ArenaRoomState } | { ok: false; error: string } {
  if (!byHostOverride && room.phase === 'live') {
    return { ok: false, error: 'Cannot switch teams during live combat' };
  }
  if (!canTakeRole(room, role, playerId)) {
    return { ok: false, error: `Role "${role}" is already taken in 1v1 mode` };
  }
  const found = room.players.some((p) => p.id === playerId);
  if (!found) return { ok: false, error: 'Player not found' };
  const players = room.players.map((p) =>
    p.id === playerId ? { ...p, role, ready: false } : p
  );
  return { ok: true, room: { ...room, players, revision: room.revision + 1 } };
}

export function areTeamsReadyToStart(room: ArenaRoomState): boolean {
  const activeCombatants = room.players.filter((p) => p.connected && p.role !== 'spectator');
  const hasRed = activeCombatants.some((p) => p.role === 'red');
  const hasBlue = activeCombatants.some((p) => p.role === 'blue');
  if (!hasRed || !hasBlue) return false;
  return activeCombatants.every((p) => p.ready);
}

export function setPlayerReadyState(room: ArenaRoomState, playerId: string, ready: boolean): ArenaRoomState {
  if (room.phase !== 'prep' && room.phase !== 'lobby') return room;
  const players = room.players.map((p) =>
    p.id === playerId && p.role !== 'spectator' ? { ...p, ready } : p
  );
  const next: ArenaRoomState = { ...room, players, revision: room.revision + 1 };
  if (areTeamsReadyToStart(next)) {
    return { ...next, phase: 'countdown', countdownSec: 3, paused: false };
  }
  return next;
}

export function forceStartMatch(room: ArenaRoomState): ArenaRoomState {
  if (room.phase === 'live' || room.phase === 'ended') return room;
  return {
    ...room,
    phase: 'countdown',
    countdownSec: 3,
    paused: false,
    revision: room.revision + 1,
  };
}

export function surrenderMatch(room: ArenaRoomState, team: 'red' | 'blue'): ArenaRoomState {
  if (room.phase !== 'live' && room.phase !== 'countdown' && room.phase !== 'prep') return room;
  const winner = team === 'red' ? 'blue' : 'red';
  const reason: ArenaEndReason = team === 'red' ? 'red_surrender' : 'blue_surrender';
  return {
    ...room,
    phase: 'ended',
    paused: true,
    victory: makeVictory(winner, reason),
    revision: room.revision + 1,
  };
}

export function forceEndMatch(room: ArenaRoomState, scores: ScoreState): ArenaRoomState {
  const winner: 'red' | 'blue' | 'draw' =
    scores.redScore > scores.blueScore ? 'red' : scores.blueScore > scores.redScore ? 'blue' : 'draw';
  return {
    ...room,
    phase: 'ended',
    paused: true,
    victory: makeVictory(winner, 'host_ended'),
    revision: room.revision + 1,
  };
}

export function resetForRematch(room: ArenaRoomState): ArenaRoomState {
  return {
    ...room,
    phase: 'prep',
    paused: false,
    countdownSec: 0,
    prepRemainingSec: room.config.prepDurationSec,
    remainingSec: room.config.durationSec,
    slaBelowStreakSec: 0,
    flagCaptured: false,
    flagCapturedBy: undefined,
    disclosure: { bluePublic: false, redPublic: false },
    victory: null,
    players: room.players.map((p) => ({ ...p, ready: false })),
    revision: room.revision + 1,
  };
}

export function setTeamConfigDisclosure(
  room: ArenaRoomState,
  team: 'red' | 'blue',
  disclose: boolean
): ArenaRoomState {
  const disclosure =
    team === 'blue'
      ? { ...room.disclosure, bluePublic: disclose }
      : { ...room.disclosure, redPublic: disclose };
  return { ...room, disclosure, revision: room.revision + 1 };
}

export function appendChatMessage(
  room: ArenaRoomState,
  msg: Omit<ArenaChatMessage, 'id' | 'ts'>
): ArenaRoomState {
  const text = msg.text.trim().slice(0, 240);
  if (!text) return room;
  const entry: ArenaChatMessage = {
    ...msg,
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    ts: Date.now(),
    text,
  };
  return {
    ...room,
    chat: [...room.chat.slice(-59), entry],
    revision: room.revision + 1,
  };
}

/**
 * Advances the authoritative 1-second arena clock and evaluates live breach/SLA/timeout victory rules.
 */
export function tickArenaOneSecond(
  room: ArenaRoomState,
  telemetry: { scores: ScoreState; slaDeliveryRate: number; flagCaptured?: boolean; flagCapturedBy?: string }
): ArenaRoomState {
  if (room.paused || room.phase === 'ended' || room.phase === 'idle' || room.phase === 'lobby') {
    return room;
  }

  if (room.phase === 'prep') {
    if (room.config.prepDurationSec <= 0) return room;
    const nextPrep = Math.max(0, room.prepRemainingSec - 1);
    if (nextPrep === 0) {
      return { ...room, prepRemainingSec: 0, phase: 'countdown', countdownSec: 3, revision: room.revision + 1 };
    }
    return { ...room, prepRemainingSec: nextPrep, revision: room.revision + 1 };
  }

  if (room.phase === 'countdown') {
    const nextCd = Math.max(0, room.countdownSec - 1);
    if (nextCd === 0) {
      return { ...room, countdownSec: 0, phase: 'live', revision: room.revision + 1 };
    }
    return { ...room, countdownSec: nextCd, revision: room.revision + 1 };
  }

  // LIVE phase: check breach conditions first, then countdown timer.
  const cfg = room.config;
  const captured = Boolean(room.flagCaptured || telemetry.flagCaptured);
  if (cfg.breachOnFlagCapture && captured) {
    return {
      ...room,
      flagCaptured: true,
      flagCapturedBy: telemetry.flagCapturedBy ?? room.flagCapturedBy,
      phase: 'ended',
      paused: true,
      victory: makeVictory('red', 'red_breach_flag', telemetry.flagCapturedBy || 'Crown Jewel'),
      revision: room.revision + 1,
    };
  }

  if (cfg.breachOnPlaintextLeak && telemetry.scores.plaintextLeaked >= cfg.plaintextLeakLimit) {
    return {
      ...room,
      phase: 'ended',
      paused: true,
      victory: makeVictory(
        'red',
        'red_breach_plaintext',
        `${telemetry.scores.plaintextLeaked}/${cfg.plaintextLeakLimit} leaks`
      ),
      revision: room.revision + 1,
    };
  }

  const slaPct = Math.round(telemetry.slaDeliveryRate * 100);
  const nextStreak =
    cfg.breachOnSlaCollapse && telemetry.scores.packetsSent > 0 && slaPct < cfg.slaMinPercent
      ? room.slaBelowStreakSec + 1
      : 0;

  if (cfg.breachOnSlaCollapse && nextStreak >= cfg.slaCollapseSec) {
    return {
      ...room,
      slaBelowStreakSec: nextStreak,
      phase: 'ended',
      paused: true,
      victory: makeVictory('red', 'red_breach_sla', `SLA ${slaPct}% < ${cfg.slaMinPercent}% for ${nextStreak}s`),
      revision: room.revision + 1,
    };
  }

  const nextRemaining = Math.max(0, room.remainingSec - 1);
  if (nextRemaining === 0) {
    return {
      ...room,
      remainingSec: 0,
      slaBelowStreakSec: nextStreak,
      phase: 'ended',
      paused: true,
      victory: makeVictory('blue', 'blue_timeout_hold'),
      revision: room.revision + 1,
    };
  }

  return {
    ...room,
    remainingSec: nextRemaining,
    slaBelowStreakSec: nextStreak,
    revision: room.revision + 1,
  };
}
