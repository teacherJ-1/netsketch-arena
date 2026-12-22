import React, { useEffect, useRef, useState } from 'react';
import { Activity, BookOpen, Download, MoreHorizontal, RotateCcw, Save, Swords, Upload } from 'lucide-react';
import { ScenarioPreset } from '../../engine/types';
import { useT } from '../../i18n';

interface TopBarMoreMenuProps {
  savedCount: number;
  autoBattle: boolean;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  activePresetId: string;
  allPresets: ScenarioPreset[];
  onOpenSaveManager: () => void;
  onToggleAutoBattle: () => void;
  onExportJson: () => void;
  onImportJson: () => void;
  onOpenWelcome: () => void;
  onOpenDiagnostics: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onSelectPreset: (preset: ScenarioPreset) => void;
}

export const TopBarMoreMenu: React.FC<TopBarMoreMenuProps> = ({
  savedCount,
  autoBattle,
  leftCollapsed,
  rightCollapsed,
  activePresetId,
  allPresets,
  onOpenSaveManager,
  onToggleAutoBattle,
  onExportJson,
  onImportJson,
  onOpenWelcome,
  onOpenDiagnostics,
  onToggleLeft,
  onToggleRight,
  onSelectPreset,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const t = useT();

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [moreOpen]);

  return (
    <div ref={moreRef} style={{ position: 'relative' }}>
      <button
        className={`sketch-btn sm ${moreOpen ? 'active' : ''}`}
        onClick={() => setMoreOpen((v) => !v)}
        data-testid="top-more-menu-btn"
        title={t.moreMenu}
      >
        <MoreHorizontal size={14} />
      </button>

      {moreOpen && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 'calc(100% + 6px)',
            width: 214,
            background: 'var(--paper-card)',
            border: '2px solid var(--border-ink)',
            borderRadius: 10,
            boxShadow: 'var(--shadow-md)',
            padding: 6,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            zIndex: 60,
          }}
        >
          <button
            className="sketch-btn sm amber"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setMoreOpen(false);
              onOpenSaveManager();
            }}
          >
            <Save size={13} /> 存档管理 ({savedCount}) · Ctrl+S
          </button>
          <button
            className={`sketch-btn sm ${autoBattle ? 'danger' : ''}`}
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setMoreOpen(false);
              onToggleAutoBattle();
            }}
          >
            <Swords size={13} /> {autoBattle ? '停止自动红蓝对抗' : '开启自动红蓝对抗'}
          </button>
          <button
            className="sketch-btn sm"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setMoreOpen(false);
              onExportJson();
            }}
          >
            <Download size={13} /> {t.exportJson}
          </button>
          <button
            className="sketch-btn sm"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setMoreOpen(false);
              onImportJson();
            }}
          >
            <Upload size={13} /> 导入外部拓扑 JSON
          </button>
          <button
            className="sketch-btn sm"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setMoreOpen(false);
              onOpenWelcome();
            }}
          >
            <BookOpen size={13} /> 场景画册与使用指南
          </button>
          <button
            className="sketch-btn sm"
            style={{ justifyContent: 'flex-start' }}
            data-testid="open-diagnostics-btn"
            onClick={() => {
              setMoreOpen(false);
              onOpenDiagnostics();
            }}
          >
            <Activity size={13} /> 系统诊断日志与更新
          </button>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className="sketch-btn sm" style={{ flex: 1 }} onClick={onToggleLeft}>
              {leftCollapsed ? '展左栏' : '收左栏'}
            </button>
            <button className="sketch-btn sm" style={{ flex: 1 }} onClick={onToggleRight}>
              {rightCollapsed ? '展右栏' : '收右栏'}
            </button>
          </div>
          <button
            className="sketch-btn sm danger"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setMoreOpen(false);
              const cur = allPresets.find((x) => x.id === activePresetId) ?? allPresets[0];
              if (cur) onSelectPreset(cur);
            }}
          >
            <RotateCcw size={13} /> 重置当前内置场景
          </button>
        </div>
      )}
    </div>
  );
};
