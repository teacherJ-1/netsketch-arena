import React, { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Lock,
  Megaphone,
  Play,
  Send,
  Shield,
  Swords,
  Unlock,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { ArenaClientIntent, ArenaMatchMode, ArenaRole, ArenaVictoryConfig } from '../../engine/arena';
import { useArenaStore } from '../../store/arenaStore';
import { useBi } from '../../i18n';
import { QrCodeSvg } from '../panels/QrCodeSvg';
import { ArenaCreateRoomForm } from './ArenaCreateRoomForm';
import { SealedChallengePanel } from './SealedChallengePanel';

interface LanArenaModalProps {
  open: boolean;
  onClose: () => void;
  onCreateRoom: (params: {
    roomName: string;
    presetId: string;
    mode: ArenaMatchMode;
    hostName: string;
    hostRole: ArenaRole;
    config: Partial<ArenaVictoryConfig>;
  }) => Promise<void>;
  onJoinRoom: (params: { name: string; preferredRole: ArenaRole }) => Promise<boolean>;
  onSendIntent: (intent: ArenaClientIntent) => Promise<{ ok: boolean; error?: string }>;
  onStopOrLeave: () => Promise<void>;
}

export const LanArenaModal: React.FC<LanArenaModalProps> = ({
  open,
  onClose,
  onCreateRoom,
  onJoinRoom,
  onSendIntent,
  onStopOrLeave,
}) => {
  const bi = useBi();
  const { sessionMode, transport, serverStatus, room, localPlayerId, localRole, joinPromptPending, lastError } =
    useArenaStore(
      useShallow((s) => ({
        sessionMode: s.sessionMode,
        transport: s.transport,
        serverStatus: s.serverStatus,
        room: s.room,
        localPlayerId: s.localPlayerId,
        localRole: s.localRole,
        joinPromptPending: s.joinPromptPending,
        lastError: s.lastError,
      }))
    );

  const [joinName, setJoinName] = useState('Operator-01');
  const [joinRole, setJoinRole] = useState<ArenaRole>('red');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [chatText, setChatText] = useState('');
  const [chatScope, setChatScope] = useState<'all' | 'team'>('all');
  const [announceText, setAnnounceText] = useState('');
  const [modalTab, setModalTab] = useState<'lan' | 'sealed'>('lan');

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    []
  );

  if (!open) return null;

  const isHost = sessionMode === 'host';
  const me = room?.players.find((p) => p.id === localPlayerId);
  const redPlayers = (room?.players ?? []).filter((p) => p.connected && p.role === 'red');
  const bluePlayers = (room?.players ?? []).filter((p) => p.connected && p.role === 'blue');
  const spectators = (room?.players ?? []).filter((p) => p.connected && p.role === 'spectator');

  const handleCopyUrl = () => {
    if (!serverStatus.joinUrl) return;
    const markCopied = () => {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(serverStatus.joinUrl).then(markCopied).catch(() => {});
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card stack-md"
        role="dialog"
        aria-modal="true"
        data-testid="lan-arena-modal"
        style={{ width: 'min(780px, 95vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <div className="row-sm">
            <Swords size={18} color="var(--red)" />
            <b style={{ fontSize: 16 }}>
              {bi('LAN Multiplayer & Cross-Network Sealed Arena', '局域网多人对抗 & 跨网加密挑战')}
            </b>
            {room && <span className="tag blue mono-xs">{room.roomId}</span>}
          </div>
          <div className="row-xs">
            <button
              className={`sketch-btn sm ${modalTab === 'lan' ? 'primary' : ''}`}
              onClick={() => setModalTab('lan')}
            >
              <Users size={12} /> {bi('LAN Live Room', '局域网实时房间')}
            </button>
            <button
              className={`sketch-btn sm ${modalTab === 'sealed' ? 'primary' : ''}`}
              data-testid="arena-tab-sealed"
              onClick={() => setModalTab('sealed')}
            >
              <Lock size={12} /> {bi('Sealed Cross-Net Export', '跨网加密封包')}
            </button>
            <button className="sketch-btn sm" onClick={onClose} aria-label={bi('Close', '关闭')}>
              <X size={14} />
            </button>
          </div>
        </div>

        {modalTab === 'sealed' && <SealedChallengePanel />}

        {modalTab === 'lan' && lastError && (
          <div className="sketch-card red-tint text-xs" style={{ color: 'var(--red)', fontWeight: 700 }}>
            {lastError}
          </div>
        )}

        {modalTab === 'lan' && joinPromptPending && (
          <div className="sketch-card blue-tint stack-sm">
            <div className="section-label">
              <span>{bi('Join LAN Red vs Blue Room', '加入局域网红蓝对抗房间')}</span>
              <span className="tag teal">{transport === 'electron-lan' ? 'LAN HTTP+SSE' : 'Local Tab Sync'}</span>
            </div>
            <div className="grid-2">
              <div className="field-row">
                <label>{bi('Your Callsign / Nickname', '你的代号 / 昵称')}</label>
                <input className="sketch-input" value={joinName} onChange={(e) => setJoinName(e.target.value)} maxLength={24} />
              </div>
              <div className="field-row">
                <label>{bi('Choose Side / Role', '选择阵营 / 角色')}</label>
                <select className="sketch-select" value={joinRole} onChange={(e) => setJoinRole(e.target.value as ArenaRole)}>
                  <option value="red">{bi('Red Fox (Attacker / Pentester)', '红狐狸 · 红方渗透攻击')}</option>
                  <option value="blue">{bi('Blue Owl (Defender / SecOps)', '蓝猫头鹰 · 蓝方安全布防')}</option>
                  <option value="spectator">{bi('Spectator / Referee (God View)', '观众 / 裁判视角（全局视野）')}</option>
                </select>
              </div>
            </div>
            <button
              className="sketch-btn primary"
              data-testid="arena-join-submit-btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onJoinRoom({ name: joinName, preferredRole: joinRole });
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Users size={14} /> {busy ? bi('Joining...', '正在连接房间...') : bi('Join Arena Room', '立即加入对抗房间')}
            </button>
          </div>
        )}

        {modalTab === 'lan' && sessionMode === 'off' && !joinPromptPending && <ArenaCreateRoomForm onCreateRoom={onCreateRoom} />}

        {modalTab === 'lan' && room && !joinPromptPending && (
          <div className="stack-sm">
            {isHost && serverStatus.joinUrl && (
              <div className="sketch-card teal-tint" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ background: '#fff', padding: 4, borderRadius: 8, border: '1.5px solid var(--border-ink)' }}>
                  <QrCodeSvg value={serverStatus.joinUrl} size={96} />
                </div>
                <div style={{ flex: 1, minWidth: 220 }} className="stack-xs">
                  <div className="row-between">
                    <b className="text-xs">{bi('LAN Share Link (Same Wi-Fi / LAN)', '局域网直连分享链接（同网段浏览器打开即可）')}</b>
                    <span className="tag blue">{room.mode === '1v1' ? '1v1' : bi('Team Battle', '多人阵营战')}</span>
                  </div>
                  <div className="row-xs">
                    <input className="sketch-input mono-xs selectable" data-testid="arena-share-url-input" readOnly value={serverStatus.joinUrl} />
                    <button className="sketch-btn sm primary" onClick={handleCopyUrl}>
                      {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? bi('Copied', '已复制') : bi('Copy', '复制')}
                    </button>
                  </div>
                  <div className="text-xs text-muted">
                    {transport === 'electron-lan'
                      ? bi(`Host LAN IPs: ${serverStatus.addresses.join(', ') || '127.0.0.1'} · Port ${serverStatus.port}`, `房主局域网 IP: ${serverStatus.addresses.join(', ') || '127.0.0.1'} · 端口 ${serverStatus.port}`)
                      : bi('Browser Web Demo mode: paste link in another tab of this browser to duel locally; use Electron desktop app for cross-device LAN.', '当前为 Web 演示模式：在同浏览器新标签页粘贴链接即可双端实机联机；跨设备局域网请使用 Electron 桌面版建房。')}
                  </div>
                </div>
              </div>
            )}

            <div className="grid-2">
              <div className="sketch-card red-tint stack-xs">
                <div className="section-label">
                  <span style={{ color: 'var(--red)' }}>🦊 {bi(`Red Fox Attackers (${redPlayers.length})`, `红狐狸攻击阵营 (${redPlayers.length})`)}</span>
                  {localRole !== 'red' && room.phase !== 'live' && (
                    <button className="sketch-btn sm danger" onClick={() => void onSendIntent({ type: 'set_role', role: 'red' })}>
                      {bi('Join Red', '加入红方')}
                    </button>
                  )}
                </div>
                {redPlayers.length === 0 ? (
                  <div className="text-xs text-muted">{bi('Waiting for Red Team player...', '等待红方渗透成员加入...')}</div>
                ) : (
                  redPlayers.map((p) => (
                    <div key={p.id} className="sub-row-card row-between">
                      <span className="row-xs">
                        {p.isHost && <Crown size={11} color="var(--amber)" />}
                        <b>{p.name}</b>
                        <span className={`tag ${p.ready ? 'teal' : 'amber'}`}>{p.ready ? bi('READY', '已就绪') : bi('PREP', '布防中')}</span>
                      </span>
                      {isHost && !p.isHost && (
                        <div className="row-xs">
                          <button className="sketch-btn sm" style={{ padding: '1px 5px' }} onClick={() => void onSendIntent({ type: 'host_move_role', targetPlayerId: p.id, role: 'blue' })} title={bi('Move to Blue', '移至蓝方')}>🦉</button>
                          <button className="sketch-btn sm danger" style={{ padding: '1px 5px' }} onClick={() => void onSendIntent({ type: 'host_kick', targetPlayerId: p.id })} title={bi('Kick', '踢出')}><UserMinus size={11} /></button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="sketch-card blue-tint stack-xs">
                <div className="section-label">
                  <span style={{ color: 'var(--blue)' }}>🦉 {bi(`Blue Owl Defenders (${bluePlayers.length})`, `蓝猫头鹰防御阵营 (${bluePlayers.length})`)}</span>
                  {localRole !== 'blue' && room.phase !== 'live' && (
                    <button className="sketch-btn sm primary" onClick={() => void onSendIntent({ type: 'set_role', role: 'blue' })}>
                      {bi('Join Blue', '加入蓝方')}
                    </button>
                  )}
                </div>
                {bluePlayers.length === 0 ? (
                  <div className="text-xs text-muted">{bi('Waiting for Blue Team player...', '等待蓝方安全员加入...')}</div>
                ) : (
                  bluePlayers.map((p) => (
                    <div key={p.id} className="sub-row-card row-between">
                      <span className="row-xs">
                        {p.isHost && <Crown size={11} color="var(--amber)" />}
                        <b>{p.name}</b>
                        <span className={`tag ${p.ready ? 'teal' : 'amber'}`}>{p.ready ? bi('READY', '已就绪') : bi('PREP', '布防中')}</span>
                      </span>
                      {isHost && !p.isHost && (
                        <div className="row-xs">
                          <button className="sketch-btn sm" style={{ padding: '1px 5px' }} onClick={() => void onSendIntent({ type: 'host_move_role', targetPlayerId: p.id, role: 'red' })} title={bi('Move to Red', '移至红方')}>🦊</button>
                          <button className="sketch-btn sm danger" style={{ padding: '1px 5px' }} onClick={() => void onSendIntent({ type: 'host_kick', targetPlayerId: p.id })} title={bi('Kick', '踢出')}><UserMinus size={11} /></button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="sketch-card stack-xs">
              <div className="row-between">
                <span className="text-xs text-muted">
                  👁️ {bi(`Spectators (${spectators.length}):`, `观众/裁判 (${spectators.length}):`)}{' '}
                  {spectators.map((s) => s.name).join(', ') || bi('None', '无')}
                </span>
                <div className="row-xs">
                  {localRole !== 'spectator' && room.phase !== 'live' && (
                    <button className="sketch-btn sm" onClick={() => void onSendIntent({ type: 'set_role', role: 'spectator' })}>
                      <Eye size={12} /> {bi('Spectate', '切观战')}
                    </button>
                  )}
                  {me && me.role !== 'spectator' && (room.phase === 'prep' || room.phase === 'lobby') && (
                    <button
                      className={`sketch-btn sm ${me.ready ? 'amber' : 'teal'}`}
                      data-testid="arena-ready-btn"
                      onClick={() => void onSendIntent({ type: 'set_ready', ready: !me.ready })}
                    >
                      <Shield size={12} /> {me.ready ? bi('Cancel Ready', '取消就绪') : bi('Ready for Combat', '准备就绪')}
                    </button>
                  )}
                </div>
              </div>

              {isHost && (
                <div className="row-wrap" style={{ paddingTop: 4, borderTop: '1px dashed var(--border-ink)' }}>
                  <span className="tag amber"><Crown size={11} /> {bi('Host Privileges', '房主特权')}</span>
                  {room.phase === 'prep' && (
                    <button className="sketch-btn sm primary" data-testid="arena-force-start-btn" onClick={() => void onSendIntent({ type: 'host_force_start' })}>
                      <Play size={11} /> {bi('Force Start Now', '强制立即开战')}
                    </button>
                  )}
                  <button className="sketch-btn sm" onClick={() => void onSendIntent({ type: 'host_toggle_fog', fogOfWar: !room.config.fogOfWar })}>
                    {room.config.fogOfWar ? <EyeOff size={11} /> : <Eye size={11} />}{' '}
                    {room.config.fogOfWar ? bi('Fog: ON', '战争迷雾: 开') : bi('Fog: OFF', '公开视野')}
                  </button>
                  <button className="sketch-btn sm" onClick={() => void onSendIntent({ type: 'host_lock_room', locked: !room.locked })}>
                    {room.locked ? <Lock size={11} /> : <Unlock size={11} />}{' '}
                    {room.locked ? bi('Locked', '已锁房') : bi('Lock Room', '锁定房间')}
                  </button>
                  <div className="row-xs" style={{ flex: 1, minWidth: 180 }}>
                    <input
                      className="sketch-input"
                      style={{ padding: '2px 6px', fontSize: 11 }}
                      value={announceText}
                      onChange={(e) => setAnnounceText(e.target.value)}
                      placeholder={bi('Referee broadcast announcement...', '发送裁判全局公告...')}
                    />
                    <button
                      className="sketch-btn sm amber"
                      onClick={() => {
                        if (!announceText.trim()) return;
                        void onSendIntent({ type: 'host_announce', text: announceText });
                        setAnnounceText('');
                      }}
                    >
                      <Megaphone size={11} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="sketch-card stack-xs">
              <div className="mono-box" style={{ maxHeight: 90, overflowY: 'auto', fontSize: 11 }}>
                {room.chat.length === 0 ? (
                  <span className="text-muted">{bi('Room chat ready (supports All and Team-only channels).', '房间频道就绪（支持全员频道与队内加密频道）。')}</span>
                ) : (
                  room.chat.slice(-15).map((c) => (
                    <div key={c.id}>
                      <span className={`tag ${c.role === 'red' ? 'red' : c.role === 'blue' ? 'blue' : 'gray'}`} style={{ marginRight: 4, fontSize: 9.5 }}>
                        {c.scope === 'team' ? '[TEAM] ' : ''}{c.senderName}
                      </span>
                      {c.text}
                    </div>
                  ))
                )}
              </div>
              <form
                className="row-xs"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  void onSendIntent({ type: 'chat', text: chatText, scope: chatScope });
                  setChatText('');
                }}
              >
                <select className="sketch-select" style={{ width: 92 }} value={chatScope} onChange={(e) => setChatScope(e.target.value as 'all' | 'team')}>
                  <option value="all">{bi('All', '全员')}</option>
                  {localRole !== 'spectator' && <option value="team">{bi('Team', '队内')}</option>}
                </select>
                <input
                  className="sketch-input"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={bi('Send tactical message...', '发送战术消息...')}
                />
                <button type="submit" className="sketch-btn sm primary">
                  <Send size={12} />
                </button>
              </form>
            </div>

            <div className="row-between">
              <button className="sketch-btn sm danger" onClick={() => void onStopOrLeave()}>
                {isHost ? bi('Close LAN Room', '关闭并解散房间') : bi('Leave Room', '退出房间')}
              </button>
              <button className="sketch-btn sm primary" onClick={onClose}>
                {bi('Return to Tactical Canvas', '进入实战画布')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
