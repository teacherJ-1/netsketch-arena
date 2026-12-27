import React, { useMemo, useRef, useState } from 'react';
import { Activity, ShieldAlert, X } from 'lucide-react';
import { CongestionAlgo, evaluatePmtuDiscovery, simulateCongestionCurve } from '../../engine/tcpCongestion';
import { useTopologyStore } from '../../store/topologyStore';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBi } from '../../i18n';

interface TcpCongestionModalProps {
  open: boolean;
  onClose: () => void;
}

const ALGOS: CongestionAlgo[] = ['reno', 'cubic', 'bbr'];
const ALGO_COLORS: Record<CongestionAlgo, string> = {
  reno: '#dc2626',
  cubic: '#2563eb',
  bbr: '#0f766e',
};

export const TcpCongestionModal: React.FC<TcpCongestionModalProps> = ({ open, onClose }) => {
  const bi = useBi();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open);
  const nodes = useTopologyStore((s) => s.nodes);

  const [algo, setAlgo] = useState<CongestionAlgo | 'compare'>('compare');
  const [lossRtt, setLossRtt] = useState(8);
  const [rtoRtt, setRtoRtt] = useState(0);
  const [totalRtts, setTotalRtts] = useState(24);
  const [bottleneckMbps, setBottleneckMbps] = useState(100);
  const [packetSize, setPacketSize] = useState(1500);
  const [pathMtu, setPathMtu] = useState(1420);
  const [dfBit, setDfBit] = useState(true);

  const curves = useMemo(() => {
    const targetAlgos: CongestionAlgo[] = algo === 'compare' ? ALGOS : [algo];
    return targetAlgos.map((a) => ({
      algo: a,
      points: simulateCongestionCurve({
        algo: a,
        rtts: totalRtts,
        bottleneckMbps,
        lossRtts: lossRtt > 0 ? [lossRtt] : [],
        timeoutRtts: rtoRtt > 0 ? [rtoRtt] : [],
      }),
    }));
  }, [algo, lossRtt, rtoRtt, totalRtts, bottleneckMbps]);

  const lowestTopologyMtu = useMemo(() => {
    const mtus = nodes.flatMap((n) => (n.interfaces ?? []).map((i) => i.mtu).filter((m) => m > 0));
    return mtus.length > 0 ? Math.min(...mtus) : null;
  }, [nodes]);

  const pmtuResult = useMemo(
    () => evaluatePmtuDiscovery(packetSize, [pathMtu], dfBit),
    [packetSize, pathMtu, dfBit]
  );

  if (!open) return null;

  const allPoints = curves.flatMap((c) => c.points);
  const maxCwnd = Math.max(10, ...allPoints.map((p) => Math.max(p.cwndMss, p.ssthreshMss)));
  const chartW = 560;
  const chartH = 168;
  const toX = (rtt: number) => 36 + ((rtt - 1) / Math.max(1, totalRtts - 1)) * (chartW - 52);
  const toY = (val: number) => chartH - 22 - (val / maxCwnd) * (chartH - 36);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={bi('TCP Congestion & PMTU Lab', 'TCP 拥塞控制与 PMTU 实验室')}
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Activity size={18} color="var(--teal)" />
              {bi('TCP Congestion Control & PMTU Lab', 'TCP 拥塞控制曲线 & PMTU 黑洞实验室')}
            </h2>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              {bi(
                'Compare RFC 5681 Reno (Slow Start / AIMD / 3 DupACK), CUBIC & BBR + RFC 1191 PMTU Discovery',
                '对比 RFC 5681 Reno（慢启动/AIMD/快速重传）、CUBIC 与 BBR 曲线，及 RFC 1191 PMTU 路径发现'
              )}
            </div>
          </div>
          <button className="sketch-btn sm" onClick={onClose} aria-label={bi('Close', '关闭')}>
            <X size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <button
            className={`sketch-btn sm ${algo === 'compare' ? 'teal' : ''}`}
            onClick={() => setAlgo('compare')}
          >
            {bi('Compare All', '三算法同屏对比')}
          </button>
          {ALGOS.map((a) => (
            <button
              key={a}
              className={`sketch-btn sm ${algo === a ? 'primary' : ''}`}
              onClick={() => setAlgo(a)}
            >
              {a.toUpperCase()}
            </button>
          ))}
          <label style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {bi('3-DupACK RTT:', '快重传RTT:')}
            <input
              type="number"
              className="sketch-input"
              style={{ width: 46, padding: '2px 4px', fontSize: 11 }}
              min={0}
              max={totalRtts}
              value={lossRtt}
              onChange={(e) => setLossRtt(Math.max(0, Number(e.target.value)))}
            />
          </label>
          <label style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {bi('RTO RTT:', '超时RTT:')}
            <input
              type="number"
              className="sketch-input"
              style={{ width: 46, padding: '2px 4px', fontSize: 11 }}
              min={0}
              max={totalRtts}
              value={rtoRtt}
              onChange={(e) => setRtoRtt(Math.max(0, Number(e.target.value)))}
            />
          </label>
          <label style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {bi('BW(Mbps):', '带宽:')}
            <input
              type="number"
              className="sketch-input"
              style={{ width: 54, padding: '2px 4px', fontSize: 11 }}
              min={10}
              max={1000}
              value={bottleneckMbps}
              onChange={(e) => setBottleneckMbps(Math.max(10, Math.min(1000, Number(e.target.value) || 100)))}
            />
          </label>
          <label style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            {bi('RTTs:', '周期:')}
            <input
              type="number"
              className="sketch-input"
              style={{ width: 46, padding: '2px 4px', fontSize: 11 }}
              min={8}
              max={60}
              value={totalRtts}
              onChange={(e) => setTotalRtts(Math.max(8, Math.min(60, Number(e.target.value) || 24)))}
            />
          </label>
        </div>

        <div className="sketch-card" style={{ padding: 8, marginBottom: 12 }}>
          <svg width="100%" viewBox={`0 0 ${chartW} ${chartH}`} role="img" aria-label="TCP cwnd chart">
            <line x1={36} y1={14} x2={36} y2={chartH - 22} stroke="var(--border-ink)" strokeWidth={1.2} />
            <line x1={36} y1={chartH - 22} x2={chartW - 12} y2={chartH - 22} stroke="var(--border-ink)" strokeWidth={1.2} />
            <text x={4} y={22} fontSize={9.5} fill="var(--ink-muted)">
              {maxCwnd}
            </text>
            <text x={14} y={chartH - 22} fontSize={9.5} fill="var(--ink-muted)">
              0
            </text>
            {curves.length === 1 && (
              <path
                d={curves[0]!.points
                  .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rtt).toFixed(1)} ${toY(p.ssthreshMss).toFixed(1)}`)
                  .join(' ')}
                fill="none"
                stroke="#d97706"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            )}
            {curves.map((c) => {
              const color = ALGO_COLORS[c.algo];
              const d = c.points
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.rtt).toFixed(1)} ${toY(p.cwndMss).toFixed(1)}`)
                .join(' ');
              return (
                <g key={c.algo}>
                  <path d={d} fill="none" stroke={color} strokeWidth={2.2} />
                  {c.points.map((p) => (
                    <circle
                      key={`${c.algo}-${p.rtt}`}
                      cx={toX(p.rtt)}
                      cy={toY(p.cwndMss)}
                      r={p.event ? 4.2 : 2.1}
                      fill={p.event ? '#dc2626' : color}
                    />
                  ))}
                </g>
              );
            })}
            {curves.map((c, idx) => (
              <text key={`lg-${c.algo}`} x={44 + idx * 82} y={24} fontSize={10} fill={ALGO_COLORS[c.algo]} fontWeight={800}>
                ● {c.algo.toUpperCase()}
              </text>
            ))}
            {curves.length === 1 && (
              <text x={140} y={24} fontSize={10} fill="#d97706" fontWeight={700}>
                --- ssthresh
              </text>
            )}
            <text x={chartW - 76} y={chartH - 6} fontSize={10} fill="var(--ink-muted)">
              RTT 1..{totalRtts}
            </text>
          </svg>
        </div>

        <div className="section-label">
          <span>
            <ShieldAlert size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('RFC 1191 PMTU Discovery & Fragmentation Tester', 'RFC 1191 PMTU 路径发现与分片测试器')}
          </span>
          {lowestTopologyMtu !== null && (
            <button
              type="button"
              className="sketch-btn sm"
              style={{ padding: '1px 6px', fontSize: 10 }}
              onClick={() => setPathMtu(lowestTopologyMtu)}
            >
              {bi(`Use Canvas Min NIC MTU (${lowestTopologyMtu}B)`, `读取画布最小网卡 MTU (${lowestTopologyMtu}B)`)}
            </button>
          )}
        </div>
        <div className="sketch-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 12 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {bi('Packet Bytes:', '报文大小(B):')}
              <input
                type="number"
                className="sketch-input"
                style={{ width: 70, padding: '2px 6px', fontSize: 11.5 }}
                value={packetSize}
                onChange={(e) => setPacketSize(Math.max(64, Number(e.target.value)))}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              {bi('Path MTU (e.g. WireGuard 1420):', '路径 MTU (如 WireGuard 1420):')}
              <input
                type="number"
                className="sketch-input"
                style={{ width: 70, padding: '2px 6px', fontSize: 11.5 }}
                value={pathMtu}
                onChange={(e) => setPathMtu(Math.max(576, Number(e.target.value)))}
              />
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <input type="checkbox" checked={dfBit} onChange={(e) => setDfBit(e.target.checked)} />
              DF=1 (Don&apos;t Fragment)
            </label>
          </div>
          <div
            data-testid="pmtu-result"
            className={`sketch-card ${pmtuResult.allowed ? 'teal-tint' : 'red-tint'}`}
            style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)' }}
          >
            <b>
              {pmtuResult.allowed
                ? '✅ ALLOWED'
                : `⛔ DROPPED (ICMP Type ${pmtuResult.icmpType} Code ${pmtuResult.icmpCode})`}
            </b>
            {' — '}
            {pmtuResult.reason ?? `Fits within PMTU ${pmtuResult.nextHopMtu}B`}
          </div>
        </div>
      </div>
    </div>
  );
};
