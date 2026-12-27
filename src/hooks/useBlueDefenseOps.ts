import { useCallback, useEffect } from 'react';
import { ARP_COOLDOWN_TICK_MS, CALLOUT_SWEEP_MS } from '../config/constants';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useSimRuntimeStore } from '../store/simRuntimeStore';
import { bi } from '../i18n';

export function useBlueDefenseOps(reconverge: (hijack: null) => void) {
  useEffect(() => {
    const timer = setInterval(() => {
      const wallNow = Date.now();
      useSessionStore.getState().setCallouts((prev) => {
        const alive = prev.filter((c) => c.expiresAt > wallNow);
        return alive.length === prev.length ? prev : alive;
      });
    }, CALLOUT_SWEEP_MS);
    return () => clearInterval(timer);
  }, []);

  // CPU cooldown and RFC 826 dynamic ARP entry TTL eviction (paused when simulation clock is paused).
  useEffect(() => {
    const timer = setInterval(() => {
      if (!useSimRuntimeStore.getState().running) return;
      const now = Date.now();
      useTopologyStore.getState().setNodes((prev) => {
        let anyChanged = false;
        const next = prev.map((n) => {
          let changed = false;
          let cpuLoad = n.cpuLoad;
          let status = n.status;
          if (cpuLoad > 18 || status === 'under_attack') {
            cpuLoad = Math.max(10, cpuLoad - 9);
            status = status === 'under_attack' && cpuLoad < 45 ? 'online' : status;
            changed = true;
          }
          let arpTable = n.arpTable;
          if (arpTable.some((a) => a.type !== 'static' && a.expiresAt !== undefined && now >= a.expiresAt)) {
            arpTable = arpTable.filter(
              (a) => a.type === 'static' || a.expiresAt === undefined || now < a.expiresAt
            );
            changed = true;
          }
          if (changed) anyChanged = true;
          return changed ? { ...n, cpuLoad, status, arpTable } : n;
        });
        return anyChanged ? next : prev;
      });
    }, ARP_COOLDOWN_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const handleBlueHardenAll = useCallback(() => {
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
    let changedCount = 0;
    topo.pushHistory();
    topo.setNodes((prev) =>
      prev.map((n) => {
        // Blue defense must never mutate Red Team attacker nodes or disable Red RF jammers
        if (n.team === 'red') return n;
        const targetCrypto =
          n.type === 'wifi_ap'
            ? 'wpa3-sae'
            : n.type === 'cellular_5g'
              ? '5g-nea2'
              : n.type === 'iot_hub'
                ? 'zigbee-ccm'
                : 'tls13-aes-256-gcm';
        const nextRpki = true;
        const nextDnssec = n.type === 'dns_root' ? true : n.dnssecEnabled;
        const nextSynCookie = n.type === 'blue_firewall' || n.type === 'router' ? true : n.synCookieEnabled;
        if (
          n.defaultCrypto !== targetCrypto ||
          n.rpkiEnabled !== nextRpki ||
          n.dnssecEnabled !== nextDnssec ||
          n.synCookieEnabled !== nextSynCookie
        ) {
          changedCount += 1;
        }
        return {
          ...n,
          rpkiEnabled: nextRpki,
          dnssecEnabled: nextDnssec,
          synCookieEnabled: nextSynCookie,
          defaultCrypto: targetCrypto,
        };
      })
    );
    if (changedCount > 0) {
      session.setScores((s) => ({ ...s, blueScore: s.blueScore + 25 }));
    }
    topo.markDirty();
    session.pushEvent(
      'blue',
      'success',
      bi('Network Crypto / RPKI / DNSSEC / SYN Cookie Hardened', '全网密码学 / RPKI / DNSSEC / SYN Cookie 已加固'),
      bi('Strong encryption and defenses enabled on Blue infrastructure.', '已为蓝方基础设施启用默认强加密与防护。')
    );
  }, []);

  const handleBlueEnableDaiAll = useCallback(() => {
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
    let changedCount = 0;
    const hadActiveMitm = session.mitmSessions.some((m) => m.active);
    topo.pushHistory();
    topo.setNodes((prev) =>
      prev.map((n) => {
        if (n.team === 'red') return n;
        const hadPoisoned = n.arpTable.some((a) => a.type === 'poisoned');
        if (!n.daiEnabled || hadPoisoned) changedCount += 1;
        return { ...n, daiEnabled: true, arpTable: n.arpTable.filter((a) => a.type !== 'poisoned') };
      })
    );
    session.setMitmSessions([]);
    if (changedCount > 0 || hadActiveMitm) {
      session.setScores((s) => ({
        ...s,
        blueScore: s.blueScore + 20,
        attacksBlocked: s.attacksBlocked + (hadActiveMitm ? 1 : 0),
      }));
    }
    topo.markDirty();
    session.pushEvent(
      'blue',
      'success',
      bi('DAI Enabled & Poisoned ARP Cleared', '全网开启 DAI 并清除中毒 ARP'),
      bi('Active MITM sessions terminated.', '活跃中间人会话已中断。')
    );
  }, []);

  const handleBlueToggleIpsAll = useCallback((enabled: boolean) => {
    const topo = useTopologyStore.getState();
    topo.pushHistory();
    topo.setNodes((prev) =>
      prev.map((n) =>
        n.type === 'blue_firewall' || n.type === 'router'
          ? { ...n, idsEnabled: true, ipsAutoBlock: enabled }
          : n
      )
    );
    topo.markDirty();
    useSessionStore
      .getState()
      .pushEvent(
        'blue',
        'info',
        enabled ? bi('IPS Auto-Block Enabled', 'IPS 自动拦截已开启') : bi('IPS Auto-Block Disabled', 'IPS 自动拦截已关闭'),
        bi('Attack packets will trigger real-time blocking and automatic DENY ACLs.', '攻击报文将触发实时拦截与自动 DENY ACL。')
      );
  }, []);

  const handleBlueQuarantineRed = useCallback(
    (quarantine: boolean) => {
      const topo = useTopologyStore.getState();
      const session = useSessionStore.getState();
      topo.pushHistory();
      topo.setNodes((prev) =>
        prev.map((n) =>
          n.type === 'red_attacker'
            ? { ...n, status: quarantine ? 'quarantined' : 'online', jammingActive: false }
            : n
        )
      );
      if (quarantine) {
        session.setMitmSessions([]);
        session.setBgpHijack(null);
        if (session.bgpHijack) {
          reconverge(null);
        }
      }
      topo.markDirty();
      session.pushEvent(
        'blue',
        'success',
        quarantine ? bi('Red Team Nodes Quarantined', '红队节点已被强制隔离') : bi('Red Team Quarantine Lifted', '已解除红队隔离'),
        ''
      );
    },
    [reconverge]
  );

  const handleAddAclDeny = useCallback((hostId: string, ip: string) => {
    const topo = useTopologyStore.getState();
    topo.pushHistory();
    topo.setNodes((prev) =>
      prev.map((n) =>
        n.id === hostId
          ? {
              ...n,
              firewallRules: [
                ...n.firewallRules,
                {
                  id: `acl-${Date.now()}`,
                  action: 'DENY',
                  sourceIp: ip,
                  protocol: 'ANY',
                  port: 'ANY',
                  enabled: true,
                  comment: bi(`Block ${ip}`, `封禁 ${ip}`),
                },
              ],
            }
          : n
      )
    );
    topo.markDirty();
    useSessionStore
      .getState()
      .pushEvent('blue', 'success', bi('Firewall DENY Rule Deployed', '防火墙下发封禁规则'), bi(`Blocked IP: ${ip}`, `封禁 IP: ${ip}`), hostId);
  }, []);

  return {
    handleBlueHardenAll,
    handleBlueEnableDaiAll,
    handleBlueToggleIpsAll,
    handleBlueQuarantineRed,
    handleAddAclDeny,
  };
}
