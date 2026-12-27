import {
  AppProtocol,
  CryptoAlgorithm,
  HostNode,
  MediumType,
  MitmSession,
  NetworkLink,
  RfWall,
  VpnTunnel,
} from '../types';
import { MEDIUM_CATALOG } from '../catalog';
import { sameSubnet } from '../subnet';
import { evaluateRfPropagation } from '../rfPhysicsEngine';
import { distanceBetween } from './linkDiscovery';

export interface HopInterception {
  attackerId: string;
  hopIndex: number;
  linkId: string;
  medium: MediumType;
  linkSecurity: CryptoAlgorithm;
  insideVpn: boolean;
}

export function evaluatePathSecurityAndInterceptions(params: {
  source: HostNode;
  target: HostNode;
  crossSubnet: boolean;
  pathNodeIds: string[];
  pathLinks: NetworkLink[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  vpnTunnels: VpnTunnel[];
  mitmSessions: MitmSession[];
  nodeMap: Map<string, HostNode>;
  protocol: AppProtocol;
  dstPort: number;
}): {
  mitmHijackedBy?: string;
  tamperText?: string;
  interceptions: HopInterception[];
  interceptedBy: string[];
  vpnRanges: Array<[number, number]>;
  wallBlockedSniffers: string[];
  blockedBy?: string;
  blockReason?: string;
} {
  const {
    source,
    target,
    crossSubnet,
    pathNodeIds,
    pathLinks,
    nodes,
    links,
    walls,
    vpnTunnels,
    mitmSessions,
    nodeMap,
  } = params;

  let mitmHijackedBy: string | undefined;
  let tamperText: string | undefined;
  const interceptions: HopInterception[] = [];
  const wallBlockedSniffers = new Set<string>();

  for (const m of mitmSessions) {
    if (!m.active) continue;
    const attacker = nodeMap.get(m.attackerId);
    const victim = nodeMap.get(m.victimId);
    if (!attacker || !victim || attacker.status === 'offline' || attacker.status === 'quarantined') continue;
    const involvesPair =
      (m.victimId === source.id && (m.targetId === target.id || crossSubnet)) ||
      (m.victimId === target.id && (m.targetId === source.id || crossSubnet));
    if (!involvesPair) continue;

    // ARP spoofing requires the attacker to share the victim's L2 broadcast domain (same subnet & VLAN)
    // and not have all its configured links severed/jammed.
    const attackerLinks = links.filter((l) => l.sourceId === attacker.id || l.targetId === attacker.id);
    const attackerLinkOk = attackerLinks.length === 0 || attackerLinks.some((l) => l.active && !l.jammed);
    const sameL2Domain =
      attackerLinkOk &&
      sameSubnet(attacker.ip, attacker.cidr, victim.ip) &&
      attacker.vlanId === victim.vlanId;
    if (!sameL2Domain) continue;

    const protectedByDai = pathNodeIds.some((id) => nodeMap.get(id)?.daiEnabled);
    if (protectedByDai) continue;

    mitmHijackedBy = attacker.id;
    if (m.tamperEnabled && m.tamperText.trim()) tamperText = m.tamperText.trim();
    if (!pathNodeIds.includes(attacker.id)) {
      const insertPos = Math.min(2, pathNodeIds.length - 1);
      pathNodeIds.splice(insertPos, 0, attacker.id);
      const refLink = pathLinks[Math.max(0, insertPos - 1)] || pathLinks[0];
      if (refLink) pathLinks.splice(insertPos, 0, refLink);
    }
    break;
  }

  // Record every serial VPN tunnel segment so outer LAN hops remain distinguishable from encrypted tunnel hops.
  const vpnRanges: Array<[number, number]> = [];
  for (const t of vpnTunnels) {
    if (!t.active) continue;
    const iA = pathNodeIds.indexOf(t.peerAId);
    const iB = pathNodeIds.indexOf(t.peerBId);
    if (iA >= 0 && iB >= 0 && iA !== iB) {
      vpnRanges.push([Math.min(iA, iB), Math.max(iA, iB)]);
    }
  }
  const isHopInsideVpn = (hopIdx: number) =>
    vpnRanges.some(([start, end]) => hopIdx >= start && hopIdx < end);

  if (mitmHijackedBy) {
    const hIdx = Math.max(0, pathNodeIds.indexOf(mitmHijackedBy) - 1);
    const lnk = pathLinks[Math.min(hIdx, pathLinks.length - 1)];
    interceptions.push({
      attackerId: mitmHijackedBy,
      hopIndex: hIdx,
      linkId: lnk?.id || '',
      medium: lnk?.medium || 'ethernet',
      linkSecurity: lnk?.linkSecurity || 'none',
      insideVpn: isHopInsideVpn(hIdx),
    });
  }

  for (let i = 0; i < pathNodeIds.length; i++) {
    const pid = pathNodeIds[i];
    const n = pid ? nodeMap.get(pid) : undefined;
    if (
      n &&
      n.type === 'red_attacker' &&
      n.id !== source.id &&
      n.id !== target.id &&
      n.id !== mitmHijackedBy
    ) {
      const hIdx = Math.max(0, i - 1);
      const lnk = pathLinks[Math.min(hIdx, pathLinks.length - 1)];
      interceptions.push({
        attackerId: n.id,
        hopIndex: hIdx,
        linkId: lnk?.id || '',
        medium: lnk?.medium || 'fiber_wan',
        linkSecurity: lnk?.linkSecurity || 'none',
        insideVpn: isHopInsideVpn(hIdx),
      });
    }
  }

  const redSniffers = nodes.filter(
    (n) => n.type === 'red_attacker' && n.sniffing && n.status !== 'offline' && n.status !== 'quarantined'
  );
  for (const red of redSniffers) {
    if (red.id === source.id || red.id === target.id) continue;
    for (let i = 0; i < pathLinks.length; i++) {
      const lnk = pathLinks[i];
      const pidA = pathNodeIds[i];
      const pidB = pathNodeIds[i + 1];
      const a = pidA ? nodeMap.get(pidA) : undefined;
      const b = pidB ? nodeMap.get(pidB) : undefined;
      if (!a || !b || !lnk) continue;
      const isWireless = MEDIUM_CATALOG[lnk.medium]?.wireless;

      if (isWireless) {
        const maxR = Math.max(red.wirelessRadius, 195);
        const dA = distanceBetween(red, a);
        const dB = distanceBetween(red, b);
        if (dA <= maxR || dB <= maxR) {
          // Evaluate RF propagation directly from transmitting endpoints rather than geometric midpoint.
          const rfFromA = dA <= maxR ? evaluateRfPropagation(a, red, lnk.medium, walls) : null;
          const rfFromB = dB <= maxR ? evaluateRfPropagation(b, red, lnk.medium, walls) : null;
          if (rfFromA?.reachable || rfFromB?.reachable) {
            interceptions.push({
              attackerId: red.id,
              hopIndex: i,
              linkId: lnk.id,
              medium: lnk.medium,
              linkSecurity: lnk.linkSecurity,
              insideVpn: isHopInsideVpn(i),
            });
          } else {
            wallBlockedSniffers.add(red.id);
          }
        }
      } else if (
        sameSubnet(red.ip, red.cidr, a.ip) &&
        !a.daiEnabled &&
        !b.daiEnabled &&
        red.vlanId === (a.type === 'switch' ? b.vlanId : a.vlanId)
      ) {
        const swId = a.type === 'switch' ? a.id : b.type === 'switch' ? b.id : null;
        if (swId) {
          const linkedToThisSwitch = links.some(
            (l) =>
              l.active &&
              ((l.sourceId === red.id && l.targetId === swId) ||
                (l.targetId === red.id && l.sourceId === swId))
          );
          if (linkedToThisSwitch) {
            interceptions.push({
              attackerId: red.id,
              hopIndex: i,
              linkId: lnk.id,
              medium: lnk.medium,
              linkSecurity: lnk.linkSecurity,
              insideVpn: isHopInsideVpn(i),
            });
          }
        }
      }
    }
  }

  return {
    mitmHijackedBy,
    tamperText,
    interceptions,
    interceptedBy: Array.from(new Set(interceptions.map((x) => x.attackerId))),
    vpnRanges,
    wallBlockedSniffers: Array.from(wallBlockedSniffers),
  };
}

/**
 * Per-hop readability check: encrypted application traffic is unreadable everywhere;
 * plaintext traffic is readable iff at least one intercepted hop sits outside VPN tunnels
 * on a link with `linkSecurity === 'none'`.
 */
export function isAttackerAbleToRead(appCrypto: CryptoAlgorithm, interceptions: HopInterception[]): boolean {
  if (appCrypto !== 'none') return false;
  if (interceptions.length === 0) return false;
  return interceptions.some((hit) => !hit.insideVpn && hit.linkSecurity === 'none');
}
