import React from 'react';
import { Trash2 } from 'lucide-react';
import { CryptoAlgorithm, HostNode, SubnetZone } from '../../engine/types';
import { CRYPTO_CATALOG } from '../../engine/catalog';
import { TerminalContext } from '../../engine/terminalEngine';
import { useBi, useLocale } from '../../i18n';
import { localizeCryptoName } from '../../i18n/catalogLabels';
import { HostNicSection } from './HostNicSection';
import { HostTerminal } from './HostTerminal';
import { HostPortsDnsSection } from './HostPortsDnsSection';

interface HostOverviewTabProps {
  node: HostNode;
  allNodes: HostNode[];
  subnets: SubnetZone[];
  onUpdateNode: (id: string, patch: Partial<HostNode>, opts?: { coalesceKey?: string }) => void;
  onDeleteNode: (id: string) => void;
  terminalActions: Omit<TerminalContext, 'host' | 'allNodes'>;
}

export const HostOverviewTab: React.FC<HostOverviewTabProps> = ({
  node,
  allNodes,
  subnets,
  onUpdateNode,
  onDeleteNode,
  terminalActions,
}) => {
  const locale = useLocale();
  const bi = useBi();

  const nics =
    node.interfaces && node.interfaces.length > 0
      ? node.interfaces
      : [
          {
            id: 'eth0',
            name: 'eth0',
            mac: node.mac,
            ip: node.ip,
            cidr: node.cidr,
            vlanId: node.vlanId,
            portMode: 'access' as const,
            mtu: 1500,
            capacityMbps: 1000,
            status: 'UP' as const,
          },
        ];

  return (
    <div className="stack-sm">
      <div className="sketch-card stack-xs">
        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Hostname', '主机名')}</label>
            <input
              className="sketch-input"
              value={node.name}
              onChange={(e) => onUpdateNode(node.id, { name: e.target.value }, { coalesceKey: `name:${node.id}` })}
            />
          </div>
          <div className="field-row">
            <label>{bi('IPv4 Address', 'IPv4 地址')}</label>
            <input
              className="sketch-input mono-sm"
              value={node.ip}
              onChange={(e) => {
                const nextIp = e.target.value;
                onUpdateNode(
                  node.id,
                  {
                    ip: nextIp,
                    interfaces: nics.map((nic, idx) => (idx === 0 ? { ...nic, ip: nextIp } : nic)),
                  },
                  { coalesceKey: `ip:${node.id}` }
                );
              }}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Subnet CIDR', '所属子网 CIDR')}</label>
            <select
              className="sketch-select"
              value={node.cidr}
              onChange={(e) => {
                const nextCidr = e.target.value;
                const z = subnets.find((s) => s.cidr === nextCidr);
                const nextVlan = z ? z.vlanId : node.vlanId;
                onUpdateNode(node.id, {
                  cidr: nextCidr,
                  gateway: z ? z.gateway : node.gateway,
                  vlanId: nextVlan,
                  interfaces: nics.map((nic, idx) =>
                    idx === 0 ? { ...nic, cidr: nextCidr, vlanId: nextVlan } : nic
                  ),
                });
              }}
            >
              {subnets.map((s) => (
                <option key={s.id} value={s.cidr}>
                  {s.cidr} (VLAN {s.vlanId})
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>{bi('Default Gateway', '默认网关')}</label>
            <input
              className="sketch-input mono-sm"
              value={node.gateway}
              onChange={(e) => onUpdateNode(node.id, { gateway: e.target.value }, { coalesceKey: `gw:${node.id}` })}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('MAC Address', 'MAC 地址')}</label>
            <input
              className="sketch-input mono-xs"
              value={node.mac}
              onChange={(e) => {
                const nextMac = e.target.value;
                onUpdateNode(
                  node.id,
                  {
                    mac: nextMac,
                    interfaces: nics.map((nic, idx) => (idx === 0 ? { ...nic, mac: nextMac } : nic)),
                  },
                  { coalesceKey: `mac:${node.id}` }
                );
              }}
            />
          </div>
          <div className="field-row">
            <label>{bi('OS / Firmware', '操作系统 / 固件')}</label>
            <input
              className="sketch-input"
              value={node.os}
              onChange={(e) => onUpdateNode(node.id, { os: e.target.value }, { coalesceKey: `os:${node.id}` })}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('IPv6 Address (Dual-Stack)', 'IPv6 地址 (双栈)')}</label>
            <input
              className="sketch-input mono-xs"
              value={node.ipv6 || ''}
              placeholder="2001:db8:10::1"
              onChange={(e) =>
                onUpdateNode(node.id, { ipv6: e.target.value.trim() || undefined }, { coalesceKey: `v6:${node.id}` })
              }
            />
          </div>
          <div className="grid-2" style={{ gap: 4 }}>
            <div className="field-row">
              <label>{bi('VLAN ID', 'VLAN ID')}</label>
              <input
                type="number"
                min={1}
                max={4094}
                className="sketch-input mono-xs"
                value={node.vlanId}
                onChange={(e) => {
                  const nextVlan = Math.max(1, Math.min(4094, Number(e.target.value) || 1));
                  onUpdateNode(node.id, {
                    vlanId: nextVlan,
                    interfaces: nics.map((nic, idx) => (idx === 0 ? { ...nic, vlanId: nextVlan } : nic)),
                  });
                }}
              />
            </div>
            <div className="field-row">
              <label>{bi('Wi-Fi Ch', 'Wi-Fi 信道')}</label>
              <input
                type="number"
                min={1}
                max={165}
                className="sketch-input mono-xs"
                value={node.wifiChannel ?? ''}
                placeholder="6"
                onChange={(e) =>
                  onUpdateNode(node.id, {
                    wifiChannel: e.target.value ? Math.max(1, Math.min(165, Number(e.target.value))) : undefined,
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Default Cipher Suite', '默认通信加密')}</label>
            <select
              className="sketch-select"
              value={node.defaultCrypto}
              onChange={(e) => onUpdateNode(node.id, { defaultCrypto: e.target.value as CryptoAlgorithm })}
            >
              {Object.values(CRYPTO_CATALOG).map((c) => (
                <option key={c.id} value={c.id}>
                  {localizeCryptoName(c, locale)}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>
              {bi('Wireless Radius', '无线覆盖半径')} ({node.wirelessRadius}px)
            </label>
            <input
              type="range"
              min={0}
              max={420}
              step={5}
              value={node.wirelessRadius}
              onChange={(e) =>
                onUpdateNode(node.id, { wirelessRadius: Number(e.target.value) }, { coalesceKey: `rf:${node.id}` })
              }
            />
          </div>
        </div>

        <div className="row-between text-xs" style={{ marginTop: 2 }}>
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={node.status === 'quarantined'}
              onChange={(e) => onUpdateNode(node.id, { status: e.target.checked ? 'quarantined' : 'online' })}
            />
            {bi('Quarantine Node', '隔离节点')}
          </label>
          <button className="sketch-btn sm danger" onClick={() => onDeleteNode(node.id)}>
            <Trash2 size={11} /> {bi('Delete Node', '删除节点')}
          </button>
        </div>
      </div>

      {/* Multi-NIC interface list */}
      <HostNicSection node={node} nics={nics} onUpdateNode={onUpdateNode} />

      {/* Interactive Host CLI Terminal (per-node history + Tab completion + Up/Down) */}
      <HostTerminal node={node} allNodes={allNodes} terminalActions={terminalActions} />

      {/* ARP Cache */}
      {node.arpTable.length > 0 && (
        <div className="sketch-card">
          <div className="section-label">
            <span>{bi(`ARP Cache (${node.arpTable.length})`, `ARP 缓存 (${node.arpTable.length})`)}</span>
          </div>
          <div className="mono-box">
            {node.arpTable.map((a, i) => {
              const remSec = a.expiresAt ? Math.max(0, Math.ceil((a.expiresAt - Date.now()) / 1000)) : null;
              return (
                <div key={i} style={{ color: a.type === 'poisoned' ? 'var(--red)' : 'inherit' }}>
                  {a.ip} → {a.mac} [{a.type.toUpperCase()}
                  {a.type !== 'static' && remSec !== null ? ` · TTL ${remSec}s` : ''}]
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Editable Open Ports / Services & DNS Records */}
      <HostPortsDnsSection node={node} onUpdateNode={onUpdateNode} />
    </div>
  );
};
