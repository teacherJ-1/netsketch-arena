import { HostNode } from '../types';
import { ArenaClientIntent, ArenaPlayer, ArenaRoomState } from './types';

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
}

const HOST_ONLY_INTENTS = new Set<ArenaClientIntent['type']>([
  'host_start_prep',
  'host_force_start',
  'host_toggle_pause',
  'host_extend_time',
  'host_toggle_fog',
  'host_lock_room',
  'host_kick',
  'host_move_role',
  'host_announce',
  'host_force_end',
  'host_reset_rematch',
]);

const RED_COMBAT_INTENTS = new Set<ArenaClientIntent['type']>([
  'port_scan',
  'start_mitm',
  'stop_all_mitm',
  'syn_flood',
  'rf_jam',
  'bgp_hijack',
]);

const BLUE_DEFENSE_INTENTS = new Set<ArenaClientIntent['type']>([
  'blue_harden_all',
  'blue_enable_dai',
  'blue_toggle_ips',
  'blue_add_acl',
  'blue_enable_rpki',
  'trigger_ospf',
  'trigger_bgp',
  'add_wall',
  'delete_wall',
]);

function isBlueOwnedNode(node: HostNode): boolean {
  return node.team === 'blue' || node.team === 'neutral';
}

function isRedOwnedNode(node: HostNode): boolean {
  return node.team === 'red';
}

const FORBIDDEN_PATCH_KEYS = new Set<string>([
  'id',
  'team',
  'status',
  'ip',
  'cidr',
  'interfaces',
  'redPivotActive',
  'x',
  'y',
  'txPowerDbm',
  'wirelessRadius',
  'jammingActive',
  'sniffing',
  'vlanId',
  'asNumber',
  'bgpEnabled',
  'bgpPeers',
  'bgpTable',
  'anycastIp',
  'microScript',
  'dpiConfig',
  'type',
]);

const RED_FORBIDDEN_NODE_TYPES = new Set<string>([
  'blue_firewall',
  'router',
  'vpn_gateway',
  'dns_root',
  'cdn_edge',
  'load_balancer',
]);

const MAX_NODES_PER_TEAM = 30;

function isTeamCaptainOrHost(player: ArenaPlayer, room: ArenaRoomState): boolean {
  if (player.isHost || room.mode !== 'team') return true;
  const firstOnTeam = room.players.find((p) => p.connected && p.role === player.role);
  return !firstOnTeam || firstOnTeam.id === player.id;
}

/**
 * Authoritative anti-cheat permission matrix evaluated on the Host before executing any client intent.
 * Guarantees Red cannot disable Blue defenses, Blue cannot delete Red attackers,
 * Spectators remain strictly read-only, and attacks only execute during LIVE combat.
 */
export function validateArenaIntent(
  intent: ArenaClientIntent,
  player: ArenaPlayer,
  room: ArenaRoomState,
  nodes: HostNode[]
): PermissionCheckResult {
  if (HOST_ONLY_INTENTS.has(intent.type)) {
    return player.isHost
      ? { allowed: true }
      : { allowed: false, reason: 'Forbidden: host referee privilege required' };
  }

  if (intent.type === 'chat') {
    return { allowed: true };
  }

  if (intent.type === 'set_role') {
    if (
      !player.isHost &&
      intent.role !== player.role &&
      room.config.fogOfWar &&
      (room.phase === 'prep' || room.phase === 'countdown' || room.phase === 'live')
    ) {
      return {
        allowed: false,
        reason: 'Anti-cheat block: cannot switch teams or Spectator while Fog of War is active',
      };
    }
    return { allowed: true };
  }

  if (intent.type === 'set_config_disclosure') {
    if (player.role === 'spectator') {
      return { allowed: false, reason: 'Spectators do not own team configurations to disclose' };
    }
    if (!isTeamCaptainOrHost(player, room)) {
      return { allowed: false, reason: 'Only team captain or host can change team config disclosure' };
    }
    return { allowed: true };
  }

  if (player.role === 'spectator') {
    return { allowed: false, reason: 'Spectators are read-only observers' };
  }

  if (intent.type === 'set_ready') {
    if (room.phase !== 'prep' && room.phase !== 'lobby') {
      return { allowed: false, reason: 'Ready status can only be toggled before combat starts' };
    }
    return { allowed: true };
  }

  if (intent.type === 'surrender') {
    if (room.phase === 'ended' || room.phase === 'idle') {
      return { allowed: false, reason: 'Match is not active' };
    }
    if (!isTeamCaptainOrHost(player, room)) {
      return { allowed: false, reason: 'Only team captain or host can surrender in Team mode' };
    }
    return { allowed: true };
  }

  if (room.phase === 'ended' || room.phase === 'countdown') {
    return { allowed: false, reason: `Action disabled during "${room.phase}" phase` };
  }

  if (room.paused && room.phase === 'live') {
    return { allowed: false, reason: 'Match is paused by the host referee' };
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  if (RED_COMBAT_INTENTS.has(intent.type)) {
    if (player.role !== 'red') {
      return { allowed: false, reason: 'Forbidden: offensive actions belong to Red Team' };
    }
    if (room.phase !== 'live' && intent.type !== 'stop_all_mitm') {
      return { allowed: false, reason: 'Attacks are locked until LIVE combat begins' };
    }
    if ('attackerId' in intent) {
      const atk = nodeMap.get(intent.attackerId);
      if (!atk || !isRedOwnedNode(atk)) {
        return { allowed: false, reason: 'Forbidden: attack must originate from a Red-owned node' };
      }
    }
    return { allowed: true };
  }

  if (BLUE_DEFENSE_INTENTS.has(intent.type)) {
    if (player.role !== 'blue') {
      return { allowed: false, reason: 'Forbidden: defensive infrastructure controls belong to Blue Team' };
    }
    if (intent.type === 'blue_add_acl') {
      const host = nodeMap.get(intent.hostId);
      if (!host || !isBlueOwnedNode(host)) {
        return { allowed: false, reason: 'Forbidden: ACL target must be a Blue-owned node' };
      }
    }
    return { allowed: true };
  }

  if (intent.type === 'send_packet') {
    const src = nodeMap.get(intent.sourceId);
    if (!src) return { allowed: false, reason: 'Source node not found' };
    if (player.role === 'red' && !isRedOwnedNode(src)) {
      return { allowed: false, reason: 'Red Team can only originate packets from Red nodes' };
    }
    if (player.role === 'blue' && !isBlueOwnedNode(src)) {
      return { allowed: false, reason: 'Blue Team cannot spoof packets from Red attacker nodes' };
    }
    if (room.phase !== 'live' && player.role === 'red') {
      return { allowed: false, reason: 'Red Team cannot send probes during Prep phase' };
    }
    return { allowed: true };
  }

  if (intent.type === 'terminal_cmd') {
    const target = nodeMap.get(intent.nodeId);
    if (!target) return { allowed: false, reason: 'Terminal host not found' };
    if (player.role === 'red' && !isRedOwnedNode(target)) {
      return { allowed: false, reason: 'Forbidden: Red Team cannot open shell on Blue infrastructure' };
    }
    if (player.role === 'blue' && !isBlueOwnedNode(target)) {
      return { allowed: false, reason: 'Forbidden: Blue Team cannot open shell on Red attacker host' };
    }
    if (room.phase !== 'live' && player.role === 'red') {
      const lower = intent.command.trim().toLowerCase();
      if (/[;&|]/.test(lower)) {
        return { allowed: false, reason: 'Shell command chaining is disabled during Prep phase' };
      }
      // Strip shell quotes and backslash escapes before checking command verb (prevents "nmap" / \curl bypass)
      const normalizedVerb = (lower.split(/\s+/)[0] || '').replace(/["'\\]/g, '');
      if (/^(nmap|arpspoof|ping|curl|wget|send|ssh|nslookup|dig|host|whois|traceroute|tracert|nc|telnet|tcpdump|sniff|cat)$/.test(normalizedVerb)) {
        return { allowed: false, reason: 'Active network probes are locked during Prep phase' };
      }
    }
    return { allowed: true };
  }

  if (intent.type === 'update_node' || intent.type === 'delete_node') {
    const target = nodeMap.get(intent.nodeId);
    if (!target) return { allowed: false, reason: 'Target node not found' };
    if (player.role === 'red' && !isRedOwnedNode(target)) {
      return { allowed: false, reason: 'Anti-cheat block: Red Team cannot modify or delete Blue nodes' };
    }
    if (player.role === 'blue' && !isBlueOwnedNode(target)) {
      return {
        allowed: false,
        reason: 'Anti-cheat block: Blue Team cannot edit or delete Red attackers directly (use ACL/IPS/DAI)',
      };
    }
    if (intent.type === 'update_node') {
      const keys = Object.keys(intent.patch || {});
      for (const k of keys) {
        if (FORBIDDEN_PATCH_KEYS.has(k) && !player.isHost) {
          return { allowed: false, reason: `Anti-cheat block: cannot mutate protected field "${k}"` };
        }
      }
      if (player.role === 'red' && 'honeypot' in (intent.patch || {})) {
        return { allowed: false, reason: 'Anti-cheat block: Red Team cannot toggle honeypot state' };
      }
    }
    return { allowed: true };
  }

  if (intent.type === 'add_node') {
    if (nodes.length >= 60) {
      return { allowed: false, reason: 'Topology node capacity reached (max 60 in Arena)' };
    }
    if (
      !intent.node?.id ||
      !intent.node?.ip ||
      !intent.node?.cidr ||
      !Number.isFinite(intent.node.x) ||
      !Number.isFinite(intent.node.y) ||
      nodeMap.has(intent.node.id)
    ) {
      return { allowed: false, reason: 'Invalid or duplicate node payload' };
    }
    if (!player.isHost) {
      if (
        !Array.isArray(intent.node.routes) ||
        !Array.isArray(intent.node.firewallRules) ||
        !Array.isArray(intent.node.services) ||
        (intent.node.wirelessRadius ?? 0) > 260 ||
        intent.node.jammingActive ||
        intent.node.redPivotActive
      ) {
        return { allowed: false, reason: 'Anti-cheat block: malformed or overpowered node attributes' };
      }
      const teamCount = nodes.filter((n) => (player.role === 'red' ? isRedOwnedNode(n) : isBlueOwnedNode(n))).length;
      if (teamCount >= MAX_NODES_PER_TEAM) {
        return { allowed: false, reason: `Team node capacity reached (max ${MAX_NODES_PER_TEAM} per team)` };
      }
    }
    if (player.role === 'red' && (intent.node.team !== 'red' || RED_FORBIDDEN_NODE_TYPES.has(intent.node.type))) {
      return { allowed: false, reason: 'Red Team can only deploy offensive Red Team nodes' };
    }
    if (player.role === 'blue' && intent.node.team === 'red') {
      return { allowed: false, reason: 'Blue Team cannot deploy Red attacker nodes' };
    }
    return { allowed: true };
  }

  if (intent.type === 'connect_nodes') {
    if (intent.sourceId === intent.targetId) {
      return { allowed: false, reason: 'Self-loop links are not allowed' };
    }
    const a = nodeMap.get(intent.sourceId);
    const b = nodeMap.get(intent.targetId);
    if (!a || !b) return { allowed: false, reason: 'Link endpoints not found' };
    if (player.role === 'red' && (!isRedOwnedNode(a) || !isRedOwnedNode(b))) {
      return { allowed: false, reason: 'Anti-cheat block: Red Team cannot wire directly into Blue infrastructure' };
    }
    if (player.role === 'blue' && (isRedOwnedNode(a) || isRedOwnedNode(b))) {
      return { allowed: false, reason: 'Blue Team cannot rewire Red attacker links' };
    }
    return { allowed: true };
  }

  return { allowed: false, reason: 'Forbidden: unrecognized arena action' };
}
