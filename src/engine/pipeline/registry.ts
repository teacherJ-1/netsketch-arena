import { CustomDeviceDefinition, DeviceType, HostNode, NetworkInterface } from '../types';
import { PacketContext, PipelineStage, SimWorld, StageOutcome } from './types';
import { l2VlanDaiStage } from './l2VlanDaiStage';
import { conntrackAclStage } from './conntrackAclStage';
import { lpmRoutingStage } from './lpmRoutingStage';
import { dnatPreroutingStage, natPatStage } from './natPatStage';
import { vpnCryptoStage } from './vpnCryptoStage';
import { appServiceStage } from './appServiceStage';
import { ipsSpanStage } from './ipsSpanStage';
import { sandboxScriptStage } from './sandboxScriptStage';
import { linkQueueStage } from './linkQueueStage';


const DEFAULT_DEVICE_STAGES: Record<DeviceType, string[]> = {
  pc: ['conntrack_acl', 'vpn_crypto', 'app_service', 'link_queue'],
  server: ['conntrack_acl', 'vpn_crypto', 'app_service', 'ips_span', 'link_queue'],
  switch: ['l2_vlan_dai', 'ips_span', 'link_queue'],
  wifi_ap: ['l2_vlan_dai', 'link_queue'],
  router: ['dnat_prerouting', 'conntrack_acl', 'lpm_routing', 'vpn_crypto', 'ips_span', 'nat_pat', 'link_queue'],
  blue_firewall: ['dnat_prerouting', 'conntrack_acl', 'lpm_routing', 'vpn_crypto', 'ips_span', 'nat_pat', 'link_queue'],
  vpn_gateway: ['conntrack_acl', 'lpm_routing', 'vpn_crypto', 'ips_span', 'link_queue'],
  load_balancer: ['conntrack_acl', 'vpn_crypto', 'ips_span', 'app_service', 'lpm_routing', 'link_queue'],
  cdn_edge: ['conntrack_acl', 'vpn_crypto', 'ips_span', 'app_service', 'lpm_routing', 'link_queue'],
  dns_root: ['conntrack_acl', 'vpn_crypto', 'app_service', 'link_queue'],
  cellular_5g: ['conntrack_acl', 'lpm_routing', 'link_queue'],
  iot_hub: ['l2_vlan_dai', 'conntrack_acl', 'lpm_routing', 'link_queue'],
  red_attacker: ['conntrack_acl', 'app_service', 'link_queue'],
};

export function resolveBoundInterface(
  node: HostNode,
  linkId: string | undefined,
  world: SimWorld
): NetworkInterface | undefined {
  if (!node.interfaces || node.interfaces.length === 0) return undefined;
  if (!linkId) return node.interfaces[0];
  const link = world.links.find((l) => l.id === linkId);
  if (!link) return node.interfaces[0];
  const desired =
    link.sourceId === node.id ? link.sourceIfId || link.sourceIfName : link.targetIfId || link.targetIfName;
  if (desired) {
    const found = node.interfaces.find((nic) => nic.id === desired || nic.name === desired);
    if (found) return found;
  }
  return node.interfaces[0];
}

export interface PathPipelineResult {
  outcome: StageOutcome;
  traversedNodeIds: string[];
  finalHopIndex: number;
  droppedByNodeId?: string;
  dropReason?: string;
  redirectedTargetId?: string;
  quarantineSrcIp?: string;
  cdnHit: boolean;
  extraLatencyMs: number;
  trace: string[];
  generatedResponse?: PacketContext['generatedResponse'];
  spanMirroredPackets: SimWorld['spanMirroredPackets'];
  natDirtyNodeIds: Set<string>;
}

/**
 * Pluggable Packet Processing Pipeline Registry:
 * Every built-in device AND every community ExtensionPack device executes strictly
 * through registered ordered middleware stages — adding WAF, DDoS Scrubber, or QoS
 * requires ZERO changes to the packet forwarding loop.
 */
export class PipelineRegistry {
  private stages = new Map<string, PipelineStage>();
  private customDevices = new Map<string, CustomDeviceDefinition>();

  constructor() {
    this.registerStage(l2VlanDaiStage);
    this.registerStage(dnatPreroutingStage);
    this.registerStage(conntrackAclStage);
    this.registerStage(lpmRoutingStage);
    this.registerStage(natPatStage);
    this.registerStage(vpnCryptoStage);
    this.registerStage(appServiceStage);
    this.registerStage(sandboxScriptStage);
    this.registerStage(ipsSpanStage);
    this.registerStage(linkQueueStage);
  }

  registerStage(stage: PipelineStage): void {
    this.stages.set(stage.id, stage);
  }

  registerCustomDevice(def: CustomDeviceDefinition): void {
    this.customDevices.set(def.id, def);
  }

  getCustomDevices(): CustomDeviceDefinition[] {
    return Array.from(this.customDevices.values());
  }

  getCustomDevice(id: string): CustomDeviceDefinition | undefined {
    return this.customDevices.get(id);
  }

  listStageIds(): string[] {
    return Array.from(this.stages.keys());
  }

  getStageIdsForNode(node: HostNode): string[] {
    let base: string[];
    if (Array.isArray(node.customStageIds) && node.customStageIds.length > 0) {
      base = node.customStageIds;
    } else if (node.customDeviceTypeId && this.customDevices.has(node.customDeviceTypeId)) {
      base = this.customDevices.get(node.customDeviceTypeId)!.stageIds;
    } else {
      base = DEFAULT_DEVICE_STAGES[node.type] || ['lpm_routing', 'link_queue'];
    }
    if (base.includes('nat_pat') && !base.includes('dnat_prerouting')) {
      base = ['dnat_prerouting', ...base];
    }
    if (node.microScript && node.microScript.trim() && !base.includes('custom_script')) {
      return [...base, 'custom_script'];
    }
    return base;
  }

  /** Execute all stages bound to `node` in ascending priority order. */
  executeNodePipeline(node: HostNode, ctx: PacketContext, world: SimWorld): StageOutcome {
    const ids = this.getStageIdsForNode(node);
    const ordered = ids
      .map((id) => this.stages.get(id))
      .filter((s): s is PipelineStage => Boolean(s))
      .sort((a, b) => a.priority - b.priority);

    const prevRedirect = ctx.redirectedTargetId;
    for (const stage of ordered) {
      const outcome = stage.process(ctx, world);
      if (outcome !== 'continue') {
        return outcome;
      }
    }
    if (ctx.redirectedTargetId && ctx.redirectedTargetId !== prevRedirect) {
      return 'redirect';
    }
    return 'continue';
  }

  /** Alias for `executeNodePipeline` */
  run(ctx: PacketContext, world: SimWorld, node: HostNode): StageOutcome {
    return this.executeNodePipeline(node, ctx, world);
  }

  /**
   * Walks a full planned path (`pathNodeIds` & `pathLinkIds`) hop-by-hop through the 8-stage pipeline.
   * Handles multi-NIC ingress/egress resolution, link congestion TAIL_DROP, PKI verification,
   * stateful Conntrack/ACL, custom WAF/IDS rules, honeypot redirection, CDN hits, and L7 auto-replies.
   */
  runPath(
    ctx: PacketContext,
    world: SimWorld,
    pathNodeIds: string[],
    pathLinkIds: string[]
  ): PathPipelineResult {
    const nodeMap = new Map(world.nodes.map((n) => [n.id, n]));
    const linkMap = new Map(world.links.map((l) => [l.id, l]));
    const traversed: string[] = [];

    for (let hop = 0; hop < pathNodeIds.length; hop++) {
      const nid = pathNodeIds[hop];
      if (!nid) continue;
      const hopNode = nodeMap.get(nid);
      if (!hopNode) continue;

      traversed.push(nid);
      ctx.currentNodeId = nid;

      const inLinkId = hop > 0 ? pathLinkIds[hop - 1] : undefined;
      const outLinkId = hop < pathLinkIds.length ? pathLinkIds[hop] : undefined;
      ctx.remainingPath = pathNodeIds.slice(hop + 1);
      ctx.ingressIf = resolveBoundInterface(hopNode, inLinkId, world);
      ctx.egressIf = resolveBoundInterface(hopNode, outLinkId, world);
      ctx.currentLink = outLinkId ? linkMap.get(outLinkId) : undefined;

      // On the source hop, check egress interface UP/DOWN, outbound ACLs, VPN encap (if VPN GW), and egress queue.
      if (hop === 0) {
        if (ctx.egressIf?.status === 'DOWN') {
          ctx.dropReason = `INTERFACE_DOWN: ${hopNode.name}/${ctx.egressIf.id} egress interface is DOWN`;
          ctx.droppedByNodeId = hopNode.id;
          return {
            outcome: 'drop',
            traversedNodeIds: traversed,
            finalHopIndex: hop,
            droppedByNodeId: ctx.droppedByNodeId,
            dropReason: ctx.dropReason,
            cdnHit: false,
            extraLatencyMs: ctx.extraLatencyMs,
            trace: ctx.trace,
            spanMirroredPackets: world.spanMirroredPackets,
            natDirtyNodeIds: world.natDirtyNodeIds ?? new Set<string>(),
          };
        }
        if (hopNode.firewallRules.some((r) => r.enabled && r.direction === 'OUT')) {
          const aclOut = conntrackAclStage.process(ctx, world);
          if (aclOut === 'drop') {
            return {
              outcome: 'drop',
              traversedNodeIds: traversed,
              finalHopIndex: hop,
              droppedByNodeId: ctx.droppedByNodeId || hopNode.id,
              dropReason: ctx.dropReason,
              cdnHit: false,
              extraLatencyMs: ctx.extraLatencyMs,
              trace: ctx.trace,
              spanMirroredPackets: world.spanMirroredPackets,
              natDirtyNodeIds: world.natDirtyNodeIds ?? new Set<string>(),
            };
          }
        }
        if (hopNode.type === 'vpn_gateway' || (hopNode.overlayTunnels && hopNode.overlayTunnels.length > 0)) {
          vpnCryptoStage.process(ctx, world);
        }
        const qOutcome = linkQueueStage.process(ctx, world);
        if (qOutcome === 'drop') {
          return {
            outcome: 'drop',
            traversedNodeIds: traversed,
            finalHopIndex: hop,
            droppedByNodeId: ctx.droppedByNodeId || hopNode.id,
            dropReason: ctx.dropReason,
            cdnHit: false,
            extraLatencyMs: ctx.extraLatencyMs,
            trace: ctx.trace,
            spanMirroredPackets: world.spanMirroredPackets,
            natDirtyNodeIds: world.natDirtyNodeIds ?? new Set<string>(),
          };
        }
        continue;
      }

      const outcome = this.executeNodePipeline(hopNode, ctx, world);
      if (outcome === 'drop' || outcome === 'consume' || outcome === 'redirect') {
        return {
          outcome,
          traversedNodeIds: traversed,
          finalHopIndex: hop,
          droppedByNodeId: ctx.droppedByNodeId,
          dropReason: ctx.dropReason,
          redirectedTargetId: ctx.redirectedTargetId,
          quarantineSrcIp: ctx.quarantineSrcIp,
          cdnHit: Boolean(ctx.cdnHit),
          extraLatencyMs: ctx.extraLatencyMs,
          trace: ctx.trace,
          generatedResponse: ctx.generatedResponse,
            spanMirroredPackets: world.spanMirroredPackets,
            natDirtyNodeIds: world.natDirtyNodeIds ?? new Set<string>(),
        };
      }
    }

    return {
      outcome: 'continue',
      traversedNodeIds: traversed,
      finalHopIndex: Math.max(0, traversed.length - 1),
      cdnHit: Boolean(ctx.cdnHit),
      extraLatencyMs: ctx.extraLatencyMs,
      trace: ctx.trace,
      generatedResponse: ctx.generatedResponse,
      spanMirroredPackets: world.spanMirroredPackets,
      natDirtyNodeIds: world.natDirtyNodeIds ?? new Set<string>(),
    };
  }
}

export const defaultPipelineRegistry = new PipelineRegistry();
