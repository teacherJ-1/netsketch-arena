import {
  HostNode,
  NetworkInterface,
  NetworkLink,
  RfWall,
  ScenarioTrigger,
  SubnetZone,
  TopologyAssertion,
  TrafficFlowSpec,
  CustomMissionSpec,
} from './types';

export interface MigratedV5Topology {
  version: 5;
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  customMissions: CustomMissionSpec[];
  triggers: ScenarioTrigger[];
  assertions: TopologyAssertion[];
  flows: TrafficFlowSpec[];
}

/**
 * Ensure a HostNode has at least interfaces[0] ('eth0') populated from its primary fields,
 * preserving full backward compatibility while enabling multi-NIC routers & firewalls.
 */
export function ensureNodeInterfaces(node: HostNode): HostNode {
  const hasInterfaces = Array.isArray(node.interfaces) && node.interfaces.length > 0;
  const interfaces: NetworkInterface[] = hasInterfaces
    ? node.interfaces!.map((nic, idx) => ({
        id: nic.id || `eth${idx}`,
        name: nic.name || `eth${idx}`,
        mac: nic.mac || node.mac,
        ip: nic.ip || node.ip,
        cidr: nic.cidr || node.cidr,
        vlanId: typeof nic.vlanId === 'number' ? nic.vlanId : node.vlanId,
        portMode: nic.portMode === 'trunk' ? 'trunk' : 'access',
        allowedVlans: Array.isArray(nic.allowedVlans) ? nic.allowedVlans : undefined,
        inboundAclIds: Array.isArray(nic.inboundAclIds) ? nic.inboundAclIds : undefined,
        outboundAclIds: Array.isArray(nic.outboundAclIds) ? nic.outboundAclIds : undefined,
        mtu: typeof nic.mtu === 'number' && Number.isFinite(nic.mtu) && nic.mtu >= 576 ? nic.mtu : 1500,
        capacityMbps:
          typeof nic.capacityMbps === 'number' && Number.isFinite(nic.capacityMbps) && nic.capacityMbps > 0
            ? nic.capacityMbps
            : undefined,
        status: nic.status === 'DOWN' ? 'DOWN' : nic.status === 'UP' ? 'UP' : undefined,
      }))
    : [
        {
          id: 'eth0',
          name: 'eth0',
          mac: node.mac,
          ip: node.ip,
          cidr: node.cidr,
          vlanId: node.vlanId,
          portMode: 'access',
          mtu: 1500,
        },
      ];

  return {
    ...node,
    routes: Array.isArray(node.routes) ? node.routes : [],
    firewallRules: Array.isArray(node.firewallRules) ? node.firewallRules : [],
    services: Array.isArray(node.services) ? node.services : [],
    arpTable: Array.isArray(node.arpTable) ? node.arpTable : [],
    logs: Array.isArray(node.logs) ? node.logs : [],
    interfaces,
    conntrack: Array.isArray(node.conntrack) ? node.conntrack : [],
  };
}

/**
 * Lossless migration from v1/v2/saved topologies & presets to schema.
 * Never mutates input; guarantees every node has valid `interfaces[]` and `conntrack[]`,
 * and every link has a finite `capacityMbps`.
 */
export function migrateTopologyToV5(raw: {
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls?: RfWall[];
  customMissions?: CustomMissionSpec[];
  triggers?: ScenarioTrigger[];
  assertions?: TopologyAssertion[];
  flows?: TrafficFlowSpec[];
}): MigratedV5Topology {
  const nodes = (raw.nodes || []).map((n) => ensureNodeInterfaces(n));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const links = (raw.links || []).map((l) => {
    const src = nodeMap.get(l.sourceId);
    const dst = nodeMap.get(l.targetId);
    return {
      ...l,
      sourceIfId: l.sourceIfId || src?.interfaces?.[0]?.id || 'eth0',
      targetIfId: l.targetIfId || dst?.interfaces?.[0]?.id || 'eth0',
      capacityMbps:
        typeof l.capacityMbps === 'number' && Number.isFinite(l.capacityMbps) && l.capacityMbps > 0
          ? l.capacityMbps
          : Math.max(1, l.bandwidthMbps || 100),
      currentLoadMbps:
        typeof l.currentLoadMbps === 'number' && Number.isFinite(l.currentLoadMbps) ? l.currentLoadMbps : 0,
      queueDropRate:
        typeof l.queueDropRate === 'number' && Number.isFinite(l.queueDropRate) ? l.queueDropRate : 0,
    };
  });

  return {
    version: 5,
    subnets: raw.subnets || [],
    nodes,
    links,
    walls: raw.walls || [],
    customMissions: raw.customMissions || [],
    triggers: Array.isArray(raw.triggers) ? raw.triggers : [],
    assertions: Array.isArray(raw.assertions) ? raw.assertions : [],
    flows: Array.isArray(raw.flows) ? raw.flows : [],
  };
}
