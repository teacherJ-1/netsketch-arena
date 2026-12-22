import React, { useEffect, useRef, useState } from 'react';
import { Plus, Terminal, Trash2 } from 'lucide-react';
import { CryptoAlgorithm, HostNode, SubnetZone } from '../../engine/types';
import { CRYPTO_CATALOG } from '../../engine/catalog';
import { executeHostCommand, TerminalContext } from '../../engine/terminalEngine';

interface HostOverviewTabProps {
  node: HostNode;
  allNodes: HostNode[];
  subnets: SubnetZone[];
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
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
  const [cliInput, setCliInput] = useState('');
  const [cliLines, setCliLines] = useState<string[]>([
    `Connected to ${node.name} (${node.os}) @ ${node.ip}`,
    `Type 'help' to inspect network stack or launch commands.`,
  ]);
  const outRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCliLines([
      `Connected to ${node.name} (${node.os}) @ ${node.ip}`,
      `Type 'help' to inspect network stack or launch commands.`,
    ]);
  }, [node.id, node.name, node.os, node.ip]);

  useEffect(() => {
    if (outRef.current) outRef.current.scrollTop = outRef.current.scrollHeight;
  }, [cliLines]);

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

  const handleRunCli = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = cliInput.trim();
    if (!cmd) return;
    setCliInput('');
    if (cmd.toLowerCase() === 'clear') {
      setCliLines([]);
      return;
    }
    const promptLine = `root@${node.name.toLowerCase()}:~# ${cmd}`;
    const out = await executeHostCommand(cmd, { host: node, allNodes, ...terminalActions });
    setCliLines((prev) => [...prev.slice(-60), promptLine, ...out]);
  };

  return (
    <div className="stack-sm">
      <div className="sketch-card stack-xs">
        <div className="grid-2">
          <div className="field-row">
            <label>主机名</label>
            <input
              className="sketch-input"
              value={node.name}
              onChange={(e) => onUpdateNode(node.id, { name: e.target.value })}
            />
          </div>
          <div className="field-row">
            <label>IPv4 地址</label>
            <input
              className="sketch-input mono-sm"
              value={node.ip}
              onChange={(e) => onUpdateNode(node.id, { ip: e.target.value })}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>所属子网 CIDR</label>
            <select
              className="sketch-select"
              value={node.cidr}
              onChange={(e) => {
                const z = subnets.find((s) => s.cidr === e.target.value);
                onUpdateNode(node.id, {
                  cidr: e.target.value,
                  gateway: z ? z.gateway : node.gateway,
                  vlanId: z ? z.vlanId : node.vlanId,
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
            <label>默认网关</label>
            <input
              className="sketch-input mono-sm"
              value={node.gateway}
              onChange={(e) => onUpdateNode(node.id, { gateway: e.target.value })}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>默认通信加密</label>
            <select
              className="sketch-select"
              value={node.defaultCrypto}
              onChange={(e) => onUpdateNode(node.id, { defaultCrypto: e.target.value as CryptoAlgorithm })}
            >
              {Object.values(CRYPTO_CATALOG).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>无线覆盖半径 ({node.wirelessRadius}px)</label>
            <input
              type="range"
              min={0}
              max={420}
              step={10}
              value={node.wirelessRadius}
              onChange={(e) => onUpdateNode(node.id, { wirelessRadius: Number(e.target.value) })}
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
            隔离节点
          </label>
          <button className="sketch-btn sm danger" onClick={() => onDeleteNode(node.id)}>
            <Trash2 size={11} /> 删除节点
          </button>
        </div>
      </div>

      {/* Multi-NIC interface list */}
      <div className="sketch-card">
        <div className="section-label">
          <span>多网卡接口管理 ({nics.length})</span>
          <button
            className="sketch-btn sm primary"
            onClick={() => {
              const idx = nics.length;
              const id = `eth${idx}`;
              onUpdateNode(node.id, {
                interfaces: [
                  ...nics,
                  {
                    id,
                    name: id,
                    mac: `02:55:${String(idx + 10).padStart(2, '0')}:00:00:0${(idx % 9) + 1}`,
                    ip: `10.${210 + idx}.0.1`,
                    cidr: `10.${210 + idx}.0.0/24`,
                    vlanId: node.vlanId + idx * 10,
                    portMode: 'access',
                    mtu: 1500,
                    capacityMbps: 1000,
                    status: 'UP',
                  },
                ],
              });
            }}
          >
            <Plus size={11} /> 添加网卡
          </button>
        </div>
        <div className="stack-xs">
          {nics.map((nic, idx) => (
            <div
              key={nic.id}
              className="sub-row-card stack-xs"
              style={{ background: nic.status === 'DOWN' ? '#FDEAEA' : '#FFFDF7' }}
            >
              <div className="row-between">
                <b className="mono-xs">{nic.id}</b>
                <div className="row-xs">
                  <button
                    className={`sketch-btn sm ${nic.status === 'DOWN' ? 'danger' : 'teal'}`}
                    style={{ padding: '1px 6px', fontSize: 10 }}
                    onClick={() => {
                      const next = nics.map((x, j) =>
                        j === idx
                          ? { ...x, status: (x.status === 'DOWN' ? 'UP' : 'DOWN') as 'UP' | 'DOWN' }
                          : x
                      );
                      onUpdateNode(node.id, { interfaces: next });
                    }}
                  >
                    {nic.status === 'DOWN' ? 'DOWN' : 'UP'}
                  </button>
                  <select
                    className="sketch-select"
                    style={{ width: 72, padding: '1px 4px', fontSize: 10 }}
                    value={nic.portMode}
                    onChange={(e) => {
                      const next = nics.map((x, j) =>
                        j === idx ? { ...x, portMode: e.target.value as 'access' | 'trunk' } : x
                      );
                      onUpdateNode(node.id, { interfaces: next });
                    }}
                  >
                    <option value="access">Access</option>
                    <option value="trunk">Trunk</option>
                  </select>
                  {nics.length > 1 && (
                    <button
                      className="sketch-btn sm danger"
                      style={{ padding: '1px 5px' }}
                      onClick={() => onUpdateNode(node.id, { interfaces: nics.filter((_, j) => j !== idx) })}
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
              </div>
              <div className="grid-2" style={{ gap: 4 }}>
                <input
                  className="sketch-input mono-xs"
                  style={{ padding: '2px 5px' }}
                  value={nic.ip}
                  onChange={(e) => {
                    const next = nics.map((x, j) => (j === idx ? { ...x, ip: e.target.value } : x));
                    onUpdateNode(node.id, { interfaces: next, ...(idx === 0 ? { ip: e.target.value } : {}) });
                  }}
                  placeholder="IP"
                />
                <input
                  className="sketch-input mono-xs"
                  style={{ padding: '2px 5px' }}
                  value={nic.cidr}
                  onChange={(e) => {
                    const next = nics.map((x, j) => (j === idx ? { ...x, cidr: e.target.value } : x));
                    onUpdateNode(node.id, {
                      interfaces: next,
                      ...(idx === 0 ? { cidr: e.target.value } : {}),
                    });
                  }}
                  placeholder="CIDR"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Host CLI Terminal */}
      <div>
        <div className="section-label">
          <span>
            <Terminal size={12} style={{ verticalAlign: -2 }} /> 主机交互式终端 (CLI Shell)
          </span>
          <span className="tag gray">KeyFP: {node.keyFingerprint}</span>
        </div>
        <div className="host-terminal">
          <div className="terminal-output selectable" ref={outRef}>
            {cliLines.join('\n')}
          </div>
          <form className="terminal-input-row" onSubmit={handleRunCli}>
            <span style={{ color: '#60a5fa', fontWeight: 700 }}>$</span>
            <input
              value={cliInput}
              onChange={(e) => setCliInput(e.target.value)}
              placeholder="输入 ping 10.0.20.10 / ifconfig / arp -a / nmap / send ..."
            />
            <button type="submit" className="sketch-btn sm primary" style={{ padding: '2px 7px' }}>
              执行
            </button>
          </form>
        </div>
      </div>

      {/* ARP Table & Open Ports */}
      <div className="sketch-card">
        <div className="section-label">
          <span>
            ARP 缓存 ({node.arpTable.length}) &amp; 开放端口 ({node.services.length})
          </span>
        </div>
        {node.arpTable.length > 0 && (
          <div className="mono-box" style={{ marginBottom: 6 }}>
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
        )}
        <div className="row-wrap" style={{ gap: 4 }}>
          {node.services.map((s, idx) => (
            <span key={idx} className="tag blue">
              {s.port}/{s.protocol} {s.service}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
