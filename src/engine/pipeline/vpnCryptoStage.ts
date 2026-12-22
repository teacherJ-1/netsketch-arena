import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { verifyTlsCertificate } from '../pkiEngine';

/**
 * Stage 5 (VPN & PKI Crypto):
 * - Marks VPN tunnel entry/exit boundary along multi-segment serial VPN chains
 * - Validates TLS/PKI certificate chain (expiry, revocation, untrusted CA, Certificate Pinning)
 */
export const vpnCryptoStage: PipelineStage = {
  id: 'vpn_crypto',
  phase: 'vpn_crypto',
  priority: 50,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node) return 'continue';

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

    // PKI Certificate verification on TLS/HTTPS arrival at target
    if (node.id === ctx.targetId && (ctx.protocol === 'HTTPS' || ctx.crypto.startsWith('tls13'))) {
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
