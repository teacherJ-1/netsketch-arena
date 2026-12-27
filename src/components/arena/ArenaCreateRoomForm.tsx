import React, { useState } from 'react';
import { Swords } from 'lucide-react';
import { ArenaMatchMode, ArenaRole, ArenaVictoryConfig, DEFAULT_ARENA_CONFIG } from '../../engine/arena';
import { SCENARIO_PRESETS } from '../../engine/presets';
import { useBi, useLocale } from '../../i18n';
import { getLocalizedPresetName } from '../../i18n/detectLocale';

interface ArenaCreateRoomFormProps {
  onCreateRoom: (params: {
    roomName: string;
    presetId: string;
    mode: ArenaMatchMode;
    hostName: string;
    hostRole: ArenaRole;
    config: Partial<ArenaVictoryConfig>;
  }) => Promise<void>;
}

export const ArenaCreateRoomForm: React.FC<ArenaCreateRoomFormProps> = ({ onCreateRoom }) => {
  const bi = useBi();
  const locale = useLocale();
  const [roomName, setRoomName] = useState('LAN Red-vs-Blue Arena');
  const [presetId, setPresetId] = useState('blank-redblue-arena');
  const [matchMode, setMatchMode] = useState<ArenaMatchMode>('team');
  const [hostName, setHostName] = useState('Host-Architect');
  const [hostRole, setHostRole] = useState<ArenaRole>('blue');
  const [prepMin, setPrepMin] = useState(5);
  const [durationMin, setDurationMin] = useState(10);
  const [fogOfWar, setFogOfWar] = useState(true);
  const [breachPlaintext, setBreachPlaintext] = useState(true);
  const [breachFlag, setBreachFlag] = useState(true);
  const [breachSla, setBreachSla] = useState(true);
  const [busy, setBusy] = useState(false);

  return (
    <div className="sketch-card amber-tint stack-sm">
      <div className="section-label">
        <span>{bi('Host a Zero-Cloud LAN Arena Room', '创建零云服务器局域网对抗房间')}</span>
        <span className="tag teal">
          {window.netSketchBridge?.startLanArenaServer
            ? bi('Electron LAN Server Ready', '桌面端局域网服务就绪')
            : bi('Browser Multi-Tab Mode', '浏览器多标签页联机模式')}
        </span>
      </div>
      <div className="grid-2">
        <div className="field-row">
          <label>{bi('Room Name', '房间名称')}</label>
          <input className="sketch-input" value={roomName} onChange={(e) => setRoomName(e.target.value)} maxLength={48} />
        </div>
        <div className="field-row">
          <label>{bi('Battle Scenario Map', '对抗演练地图')}</label>
          <select className="sketch-select" value={presetId} onChange={(e) => setPresetId(e.target.value)}>
            {SCENARIO_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {getLocalizedPresetName(p.id, p.name, locale)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid-2">
        <div className="field-row">
          <label>{bi('Match Format', '对战赛制')}</label>
          <select className="sketch-select" value={matchMode} onChange={(e) => setMatchMode(e.target.value as ArenaMatchMode)}>
            <option value="1v1">{bi('1v1 Duel (1 Red vs 1 Blue + Spectators)', '1v1 单挑（1 红 vs 1 蓝 + 观众）')}</option>
            <option value="team">{bi('Multi-Player Team Battle (Unlimited Red vs Blue)', '红蓝多人阵营战（支持多人协同攻防）')}</option>
          </select>
        </div>
        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Host Callsign', '房主昵称')}</label>
            <input className="sketch-input" value={hostName} onChange={(e) => setHostName(e.target.value)} maxLength={24} />
          </div>
          <div className="field-row">
            <label>{bi('Host Role', '房主身份')}</label>
            <select className="sketch-select" value={hostRole} onChange={(e) => setHostRole(e.target.value as ArenaRole)}>
              <option value="blue">{bi('Blue Defender', '蓝方布防')}</option>
              <option value="red">{bi('Red Attacker', '红方渗透')}</option>
              <option value="spectator">{bi('Referee (Spectator)', '裁判观战')}</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="field-row">
          <label>{bi('Prep Duration (min, 0 = until all ready)', '自由布防时长（分钟，0=等双方就绪）')}</label>
          <input
            type="number"
            min={0}
            max={60}
            className="sketch-input mono-sm"
            value={prepMin}
            onChange={(e) => setPrepMin(Math.max(0, Number(e.target.value) || 0))}
          />
        </div>
        <div className="field-row">
          <label>{bi('Live Combat Timer (min)', '实战对抗限时（分钟）')}</label>
          <input
            type="number"
            min={1}
            max={60}
            className="sketch-input mono-sm"
            value={durationMin}
            onChange={(e) => setDurationMin(Math.max(1, Number(e.target.value) || 10))}
          />
        </div>
      </div>

      <div className="row-wrap text-xs">
        <label className="row-xs" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={fogOfWar} onChange={(e) => setFogOfWar(e.target.checked)} />
          {bi('Fog of War (Hide enemy ACL/WAF/MITM until revealed)', '开启战争迷雾（隐蔽双方核心策略，赛后全图揭秘）')}
        </label>
        <label className="row-xs" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={breachFlag} onChange={(e) => setBreachFlag(e.target.checked)} />
          {bi('Flag / Crown-Jewel Breach Win', '窃取核心靶标 Flag 判红方即胜')}
        </label>
        <label className="row-xs" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={breachPlaintext} onChange={(e) => setBreachPlaintext(e.target.checked)} />
          {bi('Plaintext Leak Breach Win (>=2)', '明文泄露 >=2 次判红方击穿')}
        </label>
        <label className="row-xs" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={breachSla} onChange={(e) => setBreachSla(e.target.checked)} />
          {bi('SLA Collapse Breach (<60% for 20s)', 'SLA 连续 20s <60% 判可用性击穿')}
        </label>
      </div>

      <button
        className="sketch-btn primary"
        data-testid="arena-create-room-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onCreateRoom({
              roomName,
              presetId,
              mode: matchMode,
              hostName,
              hostRole,
              config: {
                ...DEFAULT_ARENA_CONFIG,
                prepDurationSec: prepMin * 60,
                durationSec: durationMin * 60,
                fogOfWar,
                breachOnFlagCapture: breachFlag,
                breachOnPlaintextLeak: breachPlaintext,
                breachOnSlaCollapse: breachSla,
              },
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <Swords size={14} /> {bi('Launch LAN Arena Room & Generate Share Link', '开启局域网对抗房间并生成分享链接')}
      </button>
    </div>
  );
};
