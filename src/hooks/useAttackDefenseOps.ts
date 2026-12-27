import { useCallback, useEffect } from 'react';
import { CryptoAlgorithm, MitmRule, SimPacket } from '../engine/types';
import { isL3Forwarder } from '../engine/routing/linkDiscovery';
import { PacketDispatchOutcome, SendPacketRequest } from '../engine/dispatch/packetDispatchCore';
import { AUTO_BATTLE_INTERVAL_MS } from '../config/constants';
import { useTopologyStore } from '../store/topologyStore';
import { getCapturedEnvelope, useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { useSimRuntimeStore } from '../store/simRuntimeStore';
import { useRoutingConvergenceOps } from './useRoutingConvergenceOps';
import { useBlueDefenseOps } from './useBlueDefenseOps';
import { bi } from '../i18n';

interface UseAttackDefenseOpsOptions {
  sendPacketCore: (req: SendPacketRequest) => Promise<PacketDispatchOutcome>;
}

export function useAttackDefenseOps({ sendPacketCore }: UseAttackDefenseOpsOptions) {
  const autoBattle = useUiStore((s) => s.autoBattle);
  const running = useSimRuntimeStore((s) => s.running);
  const routingOps = useRoutingConvergenceOps(sendPacketCore);
  const blueOps = useBlueDefenseOps(routingOps.handleTriggerBgpConverge);

  const handleStartMitm = useCallback(
    (
      attackerId: string,
      victimId: string,
      targetId: string,
      tamperEnabled: boolean,
      tamperText: string,
      rule?: MitmRule
    ) => {
      const curNodes = useTopologyStore.getState().nodes;
      const session = useSessionStore.getState();
      const attacker = curNodes.find((n) => n.id === attackerId);
      const victim = curNodes.find((n) => n.id === victimId);
      const target = curNodes.find((n) => n.id === targetId);
      if (!attacker || !victim || !target) return bi('Invalid node', '节点无效');
      if (attacker.status === 'offline' || attacker.status === 'quarantined')
        return bi('Attack failed: attacker node is offline or quarantined', '攻击失败：攻击节点离线或已隔离');
      // Traverse only the L2 broadcast domain (stop at L3 forwarders so remote-subnet DAI does not leak across routers).
      const nodeMap = new Map(curNodes.map((n) => [n.id, n]));
      const connected = new Set<string>();
      const queue = [attackerId, victimId];
      while (queue.length) {
        const currentId = queue.shift()!;
        if (connected.has(currentId)) continue;
        connected.add(currentId);
        const curNode = nodeMap.get(currentId);
        if (curNode && currentId !== attackerId && currentId !== victimId && isL3Forwarder(curNode)) continue;
        for (const link of session.effectiveLinks) {
          if (!link.active || link.jammed || (link.sourceId !== currentId && link.targetId !== currentId))
            continue;
          const nextId = link.sourceId === currentId ? link.targetId : link.sourceId;
          const nextNode = nodeMap.get(nextId);
          if (nextNode && isL3Forwarder(nextNode)) continue;
          queue.push(nextId);
        }
      }
      const guard = victim.daiEnabled
        ? victim
        : curNodes.find((n) => n.type === 'switch' && n.daiEnabled && connected.has(n.id));
      if (guard) {
        session.pushEvent(
          'blue',
          'success',
          bi('DAI Blocked ARP Spoofing', 'DAI 阻断 ARP 欺骗'),
          bi(`${guard.name} rejected forged ARP reply.`, `${guard.name} 拒绝伪造 ARP 响应。`),
          guard.id
        );
        session.pushCallout(guard.id, bi('🛡️ DAI Blocked', '🛡️ DAI 阻断欺骗'), 'blue');
        session.setScores((s) => ({
          ...s,
          blueScore: s.blueScore + 20,
          attacksBlocked: s.attacksBlocked + 1,
        }));
        return bi(`Attack failed: ${guard.name} has DAI enabled`, `攻击失败：${guard.name} 已开启 DAI`);
      }
      session.setMitmSessions((prev) => [
        ...prev.filter((m) => m.victimId !== victimId),
        {
          id: `mitm-${Date.now()}`,
          attackerId,
          victimId,
          targetId,
          active: true,
          tamperEnabled,
          tamperText,
          rule,
        },
      ]);
      useTopologyStore.getState().setNodes((prev) =>
        prev.map((n) =>
          n.id === victimId
            ? {
                ...n,
                arpTable: [
                  ...n.arpTable.filter((a) => a.ip !== target.ip),
                  {
                    ip: target.ip,
                    mac: attacker.mac,
                    type: 'poisoned',
                    updatedAt: Date.now(),
                    expiresAt: Date.now() + 60000,
                  },
                ],
              }
            : n
        )
      );
      session.pushEvent(
        'red',
        'critical',
        bi('ARP Spoof MITM Established', 'ARP 欺骗 MITM 已建立'),
        bi(`${attacker.name} hijacked ${victim.name} ↔ ${target.name}`, `${attacker.name} 劫持 ${victim.name} ↔ ${target.name}`),
        attacker.id
      );
      session.pushCallout(attacker.id, bi('🦊 ARP Poisoned', '🦊 ARP 投毒成功'), 'red');
      session.setScores((s) => ({ ...s, redScore: s.redScore + 15 }));
      return bi('ARP Spoof MITM active', 'ARP 欺骗已激活');
    },
    []
  );

  const handlePortScan = useCallback(
    async (attackerId: string, targetId: string): Promise<string> => {
      const curNodes = useTopologyStore.getState().nodes;
      const session = useSessionStore.getState();
      const attacker = curNodes.find((n) => n.id === attackerId);
      const target = curNodes.find((n) => n.id === targetId);
      if (!attacker || !target) return bi('Invalid target', '目标无效');
      const probe = await sendPacketCore({
        sourceId: attackerId,
        targetId,
        protocol: 'TCP',
        dstPort: 80,
        payload: `NMAP SYN SCAN -> ${target.ip}`,
        crypto: 'none',
        attackKind: 'port_scan',
        phaseLabel: 'NMAP SCAN',
      });
      if (!probe.ok) {
        return `Nmap scan blocked/unreachable for ${target.name} (${target.ip}): ${probe.summary}`;
      }
      if (target.honeypot) {
        session.pushEvent(
          'blue',
          'success',
          bi('Honeypot Caught Red Scan', '蜜罐捕获红队扫描'),
          bi(`${attacker.name} triggered honeypot on ${target.name}.`, `${attacker.name} 命中 ${target.name} 蜜罐。`),
          target.id
        );
        session.pushCallout(target.id, bi('🍯 Honeypot +30', '🍯 蜜罐抓捕 +30'), 'blue');
        session.setScores((s) => ({
          ...s,
          blueScore: s.blueScore + 30,
          attacksBlocked: s.attacksBlocked + 1,
        }));
        return bi('[HONEYPOT ALERT] Blue Team honeypot triggered', '[HONEYPOT ALERT] 踩中蓝队蜜罐');
      }
      session.setScores((s) => ({ ...s, redScore: s.redScore + 10 }));
      session.pushCallout(attacker.id, bi(`🔍 ${target.services.length} ports found`, `🔍 发现 ${target.services.length} 端口`), 'red');
      return [
        `Nmap scan report for ${target.name} (${target.ip}) [${target.os}]`,
        ...target.services.map((s) => `  ${s.port}/${s.protocol.toLowerCase()}  ${s.state}  ${s.service}`),
      ].join('\n');
    },
    [sendPacketCore]
  );

  const handleSynFlood = useCallback(
    async (attackerId: string, targetId: string) => {
      const target = useTopologyStore.getState().nodes.find((n) => n.id === targetId);
      if (!target) return;
      const res = await sendPacketCore({
        sourceId: attackerId,
        targetId,
        protocol: 'TCP',
        dstPort: 443,
        payload: 'SYN FLOOD BURST',
        crypto: 'none',
        attackKind: 'syn_flood',
        phaseLabel: 'SYN FLOOD',
        burstCount: 4,
      });
      if (!res.ok) return;
      useTopologyStore
        .getState()
        .setNodes((prev) =>
          prev.map((n) =>
            n.id === targetId ? { ...n, cpuLoad: Math.min(100, n.cpuLoad + 55), status: 'under_attack' } : n
          )
        );
      const session = useSessionStore.getState();
      session.pushCallout(targetId, bi('🔥 CPU Overload', '🔥 CPU 告急'), 'red');
      session.setScores((s) => ({ ...s, redScore: s.redScore + 18 }));
    },
    [sendPacketCore]
  );

  const handleRfJam = useCallback((attackerId: string) => {
    const topo = useTopologyStore.getState();
    const attacker = topo.nodes.find((n) => n.id === attackerId);
    if (!attacker) return;
    const nextState = !attacker.jammingActive;
    topo.pushHistory();
    topo.setNodes((prev) => prev.map((n) => (n.id === attackerId ? { ...n, jammingActive: nextState } : n)));
    topo.markDirty();
    const session = useSessionStore.getState();
    session.pushCallout(
      attacker.id,
      nextState ? bi('📡 RF Jam ON', '📡 RF 干扰已开启') : bi('📡 RF Jam OFF', '📡 RF 干扰已关闭'),
      'amber'
    );
    session.pushEvent(
      'red',
      'warning',
      nextState ? bi('RF Spectrum Jamming Enabled', '无线频段干扰已开启') : bi('RF Spectrum Jamming Disabled', '无线频段干扰已关闭'),
      nextState
        ? bi(
            `All wireless links within ${Math.max(attacker.wirelessRadius, 240)}px are jammed.`,
            `半径 ${Math.max(attacker.wirelessRadius, 240)}px 内所有手动及自动无线链路均受到干扰。`
          )
        : bi('RF spectrum returned to normal.', '无线频谱恢复正常。'),
      attacker.id
    );
  }, []);

  const handleReplayPacket = useCallback(
    (pkt: SimPacket) => {
      const exactWire = getCapturedEnvelope(pkt.id);
      void sendPacketCore({
        sourceId: pkt.sourceId,
        targetId: pkt.targetId,
        protocol: pkt.protocol,
        dstPort: pkt.dstPort,
        payload: pkt.plaintext,
        crypto: pkt.crypto.algorithm,
        signatureMode: pkt.crypto.signatureMode,
        hashAlgo: pkt.crypto.hashAlgo,
        preferredMedium: pkt.medium,
        attackKind: 'replay',
        phaseLabel: bi('REPLAY', 'REPLAY 重放'),
        replayedFromId: pkt.id,
        replayEnvelope: exactWire,
      });
    },
    [sendPacketCore]
  );

  useEffect(() => {
    if (!autoBattle || !running) return;
    const timer = setInterval(() => {
      const curNodes = useTopologyStore
        .getState()
        .nodes.filter((n) => n.status !== 'offline' && n.status !== 'quarantined');
      const endpoints = curNodes.filter(
        (n) =>
          n.type === 'pc' ||
          n.type === 'server' ||
          n.type === 'load_balancer' ||
          n.type === 'cdn_edge' ||
          n.type === 'iot_hub'
      );
      const reds = curNodes.filter((n) => n.type === 'red_attacker');
      const roll = Math.random();
      if (roll < 0.74 && endpoints.length >= 2) {
        const src = endpoints[Math.floor(Math.random() * endpoints.length)];
        if (!src) return;
        const dsts = endpoints.filter((n) => n.id !== src.id);
        const dst = dsts[Math.floor(Math.random() * dsts.length)];
        if (!dst) return;
        const algos: CryptoAlgorithm[] = [
          'none',
          'aes-256-gcm',
          'chacha20-poly1305',
          'tls13-aes-256-gcm',
          'sm4-cbc',
          'sm2-ecc',
        ];
        const chosenAlgo: CryptoAlgorithm =
          src.defaultCrypto !== 'none'
            ? src.defaultCrypto
            : (algos[Math.floor(Math.random() * algos.length)] ?? 'aes-256-gcm');
        void sendPacketCore({
          sourceId: src.id,
          targetId: dst.id,
          protocol: chosenAlgo === 'none' ? 'HTTP' : 'HTTPS',
          dstPort: chosenAlgo === 'none' ? 80 : 443,
          payload: 'GET /assets/bundle.js',
          crypto: chosenAlgo,
          signatureMode:
            chosenAlgo === 'sm2-ecc' || chosenAlgo === 'sm4-cbc'
              ? 'sm2-sig'
              : chosenAlgo === 'none'
                ? 'none'
                : 'ed25519',
          hashAlgo: chosenAlgo === 'sm2-ecc' || chosenAlgo === 'sm4-cbc' ? 'sm3' : 'sha256',
        });
      } else if (reds.length > 0 && endpoints.length > 0) {
        const red = reds[0];
        const victim = endpoints[Math.floor(Math.random() * endpoints.length)];
        if (!red || !victim) return;
        if (roll < 0.88) void handlePortScan(red.id, victim.id);
        else void handleSynFlood(red.id, victim.id);
      }
    }, AUTO_BATTLE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [autoBattle, running, sendPacketCore, handlePortScan, handleSynFlood]);

  return {
    ...routingOps,
    ...blueOps,
    handleStartMitm,
    handlePortScan,
    handleSynFlood,
    handleRfJam,
    handleReplayPacket,
  };
}
