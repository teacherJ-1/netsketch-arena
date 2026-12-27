import {
  appendChatMessage,
  ArenaClientIntent,
  ArenaRoomState,
  forceEndMatch,
  forceStartMatch,
  resetForRematch,
  setPlayerReadyState,
  setTeamConfigDisclosure,
  surrenderMatch,
  updatePlayerRole,
  validateArenaIntent,
} from '../engine/arena';
import { executeHostCommand } from '../engine/terminalEngine';
import { MEDIUM_CATALOG } from '../engine/catalog';
import { SCENARIO_PRESETS } from '../engine/presets';
import { PacketDispatchOutcome, SendPacketRequest } from '../engine/dispatch/packetDispatchCore';
import { ScenarioPreset } from '../engine/types';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useArenaStore } from '../store/arenaStore';
import { deleteNodes } from './deleteNodes';
import { bi } from '../i18n';

export interface ArenaHostOps {
  sendPacketCore: (req: SendPacketRequest) => Promise<PacketDispatchOutcome>;
  loadPreset: (preset: ScenarioPreset) => void;
  onStartMitm: (
    attackerId: string,
    victimId: string,
    targetId: string,
    tamperEnabled: boolean,
    tamperText: string,
    rule?: import('../engine/types').MitmRule
  ) => string;
  onPortScan: (attackerId: string, targetId: string) => Promise<string>;
  onSynFlood: (attackerId: string, targetId: string) => Promise<void>;
  onRfJam: (attackerId: string) => void;
  onBlueHardenAll: () => void;
  onBlueEnableDaiAll: () => void;
  onBlueToggleIpsAll: (enabled: boolean) => void;
  onAddAclDeny: (hostId: string, ip: string) => void;
  onTriggerOspfConverge: () => Promise<void>;
  onTriggerBgpConverge: () => void;
  onToggleBgpHijack: () => void;
  onEnableRpkiAll: () => void;
  onRunDnsQuery: (clientId: string, domain: string) => Promise<string>;
  onKickClient: (playerId: string, reason: string) => void;
}

function collectBlueFlags(nodes: import('../engine/types').HostNode[]): string[] {
  const flags = new Set<string>();
  for (const n of nodes) {
    if (n.team === 'red') continue;
    for (const rt of n.serviceConfig?.httpRoutes ?? []) {
      const matches = rt.responseBody.match(/FLAG\{[A-Za-z0-9_-]+\}/g);
      if (matches) matches.forEach((f) => flags.add(f));
      if (rt.responseBody.includes('TOP_SECRET_GLOBAL_KEYS')) flags.add('TOP_SECRET_GLOBAL_KEYS');
    }
  }
  return Array.from(flags);
}

function containsVerifiedBlueFlag(text: string, blueFlags: string[]): boolean {
  if (!text || blueFlags.length === 0) return false;
  return blueFlags.some((f) => text.includes(f));
}

/**
 * Authoritative Host intent executor.
 * Validates team/phase/anti-cheat permissions before mutating room state or topology/simulation state.
 */
export async function executeAuthoritativeArenaIntent(params: {
  room: ArenaRoomState;
  playerId: string;
  intent: ArenaClientIntent;
  ops: ArenaHostOps;
}): Promise<{ ok: boolean; error?: string; nextRoom: ArenaRoomState; outputLines?: string[] }> {
  const { room, playerId, intent, ops } = params;
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Player not in room', nextRoom: room };

  const topo = useTopologyStore.getState();
  const session = useSessionStore.getState();
  const perm = validateArenaIntent(intent, player, room, topo.nodes);
  if (!perm.allowed) {
    return { ok: false, error: perm.reason || 'Action not permitted', nextRoom: room };
  }

  // 1. Room lifecycle, chat & host referee actions
  switch (intent.type) {
    case 'set_role': {
      const res = updatePlayerRole(room, playerId, intent.role, player.isHost);
      if (!res.ok) return { ok: false, error: res.error, nextRoom: room };
      if (playerId === useArenaStore.getState().localPlayerId) {
        useArenaStore.getState().setLocalRole(intent.role);
      }
      return { ok: true, nextRoom: res.room };
    }
    case 'set_ready': {
      return { ok: true, nextRoom: setPlayerReadyState(room, playerId, intent.ready) };
    }
    case 'chat': {
      const next = appendChatMessage(room, {
        senderId: player.id,
        senderName: player.name,
        role: player.role,
        text: intent.text,
        scope: intent.scope === 'team' && player.role !== 'spectator' ? 'team' : 'all',
      });
      return { ok: true, nextRoom: next };
    }
    case 'surrender': {
      if (player.role !== 'red' && player.role !== 'blue') {
        return { ok: false, error: 'Spectators cannot surrender', nextRoom: room };
      }
      return { ok: true, nextRoom: surrenderMatch(room, player.role) };
    }
    case 'set_config_disclosure': {
      if (player.role !== 'red' && player.role !== 'blue') {
        return { ok: false, error: 'Only Red or Blue teams can toggle disclosure', nextRoom: room };
      }
      return { ok: true, nextRoom: setTeamConfigDisclosure(room, player.role, intent.disclose) };
    }
    case 'host_start_prep':
      return { ok: true, nextRoom: { ...room, phase: 'prep', paused: false, revision: room.revision + 1 } };
    case 'host_force_start':
      return { ok: true, nextRoom: forceStartMatch(room) };
    case 'host_toggle_pause':
      return { ok: true, nextRoom: { ...room, paused: !room.paused, revision: room.revision + 1 } };
    case 'host_extend_time': {
      const add = Math.max(30, Math.min(1800, Number(intent.addSec) || 120));
      return {
        ok: true,
        nextRoom: {
          ...room,
          remainingSec: room.phase === 'live' ? room.remainingSec + add : room.remainingSec,
          prepRemainingSec: room.phase === 'prep' ? room.prepRemainingSec + add : room.prepRemainingSec,
          revision: room.revision + 1,
        },
      };
    }
    case 'host_toggle_fog':
      return {
        ok: true,
        nextRoom: { ...room, config: { ...room.config, fogOfWar: intent.fogOfWar }, revision: room.revision + 1 },
      };
    case 'host_lock_room':
      return { ok: true, nextRoom: { ...room, locked: intent.locked, revision: room.revision + 1 } };
    case 'host_kick': {
      const tgt = room.players.find((p) => p.id === intent.targetPlayerId);
      if (!tgt || tgt.isHost) return { ok: false, error: 'Cannot kick host', nextRoom: room };
      ops.onKickClient(tgt.id, 'Kicked by host referee');
      return {
        ok: true,
        nextRoom: {
          ...room,
          players: room.players.filter((p) => p.id !== tgt.id),
          revision: room.revision + 1,
        },
      };
    }
    case 'host_move_role': {
      const res = updatePlayerRole(room, intent.targetPlayerId, intent.role, true);
      if (!res.ok) return { ok: false, error: res.error, nextRoom: room };
      if (intent.targetPlayerId === useArenaStore.getState().localPlayerId) {
        useArenaStore.getState().setLocalRole(intent.role);
      }
      return { ok: true, nextRoom: res.room };
    }
    case 'host_announce': {
      const txt = intent.text.trim().slice(0, 180);
      return {
        ok: true,
        nextRoom: {
          ...room,
          announcement: txt ? { id: `ann-${Date.now()}`, ts: Date.now(), text: txt } : null,
          revision: room.revision + 1,
        },
      };
    }
    case 'host_force_end':
      return { ok: true, nextRoom: forceEndMatch(room, session.scores) };
    case 'host_reset_rematch': {
      const preset = SCENARIO_PRESETS.find((p) => p.id === room.presetId);
      if (preset) ops.loadPreset(preset);
      return { ok: true, nextRoom: resetForRematch(room) };
    }
    default:
      break;
  }

  // 2. Gameplay & live network operations (validated by permissions above)
  let flagHit = false;
  let outputLines: string[] | undefined;
  const blueFlags = collectBlueFlags(topo.nodes);
  const blueNodeIds = new Set(topo.nodes.filter((n) => n.team !== 'red').map((n) => n.id));
  const isLiveRed = room.phase === 'live' && player.role === 'red';

  if (intent.type === 'send_packet') {
    const prePktCount = useSessionStore.getState().packets.length;
    const out = await ops.sendPacketCore({
      sourceId: intent.sourceId,
      targetId: intent.targetId,
      protocol: intent.protocol,
      dstPort: intent.dstPort,
      payload: intent.payload,
      crypto: intent.crypto,
      signatureMode: intent.signatureMode,
      hashAlgo: intent.hashAlgo,
      preferredMedium: intent.preferredMedium,
      attackKind: intent.attackKind,
      phaseLabel: intent.phaseLabel,
      replayedFromId: intent.replayedFromId,
      customProtocol: intent.customProtocol,
      wirePacket: intent.wirePacket,
      sniHost: intent.sniHost,
    });
    // Anti-cheat: never match attacker's own outbound payload; require a verified Blue server reply or summary containing an actual Blue flag.
    const payloadAlreadyHasFlag = containsVerifiedBlueFlag(intent.payload, blueFlags);
    if (isLiveRed && out.ok && !payloadAlreadyHasFlag && containsVerifiedBlueFlag(out.summary, blueFlags)) {
      flagHit = true;
    }
    if (isLiveRed && !flagHit) {
      const freshPkts = useSessionStore.getState().packets.slice(0, Math.max(2, useSessionStore.getState().packets.length - prePktCount + 1));
      const blueReplyHasFlag = freshPkts.some(
        (p) =>
          p.status === 'delivered' &&
          p.isReply &&
          blueNodeIds.has(p.sourceId) &&
          containsVerifiedBlueFlag(p.deliveredText, blueFlags)
      );
      if (blueReplyHasFlag) flagHit = true;
    }
  } else if (intent.type === 'port_scan') {
    await ops.onPortScan(intent.attackerId, intent.targetId);
  } else if (intent.type === 'start_mitm') {
    ops.onStartMitm(intent.attackerId, intent.victimId, intent.targetId, intent.tamperEnabled, intent.tamperText, intent.rule);
  } else if (intent.type === 'stop_all_mitm') {
    session.setMitmSessions([]);
  } else if (intent.type === 'syn_flood') {
    await ops.onSynFlood(intent.attackerId, intent.targetId);
  } else if (intent.type === 'rf_jam') {
    ops.onRfJam(intent.attackerId);
  } else if (intent.type === 'bgp_hijack') {
    ops.onToggleBgpHijack();
  } else if (intent.type === 'blue_harden_all') {
    ops.onBlueHardenAll();
  } else if (intent.type === 'blue_enable_dai') {
    ops.onBlueEnableDaiAll();
  } else if (intent.type === 'blue_toggle_ips') {
    ops.onBlueToggleIpsAll(intent.enabled);
  } else if (intent.type === 'blue_add_acl') {
    ops.onAddAclDeny(intent.hostId, intent.sourceIp);
  } else if (intent.type === 'blue_enable_rpki') {
    ops.onEnableRpkiAll();
  } else if (intent.type === 'trigger_ospf') {
    await ops.onTriggerOspfConverge();
  } else if (intent.type === 'trigger_bgp') {
    ops.onTriggerBgpConverge();
  } else if (intent.type === 'add_wall') {
    topo.pushHistory();
    topo.setWalls((prev) => [...prev, intent.wall]);
    topo.markDirty();
  } else if (intent.type === 'delete_wall') {
    topo.pushHistory();
    topo.setWalls((prev) => prev.filter((w) => w.id !== intent.wallId));
    topo.markDirty();
  } else if (intent.type === 'update_node') {
    topo.pushHistory();
    topo.setNodes((prev) => prev.map((n) => (n.id === intent.nodeId ? { ...n, ...intent.patch } : n)));
    topo.markDirty();
  } else if (intent.type === 'add_node') {
    topo.pushHistory();
    topo.setNodes((prev) => [...prev, intent.node]);
    topo.markDirty();
  } else if (intent.type === 'delete_node') {
    topo.pushHistory();
    deleteNodes(new Set([intent.nodeId]));
    topo.markDirty();
  } else if (intent.type === 'connect_nodes') {
    const meta = MEDIUM_CATALOG[intent.medium];
    topo.pushHistory();
    topo.setManualLinks((prev) => [
      ...prev,
      {
        id: `arena-lnk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sourceId: intent.sourceId,
        targetId: intent.targetId,
        medium: intent.medium,
        bandwidthMbps: meta.bandwidthMbps,
        capacityMbps: meta.bandwidthMbps,
        latencyMs: meta.latencyMs,
        lossRate: meta.lossRate,
        linkSecurity: meta.defaultSecurity,
        active: true,
        jammed: false,
      },
    ]);
    topo.markDirty();
  } else if (intent.type === 'terminal_cmd') {
    const hostNode = topo.nodes.find((n) => n.id === intent.nodeId);
    if (!hostNode) return { ok: false, error: 'Terminal host not found', nextRoom: room };
    outputLines = await executeHostCommand(intent.command, {
      host: hostNode,
      allNodes: topo.nodes,
      allLinks: session.effectiveLinks,
      recentPackets: session.packets,
      onSendPacket: async (o) =>
        (
          await ops.sendPacketCore({
            sourceId: o.sourceId,
            targetId: o.targetId,
            protocol: o.protocol,
            dstPort: o.dstPort,
            payload: o.payload,
            crypto: o.crypto,
            preferredMedium: o.medium,
            wirePacket: o.wirePacket,
          })
        ).summary,
      onPortScan: ops.onPortScan,
      onStartArpSpoof: (a, v, tgt) => ops.onStartMitm(a, v, tgt, false, ''),
      onToggleSniff: (id, en) => {
        topo.setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, sniffing: en } : n)));
        topo.markDirty();
      },
      onAddFirewallDeny: ops.onAddAclDeny,
      onUpdateHost: (id, patch) => {
        topo.setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
        topo.markDirty();
      },
      onDnsLookup: ops.onRunDnsQuery,
    });
    // Anti-cheat: only count terminal flag capture if the command itself did not echo/inject the flag text.
    if (
      isLiveRed &&
      !containsVerifiedBlueFlag(intent.command, blueFlags) &&
      containsVerifiedBlueFlag(outputLines.join('\n'), blueFlags)
    ) {
      flagHit = true;
    }
  }

  // Re-read latest authoritative room state after async awaits so concurrent ticks/chats/joins are never clobbered.
  const latestRoom = useArenaStore.getState().room ?? room;
  let nextRoom: ArenaRoomState = { ...latestRoom, revision: latestRoom.revision + 1 };
  if (flagHit && !nextRoom.flagCaptured) {
    nextRoom = {
      ...nextRoom,
      flagCaptured: true,
      flagCapturedBy: player.name,
      revision: nextRoom.revision + 1,
    };
    session.pushEvent(
      'red',
      'critical',
      bi('🚩 Crown Jewel Flag Exfiltrated!', '🚩 核心靶标 Flag 被红方窃取！'),
      bi(`${player.name} breached the vault target!`, `${player.name} 攻破了核心数据金库靶标！`)
    );
  }
  return { ok: true, nextRoom, outputLines };
}
