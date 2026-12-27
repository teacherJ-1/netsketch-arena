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
import { SealedWireEnvelope } from '../cryptoEngine';
import { planPacketRoute, RoutePlan } from '../routerEngine';
import { findTraversedOverlayTunnel } from '../overlayEngine';
import { evaluatePathDpi } from '../dpiEngine';
import { resolveSealedNodeForEval } from '../arena/sealedVaultRuntime';
import { defaultPipelineRegistry } from '../pipeline/registry';
import { PacketContext, SimWorld } from '../pipeline/types';
import { ObservedPacketSummary } from '../scenario/triggerEngine';
export { buildDispatchedPacket } from './packetBuilder';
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
  customProtocol?: import('../types').CustomProtocolSpec;
  sniHost?: string;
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
  const worldNodes = curNodes.map((raw) => {
    const n = resolveSealedNodeForEval(raw);
    return {
      ...n,
      conntrack: n.conntrack ? n.conntrack.map((c) => ({ ...c })) : [],
      firewallRules: n.firewallRules.map((r) => ({ ...r })),
      cdnCachedKeys: n.cdnCachedKeys ? [...n.cdnCachedKeys] : undefined,
      sessionTable: n.sessionTable ? n.sessionTable.map((s) => ({ ...s })) : [],
      scriptState: n.scriptState ? { ...n.scriptState } : {},
    };
  });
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
  const overlayMatch = findTraversedOverlayTunnel(plan.pathNodeIds, worldNodes);
  if (overlayMatch) {
    pktCtx.sizeBytes += overlayMatch.tunnel.type === 'vxlan' ? 50 : 4;
    pktCtx.trace.push(`Overlay(${overlayMatch.encapLabel})`);
  }
  // Run byte-level Stateful DPI BEFORE target app execution so blocked flows never mint sessions or travel past GFW.
  const dpiCheck = !req.isReply
    ? evaluatePathDpi({
        pathNodeIds: plan.pathNodeIds,
        worldNodes,
        protocol: req.protocol,
        payload: req.payload,
        dstPort,
        srcIp: effectiveSrcIp,
        targetNode: worldNodes.find((n) => n.id === target.id),
        tick: runtime.getTick(),
        sniHost: req.sniHost || req.wirePacket?.l7?.http?.headers?.Host,
        customProtocol: req.customProtocol,
        vpnRanges: plan.vpnRanges,
      })
    : { blocked: false, extraLatencyMs: 0, traces: [] as string[] };
  if (dpiCheck.extraLatencyMs > 0) pktCtx.extraLatencyMs += dpiCheck.extraLatencyMs;

  let pipeRes: PipelineRunResult;
  if (dpiCheck.blocked && dpiCheck.droppedByNodeId) {
    const dropIdx = plan.pathNodeIds.indexOf(dpiCheck.droppedByNodeId);
    const truncNodes = dropIdx >= 0 ? plan.pathNodeIds.slice(0, dropIdx + 1) : plan.pathNodeIds;
    const truncLinks = plan.pathLinkIds.slice(0, Math.max(0, truncNodes.length - 1));
    pipeRes = defaultPipelineRegistry.runPath(pktCtx, simWorld, truncNodes, truncLinks);
    pipeRes.trace.push(...dpiCheck.traces);
    if (pipeRes.outcome !== 'drop') {
      pipeRes = {
        ...pipeRes,
        outcome: 'drop',
        traversedNodeIds: truncNodes,
        droppedByNodeId: dpiCheck.droppedByNodeId,
        dropReason: dpiCheck.dropReason,
        generatedResponse: dpiCheck.poisonedIp
          ? {
              protocol: 'DNS',
              srcPort: 53,
              dstPort: srcPort,
              payload: `DNS POISONED RESPONSE -> ${dpiCheck.poisonedIp} (forged by DPI)`,
              phaseLabel: 'DNS POISONED',
            }
          : undefined,
      };
    }
  } else {
    pipeRes = defaultPipelineRegistry.runPath(pktCtx, simWorld, plan.pathNodeIds, plan.pathLinkIds);
    if (dpiCheck.traces.length > 0) pipeRes.trace.push(...dpiCheck.traces);
  }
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
