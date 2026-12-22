import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { BattleEvent, HostNode, SimPacket, TcpSession } from '../../engine/types';
import { MEDIUM_CATALOG } from '../../engine/catalog';
import { exportPacketsToPcap } from '../../engine/pcapExporter';
import { useUiStore } from '../../store/uiStore';
import { useT } from '../../i18n';
import { PacketStatusBadge, WiresharkDecodeTree } from './WiresharkDecodeTree';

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
    const [selectedPacketId, setSelectedPacketId] = useState<string | null>(null);
    const [pcapHint, setPcapHint] = useState('');
    const drawerExpandSignal = useUiStore((s) => s.drawerExpandSignal);
    const drawerHeight = useUiStore((s) => s.drawerHeight);
    const setDrawerHeight = useUiStore((s) => s.setDrawerHeight);
    const locale = useUiStore((s) => s.locale);
    const isEn = locale === 'en-US';
    const t = useT();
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

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const selectedPacket = packets.find((p) => p.id === selectedPacketId) || packets[0] || null;

    const handleExportPcap = async () => {
      if (packets.length === 0) return;
      const bytes = exportPacketsToPcap(packets);
      const filename = `netsketch-capture-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.pcap`;
      if (window.netSketchBridge?.savePcapBinary) {
        const res = await window.netSketchBridge.savePcapBinary(filename, bytes);
        if (!res.canceled) {
          setPcapHint(`已导出 ${bytes.length} B .pcap`);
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
      setPcapHint(`已下载 ${bytes.length} B .pcap`);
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
            title="上下拖拽调节抓包抽屉高度（双击恢复默认高度）"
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
                  style={{ fontSize: 11, fontWeight: 800, color: '#168A76', fontFamily: 'var(--font-mono)' }}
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
              <div className="packet-table-wrap">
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
                    {packets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}
                        >
                          {t.drawerEmpty}
                        </td>
                      </tr>
                    ) : (
                      packets.map((p) => {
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

              <div className="packet-detail-wrap selectable">
                {!selectedPacket ? (
                  <div style={{ color: 'var(--ink-muted)', fontSize: 12, paddingTop: 12 }}>
                    点击左侧任意一条抓包记录，查看 L1-L7 协议帧头、TCP SEQ/ACK/Window、NAT
                    映射、真实十六进制密文及红蓝对照视图。
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontWeight: 900 }}>
                        {locale === 'en-US' ? 'Frame' : '帧'} #{selectedPacket.id.slice(-5)} ·{' '}
                        {selectedPacket.phaseLabel || selectedPacket.protocol} ({selectedPacket.sizeBytes} B)
                      </div>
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

                    <WiresharkDecodeTree packet={selectedPacket} nodeMap={nodeMap} />
                  </div>
                )}
              </div>
            </div>
          )}

          {!collapsed && tab === 'tcp' && (
            <div className="drawer-body" style={{ overflowY: 'auto' }}>
              <table className="sketch-table">
                <thead>
                  <tr>
                    <th>会话端点 (Client ↔ Server)</th>
                    <th>TCP 状态机</th>
                    <th>TLS 1.3 状态</th>
                    <th>SEQ / ACK</th>
                    <th>拥塞窗口 cwnd / rwnd</th>
                    <th>分段确认进度</th>
                    <th>自动重传 (RTX)</th>
                  </tr>
                </thead>
                <tbody>
                  {tcpSessions.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}>
                        尚无 TCP 会话 — 在右侧「发信协议」点击「分步握手演示
                        (TCP+TLS)」实时观察三次握手、滑动窗口分段、AIMD 丢包重传与四次挥手！
                      </td>
                    </tr>
                  ) : (
                    tcpSessions.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <b>{s.srcName}</b>:{s.srcPort} ↔ <b>{s.dstName}</b>:{s.dstPort}
                        </td>
                        <td>
                          <span
                            className={`tag ${
                              s.state === 'ESTABLISHED' ? 'teal' : s.state === 'CLOSED' ? 'gray' : 'blue'
                            }`}
                          >
                            {s.state}
                          </span>
                        </td>
                        <td>
                          <span className={`tag ${s.tlsState === 'ESTABLISHED' ? 'teal' : 'amber'}`}>
                            {s.tlsState}
                          </span>
                        </td>
                        <td>
                          seq={s.seq} / ack={s.ack}
                        </td>
                        <td>
                          cwnd=<b>{s.cwnd} MSS</b> | rwnd={s.rwnd} B
                        </td>
                        <td>
                          {s.segmentsAcked} / {s.segmentsTotal} 段
                        </td>
                        <td>
                          <span className={`tag ${s.retransmits > 0 ? 'red' : 'teal'}`}>
                            {s.retransmits} 次重传
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {!collapsed && tab === 'timeline' && (
            <div
              className="drawer-body"
              style={{ padding: '6px 12px', overflowY: 'auto', flexDirection: 'column', gap: 5 }}
            >
              {events.length === 0 ? (
                <div style={{ color: 'var(--ink-muted)', padding: 16 }}>暂无战报记录。</div>
              ) : (
                events.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '4px 8px',
                      borderRadius: 8,
                      border: '1.5px solid var(--border-ink)',
                      background: ev.side === 'red' ? '#FDEAEA' : ev.side === 'blue' ? '#E8F0FE' : '#FAF5E9',
                      fontSize: 12,
                    }}
                  >
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)' }}>
                      {formatTime(ev.timestamp)}
                    </span>
                    <span
                      className={`tag ${ev.side === 'red' ? 'red' : ev.side === 'blue' ? 'blue' : 'gray'}`}
                    >
                      {ev.side === 'red' ? '🦊 红队' : ev.side === 'blue' ? '🦉 蓝队' : '⚙️ 系统'}
                    </span>
                    <b>{ev.title}</b>
                    <span style={{ color: 'var(--ink-muted)' }}>{ev.detail}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      </>
    );
  }
);
