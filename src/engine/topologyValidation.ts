import { DEVICE_CATALOG, MEDIUM_CATALOG, WALL_CATALOG } from './catalog';
import { parseCidr } from './subnet';
import { migrateTopologyToV5 } from './migrations';
import { validateNodeProgramCode } from './nodeRuntime/sandboxExecutor';
import {
  isValidIconDataUrl,
  validateNodeSecurityFields,
  validateScenarioAutomation,
} from './topologySecurityValidation';
import type { NodeProgramSpec } from './nodeRuntime/types';
import {
  CustomMissionSpec,
  ExtensionPack,
  HostNode,
  NetworkLink,
  RfWall,
  ScenarioTrigger,
  SubnetZone,
  TopologyAssertion,
  TrafficFlowSpec,
} from './types';

export const BUILTIN_PIPELINE_STAGE_IDS = new Set<string>([
  'l2_vlan_dai',
  'conntrack_acl',
  'lpm_routing',
  'nat_pat',
  'vpn_crypto',
  'app_service',
  'custom_script',
  'ips_span',
  'link_queue',
]);

export interface ValidatedTopologyPayload {
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  customMissions: CustomMissionSpec[];
  triggers: ScenarioTrigger[];
  assertions: TopologyAssertion[];
  flows: TrafficFlowSpec[];
  nodePrograms?: Record<string, NodeProgramSpec>;
}

const VALID_DEVICE_TYPES = new Set<string>(Object.keys(DEVICE_CATALOG));
const VALID_MEDIUM_TYPES = new Set<string>(Object.keys(MEDIUM_CATALOG));
const VALID_WALL_MATERIALS = new Set<string>(Object.keys(WALL_CATALOG));

function isValidIpv4(ip: unknown): ip is string {
  if (typeof ip !== 'string') return false;
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

function isFiniteCoord(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Strict runtime schema validation for imported JSON topologies.
 * Prevents renderer crashes caused by unknown catalog enums, NaN/Infinity coordinates,
 * invalid CIDR blocks, duplicate IDs, or dangling node/subnet references.
 */
export function validateTopologyPayload(
  raw: unknown
): { ok: true; data: ValidatedTopologyPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Top-level JSON must be an object' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.subnets) || !Array.isArray(obj.nodes) || !Array.isArray(obj.links)) {
    return { ok: false, error: 'Missing required array fields: subnets / nodes / links' };
  }

  // 1. Subnets validation (ID uniqueness, valid CIDR, finite optional fields)
  const subnetIds = new Set<string>();
  for (let i = 0; i < obj.subnets.length; i++) {
    const s = obj.subnets[i] as Partial<SubnetZone>;
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !s.id.trim()) {
      return { ok: false, error: `subnets[${i}] is missing a valid id` };
    }
    if (subnetIds.has(s.id)) {
      return { ok: false, error: `Duplicate subnet id: ${s.id}` };
    }
    if (typeof s.cidr !== 'string' || !parseCidr(s.cidr)) {
      return { ok: false, error: `Subnet ${s.id} has invalid CIDR: ${String(s.cidr)}` };
    }
    if (s.gateway !== undefined && s.gateway !== '' && !isValidIpv4(s.gateway)) {
      return { ok: false, error: `Subnet ${s.id} has invalid gateway IP: ${String(s.gateway)}` };
    }
    if (s.vlanId !== undefined && (!isFiniteCoord(s.vlanId) || s.vlanId < 1 || s.vlanId > 4094)) {
      return { ok: false, error: `Subnet ${s.id} has invalid VLAN ID: ${String(s.vlanId)}` };
    }
    if ([s.x, s.y, s.width, s.height].some(v => v !== undefined) &&
        (![s.x, s.y, s.width, s.height].every(Number.isFinite) || !(Number(s.width) > 0 && Number(s.height) > 0))) {
      return { ok: false, error: 'Invalid subnet coordinates or dimensions' };
    }
    subnetIds.add(s.id);
  }

  // 2. Nodes validation (DEVICE_CATALOG whitelist, finite x/y, valid IPv4 & CIDR, unique ID)
  const nodeIds = new Set<string>();
  for (let i = 0; i < obj.nodes.length; i++) {
    const hn = obj.nodes[i] as Partial<HostNode>;
    if (!hn || typeof hn !== 'object') {
      return { ok: false, error: `nodes[${i}] must be an object` };
    }
    if (typeof hn.id !== 'string' || !hn.id.trim() || typeof hn.name !== 'string' || !hn.name.trim()) {
      return { ok: false, error: `nodes[${i}] is missing a valid id or name` };
    }
    if (nodeIds.has(hn.id)) {
      return { ok: false, error: `Duplicate device id: ${hn.id}` };
    }
    if (typeof hn.type !== 'string' || !VALID_DEVICE_TYPES.has(hn.type)) {
      return { ok: false, error: `Device ${hn.id} has unsupported type: ${String(hn.type)}` };
    }
    if (!isFiniteCoord(hn.x) || !isFiniteCoord(hn.y)) {
      return { ok: false, error: `Device ${hn.id} has non-finite coordinates (NaN/Infinity)` };
    }
    if (!isValidIpv4(hn.ip)) {
      return { ok: false, error: `Device ${hn.id} has invalid IPv4 address: ${String(hn.ip)}` };
    }
    if (hn.cidr !== undefined && (typeof hn.cidr !== 'string' || !parseCidr(hn.cidr))) {
      return { ok: false, error: `Device ${hn.id} has invalid CIDR: ${String(hn.cidr)}` };
    }
    if (hn.gateway !== undefined && hn.gateway !== '' && !isValidIpv4(hn.gateway)) {
      return { ok: false, error: `Device ${hn.id} has invalid default gateway: ${String(hn.gateway)}` };
    }
    const rawSubnetId = hn.subnetId;
    if (rawSubnetId !== undefined && (typeof rawSubnetId !== 'string' || !subnetIds.has(rawSubnetId))) {
      return { ok: false, error: `Device ${hn.id} references an invalid subnetId` };
    }
    if (hn.wirelessRadius !== undefined && (!isFiniteCoord(hn.wirelessRadius) || hn.wirelessRadius < 0)) {
      return { ok: false, error: `Device ${hn.id} has invalid wirelessRadius` };
    }
    if (hn.vlanId !== undefined && (!isFiniteCoord(hn.vlanId) || hn.vlanId < 1 || hn.vlanId > 4094)) {
      return { ok: false, error: `Device ${hn.id} has invalid VLAN ID` };
    }
    if (hn.interfaces !== undefined) {
      if (!Array.isArray(hn.interfaces)) {
        return { ok: false, error: `Device ${hn.id} interfaces must be an array` };
      }
      for (const nic of hn.interfaces) {
        if (
          !nic ||
          typeof nic !== 'object' ||
          typeof nic.id !== 'string' ||
          !isValidIpv4(nic.ip) ||
          !parseCidr(nic.cidr)
        ) {
          return { ok: false, error: `Device ${hn.id} has invalid multi-NIC interface configuration` };
        }
        if (nic.mtu !== undefined && (!isFiniteCoord(nic.mtu) || nic.mtu < 576 || nic.mtu > 9216)) {
          return { ok: false, error: `Device ${hn.id} interface ${nic.id} MTU is out of range` };
        }
      }
    }
    const secErr = validateNodeSecurityFields(hn);
    if (secErr) return { ok: false, error: secErr };
    nodeIds.add(hn.id);
  }

  // 3. Links validation (valid endpoints, MEDIUM_CATALOG whitelist, finite metrics)
  const linkIds = new Set<string>();
  for (let i = 0; i < obj.links.length; i++) {
    const lk = obj.links[i] as Partial<NetworkLink>;
    if (!lk || typeof lk !== 'object' || typeof lk.id !== 'string' || !lk.id.trim()) {
      return { ok: false, error: `links[${i}] is missing a valid id` };
    }
    if (linkIds.has(lk.id)) {
      return { ok: false, error: `Duplicate link id: ${lk.id}` };
    }
    if (typeof lk.sourceId !== 'string' || typeof lk.targetId !== 'string') {
      return { ok: false, error: `Link ${lk.id} is missing sourceId or targetId` };
    }
    if (!nodeIds.has(lk.sourceId) || !nodeIds.has(lk.targetId)) {
      return { ok: false, error: `Link ${lk.id} references a non-existent node` };
    }
    if (lk.sourceId === lk.targetId) {
      return { ok: false, error: `Link ${lk.id} cannot connect a node to itself` };
    }
    if (typeof lk.medium !== 'string' || !VALID_MEDIUM_TYPES.has(lk.medium)) {
      return { ok: false, error: `Link ${lk.id} has unsupported medium type: ${String(lk.medium)}` };
    }
    if (lk.bandwidthMbps !== undefined && (!isFiniteCoord(lk.bandwidthMbps) || lk.bandwidthMbps <= 0)) {
      return { ok: false, error: `Link ${lk.id} has invalid bandwidthMbps` };
    }
    if (lk.latencyMs !== undefined && (!isFiniteCoord(lk.latencyMs) || lk.latencyMs < 0)) {
      return { ok: false, error: `Link ${lk.id} has invalid latencyMs` };
    }
    if (lk.lossRate !== undefined && (!isFiniteCoord(lk.lossRate) || lk.lossRate < 0 || lk.lossRate > 1)) {
      return { ok: false, error: `Link ${lk.id} lossRate must be between 0 and 1` };
    }
    if (lk.capacityMbps !== undefined && (!isFiniteCoord(lk.capacityMbps) || lk.capacityMbps <= 0)) {
      return { ok: false, error: `Link ${lk.id} has invalid capacityMbps` };
    }
    if (lk.ospfCost !== undefined && (!isFiniteCoord(lk.ospfCost) || lk.ospfCost < 1 || lk.ospfCost > 65535)) {
      return { ok: false, error: `Link ${lk.id} has invalid ospfCost` };
    }
    linkIds.add(lk.id);
  }

  // 4. Walls validation (WALL_CATALOG whitelist + finite coordinates)
  let walls: RfWall[] = [];
  if (obj.walls !== undefined) {
    if (!Array.isArray(obj.walls)) {
      return { ok: false, error: 'walls field must be an array' };
    }
    const wallIds = new Set<string>();
    for (let i = 0; i < obj.walls.length; i++) {
      const w = obj.walls[i] as Partial<RfWall>;
      if (!w || typeof w !== 'object' || typeof w.id !== 'string' || !w.id.trim()) {
        return { ok: false, error: `walls[${i}] is missing a valid id` };
      }
      if (wallIds.has(w.id)) {
        return { ok: false, error: `Duplicate wall id: ${w.id}` };
      }
      wallIds.add(w.id);
      if (typeof w.material !== 'string' || !VALID_WALL_MATERIALS.has(w.material)) {
        return { ok: false, error: `Wall ${w.id} has unsupported material: ${String(w.material)}` };
      }
      if (!isFiniteCoord(w.x1) || !isFiniteCoord(w.y1) || !isFiniteCoord(w.x2) || !isFiniteCoord(w.y2)) {
        return { ok: false, error: `Wall ${w.id} has non-finite coordinates (NaN/Infinity)` };
      }
      if (w.attenuationDb !== undefined && (!isFiniteCoord(w.attenuationDb) || w.attenuationDb < 0 || w.attenuationDb > 200)) {
        return { ok: false, error: `Wall ${w.id} has invalid attenuationDb` };
      }
    }
    walls = obj.walls as RfWall[];
  }

  // 5. Custom Missions validation
  let customMissions: CustomMissionSpec[] = [];
  if (obj.customMissions !== undefined) {
    if (!Array.isArray(obj.customMissions)) {
      return { ok: false, error: 'customMissions field must be an array' };
    }
    for (let i = 0; i < obj.customMissions.length; i++) {
      const m = obj.customMissions[i] as Partial<CustomMissionSpec>;
      if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !Array.isArray(m.rules)) {
        return { ok: false, error: `customMissions[${i}] has invalid structure` };
      }
    }
    customMissions = obj.customMissions as CustomMissionSpec[];
  }

  const autoErr = validateScenarioAutomation(obj);
  if (autoErr) return { ok: false, error: autoErr };

  const migrated = migrateTopologyToV5({
    subnets: obj.subnets as SubnetZone[],
    nodes: obj.nodes as HostNode[],
    links: obj.links as NetworkLink[],
    walls,
    customMissions,
    triggers: Array.isArray(obj.triggers) ? (obj.triggers as ScenarioTrigger[]) : [],
    assertions: Array.isArray(obj.assertions) ? (obj.assertions as TopologyAssertion[]) : [],
    flows: Array.isArray(obj.flows) ? (obj.flows as TrafficFlowSpec[]) : [],
  });

  let nodePrograms: Record<string, NodeProgramSpec> | undefined;
  if (obj.nodePrograms && typeof obj.nodePrograms === 'object' && !Array.isArray(obj.nodePrograms)) {
    const validatedPrograms: Record<string, NodeProgramSpec> = Object.create(null);
    for (const [nid, rawProg] of Object.entries(obj.nodePrograms as Record<string, unknown>)) {
      if (nid === '__proto__' || nid === 'constructor' || nid === 'prototype') continue;
      if (!rawProg || typeof rawProg !== 'object' || Array.isArray(rawProg)) continue;
      const p = rawProg as Partial<NodeProgramSpec>;
      if (typeof p.code !== 'string') continue;
      const codeCheck = validateNodeProgramCode(p.code);
      if (!codeCheck.ok) {
        return { ok: false, error: `nodePrograms[${nid}] failed sandbox security check: ${codeCheck.error}` };
      }
      validatedPrograms[nid] = {
        name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 64) : `${nid}-app`,
        code: p.code,
        enabled: p.enabled !== false,
        tickMs: Number.isFinite(p.tickMs) ? Math.max(0, Math.min(60000, Number(p.tickMs))) : 400,
        env: p.env && typeof p.env === 'object' && !Array.isArray(p.env) ? (p.env as Record<string, unknown>) : undefined,
      };
    }
    if (Object.keys(validatedPrograms).length > 0) nodePrograms = { ...validatedPrograms };
  }

  return {
    ok: true,
    data: {
      subnets: migrated.subnets,
      nodes: migrated.nodes,
      links: migrated.links,
      walls: migrated.walls,
      customMissions: migrated.customMissions,
      triggers: migrated.triggers,
      assertions: migrated.assertions,
      flows: migrated.flows,
      nodePrograms,
    },
  };
}

/**
 * Strict security validation for Zero-Code JSON Extension Packs (.netsketch-pack.json).
 * Whitelists device base types & pipeline stage IDs; blocks script injection or javascript: URIs.
 */
export function validateExtensionPack(
  raw: unknown
): { ok: true; data: ExtensionPack } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Extension pack JSON must be an object' };
  }
  const p = raw as Partial<ExtensionPack>;
  if (p.schema !== 'netsketch-pack/v1') {
    return { ok: false, error: 'Extension pack schema must be netsketch-pack/v1' };
  }
  if (typeof p.id !== 'string' || !p.id.trim() || typeof p.name !== 'string' || !p.name.trim()) {
    return { ok: false, error: 'Extension pack is missing a valid id or name' };
  }
  if (p.devices !== undefined) {
    if (!Array.isArray(p.devices)) return { ok: false, error: 'devices must be an array' };
    for (const d of p.devices) {
      if (
        !d ||
        typeof d !== 'object' ||
        typeof d.id !== 'string' ||
        !d.id.trim() ||
        typeof d.label !== 'string'
      ) {
        return { ok: false, error: 'Extension pack contains an invalid custom device definition' };
      }
      if (!VALID_DEVICE_TYPES.has(d.baseType)) {
        return { ok: false, error: `Custom device ${d.id} references unknown baseType: ${String(d.baseType)}` };
      }
      if (!Array.isArray(d.stageIds) || d.stageIds.some((sid) => !BUILTIN_PIPELINE_STAGE_IDS.has(sid))) {
        return { ok: false, error: `Custom device ${d.id} contains a pipeline stage not in the allowlist` };
      }
      if (d.iconDataUrl !== undefined) {
        if (!isValidIconDataUrl(d.iconDataUrl)) {
          return {
            ok: false,
            error: `Custom device ${d.id} icon must be a safe png/jpeg/webp Base64 DataURL <= 256 KB`,
          };
        }
      }
    }
  }
  const rawPack = p as Partial<ExtensionPack> & { presets?: ExtensionPack['scenarios'] };
  const rawScenarios = p.scenarios ?? rawPack.presets;
  let validatedScenarios: ExtensionPack['scenarios'];
  if (rawScenarios !== undefined) {
    if (!Array.isArray(rawScenarios)) return { ok: false, error: 'scenarios must be an array' };
    validatedScenarios = [];
    for (const sc of rawScenarios) {
      const check = validateTopologyPayload(sc);
      if (!check.ok) return { ok: false, error: `Extension pack scenario ${String(sc?.id)} validation failed: ${check.error}` };
      validatedScenarios.push({ id: sc.id, name: sc.name, subtitle: sc.subtitle, description: sc.description, ...check.data });
    }
  }
  let validatedPrefabs: ExtensionPack['prefabs'];
  if (p.prefabs !== undefined) {
    if (!Array.isArray(p.prefabs)) return { ok: false, error: 'prefabs must be an array' };
    validatedPrefabs = [];
    for (const pf of p.prefabs) {
      if (!pf || typeof pf !== 'object' || pf.schema !== 'netsketch-prefab/v1' || typeof pf.id !== 'string' || !pf.id.trim()) {
        return { ok: false, error: 'Extension pack contains an invalid prefab header' };
      }
      const check = validateTopologyPayload({
        subnets: pf.subnets,
        nodes: pf.nodes,
        links: pf.links,
        walls: pf.walls,
        nodePrograms: pf.nodePrograms,
      });
      if (!check.ok) {
        return { ok: false, error: `Extension pack prefab ${pf.id} validation failed: ${check.error}` };
      }
      validatedPrefabs.push({
        ...pf,
        subnets: check.data.subnets,
        nodes: check.data.nodes,
        links: check.data.links,
        walls: check.data.walls,
        nodePrograms: check.data.nodePrograms,
      });
    }
  }
  return {
    ok: true,
    data: {
      ...p,
      ...(validatedScenarios !== undefined ? { scenarios: validatedScenarios } : {}),
      ...(validatedPrefabs !== undefined ? { prefabs: validatedPrefabs } : {}),
    } as ExtensionPack,
  };
}
