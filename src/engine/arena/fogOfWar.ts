import { HostNode, MitmSession, NetworkLink, RfWall, ScoreState, SimPacket, SubnetZone } from '../types';
import { ArenaPhase, ArenaRole, ArenaRoomState, ArenaWorldSnapshot } from './types';

function redactBlueNodeForRed(node: HostNode): HostNode {
  return {
    ...node,
    firewallRules: [],
    customIdsRules: [],
    dpiConfig: undefined,
    honeypot: false,
    ipsAutoBlock: false,
    idsEnabled: false,
    daiEnabled: false,
    synCookieEnabled: false,
    rpkiEnabled: false,
    microScript: undefined,
    scriptState: undefined,
    routes: [],
    bgpTable: [],
    bgpPeers: [],
    ospfLsdb: [],
    macTable: [],
    dnatRules: [],
    overlayTunnels: [],
    dnsRecords: [],
    tlsCert: undefined,
    trustedCaIds: [],
    interfaces: undefined,
    lbPoolNodeIds: [],
    vpnPeerNodeId: undefined,
    spanMirrorToNodeId: undefined,
    sessionTable: [],
    conntrack: [],
    arpTable: [],
    natTable: [],
    logs: [],
    ospfArea: undefined,
    asNumber: undefined,
    vlanId: 0,
    // Redact internal app routes/secrets (e.g. Crown Jewel Flag bodies) & service configs under Fog of War
    serviceConfig: undefined,
    services: [],
  };
}

function redactRedNodeForBlue(node: HostNode): HostNode {
  return {
    ...node,
    sniffing: false,
    jammingActive: false,
    redPivotActive: false,
    serviceConfig: undefined,
    dnatRules: [],
    overlayTunnels: [],
    microScript: undefined,
    scriptState: undefined,
    routes: [],
    firewallRules: [],
    services: [],
    bgpTable: [],
    bgpPeers: [],
    logs: [],
    arpTable: [],
    conntrack: [],
  };
}

function isPacketVisibleToRed(pkt: SimPacket, nodeMap: Map<string, HostNode>): boolean {
  const src = nodeMap.get(pkt.sourceId);
  const dst = nodeMap.get(pkt.targetId);
  if (src?.team === 'red' || dst?.team === 'red') return true;
  if (pkt.interceptedBy.length > 0 || pkt.tamperedBy) return true;
  return false;
}

function isPacketVisibleToBlue(pkt: SimPacket, nodeMap: Map<string, HostNode>): boolean {
  const src = nodeMap.get(pkt.sourceId);
  const dst = nodeMap.get(pkt.targetId);
  // Blue sees all packets traversing any Blue/neutral infrastructure node
  if (src?.team !== 'red' || dst?.team !== 'red') return true;
  return pkt.pathNodeIds.some((id) => {
    const hop = nodeMap.get(id);
    return hop && hop.team !== 'red';
  });
}

/**
 * Authoritative Fog-of-War projection applied on the Host BEFORE transmitting state over LAN SSE.
 * - Spectators, Host Referee, ENDED phase, or fogOfWar=false receive the full transparent world.
 * - Red Team cannot see Blue internal ACLs, WAF regexes, honeypot flags, DAI/IPS/RPKI switches,
 *   or unrevealed RF shield walls.
 * - Blue Team cannot see Red stealth MITM tamper rules or Red local sniffing setups until detected.
 */
export function sanitizeWorldForRole(params: {
  room: ArenaRoomState;
  viewerRole: ArenaRole;
  viewerPlayerId: string;
  activePresetId: string;
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  packets: SimPacket[];
  mitmSessions: MitmSession[];
  scores: ScoreState;
  slaDeliveryRate: number;
}): ArenaWorldSnapshot {
  const {
    room,
    viewerRole,
    viewerPlayerId,
    activePresetId,
    subnets,
    nodes,
    links,
    walls,
    packets,
    mitmSessions,
    scores,
    slaDeliveryRate,
  } = params;

  const phase: ArenaPhase = room.phase;
  const disclosure = room.disclosure ?? { bluePublic: false, redPublic: false };
  // Post-match confidentiality: even after `phase === 'ended'`, opponent configs stay strictly
  // encrypted/redacted unless that team explicitly turns on `disclosure`!
  const hideOpponent =
    room.config.fogOfWar &&
    viewerRole !== 'spectator' &&
    (phase === 'prep' ||
      phase === 'countdown' ||
      phase === 'live' ||
      (phase === 'ended' && (viewerRole === 'red' ? !disclosure.bluePublic : !disclosure.redPublic)));
  const fogActive = hideOpponent;

  // Filter team-scoped chat messages even if fog is off and redact peer client IPs for non-host players
  const filteredChat = room.chat.filter(
    (m) => m.scope === 'all' || viewerRole === 'spectator' || m.role === 'system' || m.role === viewerRole
  );
  const viewerIsHost = room.players.some((p) => p.id === viewerPlayerId && p.isHost);
  const sanitizedPlayers = viewerIsHost
    ? room.players
    : room.players.map((p) => (p.id === viewerPlayerId ? p : { ...p, clientIp: '' }));
  const sanitizedRoom: ArenaRoomState = { ...room, players: sanitizedPlayers, chat: filteredChat };

  if (!fogActive) {
    return {
      room: sanitizedRoom,
      viewerRole,
      viewerPlayerId,
      fogActive: false,
      activePresetId,
      subnets,
      nodes,
      links,
      walls,
      packets,
      mitmSessions,
      scores,
      slaDeliveryRate,
    };
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  if (viewerRole === 'red') {
    const redNodes = nodes.map((n) => (n.team === 'red' ? n : redactBlueNodeForRed(n)));
    const rawRedPackets = packets.filter((p) => isPacketVisibleToRed(p, nodeMap));
    // Reveal only walls that actually blocked a wireless transmission (not every wall on the map)
    const revealedWallIds = new Set<string>();
    if (scores.wallBlocks > 0) {
      for (const p of rawRedPackets) {
        if (p.blockReason?.toLowerCase().includes('wall') || p.rssiDbm !== undefined) {
          for (const w of walls) {
            if (p.blockReason?.includes(w.id) || p.blockReason?.includes(w.name)) revealedWallIds.add(w.id);
          }
        }
      }
    }
    // Scrub internal Blue firewall/WAF/DPI pipelineTrace, exact blockReason, and ENCRYPTED Blue plaintext from packets visible to Red
    const redNodeIdSet = new Set(nodes.filter((n) => n.team === 'red').map((n) => n.id));
    const redPackets = rawRedPackets.map((p) => {
      const involvesRedEndpoint = redNodeIdSet.has(p.sourceId) || redNodeIdSet.has(p.targetId);
      const hideEncryptedContent = !p.attackerReadable && !involvesRedEndpoint;
      return {
        ...p,
        plaintext: hideEncryptedContent ? '[ENCRYPTED — CIPHERTEXT ONLY]' : p.plaintext,
        deliveredText: hideEncryptedContent ? '[ENCRYPTED — CIPHERTEXT ONLY]' : p.deliveredText,
        wirePacket: hideEncryptedContent ? undefined : p.wirePacket,
        crypto: hideEncryptedContent ? { ...p.crypto, decryptedPreview: '' } : p.crypto,
        pathNodeIds: hideEncryptedContent ? p.pathNodeIds.filter((id) => redNodeIdSet.has(id)) : p.pathNodeIds,
        blockedBy: hideEncryptedContent ? undefined : p.blockedBy,
        pipelineTrace: undefined,
        blockReason: p.blockReason
          ? p.blockReason.toLowerCase().includes('wall')
            ? 'Blocked by RF Shield Wall'
            : 'Blocked by Blue Defense'
          : undefined,
      };
    });
    const visibleWalls = revealedWallIds.size > 0 ? walls.filter((w) => revealedWallIds.has(w.id)) : [];
    const redScores: ScoreState = {
      ...scores,
      blueScore: 0,
      attacksBlocked: 0,
      wallBlocks: 0,
      rpkiBlocks: 0,
      cdnHits: 0,
      ospfConvergences: 0,
    };
    return {
      room: sanitizedRoom,
      viewerRole,
      viewerPlayerId,
      fogActive: true,
      activePresetId,
      subnets,
      nodes: redNodes,
      links,
      walls: visibleWalls,
      packets: redPackets,
      mitmSessions,
      scores: redScores,
      slaDeliveryRate,
    };
  }

  // Blue Team Fog of War: hide Red stealth sniffers and only reveal MITM sessions actually caught tampering
  const blueNodes = nodes.map((n) => (n.team === 'red' ? redactRedNodeForBlue(n) : n));
  const rawBluePackets = packets.filter((p) => isPacketVisibleToBlue(p, nodeMap));
  const caughtAttackers = new Set(
    rawBluePackets.filter((p) => p.tamperedBy && p.crypto.verifyError).map((p) => p.tamperedBy!)
  );
  const bluePackets = rawBluePackets.map((p) => ({
    ...p,
    interceptedBy: [],
    tamperedBy: p.tamperedBy && p.crypto.verifyError ? p.tamperedBy : undefined,
  }));
  const blueMitm =
    scores.tamperCaught > 0
      ? mitmSessions.filter((m) => caughtAttackers.has(m.attackerId))
      : [];
  const blueScores: ScoreState = { ...scores, redScore: 0 };
  return {
    room: sanitizedRoom,
    viewerRole,
    viewerPlayerId,
    fogActive: true,
    activePresetId,
    subnets,
    nodes: blueNodes,
    links,
    walls,
    packets: bluePackets,
    mitmSessions: blueMitm,
    scores: blueScores,
    slaDeliveryRate,
  };
}
