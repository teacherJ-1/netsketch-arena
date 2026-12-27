import { useCallback } from 'react';
import { BgpHijackEvent, HostNode } from '../engine/types';
import { deriveMoreSpecificPrefix } from '../engine/subnet';
import { convergeOspfNetwork } from '../engine/routingProtocolEngine';
import { convergeBgpInternet } from '../engine/bgpEngine';
import { PacketDispatchOutcome, SendPacketRequest } from '../engine/dispatch/packetDispatchCore';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { bi } from '../i18n';

export function useRoutingConvergenceOps(
  sendPacketCore: (req: SendPacketRequest) => Promise<PacketDispatchOutcome>
) {
  const handleTriggerOspfConverge = useCallback(async () => {
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
    const res = convergeOspfNetwork(topo.nodes, session.effectiveLinks);
    topo.setNodes(res.updatedNodes);
    session.setScores((s) => ({
      ...s,
      ospfConvergences: s.ospfConvergences + 1,
      blueScore: s.blueScore + 10,
    }));
    const routers = res.updatedNodes.filter((n) => n.type === 'router' || n.type === 'blue_firewall');
    for (const r of routers) {
      const myLsa = r.ospfLsdb?.find((l) => l.routerId === r.id);
      if (!myLsa) continue;
      for (const nb of myLsa.neighbors.slice(0, 2)) {
        void sendPacketCore({
          sourceId: r.id,
          targetId: nb.id,
          protocol: 'OSPF',
          dstPort: 89,
          payload: `OSPFv2 Type-1 LSA seq=${myLsa.seqNum}`,
          crypto: 'none',
          phaseLabel: 'OSPF LSA',
          quietLog: true,
        });
      }
    }
    if (routers[0]) session.pushCallout(routers[0].id, bi('🗺️ OSPF Converged', '🗺️ OSPF 已收敛'), 'teal');
    session.pushEvent(
      'system',
      'success',
      bi('OSPF Dynamic Routing Converged', 'OSPF 动态路由收敛完成'),
      bi(`Flooded ${res.lsasFlooded} LSAs.`, `共泛洪 ${res.lsasFlooded} 条 LSA。`)
    );
  }, [sendPacketCore]);

  const handleTriggerBgpConverge = useCallback(
    (overrideHijack?: BgpHijackEvent | null, overrideNodes?: HostNode[]) => {
      const topo = useTopologyStore.getState();
      const session = useSessionStore.getState();
      const curH = overrideHijack !== undefined ? overrideHijack : session.bgpHijack;
      const srcNodes = overrideNodes || topo.nodes;
      const res = convergeBgpInternet(srcNodes, session.effectiveLinks, curH, topo.subnets);
      topo.setNodes(res.updatedNodes);
      session.setScores((s) => ({
        ...s,
        bgpUpdates: s.bgpUpdates + Math.max(1, res.updatesExchanged),
        rpkiBlocks: s.rpkiBlocks + res.rpkiRejectedCount,
      }));
      for (const [peerA, peerB] of res.peerPairs.slice(0, 4)) {
        void sendPacketCore({
          sourceId: peerA,
          targetId: peerB,
          protocol: 'BGP',
          dstPort: 179,
          payload: 'BGP-4 UPDATE AS-PATH convergence',
          crypto: 'none',
          phaseLabel: 'BGP UPDATE',
          quietLog: true,
        });
      }
      if (res.rpkiRejectedCount > 0) {
        session.pushEvent(
          'blue',
          'success',
          bi(
            `RPKI ROV rejected ${res.rpkiRejectedCount} invalid BGP announcement(s)`,
            `RPKI ROV 拒收 ${res.rpkiRejectedCount} 条非法 BGP 通告`
          ),
          bi(
            'Unauthorized sub-prefix announcements were blocked by ROA validation.',
            '未授权 AS 的子前缀宣告已被 ROA 验证拦截。'
          )
        );
        session.setScores((s) => ({
          ...s,
          blueScore: s.blueScore + 25,
          attacksBlocked: s.attacksBlocked + 1,
        }));
      } else if (res.routeLeaksDetected > 0) {
        session.pushEvent(
          'red',
          'warning',
          bi(
            `Detected ${res.routeLeaksDetected} Gao-Rexford BGP route leak(s)`,
            `检测到 ${res.routeLeaksDetected} 条 Gao-Rexford 商业路由泄漏`
          ),
          bi(
            'Enable Valley-Free policy in the router inspector to block provider leaks.',
            '可在路由器检查器开启 Valley-Free 策略阻断跨 Provider 泄漏。'
          )
        );
      } else if (res.hijackedRouters > 0) {
        session.pushEvent(
          'red',
          'critical',
          bi('BGP Sub-Prefix Hijack Active', 'BGP 子前缀劫持生效'),
          bi(
            `${res.hijackedRouters} router(s) now route traffic to the rogue ASN via LPM.`,
            `${res.hijackedRouters} 台路由器已按最长前缀匹配指向恶意 AS。`
          )
        );
        session.setScores((s) => ({ ...s, redScore: s.redScore + 25 }));
      } else {
        session.pushEvent(
          'system',
          'success',
          bi('BGP-4 Inter-AS Convergence Complete', 'BGP-4 跨 AS 路由收敛完成'),
          bi(
            `Exchanged ${res.updatesExchanged} routes across ${res.peerPairs.length} peer pairs.`,
            `在 ${res.peerPairs.length} 对邻居间交换 ${res.updatesExchanged} 条路由。`
          )
        );
      }
    },
    [sendPacketCore]
  );

  const handleToggleBgpHijack = useCallback(() => {
    const session = useSessionStore.getState();
    if (session.bgpHijack?.active) {
      session.setBgpHijack(null);
      handleTriggerBgpConverge(null);
      return;
    }
    const curNodes = useTopologyStore.getState().nodes;
    const red = curNodes.find((n) => n.type === 'red_attacker');
    const victimServer = curNodes.find((n) => n.type === 'server' || n.type === 'load_balancer');
    if (!red || !victimServer) {
      session.pushEvent(
        'system',
        'warning',
        bi('Cannot Launch BGP Hijack', '无法发起 BGP 劫持'),
        bi('Requires at least 1 Red Team node and 1 target server.', '需要至少 1 台红队节点与 1 台目标服务器。')
      );
      return;
    }
    const redWithAs = curNodes.map((n) =>
      n.id === red.id ? { ...n, asNumber: n.asNumber || 65666, bgpEnabled: true } : n
    );
    const subPrefix = deriveMoreSpecificPrefix(victimServer.cidr);
    const ev: BgpHijackEvent = {
      attackerId: red.id,
      attackerAs: red.asNumber || 65666,
      hijackedPrefix: victimServer.cidr,
      subPrefix,
      active: true,
    };
    session.setBgpHijack(ev);
    session.pushCallout(red.id, bi(`🦊 Announce ${subPrefix}`, `🦊 宣告 ${subPrefix}`), 'red');
    handleTriggerBgpConverge(ev, redWithAs);
  }, [handleTriggerBgpConverge]);

  const handleEnableRpkiAll = useCallback(() => {
    const topo = useTopologyStore.getState();
    topo.pushHistory();
    const upgraded = topo.nodes.map((n) =>
      n.team !== 'red' && (n.type === 'router' || n.type === 'vpn_gateway' || n.type === 'blue_firewall')
        ? { ...n, rpkiEnabled: true }
        : n
    );
    topo.setNodes(upgraded);
    topo.markDirty();
    handleTriggerBgpConverge(useSessionStore.getState().bgpHijack, upgraded);
  }, [handleTriggerBgpConverge]);

  return {
    handleTriggerOspfConverge,
    handleTriggerBgpConverge,
    handleToggleBgpHijack,
    handleEnableRpkiAll,
  };
}
