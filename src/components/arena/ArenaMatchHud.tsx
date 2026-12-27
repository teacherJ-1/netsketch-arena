import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Clock,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileText,
  Flag,
  History,
  Lock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  Unlock,
  Users,
} from 'lucide-react';
import { ArenaClientIntent } from '../../engine/arena';
import { useArenaStore } from '../../store/arenaStore';
import { useSessionStore } from '../../store/sessionStore';
import { useSimRuntimeStore } from '../../store/simRuntimeStore';
import { useBi, useLocale } from '../../i18n';

interface ArenaMatchHudProps {
  onSendIntent: (intent: ArenaClientIntent) => Promise<{ ok: boolean; error?: string }>;
  onOpenRoomModal: () => void;
  onExportAuditReport: () => Promise<void>;
  onExportPcap: () => Promise<void>;
  onOpenDvr: () => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const ArenaMatchHud: React.FC<ArenaMatchHudProps> = ({
  onSendIntent,
  onOpenRoomModal,
  onExportAuditReport,
  onExportPcap,
  onOpenDvr,
}) => {
  const bi = useBi();
  const locale = useLocale();
  const { sessionMode, room, localPlayerId, localRole, fogActive } = useArenaStore(
    useShallow((s) => ({
      sessionMode: s.sessionMode,
      room: s.room,
      localPlayerId: s.localPlayerId,
      localRole: s.localRole,
      fogActive: s.fogActive,
    }))
  );
  const scores = useSessionStore((s) => s.scores);
  const slaRate = useSimRuntimeStore((s) => s.slaDeliveryRate);
  const [confirmSurrender, setConfirmSurrender] = useState(false);

  if (sessionMode === 'off' || !room) return null;

  const isHost = sessionMode === 'host';
  const me = room.players.find((p) => p.id === localPlayerId);
  const redCount = room.players.filter((p) => p.connected && p.role === 'red').length;
  const blueCount = room.players.filter((p) => p.connected && p.role === 'blue').length;
  const specCount = room.players.filter((p) => p.connected && p.role === 'spectator').length;
  const slaPct = Math.round(slaRate * 100);
  const disclosure = room.disclosure ?? { bluePublic: false, redPublic: false };
  const myTeamDisclosed =
    localRole === 'blue' ? disclosure.bluePublic : localRole === 'red' ? disclosure.redPublic : false;
  const opponentDisclosed =
    localRole === 'red' ? disclosure.bluePublic : localRole === 'blue' ? disclosure.redPublic : true;

  const phaseLabel =
    room.phase === 'prep'
      ? bi('PREP · FREE CONFIG', '自由布防准备中')
      : room.phase === 'countdown'
        ? bi(`STARTING IN ${room.countdownSec}...`, `开战倒计时 ${room.countdownSec}...`)
        : room.phase === 'live'
          ? room.paused
            ? bi('PAUSED BY REFEREE', '裁判已暂停')
            : bi('LIVE COMBAT', '实时红蓝实战中')
          : opponentDisclosed
            ? bi('MATCH ENDED · CONFIG DISCLOSED', '对局已结束 · 配置已公开')
            : bi('MATCH ENDED · CONFIG PROTECTED', '对局已结束 · 配置保密中');

  const timerVal =
    room.phase === 'prep'
      ? room.config.prepDurationSec > 0
        ? fmtTime(room.prepRemainingSec)
        : '∞'
      : room.phase === 'countdown'
        ? `00:0${room.countdownSec}`
        : fmtTime(room.remainingSec);

  return (
    <div
      data-testid="arena-match-hud"
      style={{
        display: 'flex',
        flexDirection: 'column',
        borderBottom: '2px solid var(--border-ink)',
        background: 'var(--paper-warm)',
        flexShrink: 0,
        zIndex: 19,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '4px 10px',
          flexWrap: 'wrap',
        }}
      >
        <div className="row-sm" style={{ flexWrap: 'wrap' }}>
          <span
            className={`tag ${
              room.phase === 'live'
                ? room.paused
                  ? 'amber'
                  : 'red'
                : room.phase === 'ended'
                  ? 'teal'
                  : 'blue'
            }`}
          >
            <Swords size={11} /> {phaseLabel}
          </span>
          <span className="tag gray mono-xs">
            <Clock size={11} /> {timerVal}
          </span>
          <span className={`tag ${localRole === 'red' ? 'red' : localRole === 'blue' ? 'blue' : 'plum'}`}>
            {localRole === 'red'
              ? bi('🦊 Red Team', '🦊 红方阵营')
              : localRole === 'blue'
                ? bi('🦉 Blue Team', '🦉 蓝方阵营')
                : bi('👁️ Spectator', '👁️ 裁判观战')}
          </span>
          <span className={`tag ${fogActive ? 'amber' : 'teal'}`}>
            {fogActive ? <EyeOff size={11} /> : <Eye size={11} />}
            {fogActive ? bi('Fog ON', '战争迷雾') : bi('Open View', '全图视野')}
          </span>
          <span className="text-xs text-muted mono-xs">
            🦊{redCount} vs 🦉{blueCount}
            {specCount > 0 ? ` · 👁️${specCount}` : ''} · SLA {slaPct}% ·{' '}
            {bi(`Leaks ${scores.plaintextLeaked}/${room.config.plaintextLeakLimit}`, `明文泄露 ${scores.plaintextLeaked}/${room.config.plaintextLeakLimit}`)}
          </span>
        </div>

        <div className="row-xs" style={{ flexWrap: 'wrap' }}>
          {me && me.role !== 'spectator' && room.phase === 'prep' && (
            <button
              className={`sketch-btn sm ${me.ready ? 'amber' : 'teal'}`}
              onClick={() => void onSendIntent({ type: 'set_ready', ready: !me.ready })}
            >
              <Shield size={12} /> {me.ready ? bi('Cancel Ready', '取消就绪') : bi('Ready', '准备就绪')}
            </button>
          )}

          {me && me.role !== 'spectator' && (room.phase === 'live' || room.phase === 'prep') && (
            confirmSurrender ? (
              <div className="row-xs">
                <button
                  className="sketch-btn sm danger"
                  data-testid="arena-confirm-surrender-btn"
                  onClick={() => {
                    setConfirmSurrender(false);
                    void onSendIntent({ type: 'surrender' });
                  }}
                >
                  <Flag size={11} /> {bi('Confirm Surrender', '确认认输')}
                </button>
                <button className="sketch-btn sm" onClick={() => setConfirmSurrender(false)}>
                  {bi('Cancel', '取消')}
                </button>
              </div>
            ) : (
              <button
                className="sketch-btn sm danger"
                data-testid="arena-surrender-btn"
                onClick={() => setConfirmSurrender(true)}
              >
                <Flag size={11} /> {bi('Surrender', '认输')}
              </button>
            )
          )}

          {isHost && room.phase === 'prep' && (
            <button className="sketch-btn sm primary" onClick={() => void onSendIntent({ type: 'host_force_start' })}>
              <Play size={11} /> {bi('Start', '立即开战')}
            </button>
          )}
          {isHost && room.phase === 'live' && (
            <>
              <button className="sketch-btn sm" onClick={() => void onSendIntent({ type: 'host_toggle_pause' })}>
                {room.paused ? <Play size={11} /> : <Pause size={11} />}
              </button>
              <button className="sketch-btn sm" onClick={() => void onSendIntent({ type: 'host_extend_time', addSec: 120 })} title={bi('Extend timer by 2 min', '延时 2 分钟')}>
                <Plus size={11} /> 2m
              </button>
              <button className="sketch-btn sm amber" onClick={() => void onSendIntent({ type: 'host_force_end' })}>
                <Crown size={11} /> {bi('End', '裁判结算')}
              </button>
            </>
          )}

          <button className="sketch-btn sm" onClick={onOpenRoomModal}>
            <Users size={11} /> {bi('Room', '房间')} ({room.roomId})
          </button>
        </div>
      </div>

      {room.announcement && (
        <div
          style={{
            padding: '3px 12px',
            background: 'var(--amber-soft)',
            borderTop: '1px dashed var(--border-ink)',
            fontSize: 11.5,
            fontWeight: 800,
          }}
        >
          📢 {bi('Referee:', '裁判公告:')} {room.announcement.text}
        </div>
      )}

      {room.phase === 'ended' && room.victory && (
        <div
          data-testid="arena-victory-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '7px 12px',
            background:
              room.victory.winner === 'red'
                ? 'var(--red-soft)'
                : room.victory.winner === 'blue'
                  ? 'var(--blue-soft)'
                  : 'var(--teal-soft)',
            borderTop: '1.5px solid var(--border-ink)',
            flexWrap: 'wrap',
          }}
        >
          <div className="row-sm">
            <Trophy size={16} color="var(--amber)" />
            <div>
              <b style={{ fontSize: 13 }}>
                {room.victory.winner === 'red'
                  ? bi('RED FOX VICTORY!', '红狐狸阵营获胜！')
                  : room.victory.winner === 'blue'
                    ? bi('BLUE OWL VICTORY!', '蓝猫头鹰守擂成功！')
                    : bi('MATCH DRAW', '双方平局')}
              </b>
              <div className="text-xs">
                {locale === 'en-US' ? room.victory.summaryEn : room.victory.summaryZh}{' '}
                <span className={`tag ${opponentDisclosed ? 'teal' : 'amber'}`} style={{ marginLeft: 4 }}>
                  {opponentDisclosed
                    ? bi('Opponent Config Disclosed', '对手已公开配置 · 可复盘')
                    : bi('Opponent Config Encrypted / Private', '对手未公开配置 · 底层加密保护中')}
                </span>
              </div>
            </div>
          </div>
          <div className="row-xs" style={{ flexWrap: 'wrap' }}>
            {(localRole === 'blue' || localRole === 'red') && (
              <button
                className={`sketch-btn sm ${myTeamDisclosed ? 'teal' : 'amber'}`}
                data-testid="arena-toggle-disclosure-btn"
                onClick={() => void onSendIntent({ type: 'set_config_disclosure', disclose: !myTeamDisclosed })}
                title={bi('Choose whether to disclose your team config to the opponent after the match', '赛后自由选择是否向对手公开本方架构配置')}
              >
                {myTeamDisclosed ? <Unlock size={12} /> : <Lock size={12} />}{' '}
                {myTeamDisclosed
                  ? bi('Config Public (Click to Hide)', '已公开配置（点击保密）')
                  : bi('Keep Private (Click to Disclose)', '配置保密中（点击公开）')}
              </button>
            )}
            <button className="sketch-btn sm" onClick={onOpenDvr}>
              <History size={12} /> {bi('DVR Replay', 'DVR 复盘')}
            </button>
            <button className="sketch-btn sm" onClick={() => void onExportAuditReport()}>
              <FileText size={12} /> {bi('Audit Report', '审计报告')}
            </button>
            <button className="sketch-btn sm teal" onClick={() => void onExportPcap()}>
              <Download size={12} /> .pcap
            </button>
            {isHost && (
              <button className="sketch-btn sm primary" onClick={() => void onSendIntent({ type: 'host_reset_rematch' })}>
                <RotateCcw size={12} /> {bi('Rematch', '再来一局')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
