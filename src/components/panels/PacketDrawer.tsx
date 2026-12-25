import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Trash2,
  Lock,
  Unlock,
  Activity,
  Workflow,
  Download,
  Filter,
  X,
} from 'lucide-react';
import { BattleEvent, HostNode, SimPacket, TcpSession } from '../../engine/types';
import { MEDIUM_CATALOG } from '../../engine/catalog';
import { exportPacketsToPcap } from '../../engine/pcapExporter';
import { useUiStore } from '../../store/uiStore';
import { useBi, useT } from '../../i18n';
import { PacketStatusBadge, WiresharkDecodeTree } from './WiresharkDecodeTree';
import { PacketHexDump } from './PacketHexDump';
import { BattleTimelineTab, TcpSessionsTab } from './PacketDrawerTabs';
import { matchesPacketDisplayFilter } from './packetFilter';

interface PacketDrawerProps {
  packets: SimPacket[];
  events: BattleEvent[];
  tcpSessions: TcpSession[];
  nodes: HostNode[];
  onReplayPacket: (pkt: SimPacket) => void;
  onClearPackets: () => void;
}

export const PacketDrawer: React.FC<PacketDrawerProps> = React.memo(
  ({ packets, events, tcpSessions, nodes, onReplayPacket, onClearPackets }) => {
    const [collapsed, setCollapsed] = useState(true);
    const [tab, setTab] = useState<'wireshark' | 'tcp' | 'timeline'>('wireshark');
    const [detailMode, setDetailMode] = useState<'decode' | 'hex'>('decode');
    const [displayFilter, setDisplayFilter] = useState('');
    const [selectedPacketId, setSelectedPacketId] = useState<string | null>(null);
    const [pcapHint, setPcapHint] = useState('');
    const drawerExpandSignal = useUiStore((s) => s.drawerExpandSignal);
    const drawerHeight = useUiStore((s) => s.drawerHeight);
    const setDrawerHeight = useUiStore((s) => s.setDrawerHeight);
    const locale = useUiStore((s) => s.locale);
    const isEn = locale === 'en-US';
    const t = useT();
    const bi = useBi();
    const [resizingDrawer, setResizingDrawer] = useState(false);

    const handleStartResizeDrawer = (e: React.MouseEvent) => {
      if (collapsed) return;
      e.preventDefault();
      setResizingDrawer(true);
      const startY = e.clientY;
      const startH = drawerHeight;
      const onMove = (ev: MouseEvent) => {
        setDrawerHeight(startH + (startY - ev.clientY));
      };
      const onUp = () => {
        setResizingDrawer(false);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    useEffect(() => {
      if (drawerExpandSignal > 0) {
        setTab('wireshark');
        setCollapsed(false);
      }
    }, [drawerExpandSignal]);

    const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
    const filteredPackets = useMemo(
      () => (displayFilter.trim() ? packets.filter((p) => matchesPacketDisplayFilter(p, displayFilter, nodeMap)) : packets),
      [packets, displayFilter, nodeMap]
    );
    const selectedPacket = filteredPackets.find((p) => p.id === selectedPacketId) || filteredPackets[0] || null;

    const handleExportPcap = async () => {
      if (packets.length === 0) return;
      const bytes = exportPacketsToPcap(packets);
      const filename = `netsketch-capture-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.pcap`;
      if (window.netSketchBridge?.savePcapBinary) {
        const res = await window.netSketchBridge.savePcapBinary(filename, bytes);
        if (!res.canceled) {
          setPcapHint(bi(`Exported ${bytes.length} B .pcap`, `已导出 ${bytes.length} B .pcap`));
          setTimeout(() => setPcapHint(''), 3500);
        }
        return;
      }
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/vnd.tcpdump.pcap' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setPcapHint(bi(`Downloaded ${bytes.length} B .pcap`, `已下载 ${bytes.length} B .pcap`));
      setTimeout(() => setPcapHint(''), 3500);
    };

    const formatTime = (ts: number) => {
      const d = new Date(ts);
      return `${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}`;
    };

    return (
      <>
        {!collapsed && (
          <div
            className={`pane-splitter-h ${resizingDrawer ? 'dragging' : ''}`}
            data-testid="drawer-splitter"
            title={bi('Drag vertically to resize capture drawer (double-click to reset)', '上下拖拽调节抓包抽屉高度（双击恢复默认高度）')}
            onMouseDown={handleStartResizeDrawer}
            onDoubleClick={() => setDrawerHeight(224)}
          />
        )}
        <section
          className={`bottom-drawer ${collapsed ? 'collapsed' : ''}`}
          style={collapsed ? undefined : { height: drawerHeight }}
        >
          <div className="drawer-header">
            <div className="drawer-tabs">
              <button
                className={`sketch-btn sm ${tab === 'wireshark' ? 'primary' : ''}`}
                onClick={() => {
                  setTab('wireshark');
                  setCollapsed(false);
                }}
              >
                🔎 {t.drawerCapture} ({packets.length})
              </button>
              <button
                className={`sketch-btn sm ${tab === 'tcp' ? 'teal' : ''}`}
                onClick={() => {
                  setTab('tcp');
                  setCollapsed(false);
                }}
              >
                <Workflow size={12} /> {t.drawerTcp} ({tcpSessions.length})
              </button>
              <button
                className={`sketch-btn sm ${tab === 'timeline' ? 'amber' : ''}`}
                onClick={() => {
                  setTab('timeline');
                  setCollapsed(false);
                }}
              >
                <Activity size={12} /> {t.drawerTimeline} ({events.length})
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {pcapHint && (
                <span
                  style={{ fontSize: 11, fontWeight: 800, color: 'var(--teal)', fontFamily: 'var(--font-mono)' }}
                >
                  {pcapHint}
                </span>
              )}
              <button
                className="sketch-btn sm teal"
                disabled={packets.length === 0}
                onClick={() => void handleExportPcap()}
                data-testid="export-pcap-btn"
                title="Export standard Libpcap 2.4 (.pcap) for Wireshark / tshark"
              >
                <Download size={12} /> {t.exportPcap}
              </button>
              <button className="sketch-btn sm" onClick={onClearPackets} title={t.clear}>
                <Trash2 size={12} /> {t.clear}
              </button>
              <button
                className="sketch-btn sm"
                data-testid="toggle-drawer-btn"
                onClick={() => setCollapsed(!collapsed)}
              >
                {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                {collapsed ? t.expand : t.collapse}
              </button>
            </div>
          </div>

          {!collapsed && tab === 'wireshark' && (
            <div className="drawer-body">
              <div className="packet-table-wrap" style={{ display: 'flex', flexDirection: 'column' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 8px',
                    borderBottom: '1.5px solid var(--border-ink)',
                    background: 'var(--paper-warm)',
                  }}
                >
                  <Filter size={12} color="var(--blue)" />
                  <input
                    className="sketch-input mono-xs"
                    style={{ flex: 1, padding: '2px 6px', fontSize: 11 }}
                    aria-label={bi('Packet display filter', '抓包显示过滤器')}
                    value={displayFilter}
                    onChange={(e) => setDisplayFilter(e.target.value)}
                    placeholder={bi(
                      'Filter: proto:https  ip:10.0.20.10  port:443  status:blocked  or free text…',
                      '过滤：proto:https  ip:10.0.20.10  port:443  status:blocked  或任意关键词…'
                    )}
                  />
                  {displayFilter && (
                    <>
                      <span className="tag blue" style={{ fontSize: 10 }}>
                        {filteredPackets.length}/{packets.length}
                      </span>
                      <button
                        className="sketch-btn sm"
                        style={{ padding: '1px 4px' }}
                        onClick={() => setDisplayFilter('')}
                        aria-label={bi('Clear filter', '清除过滤')}
                      >
                        <X size={11} />
                      </button>
                    </>
                  )}
                </div>
                <div style={{ flex: 1, overflowY: 'auto' }}>
                <table className="sketch-table">
                  <thead>
                    <tr>
                      <th>{t.colTime}</th>
                      <th>{t.colSrcDst}</th>
                      <th>{t.colProto}</th>
                      <th>{t.colMedium}</th>
                      <th>{t.colCipher}</th>
                      <th>{t.colStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPackets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}
                        >
                          {packets.length === 0
                            ? t.drawerEmpty
                            : bi('No captured frames match current display filter.', '没有符合当前过滤条件的抓包帧。')}
                        </td>
                      </tr>
                    ) : (
                      filteredPackets.map((p) => {
                        const srcName = nodeMap.get(p.sourceId)?.name || p.srcIp;
                        const dstName = nodeMap.get(p.targetId)?.name || p.dstIp;
                        const isSel = selectedPacket?.id === p.id;
                        return (
                          <tr
                            key={p.id}
                            className={isSel ? 'selected' : ''}
                            onClick={() => setSelectedPacketId(p.id)}
                          >
                            <td>{formatTime(p.timestamp)}</td>
                            <td>
                              {srcName} → {dstName}
                            </td>
                            <td>
                              {p.isReply ? (
                                <span className="tag blue" style={{ marginRight: 4 }}>
                                  ↩ {locale === 'en-US' ? 'Reply' : '回包'}
                                </span>
                              ) : null}
                              <b>{p.phaseLabel || p.protocol}</b>
                            </td>
                            <td>
                              <span className="tag gray">
                                {locale === 'en-US'
                                  ? p.medium.replace('_', ' ').toUpperCase()
                                  : MEDIUM_CATALOG[p.medium].label.split(' ')[0]}
                                {p.rssiDbm !== undefined ? ` ${p.rssiDbm}dBm` : ''}
                              </span>
                            </td>
                            <td>
                              <span className={`tag ${p.crypto.algorithm === 'none' ? 'amber' : 'teal'}`}>
                                {p.crypto.algorithm === 'none' ? <Unlock size={10} /> : <Lock size={10} />}
                                {p.crypto.algorithm}
                              </span>
                            </td>
                            <td>
                              <PacketStatusBadge packet={p} isEn={isEn} />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
                </div>
              </div>

              <div className="packet-detail-wrap selectable">
                {!selectedPacket ? (
                  <div style={{ color: 'var(--ink-muted)', fontSize: 12, paddingTop: 12 }}>
                    {bi(
                      'Select any captured frame on the left to inspect L1-L7 headers, TCP SEQ/ACK/Window, NAT mappings, raw hex ciphertext, and Red vs. Blue views.',
                      '点击左侧任意一条抓包记录，查看 L1-L7 协议帧头、TCP SEQ/ACK/Window、NAT 映射、真实十六进制密文及红蓝对照视图。'
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <div style={{ fontWeight: 900 }}>
                        {locale === 'en-US' ? 'Frame' : '帧'} #{selectedPacket.id.slice(-5)} ·{' '}
                        {selectedPacket.phaseLabel || selectedPacket.protocol} ({selectedPacket.sizeBytes} B)
                      </div>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <button
                          className={`sketch-btn sm ${detailMode === 'decode' ? 'primary' : ''}`}
                          style={{ padding: '2px 6px', fontSize: 10.5 }}
                          onClick={() => setDetailMode('decode')}
                        >
                          {bi('Decode', '协议树')}
                        </button>
                        <button
                          className={`sketch-btn sm ${detailMode === 'hex' ? 'primary' : ''}`}
                          style={{ padding: '2px 6px', fontSize: 10.5 }}
                          onClick={() => setDetailMode('hex')}
                        >
                          Hex + ASCII
                        </button>
                        <button
                          className="sketch-btn sm amber"
                          onClick={() => onReplayPacket(selectedPacket)}
                          title={
                            locale === 'en-US'
                              ? 'Replay Attack: re-inject this captured frame'
                              : '模拟重放攻击：重新注入此捕获帧'
                          }
                        >
                          <RefreshCw size={11} /> {locale === 'en-US' ? 'Replay Frame' : '重放此帧'}
                        </button>
                      </div>
                    </div>

                    {detailMode === 'decode' ? (
                      <WiresharkDecodeTree packet={selectedPacket} nodeMap={nodeMap} />
                    ) : (
                      <PacketHexDump packet={selectedPacket} />
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {!collapsed && tab === 'tcp' && <TcpSessionsTab tcpSessions={tcpSessions} />}

          {!collapsed && tab === 'timeline' && (
            <BattleTimelineTab events={events} formatTime={formatTime} />
          )}
        </section>
      </>
    );
  }
);
