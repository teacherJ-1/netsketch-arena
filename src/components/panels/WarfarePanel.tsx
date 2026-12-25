import React, { useEffect, useState } from 'react';
import { Skull, Shield, Radio, Radar, Zap, RefreshCw, Lock, Ban, Flame, Eye } from 'lucide-react';
import { HostNode, MitmRule, MitmSession, TrafficFlowSpec } from '../../engine/types';
import { useBi } from '../../i18n';

interface WarfarePanelProps {
  nodes: HostNode[];
  mitmSessions: MitmSession[];
  hasCapturedPacket: boolean;
  onToggleSniff: (hostId: string, enabled: boolean) => void;
  onStartMitm: (
    attackerId: string,
    victimId: string,
    targetId: string,
    tamperEnabled: boolean,
    tamperText: string,
    rule?: MitmRule
  ) => void;
  onStopAllMitm: () => void;
  onStartBotnetFlow?: (flow: TrafficFlowSpec) => void;
  onPortScan: (attackerId: string, targetId: string) => void;
  onSynFlood: (attackerId: string, targetId: string) => void;
  onRfJam: (attackerId: string) => void;
  onReplayLatest: () => void;
  onBlueHardenAll: () => void;
  onBlueEnableDaiAll: () => void;
  onBlueToggleIpsAll: (enabled: boolean) => void;
  onBlueQuarantineRed: (quarantine: boolean) => void;
  onBlueAddAclBlock: (firewallId: string, blockIp: string) => void;
}

export const WarfarePanel: React.FC<WarfarePanelProps> = ({
  nodes,
  mitmSessions,
  hasCapturedPacket,
  onToggleSniff,
  onStartMitm,
  onStopAllMitm,
  onStartBotnetFlow,
  onPortScan,
  onSynFlood,
  onRfJam,
  onReplayLatest,
  onBlueHardenAll,
  onBlueEnableDaiAll,
  onBlueToggleIpsAll,
  onBlueQuarantineRed,
  onBlueAddAclBlock,
}) => {
  const bi = useBi();
  const redNodes = nodes.filter((n) => n.type === 'red_attacker');
  const victimCandidates = nodes.filter((n) => n.type !== 'red_attacker');
  const blueFirewalls = nodes.filter(
    (n) => n.type === 'blue_firewall' || n.type === 'router' || n.type === 'server'
  );

  const [attackerId, setAttackerId] = useState(redNodes[0]?.id || nodes[0]?.id || '');
  const [victimId, setVictimId] = useState(victimCandidates[0]?.id || '');
  const [targetId, setTargetId] = useState(victimCandidates[victimCandidates.length - 1]?.id || '');
  const [tamperEnabled, setTamperEnabled] = useState(true);
  const [tamperText, setTamperText] = useState('{"from":"Alice","to":"RedFox","amount":999999}');
  const [mitmAction, setMitmAction] = useState<MitmRule['action']>('replace_body');
  const [mitmKeyword, setMitmKeyword] = useState('');
  const [botnetSourceIds, setBotnetSourceIds] = useState<string[]>([]);
  const [botnetRateMbps, setBotnetRateMbps] = useState(900);
  const [selectedFwId, setSelectedFwId] = useState(blueFirewalls[0]?.id || '');

  useEffect(() => {
    const reds = nodes.filter((n) => n.team === 'red');
    const victims = nodes.filter((n) => n.team !== 'red');
    const fws = nodes.filter((n) => n.type === 'blue_firewall' || n.type === 'router');
    const firstRed = reds[0];
    const firstVictim = victims[0];
    const lastVictim = victims[victims.length - 1];
    const firstFw = fws[0];
    if (firstRed && !reds.some((n) => n.id === attackerId)) {
      setAttackerId(firstRed.id);
    }
    if (firstVictim && !victims.some((n) => n.id === victimId)) {
      setVictimId(firstVictim.id);
    }
    if (victims.length > 1 && lastVictim && !victims.some((n) => n.id === targetId)) {
      setTargetId(lastVictim.id);
    }
    if (firstFw && !fws.some((n) => n.id === selectedFwId)) {
      setSelectedFwId(firstFw.id);
    }
  }, [nodes, attackerId, victimId, targetId, selectedFwId]);

  const activeAttacker = nodes.find((n) => n.id === attackerId);
  const activeMitmCount = mitmSessions.filter((m) => m.active).length;
  const anyIpsOn = nodes.some((n) => n.ipsAutoBlock);
  const anyRedQuarantined = redNodes.some((n) => n.status === 'quarantined');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* RED TEAM OPS */}
      <div className="sketch-card red-tint">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <img className="team-avatar red" src="./assets/avatars/red_fox.png" alt="Red Fox" />
          <div>
            <div style={{ fontWeight: 900, color: '#9E1C1C', fontSize: 13 }}>
              {bi('RED FOX OPS · Red Team Console', '红队渗透控制台 · RED FOX OPS')}
            </div>
            <div style={{ fontSize: 11, color: '#7a2b2b' }}>
              {bi(
                'Sniffing · ARP MITM · Port Scan · SYN Flood · Replay · RF Jam',
                '无线嗅探 · ARP 欺骗 MITM · 端口扫描 · SYN 泛洪 · 重放 · RF 干扰'
              )}
            </div>
          </div>
        </div>

        <div className="field-row" style={{ marginBottom: 7 }}>
          <label>{bi('Attacker Node', '红队执行节点')}</label>
          <select
            className="sketch-select"
            value={attackerId}
            onChange={(e) => setAttackerId(e.target.value)}
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} ({n.ip}) {n.type === 'red_attacker' ? '🦊' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid-2" style={{ marginBottom: 7 }}>
          <div className="field-row">
            <label>{bi('Victim / Scan Target A', '受害/扫描目标 A')}</label>
            <select className="sketch-select" value={victimId} onChange={(e) => setVictimId(e.target.value)}>
              {victimCandidates.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.ip})
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>{bi('Peer Target B', '通信对端目标 B')}</label>
            <select className="sketch-select" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              {victimCandidates.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.ip})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Programmable MITM Rule Config */}
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11.5,
            fontWeight: 700,
            marginBottom: 4,
          }}
        >
          <input
            type="checkbox"
            checked={tamperEnabled}
            onChange={(e) => setTamperEnabled(e.target.checked)}
          />
          {bi(
            'Programmable MITM Tamper Policy (Test AEAD / Ed25519 / Downgrade)',
            '可编程中间人 MITM 篡改策略（测试 AEAD / Ed25519 / 降级）'
          )}
        </label>
        {tamperEnabled && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>
            <div className="grid-2" style={{ gap: 4 }}>
              <select
                className="sketch-select"
                style={{ fontSize: 11 }}
                value={mitmAction}
                onChange={(e) =>
                  setMitmAction(
                    e.target.value as 'replace_body' | 'inject_header' | 'strip_tls' | 'sniff_only'
                  )
                }
              >
                <option value="replace_body">{bi('Replace Payload Body', '替换载荷正文')}</option>
                <option value="inject_header">{bi('Inject Malicious Header', '注入恶意 Header')}</option>
                <option value="strip_tls">{bi('Strip / Downgrade TLS', 'TLS 降级剥离')}</option>
                <option value="sniff_only">{bi('Silent Sniff Only', '仅静默窃听')}</option>
              </select>
              <input
                className="sketch-input"
                style={{ fontSize: 11 }}
                value={mitmKeyword}
                onChange={(e) => setMitmKeyword(e.target.value)}
                placeholder={bi('Keyword filter (empty = all)', '关键词过滤 (留空=全部)')}
              />
            </div>
            <input
              className="sketch-input"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}
              value={tamperText}
              onChange={(e) => setTamperText(e.target.value)}
              placeholder={bi('Tampered payload / injected header...', '篡改值 / 注入 Header...')}
            />
          </div>
        )}

        <div className="grid-2" style={{ gap: 6 }}>
          <button
            className={`sketch-btn sm ${activeAttacker?.sniffing ? 'danger' : ''}`}
            disabled={!activeAttacker}
            onClick={() => activeAttacker && onToggleSniff(activeAttacker.id, !activeAttacker.sniffing)}
          >
            <Eye size={13} />{' '}
            {activeAttacker?.sniffing
              ? bi('Stop Passive Sniff', '关闭被动嗅探')
              : bi('Start Passive Sniff', '开启被动嗅探')}
          </button>

          {activeMitmCount > 0 ? (
            <button className="sketch-btn sm" onClick={onStopAllMitm}>
              {bi(`Stop MITM (${activeMitmCount})`, `停止 MITM (${activeMitmCount})`)}
            </button>
          ) : (
            <button
              className="sketch-btn sm danger"
              disabled={!attackerId || !victimId || !targetId}
              onClick={() =>
                onStartMitm(attackerId, victimId, targetId, tamperEnabled, tamperText, {
                  protocol: 'ANY',
                  port: 'ANY',
                  keyword: mitmKeyword.trim() || undefined,
                  action: tamperEnabled ? mitmAction : 'sniff_only',
                  value: tamperText,
                })
              }
            >
              <Skull size={13} /> {bi('ARP Spoof MITM', 'ARP 欺骗 MITM')}
            </button>
          )}

          <button
            className="sketch-btn sm danger"
            disabled={!attackerId || !targetId}
            onClick={() => onPortScan(attackerId, targetId)}
          >
            <Radar size={13} /> {bi('nmap Port Scan', 'nmap 端口扫描')}
          </button>

          <button
            className="sketch-btn sm danger"
            disabled={!attackerId || !targetId}
            onClick={() => onSynFlood(attackerId, targetId)}
          >
            <Flame size={13} /> {bi('SYN Flood DoS', 'SYN 泛洪 DoS')}
          </button>

          <button className="sketch-btn sm amber" disabled={!attackerId} onClick={() => onRfJam(attackerId)}>
            <Radio size={13} /> {bi('RF Band Jamming', '无线频段干扰')}
          </button>

          <button className="sketch-btn sm amber" disabled={!hasCapturedPacket} onClick={onReplayLatest}>
            <RefreshCw size={13} /> {bi('Replay Captured Packet', '重放最近截获包')}
          </button>
        </div>

        {/* Multi-Source Distributed Botnet DDoS Launcher (Injects continuous flow into 10Hz Worker!) */}
        {onStartBotnetFlow && (
          <div style={{ marginTop: 8, paddingTop: 7, borderTop: '1.5px dashed rgba(158,28,28,0.3)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#9E1C1C', marginBottom: 4 }}>
              {bi(
                '🌊 Distributed Botnet DDoS Stress (Drives Link Congestion Heatmap & Tail Drop)',
                '🌊 多源分布式 Botnet DDoS 压测（驱动链路拥塞热力图 & 尾丢包）'
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 5, fontSize: 10.5 }}>
              {nodes
                .filter((n) => n.id !== targetId)
                .slice(0, 6)
                .map((n) => (
                  <label
                    key={n.id}
                    style={{ display: 'flex', alignItems: 'center', gap: 2, cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={botnetSourceIds.includes(n.id)}
                      onChange={(e) =>
                        setBotnetSourceIds((prev) =>
                          e.target.checked ? [...prev, n.id] : prev.filter((x) => x !== n.id)
                        )
                      }
                    />
                    {n.name}
                  </label>
                ))}
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              <input
                type="number"
                className="sketch-input"
                style={{ width: 90, fontSize: 11 }}
                value={botnetRateMbps}
                min={50}
                onChange={(e) => setBotnetRateMbps(Number(e.target.value) || 500)}
              />
              <button
                className="sketch-btn sm danger"
                style={{ flex: 1 }}
                disabled={!targetId}
                onClick={() => {
                  const srcs = botnetSourceIds.length > 0 ? botnetSourceIds : [attackerId];
                  onStartBotnetFlow({
                    id: `botnet-${Date.now()}`,
                    name: bi(
                      `🌊 Botnet DDoS (${srcs.length} src ${botnetRateMbps}Mbps)`,
                      `🌊 Botnet DDoS (${srcs.length}源 ${botnetRateMbps}Mbps)`
                    ),
                    sourceIds: srcs,
                    targetId,
                    protocol: 'TCP',
                    dstPort: 443,
                    rateMbps: botnetRateMbps,
                    attackKind: 'syn_flood',
                    active: true,
                  });
                }}
              >
                <Flame size={12} />{' '}
                {bi(`Launch ${botnetRateMbps} Mbps Flood`, `发射 ${botnetRateMbps} Mbps 持续洪泛`)}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BLUE TEAM OPS */}
      <div className="sketch-card blue-tint">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <img className="team-avatar blue" src="./assets/avatars/blue_owl.png" alt="Blue Owl" />
          <div>
            <div style={{ fontWeight: 900, color: '#1843A3', fontSize: 13 }}>
              {bi('BLUE OWL SOC · Blue Team Defense', '蓝队应急防御中心 · BLUE OWL SOC')}
            </div>
            <div style={{ fontSize: 11, color: '#244b8f' }}>
              {bi(
                'TLS/WPA3 Hardening · Dynamic ARP Inspection · IPS Auto-Block · Quarantine',
                '全网 TLS/WPA3 加固 · 动态 ARP 检测 · IPS 自动封禁 · 隔离反制'
              )}
            </div>
          </div>
        </div>

        <div className="grid-2" style={{ gap: 6, marginBottom: 8 }}>
          <button className="sketch-btn sm primary" onClick={onBlueHardenAll}>
            <Lock size={13} /> {bi('Harden All (TLS1.3+WPA3)', '全网 TLS1.3+WPA3 加固')}
          </button>
          <button className="sketch-btn sm teal" onClick={onBlueEnableDaiAll}>
            <Shield size={13} /> {bi('Enable DAI & Purge ARP', '启用 DAI 清毒防欺骗')}
          </button>
          <button
            className={`sketch-btn sm ${anyIpsOn ? 'teal' : ''}`}
            onClick={() => onBlueToggleIpsAll(!anyIpsOn)}
          >
            <Zap size={13} />{' '}
            {anyIpsOn
              ? bi('IPS Auto-Block: ON', 'IPS 自动封禁: 开')
              : bi('Enable IPS Auto-Block', '开启 IPS 自动拦截')}
          </button>
          <button
            className={`sketch-btn sm ${anyRedQuarantined ? 'amber' : 'primary'}`}
            disabled={redNodes.length === 0}
            onClick={() => onBlueQuarantineRed(!anyRedQuarantined)}
          >
            <Ban size={13} />{' '}
            {anyRedQuarantined
              ? bi('Release Red Quarantine', '解除红队隔离')
              : bi('Quarantine Red Team', '一键隔离红队主机')}
          </button>
        </div>

        <div className="sketch-card" style={{ background: '#fff' }}>
          <div className="section-label">
            <span>{bi('Quick Firewall Block Rule (ACL)', '快速下发防火墙封禁规则 (ACL)')}</span>
          </div>
          <div className="grid-2" style={{ alignItems: 'end' }}>
            <div className="field-row">
              <label>{bi('Enforcement Device', '策略执行设备')}</label>
              <select
                className="sketch-select"
                value={selectedFwId}
                onChange={(e) => setSelectedFwId(e.target.value)}
              >
                {blueFirewalls.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="sketch-btn sm primary"
              disabled={!selectedFwId || !activeAttacker}
              onClick={() => activeAttacker && onBlueAddAclBlock(selectedFwId, activeAttacker.ip)}
            >
              {bi('Block', '封禁')} {activeAttacker?.ip || bi('Attacker IP', '攻击IP')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
