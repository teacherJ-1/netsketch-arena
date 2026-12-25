import { bi } from '../../i18n';
import {
  AppProtocol,
  AttackKind,
  BattleEvent,
  CryptoAlgorithm,
  CustomWirePacket,
  HashAlgo,
  HostNode,
  LinkLoadTelemetry,
  MediumType,
  MitmSession,
  NetworkLink,
  NodeCallout,
  RfWall,
  ScoreState,
  SignatureMode,
  SimPacket,
  SubnetZone,
  VpnTunnel,
} from '../types';
import { OpenVerifyOutcome, SealedWireEnvelope } from '../cryptoEngine';
import { planPacketRoute, RoutePlan } from '../routerEngine';
import { defaultPipelineRegistry } from '../pipeline/registry';
import { PacketContext, SimWorld } from '../pipeline/types';
import { ObservedPacketSummary } from '../scenario/triggerEngine';
export type PipelineRunResult = ReturnType<typeof defaultPipelineRegistry.runPath>;
export type PathPipelineResult = PipelineRunResult;
export interface SendPacketRequest {
  sourceId: string;
  targetId: string;
  protocol: AppProtocol;
  dstPort?: number;
  srcPort?: number;
  payload: string;
  crypto: CryptoAlgorithm;
  signatureMode?: SignatureMode;
  hashAlgo?: HashAlgo;
  preferredMedium?: MediumType;
  attackKind?: AttackKind;
  replayedFromId?: string;
  burstCount?: number;
  phaseLabel?: string;
  tcpFlags?: string;
  seqNum?: number;
  ackNum?: number;
  windowSize?: number;
  simulatedDrop?: boolean;
  quietLog?: boolean;
  replayEnvelope?: SealedWireEnvelope;
  wirePacket?: CustomWirePacket;
  isReply?: boolean;
  inReplyToId?: string;
  skipAutoReply?: boolean;
  deterministicRand?: number;
}
export interface PacketDispatchOutcome {
  ok: boolean;
  blocked: boolean;
  dropped: boolean;
  summary: string;
}
export interface PacketDispatchRuntime {
  getNodes: () => HostNode[];
  getLinks: () => NetworkLink[];
  getWalls: () => RfWall[];
  getSubnets: () => SubnetZone[];
  getVpnTunnels: () => VpnTunnel[];
  getMitmSessions: () => MitmSession[];
  getLinkLoads: () => Record<string, LinkLoadTelemetry>;
  getTick: () => number;
  getSpeed: () => number;
  setNodes: (updater: HostNode[] | ((prev: HostNode[]) => HostNode[])) => void;
  setPackets: (updater: SimPacket[] | ((prev: SimPacket[]) => SimPacket[])) => void;
  setScores: (updater: ScoreState | ((prev: ScoreState) => ScoreState)) => void;
  recordEnvelope: (packetId: string, env: SealedWireEnvelope) => void;
  scheduleAutoReply: (delayMs: number, replyReq: SendPacketRequest) => void;
  onPacketObserved?: (summary: ObservedPacketSummary) => void;
  pushCallout: (nodeId: string, text: string, tone: NodeCallout['tone']) => void;
  pushEvent: (
    side: BattleEvent['side'],
    severity: BattleEvent['severity'],
    title: string,
    detail: string,
    nodeId?: string
  ) => void;
}
export function runPipelineWithRedirects(params: {
  runtime: PacketDispatchRuntime;
  req: SendPacketRequest;
  source: HostNode;
  target: HostNode;
  curNodes: HostNode[];
  curLinks: NetworkLink[];
  curWalls: RfWall[];
  plan: RoutePlan;
  effectiveSrcIp: string;
  effectiveVlan: number;
  initialTtl: number;
  srcPort: number;
  dstPort: number;
  effectiveTcpFlags?: string;
  attackType: AttackKind;
  burstIndex: number;
}): {
  target: HostNode;
  worldNodes: HostNode[];
  conntrackDirtyNodeIds: Set<string>;
  sessionDirtyNodeIds: Set<string>;
  scriptStateDirtyNodeIds: Set<string>;
  natDirtyNodeIds: Set<string>;
  pktCtx: PacketContext;
  pipeRes: PipelineRunResult;
  redirectedNote: string;
} {
  const {
    runtime,
    req,
    source,
    curNodes,
    curLinks,
    curWalls,
    plan,
    effectiveSrcIp,
    effectiveVlan,
    initialTtl,
    srcPort,
    dstPort,
    effectiveTcpFlags,
    attackType,
    burstIndex,
  } = params;
  let target = params.target;
  const worldNodes = curNodes.map((n) => ({
    ...n,
    conntrack: n.conntrack ? n.conntrack.map((c) => ({ ...c })) : [],
    firewallRules: n.firewallRules.map((r) => ({ ...r })),
    cdnCachedKeys: n.cdnCachedKeys ? [...n.cdnCachedKeys] : undefined,
    sessionTable: n.sessionTable ? n.sessionTable.map((s) => ({ ...s })) : [],
    scriptState: n.scriptState ? { ...n.scriptState } : {},
  }));
  const conntrackDirtyNodeIds = new Set<string>();
  const sessionDirtyNodeIds = new Set<string>();
  const scriptStateDirtyNodeIds = new Set<string>();
  const natDirtyNodeIds = new Set<string>();
  const simWorld: SimWorld = {
    tick: runtime.getTick(),
    nodes: worldNodes,
    links: curLinks,
    walls: curWalls,
    subnets: runtime.getSubnets(),
    vpnTunnels: runtime.getVpnTunnels(),
    mitmSessions: runtime.getMitmSessions(),
    linkLoads: runtime.getLinkLoads(),
    spanMirroredPackets: [],
    conntrackDirtyNodeIds,
    sessionDirtyNodeIds,
    scriptStateDirtyNodeIds,
    natDirtyNodeIds,
  };
  const pktCtx: PacketContext = {
    id: `ctx-${Date.now()}-${burstIndex}`,
    sourceId: source.id,
    targetId: target.id,
    currentNodeId: source.id,
    srcIp: effectiveSrcIp,
    dstIp: target.ip,
    srcPort,
    dstPort,
    protocol: req.protocol,
    vlanId: effectiveVlan,
    ttl: initialTtl,
    sizeBytes: 54 + req.payload.length,
    tcpFlags: effectiveTcpFlags,
    crypto: req.crypto,
    attackKind: attackType,
    payload: req.payload,
    presentedCert: target.tlsCert,
    wirePacket: req.wirePacket,
    isReply: req.isReply,
    extraLatencyMs: 0,
    trace: [],
    deterministicRand: req.deterministicRand,
  };
  let pipeRes = defaultPipelineRegistry.runPath(pktCtx, simWorld, plan.pathNodeIds, plan.pathLinkIds);
  let redirectedNote = '';
  if (
    pipeRes.outcome === 'redirect' &&
    pipeRes.redirectedTargetId &&
    pipeRes.redirectedTargetId !== target.id
  ) {
    const redirTarget = curNodes.find((n) => n.id === pipeRes.redirectedTargetId);
    const redirFrom = curNodes.find(
      (n) => n.id === pipeRes.traversedNodeIds[pipeRes.traversedNodeIds.length - 1]
    );
    if (redirTarget && redirFrom) {
      const subPlan = planPacketRoute({
        source: redirFrom,
        target: redirTarget,
        nodes: curNodes,
        links: curLinks,
        walls: curWalls,
        vpnTunnels: runtime.getVpnTunnels(),
        mitmSessions: runtime.getMitmSessions(),
        protocol: req.protocol,
        dstPort,
      });
      if (subPlan.reachable) {
        target = redirTarget;
        plan.pathNodeIds = [...pipeRes.traversedNodeIds.slice(0, -1), ...subPlan.pathNodeIds];
        plan.pathLinkIds = [
          ...plan.pathLinkIds.slice(0, Math.max(0, pipeRes.traversedNodeIds.length - 1)),
          ...subPlan.pathLinkIds,
        ];
        redirectedNote = bi(`🍯 Silently redirected to ${redirTarget.name}`, `🍯 已静默引流至 ${redirTarget.name}`);
        runtime.pushCallout(redirFrom.id, bi(`🍯 Redirect → ${redirTarget.name}`, `🍯 引流 → ${redirTarget.name}`), 'blue');
        pktCtx.targetId = redirTarget.id;
        pktCtx.dstIp = redirTarget.ip;
        const tailRes = defaultPipelineRegistry.runPath(
          pktCtx,
          simWorld,
          subPlan.pathNodeIds,
          subPlan.pathLinkIds
        );
        pipeRes = {
          ...tailRes,
          traversedNodeIds: [...pipeRes.traversedNodeIds.slice(0, -1), ...tailRes.traversedNodeIds],
          trace: [...pipeRes.trace, ...tailRes.trace.filter((t: string) => !pipeRes.trace.includes(t))],
        };
      }
    }
  }
  return {
    target,
    worldNodes,
    conntrackDirtyNodeIds,
    sessionDirtyNodeIds,
    scriptStateDirtyNodeIds,
    natDirtyNodeIds,
    pktCtx,
    pipeRes,
    redirectedNote,
  };
}
export function buildDispatchedPacket(params: {
  pktId: string;
  req: SendPacketRequest;
  source: HostNode;
  target: HostNode;
  plan: RoutePlan;
  wireEnvelope: SealedWireEnvelope;
  openOutcome: OpenVerifyOutcome;
  wireCryptoForSeal: CryptoAlgorithm;
  effectiveSrcIp: string;
  effectiveSrcMac: string;
  effectiveVlan: number;
  initialTtl: number;
  srcPort: number;
  dstPort: number;
  effectiveTcpFlags?: string;
  natTranslatedIp?: string;
  deliveredText: string;
  attackerReadable: boolean;
  tamperedBy?: string;
  blockedBy?: string;
  blockReason?: string;
  attackType: AttackKind;
  anycastNote: string;
  redirectedNote: string;
  cdnHit?: boolean;
  vpnTunnel?: VpnTunnel | null;
  lbNote: string;
  pipeRes: PipelineRunResult;
}): SimPacket {
  const {
    pktId,
    req,
    source,
    target,
    plan,
    wireEnvelope,
    openOutcome,
    wireCryptoForSeal,
    effectiveSrcIp,
    effectiveSrcMac,
    effectiveVlan,
    initialTtl,
    srcPort,
    dstPort,
    effectiveTcpFlags,
    natTranslatedIp,
    deliveredText,
    attackerReadable,
    tamperedBy,
    blockedBy,
    blockReason,
    attackType,
    anycastNote,
    redirectedNote,
    cdnHit,
    vpnTunnel,
    lbNote,
    pipeRes,
  } = params;
  const wp = req.wirePacket;
  return {
    id: pktId,
    timestamp: Date.now(),
    sourceId: source.id,
    targetId: target.id,
    srcIp: effectiveSrcIp,
    dstIp: target.ip,
    srcMac: effectiveSrcMac,
    dstMac: wp?.l2?.dstMac?.trim() || target.mac,
    srcPort,
    dstPort,
    medium: plan.usedMedia[0] || 'ethernet',
    protocol: req.protocol,
    phaseLabel:
      req.phaseLabel ||
      (anycastNote
        ? 'Anycast 🌐'
        : redirectedNote
          ? bi('WAF Redirect 🍯', 'WAF 引流🍯')
          : cdnHit
            ? 'CDN HIT ⚡'
            : vpnTunnel
              ? bi('VPN Tunnel 🔒', 'VPN 隧道🔒')
              : lbNote
                ? bi('LB Round-Robin ⚖️', 'LB 轮询⚖️')
                : plan.ecmpGroupSize && plan.ecmpGroupSize > 1
                  ? `ECMP #${(plan.ecmpSelectedIndex ?? 0) + 1}/${plan.ecmpGroupSize}`
                  : req.isReply
                    ? bi('↩️ Reply', '↩️ 响应回包')
                    : undefined),
    tcpFlags: effectiveTcpFlags,
    seqNum: wp?.l4?.seq ?? req.seqNum,
    ackNum: wp?.l4?.ack ?? req.ackNum,
    windowSize: wp?.l4?.window ?? req.windowSize,
    vlanTag: effectiveVlan,
    natTranslatedIp,
    rssiDbm: plan.minRssiDbm,
    plaintext: req.payload,
    deliveredText,
    crypto: {
      ...wireEnvelope,
      decryptedPreview: openOutcome.ok ? openOutcome.decryptedText : bi(`[Verify/Decrypt Failed] ${openOutcome.error}`, `[验签/解密失败] ${openOutcome.error}`),
      signatureValid: openOutcome.signatureValid && openOutcome.ok,
      verifyError: openOutcome.error || undefined,
    },
    pathNodeIds: plan.pathNodeIds,
    hopIndex: 0,
    progress: 0,
    status: 'in_flight',
    interceptedBy: plan.interceptedBy,
    attackerReadable,
    tamperedBy,
    blockedBy,
    blockReason,
    attackKind: attackType,
    isReply: req.isReply,
    inReplyToId: req.inReplyToId,
    replayedFromId: req.replayedFromId,
    ttl: Math.max(0, initialTtl - Math.max(0, plan.pathNodeIds.length - 1)),
    sizeBytes: 54 + req.payload.length + (wireCryptoForSeal !== 'none' ? 32 : 0),
    wirePacket: wp,
    pipelineTrace: pipeRes.trace,
    extraLatencyMs: pipeRes.extraLatencyMs,
  };
}
