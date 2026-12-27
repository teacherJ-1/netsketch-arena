import { PipelineStage, PacketContext, SimWorld, StageOutcome } from './types';
import { updateSwitchMacTable } from '../routingProtocolEngine';

/**
 * Stage 1 (L2): Interface UP/DOWN check, 802.1Q Access/Trunk VLAN enforcement (with allowedVlans),
 * Switch CAM MAC learning, and DAI (Dynamic ARP Inspection) enforcement.
 */
export const l2VlanDaiStage: PipelineStage = {
  id: 'l2_vlan_dai',
  phase: 'l2_switch',
  priority: 10,
  process(ctx: PacketContext, world: SimWorld): StageOutcome {
    const node = world.nodes.find((n) => n.id === ctx.currentNodeId);
    if (!node) return 'continue';

    if (ctx.ingressIf?.status === 'DOWN') {
      ctx.dropReason = `INTERFACE_DOWN: ${node.name}/${ctx.ingressIf.id} ingress interface is DOWN`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }
    if (ctx.egressIf?.status === 'DOWN') {
      ctx.dropReason = `INTERFACE_DOWN: ${node.name}/${ctx.egressIf.id} egress interface is DOWN`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }

    // Check ingress interface VLAN policy, link trunk allowedVlans, and MTU
    const effectiveMtu = ctx.ingressIf?.mtu ?? ctx.egressIf?.mtu;
    if (effectiveMtu && Number.isFinite(effectiveMtu) && ctx.sizeBytes > effectiveMtu) {
      ctx.dropReason = `MTU_EXCEEDED: ${node.name} packet (${ctx.sizeBytes}B) exceeds interface MTU (${effectiveMtu}B)`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }
    if (ctx.currentLink?.portMode === 'trunk' && ctx.currentLink.allowedVlans && ctx.currentLink.allowedVlans.length > 0) {
      if (!ctx.currentLink.allowedVlans.includes(ctx.vlanId)) {
        ctx.dropReason = `VLAN_DENIED: Link ${ctx.currentLink.id} trunk disallowed VLAN ${ctx.vlanId}`;
        ctx.droppedByNodeId = node.id;
        return 'drop';
      }
    }
    if (ctx.ingressIf) {
      if (ctx.ingressIf.portMode === 'trunk') {
        if (
          ctx.ingressIf.allowedVlans &&
          ctx.ingressIf.allowedVlans.length > 0 &&
          !ctx.ingressIf.allowedVlans.includes(ctx.vlanId)
        ) {
          ctx.dropReason = `VLAN_DENIED: ${node.name}/${ctx.ingressIf.id} trunk disallowed VLAN ${ctx.vlanId}`;
          ctx.droppedByNodeId = node.id;
          return 'drop';
        }
      } else if (node.type === 'switch' && ctx.ingressIf.vlanId !== ctx.vlanId) {
        ctx.dropReason = `VLAN_MISMATCH: ${node.name}/${ctx.ingressIf.id} access port (VLAN ${ctx.ingressIf.vlanId}) rejected VLAN ${ctx.vlanId}`;
        ctx.droppedByNodeId = node.id;
        return 'drop';
      }
    }

    // Dynamic ARP Inspection (DAI): drop spoofed ARP packets on DAI-enabled switches
    if (node.daiEnabled && ctx.protocol === 'ARP' && ctx.attackKind === 'arp_spoof') {
      ctx.dropReason = `DAI_DROPPED: ${node.name} Dynamic ARP Inspection dropped spoofed ARP packet`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }

    // Switch CAM MAC table learning
    if (node.type === 'switch') {
      const srcNode = world.nodes.find((n) => n.id === ctx.sourceId);
      if (srcNode) {
        node.macTable = updateSwitchMacTable(
          node.macTable,
          srcNode.mac,
          srcNode.id,
          srcNode.name,
          ctx.vlanId
        );
      }
      ctx.trace.push(`L2:${node.name}(VLAN ${ctx.vlanId})`);
    }
    return 'continue';
  },
};
