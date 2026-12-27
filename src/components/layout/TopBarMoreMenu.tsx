import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, Award, BookOpen, Compass, Download, Gauge, MoreHorizontal, Package, RotateCcw, Save, Swords, Upload } from 'lucide-react';
import { ScenarioPreset } from '../../engine/types';
import { useUiStore } from '../../store/uiStore';
import { useBi, useT } from '../../i18n';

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
  onPublishTopologyArtifact?: () => void;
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
  onPublishTopologyArtifact,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 54, right: 8 });
  const moreRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const t = useT();
  const bi = useBi();

  useEffect(() => {
    if (!moreOpen) return;
    const updatePos = () => {
      const rect = moreRef.current?.getBoundingClientRect();
      if (rect) {
        setMenuPos({
          top: Math.round(rect.bottom + 6),
          right: Math.max(8, Math.round(window.innerWidth - rect.right)),
        });
      }
    };
    updatePos();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        moreRef.current && !moreRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePos);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePos);
    };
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

      {moreOpen &&
        createPortal(
          <div
            ref={menuRef}
            className="topbar-more-menu"
            data-testid="topbar-more-menu"
            style={{
              position: 'fixed',
              right: menuPos.right,
              top: menuPos.top,
              width: 224,
              maxHeight: 'calc(100vh - 68px)',
              overflowY: 'auto',
              background: 'var(--paper-card)',
              border: '2px solid var(--border-ink)',
              borderRadius: 10,
              boxShadow: 'var(--shadow-md)',
              padding: 6,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              zIndex: 240,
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
            <Save size={13} /> {bi(`Save Manager (${savedCount}) · Ctrl+S`, `存档管理 (${savedCount}) · Ctrl+S`)}
          </button>
          <button
            className={`sketch-btn sm ${autoBattle ? 'danger' : ''}`}
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setMoreOpen(false);
              onToggleAutoBattle();
            }}
          >
            <Swords size={13} />{' '}
            {autoBattle
              ? bi('Stop Auto Red-Blue Battle', '停止自动红蓝对抗')
              : bi('Start Auto Red-Blue Battle', '开启自动红蓝对抗')}
          </button>
          {onPublishTopologyArtifact && (
            <button
              className="sketch-btn sm teal"
              style={{ justifyContent: 'flex-start' }}
              data-testid="publish-topology-artifact-btn"
              onClick={() => {
                setMoreOpen(false);
                onPublishTopologyArtifact();
              }}
            >
              <Package size={13} /> {bi('Publish Topology to Arena / Hub', '发布拓扑至共享资产 / 竞技场')}
            </button>
          )}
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
            <Upload size={13} /> {bi('Import Topology JSON', '导入外部拓扑 JSON')}
          </button>
          <button
            className="sketch-btn sm teal"
            style={{ justifyContent: 'flex-start' }}
            data-testid="open-postmortem-btn"
            onClick={() => {
              setMoreOpen(false);
              useUiStore.getState().setPostMortemOpen(true);
            }}
          >
            <Award size={13} /> {bi('MITRE ATT&CK Post-Mortem', 'MITRE ATT&CK 赛后复盘卡')}
          </button>
          <button
            className="sketch-btn sm"
            style={{ justifyContent: 'flex-start' }}
            data-testid="open-congestion-lab-btn"
            onClick={() => {
              setMoreOpen(false);
              useUiStore.getState().setCongestionLabOpen(true);
            }}
          >
            <Gauge size={13} /> {bi('TCP Congestion & PMTU Lab', 'TCP 拥塞与 PMTU 实验室')}
          </button>
          <button
            className="sketch-btn sm"
            style={{ justifyContent: 'flex-start' }}
            data-testid="open-onboarding-btn"
            onClick={() => {
              setMoreOpen(false);
              useUiStore.getState().setOnboardingOpen(true);
            }}
          >
            <Compass size={13} /> {bi('Interactive 4-Step Guide', '交互式 4 步新手引导')}
          </button>
          <button
            className="sketch-btn sm"
            style={{ justifyContent: 'flex-start' }}
            onClick={() => {
              setMoreOpen(false);
              onOpenWelcome();
            }}
          >
            <BookOpen size={13} /> {bi('Scenario Gallery & Guide', '场景画册与使用指南')}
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
            <Activity size={13} /> {bi('System Diagnostics & Updates', '系统诊断日志与更新')}
          </button>
          <div style={{ display: 'flex', gap: 4 }}>
            <button className="sketch-btn sm" style={{ flex: 1 }} onClick={onToggleLeft}>
              {leftCollapsed ? bi('Show Left', '展左栏') : bi('Hide Left', '收左栏')}
            </button>
            <button className="sketch-btn sm" style={{ flex: 1 }} onClick={onToggleRight}>
              {rightCollapsed ? bi('Show Right', '展右栏') : bi('Hide Right', '收右栏')}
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
            <RotateCcw size={13} /> {bi('Reset Current Scenario', '重置当前内置场景')}
          </button>
          </div>,
          document.body
        )}
    </div>
  );
};
