import React from 'react';
import { Radio, Trash2 } from 'lucide-react';
import { CryptoAlgorithm, HostNode, MediumType, NetworkLink } from '../../engine/types';
import { CRYPTO_CATALOG, MEDIUM_CATALOG } from '../../engine/catalog';

interface LinkInspectorProps {
  link: NetworkLink;
  allNodes: HostNode[];
  onUpdateLink: (id: string, patch: Partial<NetworkLink>) => void;
  onDeleteLink: (id: string) => void;
}

export const LinkInspector: React.FC<LinkInspectorProps> = React.memo(
  ({ link, allNodes, onUpdateLink, onDeleteLink }) => {
    const src = allNodes.find((n) => n.id === link.sourceId);
    const dst = allNodes.find((n) => n.id === link.targetId);
    const srcNics =
      src?.interfaces && src.interfaces.length > 0 ? src.interfaces : [{ id: 'eth0', ip: src?.ip || '' }];
    const dstNics =
      dst?.interfaces && dst.interfaces.length > 0 ? dst.interfaces : [{ id: 'eth0', ip: dst?.ip || '' }];

    return (
      <div className="stack-md">
        <div className="sketch-card stack-sm">
          <div className="section-label">
            <span>链路属性编辑器</span>
            <span className="tag teal">{MEDIUM_CATALOG[link.medium].standard}</span>
          </div>
          <div style={{ fontWeight: 800 }}>
            {src?.name} ({src?.ip}) ↔ {dst?.name} ({dst?.ip})
          </div>

          <div className="field-row">
            <label>传输介质类型</label>
            <select
              className="sketch-select"
              value={link.medium}
              onChange={(e) => {
                const m = e.target.value as MediumType;
                const meta = MEDIUM_CATALOG[m];
                onUpdateLink(link.id, {
                  medium: m,
                  bandwidthMbps: meta.bandwidthMbps,
                  capacityMbps: meta.bandwidthMbps,
                  latencyMs: meta.latencyMs,
                  lossRate: meta.lossRate,
                  linkSecurity: meta.defaultSecurity,
                });
              }}
            >
              {Object.values(MEDIUM_CATALOG).map((m) => (
                <option key={m.type} value={m.type}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-row">
            <label>链路层加密方式</label>
            <select
              className="sketch-select"
              value={link.linkSecurity}
              onChange={(e) => onUpdateLink(link.id, { linkSecurity: e.target.value as CryptoAlgorithm })}
            >
              {Object.values(CRYPTO_CATALOG).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid-2">
            <div className="field-row">
              <label>链路延迟 (ms)</label>
              <input
                type="number"
                className="sketch-input"
                value={link.latencyMs}
                onChange={(e) =>
                  onUpdateLink(link.id, { latencyMs: Math.max(0.5, Number(e.target.value) || 1) })
                }
              />
            </div>
            <div className="field-row">
              <label>OSPF 链路开销 (Cost)</label>
              <input
                type="number"
                className="sketch-input"
                value={link.ospfCost ?? 1}
                min={1}
                max={100}
                onChange={(e) =>
                  onUpdateLink(link.id, { ospfCost: Math.max(1, Number(e.target.value) || 1) })
                }
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="field-row">
              <label>源端绑定网卡 ({src?.name})</label>
              <select
                className="sketch-select"
                value={link.sourceIfId || srcNics[0]?.id || 'eth0'}
                onChange={(e) =>
                  onUpdateLink(link.id, { sourceIfId: e.target.value, sourceIfName: e.target.value })
                }
              >
                {srcNics.map((nic) => (
                  <option key={nic.id} value={nic.id}>
                    {nic.id} ({nic.ip})
                  </option>
                ))}
              </select>
            </div>
            <div className="field-row">
              <label>目标绑定网卡 ({dst?.name})</label>
              <select
                className="sketch-select"
                value={link.targetIfId || dstNics[0]?.id || 'eth0'}
                onChange={(e) =>
                  onUpdateLink(link.id, { targetIfId: e.target.value, targetIfName: e.target.value })
                }
              >
                {dstNics.map((nic) => (
                  <option key={nic.id} value={nic.id}>
                    {nic.id} ({nic.ip})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="field-row">
              <label>链路带宽上限 (Mbps)</label>
              <input
                type="number"
                className="sketch-input"
                min={1}
                value={link.capacityMbps ?? link.bandwidthMbps}
                onChange={(e) => {
                  const cap = Math.max(1, Number(e.target.value) || 100);
                  onUpdateLink(link.id, { capacityMbps: cap, bandwidthMbps: cap });
                }}
              />
            </div>
            <div className="field-row">
              <label>交换端口模式 (802.1Q)</label>
              <select
                className="sketch-select"
                value={link.portMode || 'access'}
                onChange={(e) => onUpdateLink(link.id, { portMode: e.target.value as 'access' | 'trunk' })}
              >
                <option value="access">Access (单 VLAN)</option>
                <option value="trunk">Trunk (802.1Q 多 VLAN)</option>
              </select>
            </div>
          </div>

          <div className="field-row">
            <label>丢包率 (0~1)</label>
            <input
              type="number"
              step={0.01}
              className="sketch-input"
              value={link.lossRate}
              onChange={(e) =>
                onUpdateLink(link.id, { lossRate: Math.max(0, Math.min(1, Number(e.target.value) || 0)) })
              }
            />
          </div>

          {(link.rssiDbm !== undefined || link.stpState === 'blocking') && (
            <div className="mono-box">
              {link.rssiDbm !== undefined && (
                <div>
                  无线实测 RSSI: <b>{link.rssiDbm} dBm</b> | 墙体衰减: <b>-{link.wallLossDb ?? 0} dB</b>
                  {link.channelConflict ? ' | 同频干扰' : ''}
                </div>
              )}
              {link.stpState === 'blocking' && (
                <div style={{ color: 'var(--amber)' }}>STP 状态: BLOCKING（已自动阻塞防二层广播环路）</div>
              )}
            </div>
          )}

          <div className="grid-2">
            <button
              className={`sketch-btn sm ${link.jammed ? 'teal' : 'amber'}`}
              onClick={() => onUpdateLink(link.id, { jammed: !link.jammed })}
            >
              <Radio size={13} /> {link.jammed ? '解除干扰' : '模拟干扰/中断'}
            </button>
            <button className="sketch-btn sm danger" onClick={() => onDeleteLink(link.id)}>
              <Trash2 size={13} /> 删除链路
            </button>
          </div>
        </div>
      </div>
    );
  }
);
