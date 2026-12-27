import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { verifyTlsCertificate } from '../pkiEngine';
import { findTraversedOverlayTunnel } from '../overlayEngine';

/**
 * Stage 5 (VPN, VXLAN/MPLS Overlay & PKI Crypto):
 * - Marks VPN and VXLAN/MPLS overlay tunnel encapsulation/decapsulation boundaries
 * - Validates TLS/PKI certificate chain (expiry, revocation, untrusted CA, Certificate Pinning)
 */
export const vpnCryptoStage: PipelineStage = {
  id: 'vpn_crypto',
  phase: 'vpn_crypto',
  priority: 50,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node) return 'continue';

    // Track VXLAN (UDP/4789) / MPLS Label overlay tunnel encapsulation on ingress node (supports 1-hop overlays)
    if (ctx.remainingPath && ctx.remainingPath.length >= 1) {
      const overlay = findTraversedOverlayTunnel([node.id, ...ctx.remainingPath], world.nodes);
      if (overlay && overlay.ingressNodeId === node.id) {
        ctx.trace.push(`OVERLAY:${overlay.encapLabel}`);
      }
    }

    // Track VPN gateway tunnel entry/exit
    for (const tun of world.vpnTunnels) {
      if (!tun.active) continue;
      if (node.id === tun.peerAId || node.id === tun.peerBId) {
        const other = tun.peerAId === node.id ? tun.peerBId : tun.peerAId;
        if (ctx.vpnExitId === node.id) {
          ctx.vpnExitId = undefined;
        } else if (!ctx.vpnExitId && ctx.remainingPath?.includes(other)) {
          ctx.vpnExitId = other;
        } else continue;
        ctx.insideVpn = Boolean(ctx.vpnExitId);
        ctx.trace.push(`VPN_${ctx.insideVpn ? 'ENCAP' : 'DECAP'}:${node.name}(${tun.cipher})`);
        break;
      }
    }

    const TLS_PROTOCOLS = new Set(['HTTPS', 'DOH', 'DOT', 'GRPC', 'QUIC', 'HTTP3', 'VLESS', 'TROJAN', 'ANYTLS']);
    // PKI Certificate verification on TLS/HTTPS arrival at target (forward requests only, never replies)
    if (!ctx.isReply && node.id === ctx.targetId && (TLS_PROTOCOLS.has(ctx.protocol) || ctx.crypto.startsWith('tls13'))) {
      const client = world.nodes.find((n) => n.id === ctx.sourceId);
      if (client) {
        const certCheck = verifyTlsCertificate({
          server: node,
          client,
          currentTick: world.tick,
          presentedCert: ctx.presentedCert,
        });
        if (!certCheck.valid) {
          ctx.dropReason = certCheck.reason;
          ctx.droppedByNodeId = node.id;
          return 'drop';
        }
      }
    }

    return 'continue';
  },
};
