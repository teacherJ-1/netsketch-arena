import React from 'react';
import { Play, Pause, SkipForward, RotateCcw, X, History, CheckCircle2, AlertTriangle, Camera } from 'lucide-react';
import { useSimRuntimeStore } from '../../store/simRuntimeStore';
import { useBi, useLocale } from '../../i18n';
import { localizeDvrSummary } from '../../i18n/scenarioLabels';

interface ReplayTimelineBarProps {
  running: boolean;
  onToggleRunning: () => void;
  onStepOnce: () => void;
  onResetDvr: () => void;
  onClose: () => void;
}

export const ReplayTimelineBar: React.FC<ReplayTimelineBarProps> = ({
  running,
  onToggleRunning,
  onStepOnce,
  onResetDvr,
  onClose,
}) => {
  const bi = useBi();
  const locale = useLocale();
  const tick = useSimRuntimeStore((s) => s.tick);
  const dvrEvents = useSimRuntimeStore((s) => s.dvrEvents);
  const dvrTotalEvents = useSimRuntimeStore((s) => s.dvrTotalEvents);
  const dvrKeyframes = useSimRuntimeStore((s) => s.dvrKeyframes);
  const slaDeliveryRate = useSimRuntimeStore((s) => s.slaDeliveryRate);
  const assertionResults = useSimRuntimeStore((s) => s.assertionResults);
  const isReplaying = useSimRuntimeStore((s) => s.isReplaying);
  const dvrCursorTick = useSimRuntimeStore((s) => s.dvrCursorTick);
  const setReplayMode = useSimRuntimeStore((s) => s.setReplayMode);
  const setDvrCursorTick = useSimRuntimeStore((s) => s.setDvrCursorTick);

  const maxTick = Math.max(10, tick);
  const cursor = isReplaying ? Math.min(dvrCursorTick, maxTick) : tick;
  const eventsUpToCursor = dvrEvents.filter((e) => e.tick <= cursor);
  const visibleEvents = eventsUpToCursor.slice(-4).reverse();

  // Locate closest historical Keyframe <= cursor for true time-travel telemetry
  let activeKeyframe = null as (typeof dvrKeyframes)[number] | null;
  for (const kf of dvrKeyframes) {
    if (kf.tick <= cursor) activeKeyframe = kf;
    else break;
  }

  const passedCount =
    isReplaying && activeKeyframe
      ? activeKeyframe.passedAssertions
      : assertionResults.filter((a) => a.passed).length;
  const totalAssertions =
    isReplaying && activeKeyframe ? activeKeyframe.totalAssertions : assertionResults.length;

  const latestCongestionAtCursor = [...eventsUpToCursor]
    .reverse()
    .find((e) => e.kind === 'flow_congestion' && typeof e.payload?.queueDropRate === 'number');
  const displaySlaRate =
    isReplaying && activeKeyframe
      ? activeKeyframe.slaDeliveryRate
      : isReplaying && latestCongestionAtCursor
        ? Math.max(0, 1 - Number(latestCongestionAtCursor.payload?.queueDropRate ?? 0))
        : slaDeliveryRate;
  const slaPct = Math.round(displaySlaRate * 100);

  const congestedCount = activeKeyframe
    ? Object.values(activeKeyframe.linkLoads).filter((l) => l.utilization >= 0.8).length
    : 0;
  const hotCpuCount = activeKeyframe
    ? Object.values(activeKeyframe.nodeCpuOverrides).filter((c) => c >= 70).length
    : 0;

  return (
    <div
      data-testid="dvr-timeline-bar"
      style={{
        background: 'var(--paper-card)',
        borderTop: '2px solid var(--border-ink)',
        padding: '6px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span
            style={{ fontWeight: 900, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <History size={14} /> {bi('Time-Travel DVR Timeline', 'DVR 关键帧时间旅行')}
          </span>
          <span className={`tag ${isReplaying ? 'amber' : 'blue'}`} style={{ fontFamily: 'var(--font-mono)' }}>
            {isReplaying ? '⏮ ' : ''}T+{cursor} / {tick}
          </span>
          <span className={`tag ${slaPct >= 90 ? 'teal' : slaPct >= 75 ? 'amber' : 'red'}`}>
            SLA {slaPct}%
          </span>
          {totalAssertions > 0 && (
            <span
              className={`tag ${passedCount === totalAssertions ? 'teal' : 'red'}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
            >
              {passedCount === totalAssertions ? (
                <CheckCircle2 size={11} />
              ) : (
                <AlertTriangle size={11} />
              )}
              {bi('Assertions', '断言')} {passedCount}/{totalAssertions}
            </span>
          )}
          {activeKeyframe && (
            <span
              className={`tag ${congestedCount > 0 || hotCpuCount > 0 ? 'amber' : 'gray'}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}
              title={bi(
                `Keyframe T+${activeKeyframe.tick}: ${activeKeyframe.activeFlowCount} flows, ${congestedCount} congested links, ${hotCpuCount} hot nodes`,
                `关键帧 T+${activeKeyframe.tick}：${activeKeyframe.activeFlowCount} 条活跃流，${congestedCount} 条拥塞链路，${hotCpuCount} 台高负载节点`
              )}
            >
              <Camera size={11} />
              {bi(
                `KF T+${activeKeyframe.tick} · Cong:${congestedCount} · Hot:${hotCpuCount}`,
                `快照 T+${activeKeyframe.tick} · 拥塞:${congestedCount} · 高载:${hotCpuCount}`
              )}
            </span>
          )}
          <span className="tag gray">
            {isReplaying
              ? bi(`Shown ${eventsUpToCursor.length}/${dvrTotalEvents}`, `截至当前 ${eventsUpToCursor.length}/${dvrTotalEvents}`)
              : bi(`Events ${dvrTotalEvents}`, `已录事件 ${dvrTotalEvents}`)}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {isReplaying && (
            <button
              className="sketch-btn sm teal"
              onClick={() => setReplayMode(false)}
              title={bi('Return to live simulation', '回到实时仿真进度')}
            >
              {bi('Live', '回到实时')}
            </button>
          )}
          <button
            className="sketch-btn sm"
            onClick={onToggleRunning}
            title={bi('Pause / resume discrete clock', '暂停/继续离散时钟')}
          >
            {running ? <Pause size={12} /> : <Play size={12} />} {running ? bi('Pause', '暂停') : bi('Resume', '继续')}
          </button>
          <button className="sketch-btn sm" onClick={onStepOnce} title={bi('Advance 1 tick', '单步推进 1 Tick')}>
            <SkipForward size={12} /> {bi('Step', '单步')}
          </button>
          <button
            className="sketch-btn sm"
            onClick={onResetDvr}
            title={bi('Clear DVR recording and reset clock', '清空 DVR 录像并重置时钟')}
          >
            <RotateCcw size={12} /> {bi('Reset', '重置')}
          </button>
          <button className="sketch-btn sm" onClick={onClose} title={bi('Hide DVR timeline', '收起 DVR 时间轴')}>
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Scrubbing Bar with Keyframe Ticks */}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          type="range"
          min={0}
          max={maxTick}
          value={cursor}
          onChange={(e) => {
            const v = Number(e.target.value);
            setReplayMode(v < tick, v);
            setDvrCursorTick(v);
          }}
          style={{ flex: 1, accentColor: '#2563EB', cursor: 'pointer' }}
        />
      </div>

      {/* Latest DVR Events up to Cursor */}
      {visibleEvents.length > 0 ? (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11 }}>
          {visibleEvents.map((ev) => (
            <button
              key={ev.id}
              onClick={() => setReplayMode(true, ev.tick)}
              style={{
                background:
                  ev.kind === 'flow_congestion' || ev.kind === 'cert_revoked'
                    ? 'var(--red-soft)'
                    : ev.kind === 'bgp_announce' || ev.kind === 'trigger_fired'
                      ? 'var(--amber-soft)'
                      : 'var(--blue-soft)',
                color: 'var(--ink)',
                border: '1.3px solid var(--border-ink)',
                borderRadius: 6,
                padding: '2px 7px',
                cursor: 'pointer',
                fontSize: 10.5,
                fontFamily: 'var(--font-mono)',
              }}
              title={bi('Jump to this event tick', '点击跳转到该事件时刻')}
            >
              <b>T+{ev.tick}</b> {localizeDvrSummary(ev.summary, locale)}
            </button>
          ))}
        </div>
      ) : (
        <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
          {bi(
            'No DVR events recorded yet (load "BGP Route Leak + RTBH" or inject flows / chaos triggers in Studio).',
            '尚无 DVR 增量事件（可加载「BGP 路由泄漏 + RTBH 清洗」或在「⚡ 工坊」注入持续流量流 / 混沌触发器）。'
          )}
        </div>
      )}
    </div>
  );
};
