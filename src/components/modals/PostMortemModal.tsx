import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Copy, ShieldAlert, X, Activity, Target, Unplug } from 'lucide-react';
import { buildPostMortemReport } from '../../engine/postMortemEngine';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useSimRuntimeStore } from '../../store/simRuntimeStore';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBi } from '../../i18n';

interface PostMortemModalProps {
  open: boolean;
  onClose: () => void;
}

const GRADE_COLORS: Record<string, string> = {
  S: '#0f766e',
  A: '#2563eb',
  B: '#d97706',
  C: '#ea580c',
  D: '#dc2626',
};

export const PostMortemModal: React.FC<PostMortemModalProps> = ({ open, onClose }) => {
  const bi = useBi();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open);

  const nodes = useTopologyStore((s) => s.nodes);
  const events = useSessionStore((s) => s.events);
  const packets = useSessionStore((s) => s.packets);
  const scores = useSessionStore((s) => s.scores);
  const effectiveLinks = useSessionStore((s) => s.effectiveLinks);
  const linkLoads = useSimRuntimeStore((s) => s.linkLoads);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    []
  );

  const report = useMemo(
    () => buildPostMortemReport({ events, packets, nodes, links: effectiveLinks, linkLoads }),
    [events, packets, nodes, effectiveLinks, linkLoads]
  );

  if (!open) return null;

  const encPct = Math.round(report.encryptedRatio * 100);
  const redEventsCount = events.filter((e) => e.side === 'red').length;
  const blueEventsCount = events.filter((e) => e.side === 'blue').length;
  const maxTacticCount = Math.max(1, ...report.mitreMatrix.map((t) => t.count));

  const handleCopyMarkdown = () => {
    const lines = [
      `# NetSketch Arena Post-Mortem Report`,
      `- **Resilience Grade**: ${report.grade}`,
      `- **Red vs Blue Score**: ${scores.redScore} : ${scores.blueScore}`,
      `- **Encryption Rate**: ${encPct}%`,
      `- **MTTD**: ${report.mttdMs !== null ? `${report.mttdMs} ms` : 'N/A'} | **MTTR**: ${report.mttrMs !== null ? `${report.mttrMs} ms` : 'N/A'}`,
      `- **Most Targeted Asset**: ${report.mostTargetedNode ? `${report.mostTargetedNode.name} (${report.mostTargetedNode.hits} hits)` : 'None'}`,
      `- **Weakest Link**: ${report.weakestLink ? `${report.weakestLink.label} (${Math.round(report.weakestLink.loadRatio * 100)}%)` : 'None'}`,
      ``,
      `## MITRE ATT&CK Tactics`,
      ...report.mitreMatrix.map((t) => `- ${t.tactic}: ${t.count} (blocked: ${t.blockedCount})`),
    ];
    const p = navigator.clipboard?.writeText(lines.join('\n'));
    if (!p) return;
    p.then(() => {
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }).catch(() => {
      setCopied(false);
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={bi('MITRE ATT&CK Post-Mortem Scorecard', 'MITRE ATT&CK 赛后复盘评分卡')}
        style={{ maxWidth: 680 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Award size={18} color="var(--blue)" />
              {bi('MITRE ATT&CK Post-Mortem Scorecard', 'MITRE ATT&CK 赛后复盘评分卡')}
            </h2>
            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
              {bi(
                'Automated Red vs. Blue incident forensics, MTTD/MTTR telemetry & weakest-link audit',
                '自动红蓝攻防复盘、MTTD/MTTR 响应指标与最薄弱链路审计'
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="sketch-btn sm teal" onClick={handleCopyMarkdown}>
              <Copy size={12} /> {copied ? bi('Copied!', '已复制') : bi('Copy MD', '复制报告')}
            </button>
            <button className="sketch-btn sm" onClick={onClose} aria-label={bi('Close', '关闭')}>
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Grade & Top KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: 12, marginBottom: 12 }}>
          <div
            className="sketch-card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--paper-warm)',
            }}
          >
            <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--ink-muted)' }}>
              {bi('RESILIENCE', '韧性评级')}
            </span>
            <span
              data-testid="postmortem-grade"
              style={{
                fontSize: 42,
                fontWeight: 900,
                lineHeight: 1.1,
                color: GRADE_COLORS[report.grade] ?? 'var(--ink)',
              }}
            >
              {report.grade}
            </span>
          </div>

          <div className="grid-2" style={{ gap: 8 }}>
            <div className="sketch-card blue-tint" style={{ fontSize: 12 }}>
              <div style={{ color: 'var(--ink-muted)', fontSize: 10.5 }}>
                <Activity size={11} style={{ verticalAlign: -1 }} /> {bi('MTTD / MTTR', '平均检测 / 响应时间')}
              </div>
              <div style={{ fontWeight: 900, fontSize: 14, marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                {report.mttdMs !== null ? `${report.mttdMs}ms` : '—'} /{' '}
                {report.mttrMs !== null ? `${report.mttrMs}ms` : '—'}
              </div>
            </div>
            <div className="sketch-card teal-tint" style={{ fontSize: 12 }}>
              <div style={{ color: 'var(--ink-muted)', fontSize: 10.5 }}>
                {bi('Encryption & Blocking', '加密率与拦截数')}
              </div>
              <div style={{ fontWeight: 900, fontSize: 14, marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                {encPct}% · {report.blockedCount} {bi('blocked', '拦截')}
              </div>
            </div>
            <div className="sketch-card red-tint" style={{ fontSize: 12 }}>
              <div style={{ color: 'var(--ink-muted)', fontSize: 10.5 }}>
                <Target size={11} style={{ verticalAlign: -1 }} /> {bi('Most Targeted Asset', '最高频受击资产')}
              </div>
              <div style={{ fontWeight: 800, fontSize: 12.5, marginTop: 2 }}>
                {report.mostTargetedNode
                  ? `${report.mostTargetedNode.name} (${report.mostTargetedNode.hits})`
                  : bi('No attacks recorded', '暂无攻击记录')}
              </div>
            </div>
            <div className="sketch-card amber-tint" style={{ fontSize: 12 }}>
              <div style={{ color: 'var(--ink-muted)', fontSize: 10.5 }}>
                <Unplug size={11} style={{ verticalAlign: -1 }} /> {bi('Weakest Link', '最薄弱拥塞链路')}
              </div>
              <div style={{ fontWeight: 800, fontSize: 12.5, marginTop: 2 }}>
                {report.weakestLink && report.weakestLink.loadRatio > 0
                  ? `${report.weakestLink.label} (${Math.round(report.weakestLink.loadRatio * 100)}%)`
                  : bi('All links nominal', '全部链路负载正常')}
              </div>
            </div>
          </div>
        </div>

        {/* MITRE ATT&CK Tactic Breakdown */}
        <div className="section-label">
          <span>
            <ShieldAlert size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('MITRE ATT&CK Kill Chain Tactic Hits', 'MITRE ATT&CK 杀伤链战术命中分布')}
          </span>
          <span className="tag gray">
            {bi(`${redEventsCount} Red · ${blueEventsCount} Blue`, `红队 ${redEventsCount} · 蓝队 ${blueEventsCount}`)}
          </span>
        </div>

        <div className="sketch-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {report.mitreMatrix.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', textAlign: 'center', padding: 12 }}>
              {bi(
                'No Red/Blue security events yet. Launch a scan, MITM, or Auto-Battle to populate ATT&CK telemetry.',
                '尚无红蓝攻防事件。可发起端口扫描、ARP 劫持或开启自动对抗来生成 ATT&CK 战术分布。'
              )}
            </div>
          ) : (
            report.mitreMatrix.map((item) => (
              <div key={item.tactic} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
                <span style={{ width: 145, fontWeight: 700, flexShrink: 0 }}>{item.tactic}</span>
                <div
                  style={{
                    flex: 1,
                    height: 12,
                    background: 'var(--paper-warm)',
                    borderRadius: 6,
                    border: '1px solid var(--border-ink)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(8, Math.round((item.count / maxTacticCount) * 100))}%`,
                      height: '100%',
                      background: 'var(--red)',
                    }}
                  />
                </div>
                <span style={{ width: 28, textAlign: 'right', fontWeight: 800, fontFamily: 'var(--font-mono)' }}>
                  {item.count}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
