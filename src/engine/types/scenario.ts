import type { DeviceType, HostNode, NetworkInterface, NetworkLink, RfWall, SubnetZone } from './topology';
import type { AppProtocol, AttackKind, LinkLoadTelemetry, ScoreState } from './packet';
import type { CryptoAlgorithm, MitmSession } from './security';
import type { NodeProgramSpec } from '../nodeRuntime/types';

export interface NodeCallout {
  id: string;
  nodeId: string;
  text: string;
  tone: 'red' | 'blue' | 'amber' | 'teal';
  expiresAt: number;
}

export interface CustomMissionRule {
  id: string;
  type:
    | 'enc_rate_min'
    | 'zero_plaintext_leak'
    | 'dai_nodes_min'
    | 'no_active_mitm'
    | 'rpki_enabled'
    | 'vpn_tunnel_active'
    | 'rf_wall_placed'
    | 'red_quarantined'
    | 'tcp_handshake_done'
    | 'ospf_converged'
    | 'cdn_hit_done';
  threshold?: number;
  label: string;
}

export interface CustomMissionSpec {
  id: string;
  title: string;
  difficulty: '入门' | '进阶' | '专家';
  briefing: string;
  rules: CustomMissionRule[];
}

export interface ScenarioPreset {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls?: RfWall[];
  customMissions?: CustomMissionSpec[];
  // Composable Chaos Triggers, Universal Assertions & Traffic Flows
  triggers?: ScenarioTrigger[];
  assertions?: TopologyAssertion[];
  flows?: TrafficFlowSpec[];
  nodePrograms?: Record<string, NodeProgramSpec>;
}

export interface TrafficFlowSpec {
  id: string;
  name: string;
  sourceIds: string[];
  targetId: string;
  protocol: AppProtocol;
  dstPort: number;
  rateMbps: number;
  crypto?: CryptoAlgorithm;
  attackKind?: AttackKind;
  active: boolean;
}

export type ScenarioTriggerCondition =
  | { type: 'at_tick'; tick: number }
  | { type: 'on_link_util_above'; linkId: string; threshold: number }
  | { type: 'on_packet_count'; count: number }
  | { type: 'on_node_status'; nodeId: string; status: HostNode['status'] }
  | { type: 'on_trigger_fired'; triggerId: string; delayTicks?: number }
  | {
      type: 'on_packet_match';
      protocol?: AppProtocol;
      payloadContains?: string;
      srcNodeId?: string;
      dstNodeId?: string;
    };

export type ScenarioTriggerAction =
  | { type: 'set_link_active'; linkId: string; active: boolean }
  | { type: 'inject_bgp_announce'; nodeId: string; prefix: string; asPath: number[]; community?: string }
  | {
      type: 'start_flow';
      sourceIds: string[];
      targetId: string;
      protocol: AppProtocol;
      dstPort?: number;
      rateMbps: number;
      attackKind?: AttackKind;
    }
  | { type: 'revoke_cert'; nodeId: string }
  | { type: 'callout'; nodeId: string; text: string; tone: 'red' | 'blue' | 'amber' | 'teal' };

export interface ScenarioTrigger {
  id: string;
  name: string;
  once: boolean;
  fired?: boolean;
  enabled?: boolean;
  when: ScenarioTriggerCondition;
  actions: ScenarioTriggerAction[];
}

export type TopologyAssertion =
  | {
      id: string;
      label: string;
      kind: 'reachable';
      fromId: string;
      toId: string;
      protocol: AppProtocol;
      port?: number;
      maxLatencyMs?: number;
      mustTraverse?: string[];
      mustAvoid?: string[];
    }
  | {
      id: string;
      label: string;
      kind: 'unreachable';
      fromId: string;
      toId: string;
      protocol: AppProtocol;
      port?: number;
    }
  | { id: string; label: string; kind: 'sla_delivery_rate'; minRatio: number }
  | { id: string; label: string; kind: 'link_util_below'; linkId: string; maxRatio: number }
  | { id: string; label: string; kind: 'zero_plaintext_leak' };

export interface AssertionEvalResult {
  assertionId: string;
  label: string;
  passed: boolean;
  detail: string;
  checkedAtTick: number;
}

export interface DvrEvent {
  id: string;
  tick: number;
  timestamp: number;
  kind:
    | 'link_state'
    | 'bgp_announce'
    | 'flow_congestion'
    | 'packet_blocked'
    | 'cert_revoked'
    | 'trigger_fired'
    | 'assertion_flipped'
    | 'callout';
  summary: string;
  payload?: Record<string, unknown>;
}

export interface ArchitecturePrefab {
  schema: 'netsketch-prefab/v1';
  id: string;
  name: string;
  description: string;
  createdAt: number;
  subnets: SubnetZone[];
  nodes: HostNode[]; // relative x/y coords anchored at (0,0)
  links: NetworkLink[];
  walls: RfWall[];
  boundaryNodeIds: string[];
  nodePrograms?: Record<string, NodeProgramSpec>;
}

export interface CustomDeviceDefinition {
  id: string;
  label: string;
  shortLabel: string;
  baseType: DeviceType;
  accentColor: string;
  iconDataUrl?: string;
  description: string;
  stageIds: string[];
  defaultInterfaces?: Partial<NetworkInterface>[];
}

export interface ExtensionPack {
  schema: 'netsketch-pack/v1';
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  devices?: CustomDeviceDefinition[];
  scenarios?: ScenarioPreset[];
  prefabs?: ArchitecturePrefab[];
}

export interface DvrKeyframe {
  tick: number;
  timestamp: number;
  slaDeliveryRate: number;
  linkLoads: Record<string, LinkLoadTelemetry>;
  nodeCpuOverrides: Record<string, number>;
  passedAssertions: number;
  totalAssertions: number;
  activeFlowCount: number;
}

export interface WorkerTelemetryDigest {
  tick: number;
  running: boolean;
  linkLoads: Record<string, LinkLoadTelemetry>;
  nodeCpuOverrides: Record<string, number>;
  assertionResults: AssertionEvalResult[];
  activeFlows: TrafficFlowSpec[];
  firedTriggerIds: string[];
  recentDvrEvents: DvrEvent[];
  dvrTotalEvents: number;
  dvrKeyframes?: DvrKeyframe[];
  slaDeliveryRate: number;
}

export interface SavedScenarioSlot {
  id: string;
  name: string;
  description: string;
  updatedAt: number;
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  mitmSessions?: MitmSession[];
  scores?: ScoreState;
  customMissions?: CustomMissionSpec[];
  triggers?: ScenarioTrigger[];
  assertions?: TopologyAssertion[];
  flows?: TrafficFlowSpec[];
  nodePrograms?: Record<string, NodeProgramSpec>;
}

export interface AutosaveSnapshot {
  version: number;
  savedAt: number;
  activePresetId: string;
  activeSaveId?: string | null;
  activeSaveName?: string;
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  mitmSessions: MitmSession[];
  scores: ScoreState;
  customMissions?: CustomMissionSpec[];
  triggers?: ScenarioTrigger[];
  assertions?: TopologyAssertion[];
  flows?: TrafficFlowSpec[];
  nodePrograms?: Record<string, NodeProgramSpec>;
}
