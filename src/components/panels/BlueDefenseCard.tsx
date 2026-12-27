import React from 'react';
import { Ban, Lock, Shield, Zap } from 'lucide-react';
import { HostNode } from '../../engine/types';
import { useBi } from '../../i18n';

interface BlueDefenseCardProps {
  blueFirewalls: HostNode[];
  selectedFwId: string;
  onSelectFwId: (id: string) => void;
  activeAttacker?: HostNode;
  redNodesCount: number;
  anyIpsOn: boolean;
  anyRedQuarantined: boolean;
  onBlueHardenAll: () => void;
  onBlueEnableDaiAll: () => void;
  onBlueToggleIpsAll: (enabled: boolean) => void;
  onBlueQuarantineRed: (quarantine: boolean) => void;
  onBlueAddAclBlock: (firewallId: string, blockIp: string) => void;
}

export const BlueDefenseCard: React.FC<BlueDefenseCardProps> = ({
  blueFirewalls,
  selectedFwId,
  onSelectFwId,
  activeAttacker,
  redNodesCount,
  anyIpsOn,
  anyRedQuarantined,
  onBlueHardenAll,
  onBlueEnableDaiAll,
  onBlueToggleIpsAll,
  onBlueQuarantineRed,
  onBlueAddAclBlock,
}) => {
  const bi = useBi();

  return (
    <div className="sketch-card blue-tint">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <img className="team-avatar blue" src="./assets/avatars/blue_owl.png" alt="Blue Owl" />
        <div>
          <div style={{ fontWeight: 900, color: 'var(--blue)', fontSize: 13 }}>
            {bi('BLUE OWL SOC · Blue Team Defense', '蓝队应急防御中心 · BLUE OWL SOC')}
          </div>
          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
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
          disabled={redNodesCount === 0}
          onClick={() => onBlueQuarantineRed(!anyRedQuarantined)}
        >
          <Ban size={13} />{' '}
          {anyRedQuarantined
            ? bi('Release Red Quarantine', '解除红队隔离')
            : bi('Quarantine Red Team', '一键隔离红队主机')}
        </button>
      </div>

      <div className="sketch-card" style={{ background: 'var(--paper-card)' }}>
        <div className="section-label">
          <span>{bi('Quick Firewall Block Rule (ACL)', '快速下发防火墙封禁规则 (ACL)')}</span>
        </div>
        <div className="grid-2" style={{ alignItems: 'end' }}>
          <div className="field-row">
            <label>{bi('Enforcement Device', '策略执行设备')}</label>
            <select
              className="sketch-select"
              value={selectedFwId}
              onChange={(e) => onSelectFwId(e.target.value)}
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
  );
};
