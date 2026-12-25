import React from 'react';
import { BattleEvent, TcpSession } from '../../engine/types';
import { useBi } from '../../i18n';

export const TcpSessionsTab: React.FC<{ tcpSessions: TcpSession[] }> = React.memo(({ tcpSessions }) => {
  const bi = useBi();
  return (
    <div className="drawer-body" style={{ overflowY: 'auto' }}>
      <table className="sketch-table">
        <thead>
          <tr>
            <th>{bi('Endpoints (Client ↔ Server)', '会话端点 (Client ↔ Server)')}</th>
            <th>{bi('TCP State', 'TCP 状态机')}</th>
            <th>{bi('TLS 1.3 State', 'TLS 1.3 状态')}</th>
            <th>SEQ / ACK</th>
            <th>{bi('Congestion Window (cwnd / rwnd)', '拥塞窗口 cwnd / rwnd')}</th>
            <th>{bi('Segments Acked', '分段确认进度')}</th>
            <th>{bi('Retransmits (RTX)', '自动重传 (RTX)')}</th>
          </tr>
        </thead>
        <tbody>
          {tcpSessions.length === 0 ? (
            <tr>
              <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: 'var(--ink-muted)' }}>
                {bi(
                  'No TCP sessions yet — click "Run Handshake (TCP 3-Way + Retransmit + TLS)" in the Send panel to watch 3-way handshake, sliding window, AIMD loss recovery, and 4-way FIN live.',
                  '尚无 TCP 会话 — 在右侧「发信协议」点击「分步握手演示 (TCP+TLS)」实时观察三次握手、滑动窗口分段、AIMD 丢包重传与四次挥手！'
                )}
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
                  {s.segmentsAcked} / {s.segmentsTotal} {bi('segs', '段')}
                </td>
                <td>
                  <span className={`tag ${s.retransmits > 0 ? 'red' : 'teal'}`}>
                    {s.retransmits} {bi('RTX', '次重传')}
                  </span>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
});

export const BattleTimelineTab: React.FC<{
  events: BattleEvent[];
  formatTime: (ts: number) => string;
}> = React.memo(({ events, formatTime }) => {
  const bi = useBi();
  return (
    <div
      className="drawer-body"
      style={{ padding: '6px 12px', overflowY: 'auto', flexDirection: 'column', gap: 5 }}
    >
      {events.length === 0 ? (
        <div style={{ color: 'var(--ink-muted)', padding: 16 }}>
          {bi('No battle events recorded yet.', '暂无战报记录。')}
        </div>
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
              background:
                ev.side === 'red'
                  ? 'var(--red-soft)'
                  : ev.side === 'blue'
                    ? 'var(--blue-soft)'
                    : 'var(--paper-warm)',
              fontSize: 12,
            }}
          >
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-muted)' }}>
              {formatTime(ev.timestamp)}
            </span>
            <span className={`tag ${ev.side === 'red' ? 'red' : ev.side === 'blue' ? 'blue' : 'gray'}`}>
              {ev.side === 'red'
                ? bi('🦊 Red', '🦊 红队')
                : ev.side === 'blue'
                  ? bi('🦉 Blue', '🦉 蓝队')
                  : bi('⚙️ System', '⚙️ 系统')}
            </span>
            <b>{ev.title}</b>
            <span style={{ color: 'var(--ink-muted)' }}>{ev.detail}</span>
          </div>
        ))
      )}
    </div>
  );
});
