import React from 'react';
import {
  Play,
  Pause,
  Gauge,
  Undo2,
  Redo2,
  Maximize,
  Zap,
  History,
  Compass,
  Search,
  Layers,
  Moon,
  Sun,
  Languages,
  Swords,
  ArrowLeft,
} from 'lucide-react';
import { SavedScenarioSlot, ScenarioPreset, ScoreState } from '../../engine/types';
import { SCENARIO_PRESETS } from '../../engine/presets';
import { UiMode, useUiStore } from '../../store/uiStore';
import { useArenaStore } from '../../store/arenaStore';
import { useBi, useT } from '../../i18n';
import { getLocalizedPresetName } from '../../i18n/detectLocale';
import { TopBarMoreMenu } from './TopBarMoreMenu';

interface TopBarProps {
  activePresetId: string;
  activeSaveId: string | null;
  savedScenarios: SavedScenarioSlot[];
  autosaveLabel: string;
  onSelectPreset: (preset: ScenarioPreset) => void;
  onSelectSavedScenario: (slot: SavedScenarioSlot) => void;
  onOpenSaveManager: () => void;
  scores: ScoreState;
  running: boolean;
  onToggleRunning: () => void;
  speed: number;
  onChangeSpeed: (s: number) => void;
  autoBattle: boolean;
  onToggleAutoBattle: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onOpenWelcome: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleZen: () => void;
  onOpenDiagnostics: () => void;
  onOpenStudio: () => void;
  dvrBarOpen: boolean;
  onToggleDvr: () => void;
  uiMode: UiMode;
  onToggleUiMode: () => void;
  canvasViewMode: 'flat' | 'as_macro';
  onToggleCanvasViewMode: () => void;
  onOpenCommandPalette: () => void;
  extraPresets?: ScenarioPreset[];
  onBackToHub?: () => void;
  onPublishTopologyArtifact?: () => void;
}

export const TopBar: React.FC<TopBarProps> = React.memo(
  ({
    activePresetId,
    activeSaveId,
    savedScenarios,
    autosaveLabel,
    onSelectPreset,
    onSelectSavedScenario,
    onOpenSaveManager,
    scores,
    running,
    onToggleRunning,
    speed,
    onChangeSpeed,
    autoBattle,
    onToggleAutoBattle,
    onExportJson,
    onImportJson,
    onOpenWelcome,
    canUndo,
    canRedo,
    onUndo,
    onRedo,
    leftCollapsed,
    rightCollapsed,
    onToggleLeft,
    onToggleRight,
    onToggleZen,
    onOpenDiagnostics,
    onOpenStudio,
    dvrBarOpen,
    onToggleDvr,
    uiMode,
    onToggleUiMode,
    canvasViewMode,
    onToggleCanvasViewMode,
    onOpenCommandPalette,
    extraPresets = [],
    onBackToHub,
    onPublishTopologyArtifact,
  }) => {
    const theme = useUiStore((s) => s.theme);
    const toggleTheme = useUiStore((s) => s.toggleTheme);
    const locale = useUiStore((s) => s.locale);
    const toggleLocale = useUiStore((s) => s.toggleLocale);
    const arenaMode = useArenaStore((s) => s.sessionMode);
    const openArenaModal = useArenaStore((s) => s.setModalOpen);
    const t = useT();
    const bi = useBi();

    const allPresets = extraPresets.length > 0 ? [...SCENARIO_PRESETS, ...extraPresets] : SCENARIO_PRESETS;
    const blankPreset = allPresets.find((p) => p.id === 'blank-sketch');
    const otherPresets = allPresets.filter((p) => p.id !== 'blank-sketch');
    const encRate =
      scores.packetsSent > 0 ? Math.round((scores.packetsEncrypted / scores.packetsSent) * 100) : 100;
    const selectValue = activeSaveId ? `save:${activeSaveId}` : `preset:${activePresetId}`;

    return (
      <header className="top-bar">
        {/* Zone 1 & 2: Brand + Blank-First Preset Switcher + Mode Toggle */}
        <div className="brand-group">
          {onBackToHub && (
            <button
              type="button"
              className="sketch-btn sm"
              data-testid="back-to-hub-btn"
              onClick={onBackToHub}
              title={bi('Return to NetSketch Launcher Hub', '返回 NetSketch 主大厅')}
            >
              <ArrowLeft size={13} /> {bi('Hub', '大厅')}
            </button>
          )}
          <div className="brand-logo" onClick={onOpenWelcome} title={bi('Open Scenario Gallery', '打开手绘场景总览')}>
            <img src="./assets/devices/blue_firewall.png" alt="NetSketch Logo" />
          </div>
          <div className="brand-title">
            <h1>NetSketch v{__APP_VERSION__}</h1>
            <span>{autosaveLabel}</span>
          </div>

          <select
            className="sketch-select topbar-preset-select"
            style={{ width: 'clamp(124px, 12vw, 168px)', marginLeft: 2, fontWeight: 700 }}
            value={selectValue}
            onChange={(e) => {
              const val = e.target.value;
              if (val.startsWith('save:')) {
                const id = val.slice(5);
                const found = savedScenarios.find((s) => s.id === id);
                if (found) onSelectSavedScenario(found);
              } else if (val.startsWith('preset:')) {
                const id = val.slice(7);
                const p = allPresets.find((x) => x.id === id);
                if (p) onSelectPreset(p);
              }
            }}
          >
            {blankPreset && (
              <optgroup label={`✨ ${t.presetBlankGroup}`}>
                <option value={`preset:${blankPreset.id}`}>✨ {t.presetBlank}</option>
              </optgroup>
            )}
            {savedScenarios.length > 0 && (
              <optgroup label={`💾 ${t.presetSavedGroup} (${savedScenarios.length})`}>
                {savedScenarios.map((s) => (
                  <option key={s.id} value={`save:${s.id}`}>
                    💾 {s.name}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label={`📚 ${t.presetBuiltinsGroup}`}>
              {otherPresets.map((p) => (
                <option key={p.id} value={`preset:${p.id}`}>
                  {getLocalizedPresetName(p.id, p.name, locale)}
                </option>
              ))}
            </optgroup>
          </select>

          {/* Zone 3: Standard vs Architect Progressive Mode Toggle */}
          <button
            className={`sketch-btn sm ${uiMode === 'architect' ? 'amber' : ''}`}
            onClick={onToggleUiMode}
            data-testid="toggle-ui-mode-btn"
            title={t.modeToggleTitle}
          >
            <Compass size={13} /> {uiMode === 'architect' ? t.modeArchitect : t.modeStandard}
          </button>

          {/* Scenario & Rule Studio + DVR */}
          <button
            className="sketch-btn sm primary"
            onClick={onOpenStudio}
            data-testid="open-studio-btn"
            title={bi('Open Scenario & Rule Studio (Chaos, Kill Chain, SOAR, Assertions, Prefabs, Micro-Script, Packs)', '打开场景与规则工坊（混沌剧本、Kill Chain、蓝队 SOAR、断言、蓝图、微脚本沙盒、扩展包）')}
          >
            <Zap size={13} /> {t.studio}
          </button>

          <button
            className={`sketch-btn sm ${dvrBarOpen ? 'teal' : ''}`}
            onClick={onToggleDvr}
            data-testid="toggle-dvr-btn"
            title={bi('Toggle Incremental DVR Replay Timeline', '展开/收起增量式 DVR 复盘时间轴')}
          >
            <History size={13} /> {t.dvr}
          </button>

          <button
            className={`sketch-btn sm ${arenaMode !== 'off' ? 'danger' : ''}`}
            onClick={() => openArenaModal(true)}
            data-testid="open-arena-btn"
            title={bi('LAN Multiplayer Red vs Blue Arena (1v1 / Team / Fog of War)', '局域网多人红蓝攻防对抗（1v1 / 阵营战 / 战争迷雾 / 观战）')}
          >
            <Swords size={13} /> {arenaMode !== 'off' ? bi('LAN Live', '联机中') : bi('LAN', '联机')}
          </button>
        </div>

        {/* Zone 5: Standard Comic Scoreboard vs Architect Compact Scoreboard + Ctrl+K Quick Jump */}
        {uiMode === 'architect' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <button
              className="topbar-cmd-trigger"
              data-testid="topbar-cmd-palette-btn"
              onClick={onOpenCommandPalette}
              title={bi('Quick jump to node or run command (Ctrl+K)', '全局极速跳转节点 / 执行命令 (Ctrl+K)')}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Search size={13} color="#2563EB" />{' '}
                <span className="topbar-cmd-text">{t.searchPlaceholder}</span>
              </span>
              <span className="context-menu-kbd">Ctrl+K</span>
            </button>

            <button
              className={`sketch-btn sm ${canvasViewMode === 'as_macro' ? 'primary' : ''}`}
              onClick={onToggleCanvasViewMode}
              title={t.asMacro}
            >
              <Layers size={12} /> {canvasViewMode === 'as_macro' ? t.asMacroShort : t.flatView}
            </button>

            <div
              className="scoreboard-compact"
              data-testid="architect-compact-scoreboard"
              title={bi(`Red ${scores.redScore} vs Blue ${scores.blueScore} · Enc ${encRate}% · Tap ${scores.packetsIntercepted} · Blk ${scores.attacksBlocked}`, `红队 ${scores.redScore} vs 蓝队 ${scores.blueScore} · 加密 ${encRate}% · 截获 ${scores.packetsIntercepted} · 拦截 ${scores.attacksBlocked}`)}
            >
              <span style={{ color: 'var(--red)' }}>🦊 {scores.redScore}</span>
              <span style={{ color: 'var(--ink-muted)' }}>:</span>
              <span style={{ color: 'var(--blue)' }}>{scores.blueScore} 🦉</span>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            <div className="scoreboard-pill" data-testid="standard-scoreboard">
              <div className="team-badge" title={bi('Red Team Score', '红队进攻得分')}>
                <img className="team-avatar red" src="./assets/avatars/red_fox.png" alt="Red Fox" />
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--red)', whiteSpace: 'nowrap' }}>RED FOX</div>
                  <div className="score-num red">{scores.redScore}</div>
                </div>
              </div>

              <span className="vs-stamp">VS</span>

              <div className="team-badge" title={bi('Blue Team Score', '蓝队防御得分')}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--blue)', whiteSpace: 'nowrap' }}>BLUE OWL</div>
                  <div className="score-num blue">{scores.blueScore}</div>
                </div>
                <img className="team-avatar blue" src="./assets/avatars/blue_owl.png" alt="Blue Owl" />
              </div>

              <div className="score-mini-stats">
                <span>
                  {t.statEncrypted} <b>{encRate}%</b>
                </span>
                <span>
                  {t.statIntercepted} <b style={{ color: 'var(--red)' }}>{scores.packetsIntercepted}</b>
                </span>
                <span>
                  {t.statBlocked} <b style={{ color: 'var(--blue)' }}>{scores.attacksBlocked}</b>
                </span>
              </div>
            </div>

            <button
              className="sketch-btn sm"
              data-testid="topbar-cmd-palette-btn"
              onClick={onOpenCommandPalette}
              title={bi('Quick jump to node or run command (Ctrl+K)', '全局极速跳转节点 / 执行命令 (Ctrl+K)')}
            >
              <Search size={13} /> Ctrl+K
            </button>
          </div>
        )}

        {/* Zones 6-9: Sim Clock, Undo/Redo, Focus, and Compact More (⋯) Menu */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          <button className={`sketch-btn sm ${running ? 'teal' : 'amber'}`} onClick={onToggleRunning}>
            {running ? <Pause size={13} /> : <Play size={13} />}
            {running ? t.running : t.paused}
          </button>

          <button
            className="sketch-btn sm"
            onClick={() => onChangeSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)}
            title={bi('Simulation speed', '模拟倍速')}
          >
            <Gauge size={13} /> {speed}x
          </button>

          <button className="sketch-btn sm" disabled={!canUndo} onClick={onUndo} title={`${t.undo} (Ctrl+Z)`}>
            <Undo2 size={13} />
          </button>
          <button className="sketch-btn sm" disabled={!canRedo} onClick={onRedo} title={`${t.redo} (Ctrl+Y)`}>
            <Redo2 size={13} />
          </button>

          <button
            className={`sketch-btn sm ${leftCollapsed && rightCollapsed ? 'primary' : ''}`}
            onClick={onToggleZen}
            title={t.zenMode}
          >
            <Maximize size={13} /> {leftCollapsed && rightCollapsed ? t.exitZen : t.zenMode}
          </button>

          <button
            className="sketch-btn sm"
            onClick={toggleTheme}
            data-testid="toggle-theme-btn"
            title={t.themeToggleTitle}
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          </button>

          <button
            className="sketch-btn sm"
            onClick={toggleLocale}
            data-testid="toggle-locale-btn"
            title={t.localeToggleTitle}
          >
            <Languages size={13} /> {locale === 'zh-CN' ? 'EN' : '中文'}
          </button>

          <TopBarMoreMenu
            savedCount={savedScenarios.length}
            autoBattle={autoBattle}
            leftCollapsed={leftCollapsed}
            rightCollapsed={rightCollapsed}
            activePresetId={activePresetId}
            allPresets={allPresets}
            onOpenSaveManager={onOpenSaveManager}
            onToggleAutoBattle={onToggleAutoBattle}
            onExportJson={onExportJson}
            onImportJson={onImportJson}
            onOpenWelcome={onOpenWelcome}
            onOpenDiagnostics={onOpenDiagnostics}
            onToggleLeft={onToggleLeft}
            onToggleRight={onToggleRight}
            onSelectPreset={onSelectPreset}
            onPublishTopologyArtifact={onPublishTopologyArtifact}
          />
        </div>
      </header>
    );
  }
);
