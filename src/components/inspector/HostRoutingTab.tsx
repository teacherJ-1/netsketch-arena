import React, { useEffect, useState } from 'react';
import { BgpRelationship, HostNode } from '../../engine/types';
import { useBi } from '../../i18n';
import { HostBgpNatSection } from './HostBgpNatSection';

interface HostRoutingTabProps {
  node: HostNode;
  allNodes: HostNode[];
  onUpdateNode: (id: string, patch: Partial<HostNode>) => void;
  onReconvergeBgp?: () => void;
}

export const HostRoutingTab: React.FC<HostRoutingTabProps> = ({ node, allNodes, onUpdateNode, onReconvergeBgp }) => {
  const bi = useBi();
  const [bgpPrefix, setBgpPrefix] = useState(node.cidr);
  const [bgpRtbh, setBgpRtbh] = useState(false);

  useEffect(() => {
    setBgpPrefix(node.cidr);
    setBgpRtbh(false);
  }, [node.id, node.cidr]);

  const isL3Device =
    node.bgpEnabled || node.type === 'router' || node.type === 'blue_firewall' || node.type === 'vpn_gateway';

  return (
    <div className="stack-sm">
      {/* Anycast, Multi-Area OSPF & STP Broadcast Storm controls */}
      <div className="sketch-card teal-tint stack-xs">
        <div className="section-label">
          <span>
            {bi('Anycast · Multi-Area OSPF · Broadcast Storm Control', 'Anycast 任播 · 多区 OSPF · 广播风暴控制')}
          </span>
        </div>
        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Anycast Shared IP (e.g. 1.1.1.1)', 'Anycast 共享公网 IP (如 1.1.1.1)')}</label>
            <input
              className="sketch-input mono-sm"
              value={node.anycastIp || ''}
              onChange={(e) => onUpdateNode(node.id, { anycastIp: e.target.value.trim() || undefined })}
              placeholder={bi('Empty = unicast node', '留空=单播节点')}
            />
          </div>
          <div className="field-row">
            <label>{bi('OSPF Area ID (0 = Backbone)', 'OSPF 区域号 (0=骨干区)')}</label>
            <input
              type="number"
              min={0}
              max={99}
              className="sketch-input mono-sm"
              value={node.ospfArea ?? 0}
              onChange={(e) => onUpdateNode(node.id, { ospfArea: Math.max(0, Number(e.target.value) || 0) })}
            />
          </div>
        </div>
        <div className="row-wrap text-xs">
          <label className="row-xs" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(node.ospfStubArea)}
              onChange={(e) => onUpdateNode(node.id, { ospfStubArea: e.target.checked })}
            />
            {bi('OSPF Stub Area (0.0.0.0/0 summary only)', '设为 OSPF Stub 末梢区 (仅收 0.0.0.0/0 汇总)')}
          </label>
          {node.type === 'switch' && (
            <label className="row-xs" style={{ cursor: 'pointer', color: 'var(--red)', fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={Boolean(node.stpDisabled)}
                onChange={(e) => onUpdateNode(node.id, { stpDisabled: e.target.checked })}
              />
              {bi(
                'Disable STP (Loops trigger L2 broadcast storms)',
                '关闭 STP（环路将触发二层广播风暴）'
              )}
            </label>
          )}
        </div>
      </div>

      {/* BGP Commercial Policy & Manual Prefix / RTBH Announce */}
      {isL3Device && (
        <div className="sketch-card teal-tint stack-xs">
          <div className="section-label">
            <span>
              {bi('BGP Policy & Manual Announce', 'BGP 商业策略与手动通告')} (AS
              {node.asNumber || bi('Unset', '未配')})
            </span>
          </div>
          <div className="grid-2">
            <div className="field-row">
              <label>{bi('Autonomous System (AS#)', '自治系统号 (AS#)')}</label>
              <input
                type="number"
                className="sketch-input mono-sm"
                value={node.asNumber ?? ''}
                placeholder={bi('e.g. 65001', '如 65001')}
                onChange={(e) =>
                  onUpdateNode(node.id, {
                    asNumber: e.target.value ? Number(e.target.value) : undefined,
                    bgpEnabled: Boolean(e.target.value),
                  })
                }
              />
            </div>
            <label className="row-xs text-xs" style={{ marginTop: 14, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(node.rpkiEnabled)}
                onChange={(e) => onUpdateNode(node.id, { rpkiEnabled: e.target.checked })}
              />
              {bi('Enable RPKI ROV Anti-Hijack', '启用 RPKI ROV 防劫持')}
            </label>
          </div>

          {node.bgpPeers && node.bgpPeers.length > 0 && (
            <div className="stack-xs">
              {node.bgpPeers.map((peer, idx) => (
                <div
                  key={peer.peerNodeId}
                  className="sub-row-card stack-xs"
                  style={{ background: peer.enforceValleyFree ? 'var(--teal-soft)' : 'var(--red-soft)' }}
                >
                  <div className="row-between">
                    <b className="mono-xs">
                      Peer AS{peer.peerAs}
                      {peer.peerAs === node.asNumber ? ' (iBGP)' : ' (eBGP)'}
                    </b>
                    <div className="row-xs">
                      <select
                        className="sketch-select"
                        style={{ width: 92, padding: '1px 4px', fontSize: 10 }}
                        value={peer.relationship}
                        onChange={(e) => {
                          const rel = e.target.value as BgpRelationship;
                          const nextPeers = node.bgpPeers!.map((bp, j) =>
                            j === idx ? { ...bp, relationship: rel } : bp
                          );
                          onUpdateNode(node.id, { bgpPeers: nextPeers });
                          onReconvergeBgp?.();
                        }}
                      >
                        <option value="customer">Customer (200)</option>
                        <option value="peer">Peer (100)</option>
                        <option value="provider">Provider (50)</option>
                      </select>
                      <button
                        className="sketch-btn sm danger"
                        style={{ padding: '1px 5px', fontSize: 10 }}
                        onClick={() => {
                          onUpdateNode(node.id, { bgpPeers: node.bgpPeers!.filter((_, j) => j !== idx) });
                          onReconvergeBgp?.();
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  <div className="row-wrap text-xs">
                    <label className="row-xs" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={peer.enforceValleyFree}
                        onChange={(e) => {
                          const nextPeers = node.bgpPeers!.map((bp, j) =>
                            j === idx ? { ...bp, enforceValleyFree: e.target.checked } : bp
                          );
                          onUpdateNode(node.id, { bgpPeers: nextPeers });
                          onReconvergeBgp?.();
                        }}
                      />
                      Valley-Free
                    </label>
                    <label className="row-xs" style={{ cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={peer.acceptRtbhCommunity !== false}
                        onChange={(e) => {
                          const nextPeers = node.bgpPeers!.map((bp, j) =>
                            j === idx ? { ...bp, acceptRtbhCommunity: e.target.checked } : bp
                          );
                          onUpdateNode(node.id, { bgpPeers: nextPeers });
                          onReconvergeBgp?.();
                        }}
                      />
                      RTBH
                    </label>
                    <label className="row-xs">
                      Prepend:
                      <input
                        type="number"
                        min={0}
                        max={6}
                        style={{ width: 34, fontSize: 10.5 }}
                        value={peer.exportAsPathPrepend ?? 0}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(6, Number(e.target.value) || 0));
                          const nextPeers = node.bgpPeers!.map((bp, j) =>
                            j === idx ? { ...bp, exportAsPathPrepend: val } : bp
                          );
                          onUpdateNode(node.id, { bgpPeers: nextPeers });
                          onReconvergeBgp?.();
                        }}
                      />
                    </label>
                    <label className="row-xs">
                      MED:
                      <input
                        type="number"
                        min={0}
                        max={9999}
                        style={{ width: 42, fontSize: 10.5 }}
                        value={peer.exportMed ?? 0}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          const nextPeers = node.bgpPeers!.map((bp, j) =>
                            j === idx ? { ...bp, exportMed: val } : bp
                          );
                          onUpdateNode(node.id, { bgpPeers: nextPeers });
                          onReconvergeBgp?.();
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="row-wrap">
            <input
              className="sketch-input mono-sm"
              style={{ flex: 1, minWidth: 110 }}
              value={bgpPrefix}
              onChange={(e) => setBgpPrefix(e.target.value)}
              placeholder="100.64.80.0/24"
            />
            <label className="row-xs text-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={bgpRtbh} onChange={(e) => setBgpRtbh(e.target.checked)} />
              {bi('65535:666 Blackhole', '65535:666 黑洞')}
            </label>
            <button
              className="sketch-btn sm primary"
              onClick={() => {
                const pfx = bgpPrefix.trim();
                if (!pfx) return;
                const prev = node.bgpTable || [];
                onUpdateNode(node.id, {
                  bgpEnabled: true,
                  bgpTable: [
                    ...prev.filter((b) => b.prefix !== pfx),
                    {
                      prefix: pfx,
                      originAs: node.asNumber || 65001,
                      asPath: [node.asNumber || 65001],
                      nextHopIp: '0.0.0.0',
                      nextHopNodeId: node.id,
                      localPref: 200,
                      rpkiStatus: 'VALID',
                      communities: bgpRtbh ? ['65535:666'] : undefined,
                      blackholed: bgpRtbh,
                    },
                  ],
                });
                onReconvergeBgp?.();
              }}
            >
              {bi('Announce', '通告前缀')}
            </button>
          </div>
        </div>
      )}

      {/* Switch CAM Table & Editable STP Bridge Priority */}
      {node.type === 'switch' && (
        <div className="sketch-card blue-tint stack-xs">
          <div className="section-label">
            <span>
              {bi('L2 Switch CAM / MAC Table', '二层交换机 CAM/MAC 地址表')} ({node.macTable?.length || 0})
            </span>
          </div>
          <div className="field-row">
            <label>{bi('STP Bridge Priority (lower wins Root Bridge, step 4096)', 'STP 桥优先级（越小越优先当根桥，如 4096）')}</label>
            <input
              type="number"
              min={0}
              max={61440}
              step={4096}
              className="sketch-input mono-xs"
              value={node.bridgePriority ?? 32768}
              onChange={(e) =>
                onUpdateNode(node.id, {
                  bridgePriority: Math.max(0, Math.min(61440, Number(e.target.value) || 0)),
                })
              }
            />
          </div>
          {!node.macTable || node.macTable.length === 0 ? (
            <div className="text-xs text-muted">
              {bi(
                'Send traffic across this switch to dynamically learn MAC-to-port bindings.',
                '发送数据包经过此交换机后自动学习 MAC 地址与端口映射。'
              )}
            </div>
          ) : (
            <div className="mono-box">
              {node.macTable.slice(0, 8).map((m, idx) => (
                <div key={idx}>
                  VLAN{m.vlanId} | {m.mac} → <b>{m.peerName}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Editable Static Routes, NAT/DNAT, and Add BGP Peer / RR */}
      <HostBgpNatSection
        node={node}
        allNodes={allNodes}
        onUpdateNode={onUpdateNode}
        onReconvergeBgp={onReconvergeBgp}
      />

      {/* BGP RIB & Live NAT Translation Table */}
      {isL3Device && ((node.bgpTable && node.bgpTable.length > 0) || (node.natTable && node.natTable.length > 0)) && (
        <div className="sketch-card stack-xs">
          <div className="section-label">
            <span>
              {bi('BGP RIB & Live NAT Translations', 'BGP 路由库与实时 NAT 转换表')} ({node.natTable?.length || 0})
            </span>
            <span className="tag teal">
              {node.asNumber ? `AS${node.asNumber}` : `Area ${node.ospfArea ?? 0}`}
            </span>
          </div>
          {node.bgpTable && node.bgpTable.length > 0 && (
            <div className="mono-box" style={{ background: 'var(--paper-warm)' }}>
              <b>
                {bi(
                  `BGP-4 RIB (${node.bgpTable.length} prefixes):`,
                  `BGP-4 路由表 (${node.bgpTable.length} 前缀):`
                )}
              </b>
              {node.bgpTable.map((b, i) => (
                <div
                  key={i}
                  style={{
                    color: b.hijacked || b.leaked ? 'var(--red)' : b.blackholed ? 'var(--ink-muted)' : 'inherit',
                  }}
                >
                  {b.prefix} [{b.learnedVia ?? 'eBGP'}] LP:{b.localPref} MED:{b.med ?? 0} AS:[{b.asPath.join('→')}] RPKI:{b.rpkiStatus}
                  {b.hijacked ? ' [HIJACK]' : ''}
                  {b.leaked ? ' [LEAK]' : ''}
                  {b.blackholed ? ' [RTBH]' : ''}
                </div>
              ))}
            </div>
          )}
          {node.natTable && node.natTable.length > 0 && (
            <div className="mono-box" style={{ background: 'var(--paper-warm)' }}>
              <b>
                {bi(
                  `NAT/DNAT Translation Table (${node.natPublicIp || node.ip}):`,
                  `NAT/DNAT 实时转换表 (${node.natPublicIp || node.ip}):`
                )}
              </b>
              {node.natTable.slice(0, 6).map((nt) => (
                <div key={nt.id}>
                  [{nt.kind ?? 'SNAT'}] {nt.insideLocal} ↔ <b>{nt.insideGlobal}</b> ⇒ {nt.outsideDst}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
