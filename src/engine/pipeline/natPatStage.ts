import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { recordNatTranslation } from '../routingProtocolEngine';

/**
 * Stage 4 (NAT/PAT): RFC 1918 SNAT/PAT translation synced back to ConntrackEntry.
 */
export const natPatStage: PipelineStage = {
  id: 'nat_pat',
  phase: 'nat_pat',
  priority: 40,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node || !node.natEnabled) return 'continue';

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
      // Rewrite egress L3/L4 source so downstream firewalls, WAFs, and servers observe the real NAT public endpoint.
      ctx.srcIp = pubIp;
      ctx.srcPort = pubPort;
      ctx.trace.push(`NAT:${node.name}(${nat.natPublicIp})`);
      world.natDirtyNodeIds?.add(node.id);
    }
    return 'continue';
  },
};
