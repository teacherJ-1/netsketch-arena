import { CryptoAlgorithm } from '../types';
import { bi } from '../../i18n';
import { openAndVerifyWireFrame, SealedWireEnvelope, sealWireFrame, tamperWireFrame } from '../cryptoEngine';
import { isAttackerAbleToRead, planPacketRoute, resolveAnycastTarget } from '../routerEngine';
import { findTraversedVpnTunnel, selectLoadBalancerBackend } from '../cloudInfraEngine';
import { AUTO_REPLY_BASE_DELAY_MS, MAX_CAPTURED_PACKETS } from '../../config/constants';
import {
  applyDispatchScoreUpdate,
  commitPacketNodeMutations,
  emitDispatchTelemetry,
  resolveProgrammableMitm,
} from './packetStateCommit';
import {
  buildDispatchedPacket,
  PacketDispatchOutcome,
  PacketDispatchRuntime,
  runPipelineWithRedirects,
  SendPacketRequest,
} from './packetPipelineRunner';
export type { PacketDispatchOutcome, PacketDispatchRuntime, SendPacketRequest };
/**
 * Pure protocol packet dispatch pipeline independent of React component state.
 * Runs Anycast resolution, LPM/ECMP routing, 9-stage middleware, 3-stage crypto, and auto-replies.
 */
export async function dispatchPacketCore(
  req: SendPacketRequest,
  runtime: PacketDispatchRuntime
): Promise<PacketDispatchOutcome> {
  let curNodes = runtime.getNodes();
  const curLinks = runtime.getLinks();
  const curWalls = runtime.getWalls();
  let source = curNodes.find((n) => n.id === req.sourceId);
  let target = curNodes.find((n) => n.id === req.targetId);
  if (!source || !target) return { ok: false, blocked: false, dropped: true, summary: bi('Source or target node not found', '源或目标节点不存在') };
  let lbNote = '';
  if (!req.isReply && target.type === 'load_balancer') {
    const pick = selectLoadBalancerBackend(target, curNodes, curLinks);
    if (pick) {
      const lbNode = target;
      target = pick.backend;
      lbNote = `⚖️ LB(${lbNode.name}) → ${target.name}`;
      runtime.setNodes((prev) =>
        prev.map((n) => (n.id === lbNode.id ? { ...n, lbCursor: pick.nextCursor } : n))
      );
      runtime.pushCallout(lbNode.id, bi(`⚖️ LB → ${target.name}`, `⚖️ 分发 → ${target.name}`), 'blue');
    }
  }
  const wp = req.wirePacket;
  const effectiveSrcIp = wp?.l3?.spoofedSrcIp?.trim() || source.ip;
  const effectiveSrcMac = wp?.l2?.srcMac?.trim() || source.mac;
  const effectiveVlan = wp?.l2?.vlanId ?? source.vlanId;
  const initialTtl = Math.max(1, Math.min(255, wp?.l3?.ttl ?? 64));
  const dstPort =
    wp?.l4?.dstPort ?? req.dstPort ?? (req.protocol === 'HTTPS' ? 443 : req.protocol === 'HTTP' ? 80 : 0);
  const srcPort = wp?.l4?.srcPort ?? req.srcPort ?? 40000 + Math.floor(Math.random() * 20000);
  let anycastNote = '';
  if (!req.isReply && target.anycastIp) {
    const anycastPeers = curNodes.filter((n) => n.anycastIp === target!.anycastIp);
    if (anycastPeers.length >= 2) {
      const anycastRes = resolveAnycastTarget({
        source,
        anycastIp: target.anycastIp,
        nodes: curNodes,
        links: curLinks,
        walls: curWalls,
        vpnTunnels: runtime.getVpnTunnels(),
        mitmSessions: runtime.getMitmSessions(),
        protocol: req.protocol,
        dstPort,
      });
      if (anycastRes.selectedTarget) {
        target = anycastRes.selectedTarget;
        anycastNote = bi(`🌐 Anycast(${target.anycastIp}) → Nearest PoP: ${target.name}`, `🌐 Anycast(${target.anycastIp}) → 最近 PoP: ${target.name}`);
        if (!req.quietLog) runtime.pushCallout(target.id, bi('🌐 Anycast Nearest PoP', '🌐 Anycast 就近接入'), 'teal');
      }
    }
  }
  const effectiveTcpFlags = req.tcpFlags || (wp?.l4?.tcpFlags?.length ? wp.l4.tcpFlags.join(',') : undefined);
  const sigMode = req.signatureMode ?? 'none';
  const hashAlgo = req.hashAlgo ?? 'sha256';
  const attackType = req.attackKind ?? 'none';
  const count = Math.max(1, Math.min(8, req.burstCount ?? 1));
  let lastOutcome: PacketDispatchOutcome = { ok: true, blocked: false, dropped: false, summary: '' };
  for (let i = 0; i < count; i++) {
    if (i > 0) {
      curNodes = runtime.getNodes();
      source = curNodes.find((n) => n.id === req.sourceId) ?? source;
      target = curNodes.find((n) => n.id === target!.id) ?? target;
    }
    let iterTarget = target;
    const plan = planPacketRoute({
      source,
      target: iterTarget,
      nodes: curNodes,
      links: curLinks,
      walls: curWalls,
      vpnTunnels: runtime.getVpnTunnels(),
      mitmSessions: runtime.getMitmSessions(),
      protocol: req.protocol,
      dstPort,
      srcPort,
      preferredMedium: req.preferredMedium,
    });
    if (!plan.reachable) {
      runtime.pushEvent(
        'system',
        'warning',
        bi(`Route Unreachable (${source.name} → ${iterTarget.name})`, `路由不可达 (${source.name} → ${iterTarget.name})`),
        plan.reason || bi('No available link', '无可用链路'),
        source.id
      );
      runtime.pushCallout(source.id, bi('❌ Unreachable', '❌ 路由不可达'), 'red');
      return { ok: false, blocked: false, dropped: true, summary: bi(`Send failed: ${plan.reason}`, `发送失败: ${plan.reason}`) };
    }
    const mitmPre = resolveProgrammableMitm({
      plan,
      mitmSessions: runtime.getMitmSessions(),
      source,
      target: iterTarget,
      req,
      dstPort,
    });
    const effectiveReq: SendPacketRequest =
      mitmPre.tamperedBy && (mitmPre.effectiveCryptoReq !== req.crypto || mitmPre.effectiveTamperText)
        ? { ...req, crypto: mitmPre.effectiveCryptoReq, payload: mitmPre.effectiveCryptoReq === 'none' && mitmPre.effectiveTamperText ? mitmPre.effectiveTamperText : req.payload }
        : req;
    const pipeOut = runPipelineWithRedirects({
      runtime, req: effectiveReq, source, target: iterTarget, curNodes, curLinks, curWalls, plan,
      effectiveSrcIp, effectiveVlan, initialTtl, srcPort, dstPort, effectiveTcpFlags, attackType, burstIndex: i,
    });
    iterTarget = pipeOut.target;
    const { worldNodes, conntrackDirtyNodeIds, sessionDirtyNodeIds, scriptStateDirtyNodeIds, natDirtyNodeIds, pktCtx, pipeRes, redirectedNote } = pipeOut;
    if (mitmPre.traceNote) pipeRes.trace.push(mitmPre.traceNote);
    let blockedBy = plan.blockedBy;
    let blockReason = req.simulatedDrop ? 'SIMULATED_LOSS' : plan.blockReason;
    let ipsTriggeredNodeId: string | undefined;
    const cdnHit = pipeRes.cdnHit;
    let openOutcome: import('../cryptoEngine').OpenVerifyOutcome = {
      ok: false,
      replayRejected: false,
      signatureValid: false,
      decryptedText: '',
      error: 'PACKET_DROPPED_BEFORE_DELIVERY',
    };
    let attackerReadable = false;
    let tamperCaught = false;
    let deliveredText = '';
    if (pipeRes.outcome === 'drop') {
      plan.pathNodeIds = pipeRes.traversedNodeIds;
      plan.pathLinkIds = plan.pathLinkIds.slice(0, Math.max(0, plan.pathNodeIds.length - 1));
      blockedBy = pipeRes.droppedByNodeId || pipeRes.traversedNodeIds[pipeRes.traversedNodeIds.length - 1];
      blockReason = pipeRes.dropReason || 'PIPELINE_DROPPED';
      if (blockReason?.startsWith('IPS_AUTOBLOCK')) ipsTriggeredNodeId = blockedBy;
      openOutcome = { ...openOutcome, error: blockReason || 'PIPELINE_DROPPED' };
    } else if (pipeRes.outcome === 'consume' && pipeRes.cdnHit) {
      plan.pathNodeIds = pipeRes.traversedNodeIds;
      plan.pathLinkIds = plan.pathLinkIds.slice(0, Math.max(0, plan.pathNodeIds.length - 1));
      const cdnHopId = pipeRes.traversedNodeIds[pipeRes.traversedNodeIds.length - 1] ?? iterTarget.id;
      const cdnNode = curNodes.find((n) => n.id === cdnHopId);
      runtime.pushCallout(cdnHopId, bi('⚡ CDN Cache HIT!', '⚡ CDN 缓存命中!'), 'teal');
      runtime.pushEvent(
        'blue',
        'success',
        bi('⚡ CDN Edge HIT (2ms)', '⚡ CDN 边缘命中 (HIT · 2ms)'),
        bi(`${cdnNode?.name || cdnHopId} served cached response directly`, `${cdnNode?.name || cdnHopId} 直接返回缓存资源`),
        cdnHopId
      );
    }
    const { effectiveCryptoReq, effectiveTamperText, tamperedBy } = mitmPre;
    const strippedSignedTls = Boolean(tamperedBy && effectiveCryptoReq !== req.crypto && sigMode !== 'none');
    const vpnTunnel = findTraversedVpnTunnel(plan.pathNodeIds, runtime.getVpnTunnels());
    const baseSealCrypto: CryptoAlgorithm = strippedSignedTls ? req.crypto : effectiveCryptoReq;
    const wireCryptoForSeal: CryptoAlgorithm =
      baseSealCrypto === 'none' && vpnTunnel ? vpnTunnel.cipher : baseSealCrypto;
    if (effectiveCryptoReq === 'none' && vpnTunnel && i === 0 && !req.quietLog) {
      runtime.pushCallout(vpnTunnel.peerAId, bi('🔒 VPN Tunnel Sealed!', '🔒 VPN 隧道封装!'), 'teal');
      runtime.pushEvent(
        'blue',
        'success',
        bi('🔒 Site-to-Site VPN Encapsulation', '🔒 Site-to-Site VPN 隧道封装'),
        bi(`WAN transit sealed with ${vpnTunnel.cipher} (LAN segments still follow app-layer crypto policy).`, `公网段已封装进 ${vpnTunnel.cipher}（注：网关内侧局域网仍遵循原始应用加密策略）。`),
        vpnTunnel.peerAId
      );
    }
    const mitmHit = tamperedBy ? plan.interceptions.find((h) => h.attackerId === tamperedBy) : undefined;
    const tamperedBeforeVpnPlaintext = Boolean(
      tamperedBy &&
      effectiveTamperText &&
      effectiveCryptoReq === 'none' &&
      vpnTunnel &&
      mitmHit &&
      !mitmHit.insideVpn &&
      sigMode === 'none'
    );
    const payloadForSeal =
      tamperedBeforeVpnPlaintext && effectiveTamperText ? effectiveTamperText : req.payload;
    let wireEnvelope: SealedWireEnvelope = req.replayEnvelope
      ? { ...req.replayEnvelope }
      : await sealWireFrame({
          algorithm: wireCryptoForSeal,
          plaintext: payloadForSeal,
          senderId: source.id,
          receiverId: iterTarget.id,
          signatureMode: sigMode,
          hashAlgo,
        });
    if (strippedSignedTls) {
      // Simulate in-transit TLS stripping on a signed frame: tamper wire algorithm to 'none' so receiver catches downgrade
      wireEnvelope = { ...wireEnvelope, algorithm: 'none' };
    } else if (tamperedBy && effectiveTamperText && !tamperedBeforeVpnPlaintext) {
      wireEnvelope = tamperWireFrame(wireEnvelope, effectiveTamperText);
    }
    const wasDropped = pipeRes.outcome === 'drop' || Boolean(req.simulatedDrop);
    if (!wasDropped) {
      openOutcome = await openAndVerifyWireFrame(wireEnvelope, true);
      if (openOutcome.replayRejected) {
        blockedBy = iterTarget.id;
        blockReason = openOutcome.error;
      }
      attackerReadable = isAttackerAbleToRead(effectiveCryptoReq, plan.interceptions);
      tamperCaught = Boolean(!openOutcome.ok && !openOutcome.replayRejected);
      deliveredText = openOutcome.ok ? openOutcome.decryptedText : '';
      if (tamperCaught) blockReason = openOutcome.error;
    } else if (req.simulatedDrop) {
      openOutcome = { ...openOutcome, error: 'SIMULATED_LOSS' };
    }
    const natTranslatedIp = pktCtx.natTranslatedIp;
    const commitDropped = wasDropped || !openOutcome.ok;
    commitPacketNodeMutations({
      dropped: commitDropped,
      runtime,
      curNodes,
      worldNodes,
      source,
      target: iterTarget,
      plan,
      effectiveSrcIp,
      effectiveSrcMac,
      effectiveVlan,
      srcPort,
      dstPort,
      protocol: req.protocol,
      quarantineSrcIp: pipeRes.quarantineSrcIp,
      conntrackDirtyNodeIds,
      sessionDirtyNodeIds,
      scriptStateDirtyNodeIds,
      natDirtyNodeIds,
    });
    for (const mirrored of pipeRes.spanMirroredPackets) {
      runtime.pushEvent('blue', 'info', bi('🪞 SPAN Port Mirror', '🪞 SPAN 镜像抓包'), `${mirrored.srcIp} → ${mirrored.dstIp} ${mirrored.protocol}`, mirrored.mirrorNodeId);
      runtime.pushCallout(mirrored.mirrorNodeId, bi('🪞 SPAN Mirror', '🪞 SPAN 镜像抓包'), 'teal');
    }
    const pktId = `pkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const pkt = buildDispatchedPacket({
      pktId,
      req,
      source,
      target: iterTarget,
      plan,
      wireEnvelope,
      openOutcome,
      wireCryptoForSeal,
      effectiveSrcIp,
      effectiveSrcMac,
      effectiveVlan,
      initialTtl,
      finalTtl: pktCtx.ttl,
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
    });
    runtime.setPackets((prev) => [pkt, ...prev.slice(0, MAX_CAPTURED_PACKETS)]);
    runtime.recordEnvelope(pkt.id, wireEnvelope);
    runtime.onPacketObserved?.({
      protocol: req.protocol,
      payload: req.payload,
      srcNodeId: source.id,
      dstNodeId: iterTarget.id,
    });
    if (!req.simulatedDrop) {
      runtime.setScores((sc) =>
        applyDispatchScoreUpdate(sc, {
          wireCryptoForSeal,
          blockedBy,
          tamperCaught,
          tamperedBy,
          attackerReadable,
          cdnHit,
          phaseLabel: req.phaseLabel,
          plan,
        })
      );
    }
    const summary =
      i === 0 && !req.quietLog
        ? emitDispatchTelemetry({
            runtime,
            req,
            source,
            target: iterTarget,
            plan,
            blockedBy,
            blockReason,
            ipsTriggeredNodeId,
            tamperCaught,
            tamperedBy,
            attackerReadable,
            deliveredText,
            wireCryptoForSeal,
            lbNote,
            redirectedNote,
            extraLatencyMs: pipeRes.extraLatencyMs,
            vpnTunnel,
          })
        : '';
    const autoResp = pipeRes.generatedResponse;
    const canReply =
      !req.isReply &&
      !req.skipAutoReply &&
      !req.phaseLabel &&
      i === 0 &&
      autoResp &&
      ((!blockedBy && !tamperCaught && !req.simulatedDrop && openOutcome.ok) ||
        blockReason?.startsWith('TTL_EXCEEDED') ||
        blockReason?.startsWith('DPI_DNS_POISON'));
    if (canReply && autoResp) {
      const responderId =
        blockReason?.startsWith('TTL_EXCEEDED') || blockReason?.startsWith('DPI_DNS_POISON')
          ? blockedBy || iterTarget.id
          : cdnHit
            ? (plan.pathNodeIds[plan.pathNodeIds.length - 1] ?? iterTarget.id)
            : iterTarget.id;
      const replyDelayMs = Math.max(
        150,
        Math.round(AUTO_REPLY_BASE_DELAY_MS / Math.max(0.5, runtime.getSpeed()))
      );
      runtime.scheduleAutoReply(replyDelayMs, {
        sourceId: responderId,
        targetId: source.id,
        protocol: autoResp.protocol,
        srcPort: autoResp.srcPort,
        dstPort: autoResp.dstPort,
        tcpFlags: autoResp.tcpFlags,
        payload: autoResp.payload,
        crypto: autoResp.protocol === 'ICMP' ? 'none' : req.crypto,
        signatureMode: autoResp.protocol === 'ICMP' ? 'none' : sigMode,
        hashAlgo,
        phaseLabel: `↩️ ${autoResp.phaseLabel}`,
        wirePacket: autoResp.wirePacket,
        isReply: true,
        inReplyToId: pktId,
        skipAutoReply: true,
        quietLog: true,
      });
    }
    lastOutcome = {
      ok: !blockedBy && !req.simulatedDrop && openOutcome.ok,
      blocked: Boolean(blockedBy),
      dropped: Boolean(req.simulatedDrop || blockReason?.includes('TAIL_DROP')),
      summary,
    };
  }
  return lastOutcome;
}
