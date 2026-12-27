import {
  AppProtocol,
  AttackKind,
  CryptoAlgorithm,
  CustomProtocolSpec,
  CustomWirePacket,
  HashAlgo,
  HostNode,
  MediumType,
  MitmRule,
  MitmSession,
  NetworkLink,
  RfWall,
  ScoreState,
  SignatureMode,
  SimPacket,
  SubnetZone,
  WallMaterial,
} from '../types';

export type ArenaRole = 'red' | 'blue' | 'spectator';
export type ArenaPhase = 'idle' | 'lobby' | 'prep' | 'countdown' | 'live' | 'ended';
export type ArenaMatchMode = '1v1' | 'team';

export type ArenaEndReason =
  | 'red_breach_plaintext'
  | 'red_breach_flag'
  | 'red_breach_sla'
  | 'blue_timeout_hold'
  | 'red_surrender'
  | 'blue_surrender'
  | 'host_ended';

export interface ArenaVictoryConfig {
  durationSec: number;
  prepDurationSec: number; // 0 = unlimited until all ready
  fogOfWar: boolean;
  breachOnPlaintextLeak: boolean;
  plaintextLeakLimit: number;
  breachOnFlagCapture: boolean;
  breachOnSlaCollapse: boolean;
  slaMinPercent: number;
  slaCollapseSec: number;
}

export interface ArenaPlayer {
  id: string;
  name: string;
  role: ArenaRole;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  joinedAt: number;
  lastSeenAt: number;
  clientIp: string;
}

export interface ArenaChatMessage {
  id: string;
  ts: number;
  senderId: string;
  senderName: string;
  role: ArenaRole | 'system';
  text: string;
  scope: 'all' | 'team';
}

export interface ArenaVictoryResult {
  winner: 'red' | 'blue' | 'draw';
  reason: ArenaEndReason;
  endedAt: number;
  summaryEn: string;
  summaryZh: string;
}

export interface ArenaAnnouncement {
  id: string;
  ts: number;
  text: string;
}

export interface ArenaRoomState {
  roomId: string;
  roomName: string;
  presetId: string;
  mode: ArenaMatchMode;
  phase: ArenaPhase;
  locked: boolean;
  paused: boolean;
  countdownSec: number;
  prepRemainingSec: number;
  remainingSec: number;
  slaBelowStreakSec: number;
  flagCaptured: boolean;
  flagCapturedBy?: string;
  /** Post-match explicit config disclosure flags (both false by default to protect proprietary configs) */
  disclosure: {
    bluePublic: boolean;
    redPublic: boolean;
  };
  config: ArenaVictoryConfig;
  players: ArenaPlayer[];
  chat: ArenaChatMessage[];
  announcement: ArenaAnnouncement | null;
  victory: ArenaVictoryResult | null;
  revision: number;
}

export type ArenaClientIntent =
  | { type: 'set_role'; role: ArenaRole }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'chat'; text: string; scope?: 'all' | 'team' }
  | { type: 'surrender' }
  | { type: 'set_config_disclosure'; disclose: boolean }
  | {
      type: 'send_packet';
      sourceId: string;
      targetId: string;
      protocol: AppProtocol;
      dstPort?: number;
      payload: string;
      crypto: CryptoAlgorithm;
      signatureMode?: SignatureMode;
      hashAlgo?: HashAlgo;
      preferredMedium?: MediumType;
      attackKind?: AttackKind;
      phaseLabel?: string;
      replayedFromId?: string;
      customProtocol?: CustomProtocolSpec;
      wirePacket?: CustomWirePacket;
      sniHost?: string;
    }
  | { type: 'port_scan'; attackerId: string; targetId: string }
  | {
      type: 'start_mitm';
      attackerId: string;
      victimId: string;
      targetId: string;
      tamperEnabled: boolean;
      tamperText: string;
      rule?: MitmRule;
    }
  | { type: 'stop_all_mitm' }
  | { type: 'syn_flood'; attackerId: string; targetId: string }
  | { type: 'rf_jam'; attackerId: string }
  | { type: 'bgp_hijack' }
  | { type: 'blue_harden_all' }
  | { type: 'blue_enable_dai' }
  | { type: 'blue_toggle_ips'; enabled: boolean }
  | { type: 'blue_add_acl'; hostId: string; sourceIp: string }
  | { type: 'blue_enable_rpki' }
  | { type: 'trigger_ospf' }
  | { type: 'trigger_bgp' }
  | { type: 'add_wall'; wall: RfWall }
  | { type: 'delete_wall'; wallId: string }
  | { type: 'update_node'; nodeId: string; patch: Partial<HostNode> }
  | { type: 'add_node'; node: HostNode }
  | { type: 'delete_node'; nodeId: string }
  | { type: 'connect_nodes'; sourceId: string; targetId: string; medium: MediumType }
  | { type: 'terminal_cmd'; nodeId: string; command: string }
  | { type: 'host_start_prep' }
  | { type: 'host_force_start' }
  | { type: 'host_toggle_pause' }
  | { type: 'host_extend_time'; addSec: number }
  | { type: 'host_toggle_fog'; fogOfWar: boolean }
  | { type: 'host_lock_room'; locked: boolean }
  | { type: 'host_kick'; targetPlayerId: string }
  | { type: 'host_move_role'; targetPlayerId: string; role: ArenaRole }
  | { type: 'host_announce'; text: string }
  | { type: 'host_force_end' }
  | { type: 'host_reset_rematch' };

export interface ArenaWorldSnapshot {
  room: ArenaRoomState;
  viewerRole: ArenaRole;
  viewerPlayerId: string;
  fogActive: boolean;
  activePresetId: string;
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  packets: SimPacket[];
  mitmSessions: MitmSession[];
  scores: ScoreState;
  slaDeliveryRate: number;
  wallMaterialDefault?: WallMaterial;
}

export const DEFAULT_ARENA_CONFIG: ArenaVictoryConfig = {
  durationSec: 600,
  prepDurationSec: 300,
  fogOfWar: true,
  breachOnPlaintextLeak: true,
  plaintextLeakLimit: 2,
  breachOnFlagCapture: true,
  breachOnSlaCollapse: true,
  slaMinPercent: 60,
  slaCollapseSec: 20,
};
