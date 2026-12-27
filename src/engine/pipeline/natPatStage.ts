import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { applyDnatForwarding, recordNatTranslation } from '../natEngine';

/**
 * Stage 4a (PREROUTING DNAT): Inbound port forwarding before Conntrack/ACL/LPM/IPS.
 * Does NOT short-circuit the firewall pipeline — rewrites dstIp/dstPort and flags
 * redirectedTargetId so ACL, WAF, IPS, and SPAN still inspect the inbound packet.
 */
export const dnatPreroutingStage: PipelineStage = {
  id: 'dnat_prerouting',
  phase: 'nat_pat',
  priority: 15,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node || ctx.isReply) return 'continue';

    const dnat = applyDnatForwarding(node, ctx.srcIp, ctx.srcPort, ctx.dstIp, ctx.dstPort, ctx.protocol);
    if (dnat) {
      node.natTable = dnat.natTable;
      ctx.dstIp = dnat.internalIp;
      ctx.dstPort = dnat.internalPort;
      ctx.natTranslatedIp = `${dnat.internalIp}:${dnat.internalPort}`;
      ctx.trace.push(`DNAT:${node.name}(→${dnat.internalIp}:${dnat.internalPort})`);
      world.natDirtyNodeIds?.add(node.id);
      const internalHost = world.nodes.find((n) => n.ip === dnat.internalIp && n.id !== node.id);
      if (internalHost && internalHost.id !== ctx.targetId) {
        ctx.redirectedTargetId = internalHost.id;
        ctx.targetId = internalHost.id;
      }
    }
    return 'continue';
  },
};

/**
 * Stage 4b (POSTROUTING SNAT/PAT): Runs AFTER Conntrack/ACL (20), LPM (30), and IPS (52)
 * so ACLs and IPS match the real internal source IP and conntrack entries exist for De-NAT.
 */
export const natPatStage: PipelineStage = {
  id: 'nat_pat',
  phase: 'nat_pat',
  priority: 56,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node) return 'continue';

    // Direct standalone invocation fallback if dnatPreroutingStage did not run
    if (!ctx.isReply && !ctx.redirectedTargetId) {
      const dnat = applyDnatForwarding(node, ctx.srcIp, ctx.srcPort, ctx.dstIp, ctx.dstPort, ctx.protocol);
      if (dnat) {
        node.natTable = dnat.natTable;
        ctx.dstIp = dnat.internalIp;
        ctx.dstPort = dnat.internalPort;
        ctx.natTranslatedIp = `${dnat.internalIp}:${dnat.internalPort}`;
        ctx.trace.push(`DNAT:${node.name}(→${dnat.internalIp}:${dnat.internalPort})`);
        world.natDirtyNodeIds?.add(node.id);
        const internalHost = world.nodes.find((n) => n.ip === dnat.internalIp && n.id !== node.id);
        if (internalHost && internalHost.id !== ctx.targetId) {
          ctx.redirectedTargetId = internalHost.id;
          ctx.targetId = internalHost.id;
          return 'redirect';
        }
      }
    }

    if (!node.natEnabled || ctx.isReply) return 'continue';

    // Outbound SNAT / PAT for RFC 1918 private sources exiting toward outside destinations
    const origSrcIp = ctx.srcIp;
    const origSrcPort = ctx.srcPort;
    const nat = recordNatTranslation(node, origSrcIp, origSrcPort, ctx.dstIp, ctx.dstPort, ctx.protocol);
    if (nat) {
      node.natTable = nat.natTable;
      ctx.natOriginalSrcIp ??= origSrcIp;
      ctx.natOriginalSrcPort ??= origSrcPort;
      ctx.natTranslatedIp = nat.natPublicIp;
      const [pubIp = node.ip, pubPortStr = ''] = nat.natPublicIp.split(':');
      const pubPort = parseInt(pubPortStr, 10) || origSrcPort;
      const tuple = `${origSrcIp}:${origSrcPort}->${ctx.dstIp}:${ctx.dstPort}/${ctx.protocol}`;
      const ct = node.conntrack?.find((c) => c.fiveTuple === tuple);
      if (ct) ct.natMapped = { ip: pubIp, port: pubPort };
      ctx.srcIp = pubIp;
      ctx.srcPort = pubPort;
      ctx.trace.push(`NAT:${node.name}(${nat.natPublicIp})`);
      world.natDirtyNodeIds?.add(node.id);
    }
    return 'continue';
  },
};
