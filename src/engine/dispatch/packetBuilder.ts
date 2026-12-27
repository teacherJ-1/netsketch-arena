import { bi } from '../../i18n';
import {
  AttackKind,
  CryptoAlgorithm,
  HostNode,
  SimPacket,
  VpnTunnel,
} from '../types';
import { OpenVerifyOutcome, SealedWireEnvelope } from '../cryptoEngine';
import { buildPacketWireFrame } from '../pcapExporter';
import { RoutePlan } from '../routerEngine';
import type { PipelineRunResult, SendPacketRequest } from './packetPipelineRunner';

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
  finalTtl?: number;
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
    finalTtl,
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
  const pkt: SimPacket = {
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
      decryptedPreview: openOutcome.ok
        ? openOutcome.decryptedText
        : bi(`[Verify/Decrypt Failed] ${openOutcome.error}`, `[验签/解密失败] ${openOutcome.error}`),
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
    ttl: Math.max(0, finalTtl !== undefined ? finalTtl : initialTtl),
    sizeBytes: 54 + req.payload.length + (wireCryptoForSeal !== 'none' ? 32 : 0),
    wirePacket: wp,
    pipelineTrace: pipeRes.trace,
    extraLatencyMs: pipeRes.extraLatencyMs,
  };
  pkt.sizeBytes = buildPacketWireFrame(pkt, 0).length;
  return pkt;
}
