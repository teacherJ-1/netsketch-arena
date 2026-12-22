import { DEVICE_CATALOG, MEDIUM_CATALOG, WALL_CATALOG } from './catalog';
import { parseCidr } from './subnet';
import { migrateTopologyToV5 } from './migrations';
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
    return { ok: false, error: '顶层 JSON 必须是对象' };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.subnets) || !Array.isArray(obj.nodes) || !Array.isArray(obj.links)) {
    return { ok: false, error: '缺少必需数组字段: subnets / nodes / links' };
  }

  // 1. Subnets validation (ID uniqueness, valid CIDR, finite optional fields)
  const subnetIds = new Set<string>();
  for (let i = 0; i < obj.subnets.length; i++) {
    const s = obj.subnets[i] as Partial<SubnetZone>;
    if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !s.id.trim()) {
      return { ok: false, error: `subnets[${i}] 缺少有效 id` };
    }
    if (subnetIds.has(s.id)) {
      return { ok: false, error: `subnets 中存在重复 id: ${s.id}` };
    }
    if (typeof s.cidr !== 'string' || !parseCidr(s.cidr)) {
      return { ok: false, error: `子网 ${s.id} 的 CIDR 无效: ${String(s.cidr)}` };
    }
    if (s.gateway !== undefined && s.gateway !== '' && !isValidIpv4(s.gateway)) {
      return { ok: false, error: `子网 ${s.id} 的网关 IP 无效: ${String(s.gateway)}` };
    }
    if (s.vlanId !== undefined && (!isFiniteCoord(s.vlanId) || s.vlanId < 1 || s.vlanId > 4094)) {
      return { ok: false, error: `子网 ${s.id} 的 VLAN ID 无效: ${String(s.vlanId)}` };
    }
    if ([s.x, s.y, s.width, s.height].some(v => v !== undefined) &&
        (![s.x, s.y, s.width, s.height].every(Number.isFinite) || !(Number(s.width) > 0 && Number(s.height) > 0))) {
      return { ok: false, error: '无效子网坐标或尺寸' };
    }
    subnetIds.add(s.id);
  }

  // 2. Nodes validation (DEVICE_CATALOG whitelist, finite x/y, valid IPv4 & CIDR, unique ID)
  const nodeIds = new Set<string>();
  for (let i = 0; i < obj.nodes.length; i++) {
    const hn = obj.nodes[i] as Partial<HostNode>;
    if (!hn || typeof hn !== 'object') {
      return { ok: false, error: `nodes[${i}] 必须是对象` };
    }
    if (typeof hn.id !== 'string' || !hn.id.trim() || typeof hn.name !== 'string' || !hn.name.trim()) {
      return { ok: false, error: `nodes[${i}] 缺少有效的 id 或 name` };
    }
    if (nodeIds.has(hn.id)) {
      return { ok: false, error: `nodes 中存在重复设备 id: ${hn.id}` };
    }
    if (typeof hn.type !== 'string' || !VALID_DEVICE_TYPES.has(hn.type)) {
      return { ok: false, error: `设备 ${hn.id} 的类型不受支持: ${String(hn.type)}` };
    }
    if (!isFiniteCoord(hn.x) || !isFiniteCoord(hn.y)) {
      return { ok: false, error: `设备 ${hn.id} 的坐标包含非有限数值 (NaN/Infinity)` };
    }
    if (!isValidIpv4(hn.ip)) {
      return { ok: false, error: `设备 ${hn.id} 的 IPv4 地址无效: ${String(hn.ip)}` };
    }
    if (hn.cidr !== undefined && (typeof hn.cidr !== 'string' || !parseCidr(hn.cidr))) {
      return { ok: false, error: `设备 ${hn.id} 的 CIDR 无效: ${String(hn.cidr)}` };
    }
    if (hn.gateway !== undefined && hn.gateway !== '' && !isValidIpv4(hn.gateway)) {
      return { ok: false, error: `设备 ${hn.id} 的默认网关无效: ${String(hn.gateway)}` };
    }
    const rawSubnetId = hn.subnetId;
    if (rawSubnetId !== undefined && (typeof rawSubnetId !== 'string' || !subnetIds.has(rawSubnetId))) {
      return { ok: false, error: `设备 ${hn.id} 引用了无效 subnetId` };
    }
    if (hn.wirelessRadius !== undefined && (!isFiniteCoord(hn.wirelessRadius) || hn.wirelessRadius < 0)) {
      return { ok: false, error: `设备 ${hn.id} 的无线半径无效` };
    }
    if (hn.vlanId !== undefined && (!isFiniteCoord(hn.vlanId) || hn.vlanId < 1 || hn.vlanId > 4094)) {
      return { ok: false, error: `设备 ${hn.id} 的 VLAN ID 无效` };
    }
    if (hn.interfaces !== undefined) {
      if (!Array.isArray(hn.interfaces)) {
        return { ok: false, error: `设备 ${hn.id} 的 interfaces 必须是数组` };
      }
      for (const nic of hn.interfaces) {
        if (
          !nic ||
          typeof nic !== 'object' ||
          typeof nic.id !== 'string' ||
          !isValidIpv4(nic.ip) ||
          !parseCidr(nic.cidr)
        ) {
          return { ok: false, error: `设备 ${hn.id} 包含无效的多网卡接口配置` };
        }
        if (nic.mtu !== undefined && (!isFiniteCoord(nic.mtu) || nic.mtu < 576 || nic.mtu > 9216)) {
          return { ok: false, error: `设备 ${hn.id} 接口 ${nic.id} 的 MTU 越界` };
        }
      }
    }
    nodeIds.add(hn.id);
  }

  // 3. Links validation (valid endpoints, MEDIUM_CATALOG whitelist, finite metrics)
  const linkIds = new Set<string>();
  for (let i = 0; i < obj.links.length; i++) {
    const lk = obj.links[i] as Partial<NetworkLink>;
    if (!lk || typeof lk !== 'object' || typeof lk.id !== 'string' || !lk.id.trim()) {
      return { ok: false, error: `links[${i}] 缺少有效 id` };
    }
    if (linkIds.has(lk.id)) {
      return { ok: false, error: `links 中存在重复链路 id: ${lk.id}` };
    }
    if (typeof lk.sourceId !== 'string' || typeof lk.targetId !== 'string') {
      return { ok: false, error: `链路 ${lk.id} 缺少 sourceId 或 targetId` };
    }
    if (!nodeIds.has(lk.sourceId) || !nodeIds.has(lk.targetId)) {
      return { ok: false, error: `链路 ${lk.id} 引用了不存在的节点` };
    }
    if (lk.sourceId === lk.targetId) {
      return { ok: false, error: `链路 ${lk.id} 不能自环连接到同一节点` };
    }
    if (typeof lk.medium !== 'string' || !VALID_MEDIUM_TYPES.has(lk.medium)) {
      return { ok: false, error: `链路 ${lk.id} 的介质类型不受支持: ${String(lk.medium)}` };
    }
    if (lk.bandwidthMbps !== undefined && (!isFiniteCoord(lk.bandwidthMbps) || lk.bandwidthMbps <= 0)) {
      return { ok: false, error: `链路 ${lk.id} 的带宽数值无效` };
    }
    if (lk.latencyMs !== undefined && (!isFiniteCoord(lk.latencyMs) || lk.latencyMs < 0)) {
      return { ok: false, error: `链路 ${lk.id} 的时延数值无效` };
    }
    if (lk.lossRate !== undefined && (!isFiniteCoord(lk.lossRate) || lk.lossRate < 0 || lk.lossRate > 1)) {
      return { ok: false, error: `链路 ${lk.id} 的丢包率须在 0~1 之间` };
    }
    linkIds.add(lk.id);
  }

  // 4. Walls validation (WALL_CATALOG whitelist + finite coordinates)
  let walls: RfWall[] = [];
  if (obj.walls !== undefined) {
    if (!Array.isArray(obj.walls)) {
      return { ok: false, error: 'walls 字段必须是数组' };
    }
    for (let i = 0; i < obj.walls.length; i++) {
      const w = obj.walls[i] as Partial<RfWall>;
      if (!w || typeof w !== 'object' || typeof w.id !== 'string' || !w.id.trim()) {
        return { ok: false, error: `walls[${i}] 缺少有效 id` };
      }
      if (typeof w.material !== 'string' || !VALID_WALL_MATERIALS.has(w.material)) {
        return { ok: false, error: `墙体 ${w.id} 的材质不受支持: ${String(w.material)}` };
      }
      if (!isFiniteCoord(w.x1) || !isFiniteCoord(w.y1) || !isFiniteCoord(w.x2) || !isFiniteCoord(w.y2)) {
        return { ok: false, error: `墙体 ${w.id} 的坐标包含非有限数值 (NaN/Infinity)` };
      }
    }
    walls = obj.walls as RfWall[];
  }

  // 5. Custom Missions validation
  let customMissions: CustomMissionSpec[] = [];
  if (obj.customMissions !== undefined) {
    if (!Array.isArray(obj.customMissions)) {
      return { ok: false, error: 'customMissions 字段必须是数组' };
    }
    for (let i = 0; i < obj.customMissions.length; i++) {
      const m = obj.customMissions[i] as Partial<CustomMissionSpec>;
      if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !Array.isArray(m.rules)) {
        return { ok: false, error: `customMissions[${i}] 结构无效` };
      }
    }
    customMissions = obj.customMissions as CustomMissionSpec[];
  }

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
    return { ok: false, error: '扩展包 JSON 必须是对象' };
  }
  const p = raw as Partial<ExtensionPack>;
  if (p.schema !== 'netsketch-pack/v1') {
    return { ok: false, error: '扩展包 schema 必须为 netsketch-pack/v1' };
  }
  if (typeof p.id !== 'string' || !p.id.trim() || typeof p.name !== 'string' || !p.name.trim()) {
    return { ok: false, error: '扩展包缺少有效的 id 或 name' };
  }
  if (p.devices !== undefined) {
    if (!Array.isArray(p.devices)) return { ok: false, error: 'devices 必须是数组' };
    for (const d of p.devices) {
      if (
        !d ||
        typeof d !== 'object' ||
        typeof d.id !== 'string' ||
        !d.id.trim() ||
        typeof d.label !== 'string'
      ) {
        return { ok: false, error: '扩展包包含无效的自定义设备定义' };
      }
      if (!VALID_DEVICE_TYPES.has(d.baseType)) {
        return { ok: false, error: `自定义设备 ${d.id} 引用了未知 baseType: ${String(d.baseType)}` };
      }
      if (!Array.isArray(d.stageIds) || d.stageIds.some((sid) => !BUILTIN_PIPELINE_STAGE_IDS.has(sid))) {
        return { ok: false, error: `自定义设备 ${d.id} 包含未在白名单中的管线阶段` };
      }
      if (d.iconDataUrl !== undefined) {
        if (
          typeof d.iconDataUrl !== 'string' ||
          !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(d.iconDataUrl)
        ) {
          return {
            ok: false,
            error: `自定义设备 ${d.id} 图标必须是安全的 png/jpeg/webp Base64 DataURL（禁止 SVG 脚本与外链）`,
          };
        }
      }
    }
  }
  if (p.scenarios !== undefined) {
    if (!Array.isArray(p.scenarios)) return { ok: false, error: 'scenarios 必须是数组' };
    const scenarios = [];
    for (const sc of p.scenarios) {
      const check = validateTopologyPayload(sc);
      if (!check.ok) return { ok: false, error: `扩展包场景 ${String(sc?.id)} 校验失败: ${check.error}` };
      scenarios.push({ id: sc.id, name: sc.name, subtitle: sc.subtitle, description: sc.description, ...check.data });
    }
    return { ok: true, data: { ...p, scenarios } as ExtensionPack };
  }
  return { ok: true, data: p as ExtensionPack };
}
