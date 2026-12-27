import React from 'react';
import { Activity, ArrowLeft, Languages, Moon, Sun } from 'lucide-react';
import { useUiStore } from '../../store/uiStore';
import { useBi, useT } from '../../i18n';

export interface WorkspaceHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'blue' | 'teal' | 'amber' | 'red' | 'plum';
  icon?: React.ReactNode;
  center?: React.ReactNode;
  actions?: React.ReactNode;
  onBackToHub: () => void;
  onOpenDiagnostics?: () => void;
}

/**
 * Shared thin chrome header for independent workspaces.
 * Provides consistent return-to-hub navigation, theme/locale toggles, and diagnostics access.
 */
export const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  title,
  subtitle,
  badge,
  badgeTone = 'blue',
  icon,
  center,
  actions,
  onBackToHub,
  onOpenDiagnostics,
}) => {
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const locale = useUiStore((s) => s.locale);
  const toggleLocale = useUiStore((s) => s.toggleLocale);
  const t = useT();
  const bi = useBi();

  return (
    <header className="top-bar" style={{ gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexShrink: 0 }}>
        <button
          type="button"
          className="sketch-btn sm"
          data-testid="back-to-hub-btn"
          onClick={onBackToHub}
          title={bi('Return to NetSketch Launcher Hub', '返回 NetSketch 主大厅')}
        >
          <ArrowLeft size={13} /> {bi('Hub', '返回大厅')}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
          {icon}
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 900, fontSize: 13.5, whiteSpace: 'nowrap' }}>{title}</span>
              {badge && <span className={`tag ${badgeTone}`}>{badge}</span>}
            </div>
            {subtitle && (
              <span
                style={{
                  fontSize: 10.5,
                  color: 'var(--ink-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: 280,
                }}
              >
                {subtitle}
              </span>
            )}
          </div>
        </div>
      </div>

      {center && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, justifyContent: 'center', minWidth: 0 }}>
          {center}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', flexShrink: 0 }}>
        {actions}
        {onOpenDiagnostics && (
          <button
            type="button"
            className="sketch-btn sm"
            data-testid="open-diagnostics-btn"
            onClick={onOpenDiagnostics}
            title={bi('System Diagnostics & Updates', '系统诊断日志与更新')}
          >
            <Activity size={13} />
          </button>
        )}
        <button
          type="button"
          className="sketch-btn sm"
          onClick={toggleTheme}
          data-testid="toggle-theme-btn"
          title={t.themeToggleTitle}
        >
          {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
        </button>
        <button
          type="button"
          className="sketch-btn sm"
          onClick={toggleLocale}
          data-testid="toggle-locale-btn"
          title={t.localeToggleTitle}
        >
          <Languages size={13} /> {locale === 'zh-CN' ? 'EN' : '中文'}
        </button>
      </div>
    </header>
  );
};
