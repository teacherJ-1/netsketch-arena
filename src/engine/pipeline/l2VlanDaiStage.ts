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
      ctx.dropReason = `INTERFACE_DOWN: ${node.name}/${ctx.ingressIf.id} 入站接口已关闭 (DOWN)`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }
    if (ctx.egressIf?.status === 'DOWN') {
      ctx.dropReason = `INTERFACE_DOWN: ${node.name}/${ctx.egressIf.id} 出站接口已关闭 (DOWN)`;
      ctx.droppedByNodeId = node.id;
      return 'drop';
    }

    // Check ingress interface VLAN policy if link & interface exist
    if (ctx.ingressIf) {
      if (ctx.ingressIf.portMode === 'trunk') {
        if (
          ctx.ingressIf.allowedVlans &&
          ctx.ingressIf.allowedVlans.length > 0 &&
          !ctx.ingressIf.allowedVlans.includes(ctx.vlanId)
        ) {
          ctx.dropReason = `VLAN_DENIED: ${node.name}/${ctx.ingressIf.id} Trunk 不允许 VLAN ${ctx.vlanId}`;
          ctx.droppedByNodeId = node.id;
          return 'drop';
        }
      } else if (node.type === 'switch' && ctx.ingressIf.vlanId !== ctx.vlanId) {
        ctx.dropReason = `VLAN_MISMATCH: ${node.name}/${ctx.ingressIf.id} Access 口 (VLAN ${ctx.ingressIf.vlanId}) 拒收 VLAN ${ctx.vlanId}`;
        ctx.droppedByNodeId = node.id;
        return 'drop';
      }
    }

    // Dynamic ARP Inspection (DAI): drop spoofed ARP packets on DAI-enabled switches
    if (node.daiEnabled && ctx.protocol === 'ARP' && ctx.attackKind === 'arp_spoof') {
      ctx.dropReason = `DAI_DROPPED: ${node.name} 动态 ARP 检测拦下伪造 ARP 毒化包`;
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
