import { CryptoAlgorithm, HostNode, MitmSession, ScoreState, VpnTunnel } from '../types';
import { bi } from '../../i18n';
import { RoutePlan } from '../routerEngine';
import { isL3Forwarder } from '../routing/linkDiscovery';
import { sameSubnet } from '../subnet';
import { updateSwitchMacTable } from '../routingProtocolEngine';
import { PacketContext } from '../pipeline/types';
import type { PacketDispatchRuntime, SendPacketRequest } from './packetDispatchCore';

export function resolveProgrammableMitm(params: {
  plan: RoutePlan;
  mitmSessions: MitmSession[];
  source: HostNode;
  target: HostNode;
  req: SendPacketRequest;
  dstPort: number;
  pktCtx?: PacketContext;
}): {
  effectiveCryptoReq: CryptoAlgorithm;
  effectiveTamperText?: string;
  tamperedBy?: string;
  traceNote?: string;
} {
  const { plan, mitmSessions, source, target, req, dstPort, pktCtx } = params;
  let effectiveCryptoReq: CryptoAlgorithm = req.crypto;
  let effectiveTamperText = plan.tamperText;
  let tamperedBy = plan.tamperText ? plan.mitmHijackedBy : undefined;

  if (!plan.mitmHijackedBy) return { effectiveCryptoReq, effectiveTamperText, tamperedBy };

  const activeMitm = mitmSessions.find(
    (m) =>
      m.active &&
      m.attackerId === plan.mitmHijackedBy &&
      (m.victimId === source.id ||
        m.targetId === target.id ||
        m.victimId === target.id ||
        m.targetId === source.id)
  );
  if (!activeMitm?.rule) return { effectiveCryptoReq, effectiveTamperText, tamperedBy };

  const r = activeMitm.rule;
  const protoOk = !r.protocol || r.protocol === 'ANY' || r.protocol === req.protocol;
  const portOk = !r.port || r.port === 'ANY' || r.port === dstPort;
  const kwOk = !r.keyword || req.payload.toLowerCase().includes(r.keyword.toLowerCase());
  if (!protoOk || !portOk || !kwOk) {
    return { effectiveCryptoReq, effectiveTamperText: undefined, tamperedBy: undefined };
  }

  if (r.action === 'sniff_only') {
    return { effectiveCryptoReq, effectiveTamperText: undefined, tamperedBy: undefined };
  }
  let traceNote: string | undefined;
  if (r.action === 'strip_tls' && effectiveCryptoReq !== 'none') {
    effectiveCryptoReq = 'none';
    effectiveTamperText = r.value || req.payload;
    tamperedBy = activeMitm.attackerId;
    traceNote = `MITM_STRIP_TLS:${activeMitm.attackerId}`;
    pktCtx?.trace.push(traceNote);
  } else if (r.action === 'inject_header') {
    effectiveTamperText = `${req.payload}\n${r.value || 'X-Mitm-Injected: pwned'}`;
    tamperedBy = activeMitm.attackerId;
    traceNote = `MITM_INJECT_HDR:${activeMitm.attackerId}`;
    pktCtx?.trace.push(traceNote);
  } else if (r.action === 'replace_body' && r.value) {
    effectiveTamperText = r.value;
    tamperedBy = activeMitm.attackerId;
  }
  return { effectiveCryptoReq, effectiveTamperText, tamperedBy, traceNote };
}

export function commitPacketNodeMutations(params: {
  runtime: PacketDispatchRuntime;
  curNodes: HostNode[];
  worldNodes: HostNode[];
  source: HostNode;
  target: HostNode;
  plan: RoutePlan;
  effectiveSrcIp: string;
  effectiveSrcMac: string;
  effectiveVlan: number;
  srcPort: number;
  dstPort: number;
  protocol: SendPacketRequest['protocol'];
  quarantineSrcIp?: string;
  conntrackDirtyNodeIds: Set<string>;
  sessionDirtyNodeIds: Set<string>;
  scriptStateDirtyNodeIds: Set<string>;
  natDirtyNodeIds: Set<string>;
  dropped: boolean;
}): void {
  const {
    runtime,
    curNodes,
    worldNodes,
    source,
    target,
    plan,
    effectiveSrcMac,
    effectiveVlan,
    quarantineSrcIp,
    conntrackDirtyNodeIds,
    sessionDirtyNodeIds,
    scriptStateDirtyNodeIds,
    natDirtyNodeIds,
  } = params;

  const worldNodeMap = new Map(worldNodes.map((wn) => [wn.id, wn]));
  runtime.setNodes((prev) =>
    prev.map((n) => {
      let nextNode = n;
      const wn = worldNodeMap.get(n.id);
      // Never leak restored sealed Blue Challenge rules/state back into public Zustand topologyStore
      if (wn && !n.sealedBlue && plan.pathNodeIds.includes(n.id)) {
        if (wn.firewallRules.length !== n.firewallRules.length) {
          nextNode = { ...nextNode, firewallRules: wn.firewallRules };
        }
        // Dropped or cryptographically rejected packets must NEVER persist target sessions, CDN caches, or downstream state.
        if (!params.dropped) {
          if (
            conntrackDirtyNodeIds.has(n.id) ||
            (wn.conntrack && wn.conntrack.length !== (n.conntrack?.length || 0))
          ) {
            nextNode = { ...nextNode, conntrack: wn.conntrack };
          }
          if (sessionDirtyNodeIds.has(n.id)) nextNode = { ...nextNode, sessionTable: wn.sessionTable };
          if (scriptStateDirtyNodeIds.has(n.id)) nextNode = { ...nextNode, scriptState: wn.scriptState };
          if (natDirtyNodeIds.has(n.id)) nextNode = { ...nextNode, natTable: wn.natTable };
          if (wn.cdnCachedKeys && wn.cdnCachedKeys.length !== (n.cdnCachedKeys?.length || 0)) {
            nextNode = { ...nextNode, cdnCachedKeys: wn.cdnCachedKeys };
          }
        }
      }
      if (quarantineSrcIp && n.ip === quarantineSrcIp && n.status !== 'quarantined') {
        nextNode = { ...nextNode, status: 'quarantined' };
      }
      // RFC 826: ARP cache must only learn immediate L2-domain neighbors (local gateway or same-subnet peer).
      const firstLocalGatewayId = plan.pathNodeIds.slice(1).find((id) => {
        const hop = curNodes.find((candidate) => candidate.id === id);
        if (!hop || !isL3Forwarder(hop)) return false;
        return (
          hop.ip === source.gateway ||
          hop.interfaces?.some((nic) => nic.ip === source.gateway) ||
          sameSubnet(source.ip, source.cidr, hop.ip)
        );
      });
      const arpTarget = plan.crossSubnet
        ? curNodes.find((candidate) => candidate.id === firstLocalGatewayId)
        : params.dropped
          ? undefined
          : target;
      if (n.id === source.id && arpTarget && !n.arpTable.some((a) => a.ip === arpTarget.ip)) {
        nextNode = {
          ...nextNode,
          arpTable: [
            ...nextNode.arpTable.slice(-10),
            {
              ip: arpTarget.ip,
              mac: arpTarget.mac,
              type: 'dynamic',
              updatedAt: Date.now(),
              expiresAt: Date.now() + 60000,
            },
          ],
        };
      }
      const hopPos = plan.pathNodeIds.indexOf(n.id);
      if (n.type === 'switch' && hopPos > 0) {
        const inPeer = curNodes.find((x) => x.id === plan.pathNodeIds[hopPos - 1]);
        if (inPeer) {
          // Across L3 routers, switches learn the router's egress MAC rather than the remote sender's L2 MAC.
          const learnedMac = isL3Forwarder(inPeer) ? inPeer.mac : effectiveSrcMac;
          nextNode = {
            ...nextNode,
            macTable: updateSwitchMacTable(
              nextNode.macTable,
              learnedMac,
              inPeer.id,
              inPeer.name,
              effectiveVlan
            ),
          };
        }
      }
      return nextNode;
    })
  );


}

export function applyDispatchScoreUpdate(
  sc: ScoreState,
  opts: {
    wireCryptoForSeal: CryptoAlgorithm;
    blockedBy?: string;
    tamperCaught: boolean;
    tamperedBy?: string;
    attackerReadable: boolean;
    cdnHit?: boolean;
    phaseLabel?: string;
    plan: RoutePlan;
  }
): ScoreState {
  const {
    wireCryptoForSeal,
    blockedBy,
    tamperCaught,
    tamperedBy,
    attackerReadable,
    cdnHit,
    phaseLabel,
    plan,
  } = opts;
  let redDelta = 0;
  let blueDelta = 0;
  if (wireCryptoForSeal !== 'none') blueDelta += 5;
  if (blockedBy) blueDelta += 15;
  if (tamperCaught) blueDelta += 25;
  if (plan.wallBlockedSniffers.length > 0) blueDelta += 12;
  if (cdnHit) blueDelta += 8;
  if (plan.interceptedBy.length > 0) {
    if (attackerReadable) redDelta += 20;
    else {
      redDelta += 3;
      blueDelta += 8;
    }
  }
  if (tamperedBy && !tamperCaught && !blockedBy) redDelta += 30;
  return {
    ...sc,
    redScore: sc.redScore + redDelta,
    blueScore: sc.blueScore + blueDelta,
    packetsSent: sc.packetsSent + 1,
    packetsEncrypted: sc.packetsEncrypted + (wireCryptoForSeal !== 'none' ? 1 : 0),
    packetsIntercepted: sc.packetsIntercepted + (plan.interceptedBy.length > 0 ? 1 : 0),
    plaintextLeaked: sc.plaintextLeaked + (attackerReadable ? 1 : 0),
    attacksBlocked: sc.attacksBlocked + (blockedBy ? 1 : 0),
    tamperCaught: sc.tamperCaught + (tamperCaught ? 1 : 0),
    tcpRetransmits: sc.tcpRetransmits + (phaseLabel?.includes('重传') || phaseLabel?.includes('Retrans') ? 1 : 0),
    cdnHits: sc.cdnHits + (cdnHit ? 1 : 0),
    wallBlocks: sc.wallBlocks + (plan.wallBlockedSniffers.length > 0 ? 1 : 0),
  };
}

export function emitDispatchTelemetry(params: {
  runtime: PacketDispatchRuntime;
  req: SendPacketRequest;
  source: HostNode;
  target: HostNode;
  plan: RoutePlan;
  blockedBy?: string;
  blockReason?: string;
  ipsTriggeredNodeId?: string;
  tamperCaught: boolean;
  tamperedBy?: string;
  attackerReadable: boolean;
  deliveredText: string;
  wireCryptoForSeal: CryptoAlgorithm;
  lbNote: string;
  redirectedNote: string;
  extraLatencyMs: number;
  vpnTunnel?: VpnTunnel | null;
}): string {
  const {
    runtime,
    req,
    source,
    target,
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
    extraLatencyMs,
  } = params;

  const blockedSniffer = plan.wallBlockedSniffers[0];
  if (blockedSniffer) {
    runtime.pushCallout(blockedSniffer, bi('🧱 Wall Blocked Tap!', '🧱 墙体阻断窃听!'), 'blue');
    runtime.pushEvent(
      'blue',
      'success',
      bi('🧱 RF Shield Wall Blocked Eavesdropping', '🧱 物理 RF 墙体阻断无线窃听'),
      bi('High-attenuation wall physically blocked Red Team sniffing (+12 Blue).', '红狐狸的监听射线被高衰减墙体物理隔断 (+12 蓝队)。')
    );
  }
  if (req.simulatedDrop) {
    runtime.pushEvent(
      'system',
      'warning',
      bi('💥 TCP Segment Dropped on Link', '💥 TCP 分段链路丢包'),
      bi(`${req.phaseLabel} lost; halving cwnd and triggering retransmit`, `${req.phaseLabel} 丢失，触发 cwnd 减半与自动重传`),
      source.id
    );
    runtime.pushCallout(source.id, bi('🔁 Loss → Retransmit!', '🔁 丢包触发重传!'), 'amber');
    return '';
  }
  if (blockedBy) {
    runtime.pushEvent(
      'blue',
      'success',
      bi(`Blue/Pipeline Blocked Packet (${req.protocol})`, `蓝队/管线拦截报文 (${req.protocol})`),
      blockReason || bi('ACL/IPS/PKI/Congestion Drop', 'ACL/IPS/PKI/拥塞丢包'),
      blockedBy
    );
    runtime.pushCallout(
      blockedBy,
      blockReason?.includes('TAIL_DROP')
        ? bi('🔥 Tail Drop!', '🔥 拥塞尾丢包!')
        : blockReason?.includes('PKI_')
          ? bi('📜 PKI Rejected!', '📜 PKI 证书拒收!')
          : ipsTriggeredNodeId
            ? bi('⚡ IPS Auto-Blocked!', '⚡ IPS 自动封禁!')
            : bi('🚫 Policy Blocked!', '🚫 策略拦截!'),
      blockReason?.includes('TAIL_DROP') ? 'amber' : 'blue'
    );
    return bi(`Blocked by ${blockReason}`, `被 ${blockReason} 拦截`);
  }
  if (tamperCaught) {
    runtime.pushEvent('blue', 'critical', bi('🛡️ Receiver Rejected Tampered Packet', '🛡️ 接收端真实拒收篡改包'), blockReason || '', target.id);
    runtime.pushCallout(target.id, bi('🛡️ Tamper Caught!', '🛡️ 篡改被识破!'), 'blue');
    return bi('Rejected: signature/AEAD verification failed', '验签/AEAD 解密失败已拒收');
  }
  if (tamperedBy) {
    runtime.pushEvent(
      'red',
      'critical',
      bi('🦊 Plaintext Payload Silently Tampered', '🦊 明文载荷遭静默篡改'),
      bi(`Receiver got forged payload: ${deliveredText}`, `接收端收到伪造载荷: ${deliveredText}`),
      tamperedBy
    );
    runtime.pushCallout(tamperedBy, bi('🦊 Tampered!', '🦊 篡改得手!'), 'red');
    return bi('Plaintext tampered', '明文遭篡改');
  }
  if (plan.interceptedBy.length > 0) {
    const snifferId = plan.interceptedBy[0] ?? target.id;
    if (attackerReadable) {
      runtime.pushEvent(
        'red',
        'warning',
        bi('🦊 Plaintext Secret Intercepted', '🦊 窃听到明文敏感数据'),
        bi(`Leaked payload: "${req.payload.slice(0, 42)}"`, `载荷泄露: "${req.payload.slice(0, 42)}"`),
        snifferId
      );
      runtime.pushCallout(snifferId, bi('🦊 Plaintext Sniffed!', '🦊 截获明文!'), 'red');
      return bi(`Delivered to ${target.name}, but plaintext was sniffed`, `送达 ${target.name}，但被明文窃听`);
    }
    runtime.pushEvent(
      'blue',
      'info',
      bi(`🔒 Tapped but Ciphertext Safe (${wireCryptoForSeal})`, `🔒 截获但密文安全 (${wireCryptoForSeal})`),
      bi('Red Team captured the frame but cannot decrypt ciphertext.', '红队捕获到帧，但无法解密密文。'),
      snifferId
    );
    runtime.pushCallout(snifferId, bi('🔒 Unreadable Cipher', '🔒 密文看不懂…'), 'teal');
    return bi(`Delivered encrypted to ${target.name} in ${plan.pathNodeIds.length - 1} hops`, `经 ${plan.pathNodeIds.length - 1} 跳加密送达 ${target.name}`);
  }
  return `${lbNote ? `${lbNote} | ` : ''}${redirectedNote ? `${redirectedNote} | ` : ''}${bi(`Delivered to ${target.name} in ${plan.pathNodeIds.length - 1} hops (${wireCryptoForSeal})`, `经 ${plan.pathNodeIds.length - 1} 跳送达 ${target.name} (${wireCryptoForSeal})`)}${
    extraLatencyMs > 0 ? bi(` +${extraLatencyMs}ms queue`, ` +${extraLatencyMs}ms 排队延迟`) : ''
  }`;
}
