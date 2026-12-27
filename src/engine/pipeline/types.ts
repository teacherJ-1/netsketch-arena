import {
  AppProtocol,
  AttackKind,
  CryptoAlgorithm,
  CustomWirePacket,
  HostNode,
  LinkLoadTelemetry,
  MitmSession,
  NetworkInterface,
  NetworkLink,
  PipelinePhase,
  RfWall,
  SubnetZone,
  TlsCertificate,
  VpnTunnel,
} from '../types';

export type StageOutcome = 'continue' | 'drop' | 'consume' | 'redirect';

export interface GeneratedServiceResponse {
  protocol: AppProtocol;
  srcPort: number;
  dstPort: number;
  tcpFlags?: string;
  payload: string;
  phaseLabel: string;
  wirePacket?: CustomWirePacket;
}

export interface SimWorld {
  tick: number;
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  subnets: SubnetZone[];
  vpnTunnels: VpnTunnel[];
  mitmSessions: MitmSession[];
  linkLoads: Record<string, LinkLoadTelemetry>;
  spanMirroredPackets: Array<{
    mirrorNodeId: string;
    srcIp: string;
    dstIp: string;
    protocol: AppProtocol;
    tick: number;
  }>;
  conntrackDirtyNodeIds?: Set<string>;
  sessionDirtyNodeIds?: Set<string>;
  scriptStateDirtyNodeIds?: Set<string>;
  natDirtyNodeIds?: Set<string>;
}

export interface PacketContext {
  id: string;
  sourceId: string;
  targetId: string;
  currentNodeId: string;
  ingressIf?: NetworkInterface;
  egressIf?: NetworkInterface;
  currentLink?: NetworkLink;
  srcIp: string;
  dstIp: string;
  srcPort: number;
  dstPort: number;
  protocol: AppProtocol;
  vlanId: number;
  ttl: number;
  sizeBytes: number;
  tcpFlags?: string;
  crypto: CryptoAlgorithm;
  attackKind: AttackKind;
  payload: string;
  presentedCert?: TlsCertificate;
  wirePacket?: CustomWirePacket;
  isReply?: boolean;
  // Mutable pipeline state
  nextHopNodeId?: string;
  natOriginalSrcIp?: string;
  natOriginalSrcPort?: number;
  natTranslatedIp?: string;
  remainingPath?: string[];
  vpnExitId?: string;
  insideVpn?: boolean;
  cdnHit?: boolean;
  pendingCdnCache?: { nodeId: string; key: string; updatedCache: string[] };
  redirectedTargetId?: string;
  quarantineSrcIp?: string;
  generatedResponse?: GeneratedServiceResponse;
  dropReason?: string;
  droppedByNodeId?: string;
  extraLatencyMs: number;
  trace: string[];
  deterministicRand?: number; // 0..1 optional seed for deterministic testing of queue drops
}

export interface PipelineStage {
  id: string;
  phase: PipelinePhase;
  priority: number;
  process(ctx: PacketContext, world: SimWorld): StageOutcome;
}
