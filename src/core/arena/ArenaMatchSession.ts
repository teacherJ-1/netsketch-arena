import { IDisposableRuntime } from '../lifecycle';
import { NetworkWorld } from '../network/NetworkWorld';
import {
  createArenaRoom,
  joinArenaPlayer,
  tickArenaOneSecond,
} from '../../engine/arena/matchEngine';

export type CreateArenaRoomParams = Parameters<typeof createArenaRoom>[0];
import { sanitizeWorldForRole } from '../../engine/arena/fogOfWar';
import { validateArenaIntent, type PermissionCheckResult } from '../../engine/arena/permissions';
import type {
  ArenaClientIntent,
  ArenaRole,
  ArenaRoomState,
  ArenaWorldSnapshot,
} from '../../engine/arena/types';
import type { HostNode, MitmSession, NetworkLink, RfWall, ScoreState, SimPacket, SubnetZone } from '../../engine/types';

const EMPTY_SCORES: ScoreState = {
  redScore: 0,
  blueScore: 0,
  packetsSent: 0,
  packetsEncrypted: 0,
  packetsIntercepted: 0,
  plaintextLeaked: 0,
  attacksBlocked: 0,
  tamperCaught: 0,
  tcpRetransmits: 0,
  ospfConvergences: 0,
  bgpUpdates: 0,
  cdnHits: 0,
  wallBlocks: 0,
  rpkiBlocks: 0,
};

/**
 * Encapsulated Dual-World LAN Arena Match Session.
 * Strictly separates `authoritativeWorld` from `getProjectedSnapshot(playerId)` so EVEN THE HOST
 * playing as Red or Blue only sees Fog-of-War redacted data — eliminating host wallhack asymmetry.
 */
export class ArenaMatchSession implements IDisposableRuntime {
  public readonly runtimeId: string;
  private readonly authoritativeWorld: NetworkWorld;
  private room: ArenaRoomState;
  private packets: SimPacket[] = [];
  private mitmSessions: MitmSession[] = [];
  private scores: ScoreState = { ...EMPTY_SCORES };
  private slaDeliveryRate = 1;
  private disposed = false;

  constructor(params: CreateArenaRoomParams, initialWorld?: {
    subnets: SubnetZone[];
    nodes: HostNode[];
    links: NetworkLink[];
    walls?: RfWall[];
  }) {
    this.runtimeId = `arena-${params.roomId}`;
    this.authoritativeWorld = new NetworkWorld(`${this.runtimeId}:auth`);
    this.room = createArenaRoom(params);
    if (initialWorld) {
      this.authoritativeWorld.loadTopology(initialWorld);
    }
  }

  private ensureActive(): void {
    if (this.disposed) throw new Error(`ArenaMatchSession(${this.runtimeId}) has been disposed`);
  }

  getRoom(): ArenaRoomState {
    this.ensureActive();
    return this.room;
  }

  joinPlayer(params: { id: string; name: string; preferredRole: ArenaRole; clientIp: string }) {
    this.ensureActive();
    const res = joinArenaPlayer(this.room, params);
    if (res.ok) this.room = res.room;
    return res;
  }

  setPlayerConnected(playerId: string, connected: boolean): void {
    this.ensureActive();
    this.room = {
      ...this.room,
      players: this.room.players.map((p) =>
        p.id === playerId ? { ...p, connected, lastSeenAt: Date.now() } : p
      ),
      revision: this.room.revision + 1,
    };
  }

  recordPacket(pkt: SimPacket): void {
    this.ensureActive();
    this.packets = [pkt, ...this.packets].slice(0, 400);
    // Async-safe flag capture check on delivered reply packets
    if (
      this.room.phase === 'live' &&
      this.room.config.breachOnFlagCapture &&
      pkt.status === 'delivered' &&
      pkt.isReply &&
      /FLAG\{[A-Za-z0-9_-]+\}/.test(pkt.deliveredText)
    ) {
      this.room = { ...this.room, flagCaptured: true, revision: this.room.revision + 1 };
    }
  }

  updateScores(scores: ScoreState, slaDeliveryRate = this.slaDeliveryRate): void {
    this.ensureActive();
    this.scores = { ...scores };
    this.slaDeliveryRate = slaDeliveryRate;
  }

  validateIntent(playerId: string, intent: ArenaClientIntent): PermissionCheckResult {
    this.ensureActive();
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return { allowed: false, reason: 'Player not found in match room' };
    return validateArenaIntent(intent, player, this.room, this.authoritativeWorld.getSnapshot().nodes);
  }

  /**
   * Projects the authoritative world strictly through Fog-of-War for the requested player.
   * Crucially, this applies identically to remote clients AND to the Host when playing Red or Blue.
   */
  getProjectedSnapshot(playerId: string): ArenaWorldSnapshot {
    this.ensureActive();
    const player = this.room.players.find((p) => p.id === playerId);
    const role: ArenaRole = player?.role ?? 'spectator';
    const snap = this.authoritativeWorld.getSnapshot();
    return sanitizeWorldForRole({
      room: this.room,
      viewerRole: role,
      viewerPlayerId: playerId,
      activePresetId: this.room.presetId,
      subnets: snap.subnets,
      nodes: snap.nodes,
      links: snap.effectiveLinks,
      walls: snap.walls,
      packets: this.packets,
      mitmSessions: this.mitmSessions,
      scores: this.scores,
      slaDeliveryRate: this.slaDeliveryRate,
    });
  }

  tickOneSecond(): ArenaRoomState {
    this.ensureActive();
    this.room = tickArenaOneSecond(this.room, {
      scores: this.scores,
      slaDeliveryRate: this.slaDeliveryRate,
    });
    return this.room;
  }

  reset(): void {
    this.packets = [];
    this.mitmSessions = [];
    this.scores = { ...EMPTY_SCORES };
    this.slaDeliveryRate = 1;
    this.authoritativeWorld.reset();
  }

  dispose(): void {
    this.reset();
    this.authoritativeWorld.dispose();
    this.disposed = true;
  }
}
