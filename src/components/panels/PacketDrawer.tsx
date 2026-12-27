import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Upload,
  GitCompare,
} from 'lucide-react';
import { BattleEvent, HostNode, SimPacket, TcpSession } from '../../engine/types';
import { MEDIUM_CATALOG } from '../../engine/catalog';
import { buildPacketWireFrame } from '../../engine/pcapExporter';
import { buildFollowStreamFilter } from '../../engine/displayFilterEngine';
import { useUiStore } from '../../store/uiStore';
import { useTopologyStore } from '../../store/topologyStore';
import { useBi, useT } from '../../i18n';
import { localizeMediumLabel } from '../../i18n/catalogLabels';
import { formatFrameShortId, PacketStatusBadge, WiresharkDecodeTree } from './WiresharkDecodeTree';
import { PacketHexDump } from './PacketHexDump';
import { BattleTimelineTab, TcpSessionsTab } from './PacketDrawerTabs';
import { matchesPacketDisplayFilter } from './packetFilter';
import { PacketFilterBar } from './PacketFilterBar';
import { exportSessionPacketsToPcap, importPcapFileToSession } from './packetDrawerIo';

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
    const scenarioLoadKey = useTopologyStore((s) => s.scenarioLoadKey);
    const drawerHeight = useUiStore((s) => s.drawerHeight);

    useEffect(() => {
      setDisplayFilter('');
      setSelectedPacketId(null);
    }, [scenarioLoadKey]);
    const setDrawerHeight = useUiStore((s) => s.setDrawerHeight);
    const locale = useUiStore((s) => s.locale);
    const isEn = locale === 'en-US';
    const t = useT();
    const bi = useBi();
    const [resizingDrawer, setResizingDrawer] = useState(false);
    const [dragHeight, setDragHeight] = useState<number | null>(null);
    const resizeCleanupRef = useRef<(() => void) | null>(null);

    const pcapHintTimerRef = useRef<number | null>(null);
    const showPcapHint = (msg: string) => {
      setPcapHint(msg);
      if (pcapHintTimerRef.current !== null) window.clearTimeout(pcapHintTimerRef.current);
      pcapHintTimerRef.current = window.setTimeout(() => setPcapHint(''), 3500);
    };

    useEffect(
      () => () => {
        resizeCleanupRef.current?.();
        if (pcapHintTimerRef.current !== null) window.clearTimeout(pcapHintTimerRef.current);
      },
      []
    );

    const handleStartResizeDrawer = (e: React.MouseEvent) => {
      if (collapsed) return;
      e.preventDefault();
      resizeCleanupRef.current?.();
      setResizingDrawer(true);
      const startY = e.clientY;
      const startH = drawerHeight;
      let latestH = startH;
      const onMove = (ev: MouseEvent) => {
        latestH = Math.max(120, Math.min(480, Math.round(startH + (startY - ev.clientY))));
        setDragHeight(latestH);
      };
      const cleanup = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        resizeCleanupRef.current = null;
      };
      const onUp = () => {
        cleanup();
        setResizingDrawer(false);
        setDragHeight(null);
        setDrawerHeight(latestH);
      };
      resizeCleanupRef.current = cleanup;
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    useEffect(() => {
      if (drawerExpandSignal > 0) {
        setTab('wireshark');
        setCollapsed(false);
      }
    }, [drawerExpandSignal]);

    const pcapInputRef = useRef<HTMLInputElement | null>(null);
    const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
    const filteredPackets = useMemo(
      () => (displayFilter.trim() ? packets.filter((p) => matchesPacketDisplayFilter(p, displayFilter, nodeMap)) : packets),
      [packets, displayFilter, nodeMap]
    );
    const selectedPacket = filteredPackets.find((p) => p.id === selectedPacketId) || filteredPackets[0] || null;
    const selectedWireLen = useMemo(
      () => (selectedPacket ? buildPacketWireFrame(selectedPacket, 0).length : 0),
      [selectedPacket]
    );

    const handleImportPcapFile = async (file: File) => {
      const res = await importPcapFileToSession(file, nodes);
      if (res.ok) {
        setTab('wireshark');
        setCollapsed(false);
      }
      showPcapHint(res.hint);
    };

    const handleExportPcap = async () => {
      const hint = await exportSessionPacketsToPcap(packets);
      if (hint) showPcapHint(hint);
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
          style={collapsed ? undefined : { height: dragHeight ?? drawerHeight }}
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
              <input
                ref={pcapInputRef}
                type="file"
                accept=".pcap,.pcapng,.cap"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportPcapFile(file);
                  e.target.value = '';
                }}
              />
              <button
                className="sketch-btn sm"
                onClick={() => pcapInputRef.current?.click()}
                data-testid="import-pcap-btn"
                title={bi('Import real Wireshark .pcap file into capture sandbox', '导入真实 Wireshark .pcap 抓包样本到沙盘分析')}
              >
                <Upload size={12} /> {bi('Import .pcap', '导入 .pcap')}
              </button>
              <button
                className="sketch-btn sm teal"
                disabled={packets.length === 0}
                onClick={() => void handleExportPcap()}
                data-testid="export-pcap-btn"
                title={bi(
                  'Export standard Libpcap 2.4 (.pcap) for Wireshark / tshark',
                  '导出标准 Libpcap 2.4 (.pcap) 抓包文件供 Wireshark / tshark 分析'
                )}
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
                <PacketFilterBar
                  value={displayFilter}
                  onChange={setDisplayFilter}
                  matchedCount={filteredPackets.length}
                  totalCount={packets.length}
                />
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
                                {localizeMediumLabel(p.medium, MEDIUM_CATALOG[p.medium].label, locale).split(' ')[0]}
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
                        {locale === 'en-US' ? 'Frame' : '帧'} #{formatFrameShortId(selectedPacket.id)} ·{' '}
                        {selectedPacket.phaseLabel || selectedPacket.protocol} ({selectedWireLen} B)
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
                          className="sketch-btn sm"
                          style={{ padding: '2px 6px', fontSize: 10.5 }}
                          data-testid="follow-stream-btn"
                          onClick={() => setDisplayFilter(buildFollowStreamFilter(selectedPacket))}
                          title={bi('Follow Stream: filter all packets in this 4-tuple conversation', '追踪流：过滤该五元组会话的全部往返报文')}
                        >
                          <GitCompare size={11} /> {bi('Follow Stream', '追踪流')}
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
