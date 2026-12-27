import { MAX_TCP_SESSIONS } from '../../config/constants';
import { bi } from '../../i18n';
import {
  AppProtocol,
  BattleEvent,
  CryptoAlgorithm,
  HashAlgo,
  HostNode,
  MediumType,
  MitmSession,
  NetworkLink,
  NodeCallout,
  RfWall,
  ScoreState,
  SignatureMode,
  TcpSession,
  VpnTunnel,
} from '../types';
import { allocateNextIp } from '../subnet';
import { planPacketRoute } from '../routerEngine';
import { buildHierarchicalDnsPlan } from '../cloudInfraEngine';
import { buildDhcpDoraSequence, buildTcpTlsSequence } from '../protocolStateEngine';
import { createTcpReactiveState, onTcpDupAck, onTcpNewAck, onTcpTimeoutDrop } from '../tcpReactiveEngine';
import { PacketDispatchOutcome, SendPacketRequest } from './packetDispatchCore';

export interface HandshakeSequenceRequest {
  sourceId: string;
  targetId: string;
  protocol: AppProtocol;
  dstPort: number;
  payload: string;
  crypto: CryptoAlgorithm;
  signatureMode: SignatureMode;
  hashAlgo: HashAlgo;
  preferredMedium?: MediumType;
  includeArp: boolean;
  includeTls: boolean;
  includeTeardown: boolean;
  forceDropOnce: boolean;
}

export interface ProtocolRunnerRuntime {
  isCancelled?: () => boolean;
  getNodes: () => HostNode[];
  getLinks: () => NetworkLink[];
  getWalls: () => RfWall[];
  getVpnTunnels: () => VpnTunnel[];
  getMitmSessions: () => MitmSession[];
  getDnsPoisonActive: () => boolean;
  getSpeed: () => number;
  setNodes: (updater: HostNode[] | ((prev: HostNode[]) => HostNode[])) => void;
  setTcpSessions: (updater: TcpSession[] | ((prev: TcpSession[]) => TcpSession[])) => void;
  setScores: (updater: ScoreState | ((prev: ScoreState) => ScoreState)) => void;
  markTopologyDirty: () => void;
  sendPacket: (req: SendPacketRequest) => Promise<PacketDispatchOutcome>;
  pushCallout: (nodeId: string, text: string, tone: NodeCallout['tone']) => void;
  pushEvent: (
    side: BattleEvent['side'],
    severity: BattleEvent['severity'],
    title: string,
    detail: string,
    nodeId?: string
  ) => void;
}

export async function runHandshakeSequence(
  req: HandshakeSequenceRequest,
  runtime: ProtocolRunnerRuntime
): Promise<void> {
  if (runtime.isCancelled?.()) return;
  const nodes = runtime.getNodes();
  const source = nodes.find((n) => n.id === req.sourceId);
  const target = nodes.find((n) => n.id === req.targetId);
  if (!source || !target) return;

  const plan = planPacketRoute({
    source,
    target,
    nodes,
    links: runtime.getLinks(),
    walls: runtime.getWalls(),
    vpnTunnels: runtime.getVpnTunnels(),
    mitmSessions: runtime.getMitmSessions(),
    protocol: req.protocol,
    dstPort: req.dstPort,
    preferredMedium: req.preferredMedium,
  });
  if (!plan.reachable) {
    runtime.pushEvent('system', 'warning', bi('Handshake aborted: route unreachable', '分步握手终止：路由不可达'), plan.reason || '', source.id);
    runtime.pushCallout(source.id, bi('❌ Unreachable', '❌ 路由不可达'), 'red');
    return;
  }

  const srcPort = 42000 + Math.floor(Math.random() * 15000);
  const { frames, initialSession } = buildTcpTlsSequence({
    source,
    target,
    protocol: req.protocol,
    srcPort,
    dstPort: req.dstPort,
    payload: req.payload,
    crypto: req.crypto,
    includeArp: req.includeArp,
    includeTls: req.includeTls && req.crypto !== 'none',
    includeTeardown: req.includeTeardown,
    linkLossRate: plan.maxLinkLossRate,
    forceDropOnce: req.forceDropOnce,
  });

  runtime.setTcpSessions((prev) => [initialSession, ...prev.slice(0, MAX_TCP_SESSIONS - 1)]);
  runtime.pushEvent(
    'system',
    'info',
    bi(`Started sliding-window handshake (${source.name} ↔ ${target.name})`, `启动滑动窗口握手 (${source.name} ↔ ${target.name})`),
    bi(`${frames.length} steps total`, `共 ${frames.length} 步`)
  );

  let reactiveTcp = createTcpReactiveState(1001, 16, 200);
  let i = 0;
  while (i < frames.length) {
    const curStep = frames[i];
    if (!curStep) break;
    const batch: typeof frames = [curStep];
    while (
      curStep.windowBatchId !== undefined &&
      i + 1 < frames.length &&
      frames[i + 1]?.windowBatchId === curStep.windowBatchId
    ) {
      i += 1;
      const nextFrame = frames[i];
      if (nextFrame) batch.push(nextFrame);
    }

    const dispatchStep = (step: (typeof frames)[number], isReactiveRetransmit = false) => {
      if (step.isRetransmit && !isReactiveRetransmit) {
        reactiveTcp = onTcpDupAck(reactiveTcp, step.seqNum ?? 0).state;
      }
      return runtime.sendPacket({
        sourceId: step.direction === 'forward' ? source.id : target.id,
        targetId: step.direction === 'forward' ? target.id : source.id,
        protocol: step.protocol,
        srcPort: step.direction === 'forward' ? srcPort : req.dstPort,
        dstPort: step.direction === 'forward' ? req.dstPort : srcPort,
        payload: step.payload,
        crypto: step.useCrypto,
        signatureMode: step.useCrypto !== 'none' ? req.signatureMode : 'none',
        hashAlgo: req.hashAlgo,
        preferredMedium: req.preferredMedium,
        phaseLabel: isReactiveRetransmit ? `RETX ${step.phaseLabel}` : step.phaseLabel,
        tcpFlags: step.tcpFlags,
        seqNum: step.seqNum,
        ackNum: step.ackNum,
        // TCP header Window advertises receiver rwnd, never sender congestion window cwnd.
        windowSize: 65535,
        simulatedDrop: isReactiveRetransmit ? false : step.simulatedDrop,
        quietLog: !step.simulatedDrop && !step.isRetransmit && !isReactiveRetransmit && !step.phaseLabel.startsWith('WIN#'),
      });
    };

    const results = await Promise.all(batch.map((step) => dispatchStep(step)));

    const retryableIndices = results
      .map((r, idx) => (!r.ok && !batch[idx]?.simulatedDrop && r.dropped && !r.blocked ? idx : -1))
      .filter((idx) => idx >= 0);

    if (retryableIndices.length > 0) {
      const firstLost = batch[retryableIndices[0]!]!;
      const dropDecision = onTcpTimeoutDrop(reactiveTcp, firstLost.seqNum ?? 0);
      reactiveTcp = dropDecision.state;
      runtime.pushEvent(
        'system',
        'warning',
        bi('TCP RTO Retransmit (RFC 5681)', 'TCP 超时重传 (RFC 5681)'),
        dropDecision.reason,
        source.id
      );
      await new Promise((r) => setTimeout(r, Math.min(600, Math.round(reactiveTcp.rtoMs / runtime.getSpeed()))));
      const retryResults = await Promise.all(retryableIndices.map((idx) => dispatchStep(batch[idx]!, true)));
      retryableIndices.forEach((origIdx, rIdx) => {
        const retryRes = retryResults[rIdx];
        if (retryRes) results[origIdx] = retryRes;
      });
    }

    const fatalIdx = results.findIndex((r, idx) => !r.ok && !batch[idx]?.simulatedDrop);
    if (fatalIdx < 0 && retryableIndices.length === 0) {
      reactiveTcp = onTcpNewAck(reactiveTcp, batch[batch.length - 1]!.ackNum ?? 0).state;
    }

    if (fatalIdx >= 0) {
      const fatalStep = batch[fatalIdx];
      const fatalRes = results[fatalIdx];
      runtime.setTcpSessions((prev) =>
        prev.map((s) => (s.id === initialSession.id ? { ...s, state: 'CLOSED', updatedAt: Date.now() } : s))
      );
      runtime.pushEvent(
        'system',
        'critical',
        bi('TCP Session Aborted (RST/TIMEOUT)', 'TCP 会话异常中止 (RST/TIMEOUT)'),
        bi(`Step "${fatalStep?.phaseLabel ?? ''}" blocked: ${fatalRes?.summary ?? ''}`, `步骤「${fatalStep?.phaseLabel ?? ''}」受阻：${fatalRes?.summary ?? ''}`),
        source.id
      );
      runtime.pushCallout(source.id, bi('⛔ TCP RST', '⛔ TCP RST 中断'), 'red');
      return;
    }

    const lastSnap = batch[batch.length - 1]?.sessionSnapshot;
    if (lastSnap) {
      runtime.setTcpSessions((prev) =>
        prev.map((s) => (s.id === initialSession.id ? { ...s, ...lastSnap, updatedAt: Date.now() } : s))
      );
    }

    await new Promise((r) => setTimeout(r, Math.max(240, Math.round(480 / runtime.getSpeed()))));
    if (runtime.isCancelled?.()) return;
    i += 1;
  }

  runtime.pushCallout(target.id, bi('✅ TCP/TLS Complete', '✅ TCP/TLS 会话完成'), 'teal');
}

export async function runDhcpDoraSequence(clientId: string, runtime: ProtocolRunnerRuntime): Promise<void> {
  if (runtime.isCancelled?.()) return;
  const nodes = runtime.getNodes();
  const client = nodes.find((n) => n.id === clientId);
  const servers = nodes.filter(
    (n) =>
      (n.type === 'router' || n.type === 'server') &&
      n.id !== clientId &&
      n.status !== 'offline' &&
      n.status !== 'quarantined'
  );
  const dhcpSrv = servers.find((n) => n.cidr === client?.cidr) ?? servers[0];
  if (!client || !dhcpSrv) return;

  const newIp = allocateNextIp(
    client.cidr,
    nodes.filter((n) => n.id !== client.id).map((n) => n.ip)
  );
  const frames = buildDhcpDoraSequence(client, dhcpSrv, newIp);
  for (const f of frames) {
    const res = await runtime.sendPacket({
      sourceId: f.direction === 'forward' ? client.id : dhcpSrv.id,
      targetId: f.direction === 'forward' ? dhcpSrv.id : client.id,
      protocol: 'DHCP',
      srcPort: f.direction === 'forward' ? 68 : 67,
      dstPort: f.direction === 'forward' ? 67 : 68,
      payload: f.payload,
      crypto: 'none',
      phaseLabel: f.phaseLabel,
      quietLog: true,
    });
    if (!res.ok) {
      runtime.pushEvent(
        'system',
        'warning',
        bi(`DHCP DORA failed (${f.phaseLabel})`, `DHCP DORA 失败 (${f.phaseLabel})`),
        bi(`Lease request aborted: ${res.summary}`, `租约申请中止：${res.summary}`),
        client.id
      );
      runtime.pushCallout(client.id, bi('❌ DHCP Timeout', '❌ DHCP 超时'), 'red');
      return;
    }
    await new Promise((r) => setTimeout(r, 380));
    if (runtime.isCancelled?.()) return;
  }

  runtime.setNodes((prev) => prev.map((n) => (n.id === client.id ? { ...n, ip: newIp, interfaces: n.interfaces?.map((nic, i) => i ? nic : { ...nic, ip: newIp }) } : n)));
  runtime.markTopologyDirty();
  runtime.pushCallout(client.id, bi(`DHCP IP: ${newIp}`, `DHCP 获 IP: ${newIp}`), 'teal');
  runtime.pushEvent('system', 'success', bi('DHCP ACK Lease Active', 'DHCP ACK 租约生效'), bi(`${client.name} leased dynamic IP: ${newIp}`, `${client.name} 已获得动态 IP: ${newIp}`));
}

export async function runDnsQuerySequence(
  clientId: string,
  domain: string,
  runtime: ProtocolRunnerRuntime
): Promise<string> {
  if (runtime.isCancelled?.()) return '';
  const nodes = runtime.getNodes();
  const client = nodes.find((n) => n.id === clientId);
  if (!client) return bi('Client not found', '客户端不存在');
  const dnsPoisonActive = runtime.getDnsPoisonActive();
  const plan = buildHierarchicalDnsPlan(domain, nodes, dnsPoisonActive);
  if (plan.steps.length === 0) return bi('No DNS server in topology', '拓扑中不存在 DNS 服务器');

  for (const st of plan.steps) {
    const res = await runtime.sendPacket({
      sourceId: client.id,
      targetId: st.serverId,
      protocol: 'DNS',
      dstPort: 53,
      payload: st.detail,
      crypto: 'none',
      phaseLabel: st.label,
      quietLog: true,
    });
    if (!res.ok) {
      runtime.pushEvent(
        'system',
        'warning',
        bi(`DNS Lookup Failed (${domain})`, `DNS 解析失败 (${domain})`),
        bi(`Could not reach ${st.serverName}: ${res.summary}`, `无法到达 ${st.serverName}: ${res.summary}`),
        client.id
      );
      runtime.pushCallout(client.id, '❌ DNS SERVFAIL', 'red');
      return `;; connection timed out; ${st.serverName} unreachable (${res.summary})`;
    }
    await new Promise((r) => setTimeout(r, 400));
    if (runtime.isCancelled?.()) return '';
  }

  if (plan.dnssecBlocked) {
    runtime.pushCallout(client.id, bi('🛡️ DNSSEC Protected', '🛡️ DNSSEC 防投毒'), 'blue');
    runtime.pushEvent(
      'blue',
      'success',
      bi('DNSSEC Blocked Cache Poisoning', 'DNSSEC 拦截 DNS 缓存投毒'),
      bi(`Verified ${domain} → ${plan.resolvedIp} (+20 Blue)`, `正确解析 ${domain} → ${plan.resolvedIp} (+20 蓝队)`)
    );
    runtime.setScores((s) => ({ ...s, blueScore: s.blueScore + 20, attacksBlocked: s.attacksBlocked + 1 }));
    return bi(`Server: DNSSEC-Verified\nName:   ${domain}\nAddress: ${plan.resolvedIp} (DNSSEC blocked poison)`, `Server: DNSSEC-Verified\nName:   ${domain}\nAddress: ${plan.resolvedIp} (DNSSEC 拦截投毒)`);
  }
  if (dnsPoisonActive) {
    runtime.pushCallout(client.id, bi(`☠️ DNS Poisoned→${plan.resolvedIp}`, `☠️ DNS 被投毒→${plan.resolvedIp}`), 'red');
    runtime.pushEvent(
      'red',
      'critical',
      bi('DNS Cache Poisoning Succeeded', 'DNS 缓存投毒生效'),
      bi(`Domain ${domain} redirected to ${plan.resolvedIp} (+25 Red)`, `目标域名 ${domain} 被错误指向 ${plan.resolvedIp} (+25 红队)`)
    );
    runtime.setScores((s) => ({ ...s, redScore: s.redScore + 25 }));
    return `Server: Poisoned-DNS\nName:   ${domain}\nAddress: ${plan.resolvedIp} [POISONED]`;
  }
  runtime.pushCallout(client.id, `DNS: ${plan.resolvedIp}`, 'blue');
  runtime.pushEvent('system', 'info', bi(`Hierarchical DNS Resolved: ${domain}`, `多级 DNS 解析完成：${domain}`), bi(`Returned IP ${plan.resolvedIp}`, `返回 IP ${plan.resolvedIp}`));
  return `Name:    ${domain}\nAddress: ${plan.resolvedIp}`;
}
