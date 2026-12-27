import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Cpu,
  FolderOpen,
  KeyRound,
  Languages,
  Layers,
  Moon,
  Network,
  Package,
  ShieldAlert,
  Sun,
  Swords,
  Trash2,
} from 'lucide-react';
import { artifactExchange, getPlatformServices, type WorkspaceArtifact, type WorkspaceId } from '../../platform';
import { listSavedScenarios } from '../../engine/saveStorage';
import type { SavedScenarioSlot } from '../../engine/types';
import { useUiStore } from '../../store/uiStore';
import { useBi, useLocale, useT } from '../../i18n';
import { WORKSPACE_CATALOG, type WorkspaceMeta } from '../catalog';

export interface HubWorkspaceProps {
  onSelectWorkspace: (id: Exclude<WorkspaceId, 'hub'>, artifact?: WorkspaceArtifact) => void;
  onOpenSavedTopology: (saveSlotId: string) => void;
  onOpenDiagnostics: () => void;
}

const WORKSPACE_ICONS: Record<WorkspaceMeta['id'], React.ReactNode> = {
  'net-sim': <Network size={22} />,
  'crypto-lab': <KeyRound size={22} />,
  'dpi-range': <ShieldAlert size={22} />,
  'pvp-arena': <Swords size={22} />,
  'compute-grid': <Cpu size={22} />,
};

const TONE_COLORS: Record<WorkspaceMeta['accentTone'], { fg: string; bg: string }> = {
  blue: { fg: 'var(--blue)', bg: 'var(--blue-soft)' },
  amber: { fg: 'var(--amber)', bg: 'var(--amber-soft)' },
  plum: { fg: 'var(--plum)', bg: 'var(--plum-soft)' },
  red: { fg: 'var(--red)', bg: 'var(--red-soft)' },
  teal: { fg: 'var(--teal)', bg: 'var(--teal-soft)' },
};

function targetWorkspaceForArtifact(kind: WorkspaceArtifact['kind']): Exclude<WorkspaceId, 'hub'> {
  switch (kind) {
    case 'topology-map':
      return 'pvp-arena';
    case 'custom-protocol':
    case 'dpi-profile':
      return 'dpi-range';
    case 'crypto-envelope':
      return 'crypto-lab';
  }
}

export const HubWorkspace: React.FC<HubWorkspaceProps> = ({
  onSelectWorkspace,
  onOpenSavedTopology,
  onOpenDiagnostics,
}) => {
  const bi = useBi();
  const locale = useLocale();
  const t = useT();
  const theme = useUiStore((s) => s.theme);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const toggleLocale = useUiStore((s) => s.toggleLocale);
  const platform = getPlatformServices();

  const [artifacts, setArtifacts] = useState<WorkspaceArtifact[]>(() => artifactExchange.list());
  const [saves, setSaves] = useState<SavedScenarioSlot[]>([]);

  useEffect(() => {
    const unsub = artifactExchange.subscribe((items) => setArtifacts(items));
    let cancelled = false;
    void listSavedScenarios()
      .then((slots) => {
        if (!cancelled) setSaves(slots.slice(0, 6));
      })
      .catch(() => {
        if (!cancelled) setSaves([]);
      });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const isEn = locale === 'en-US';

  return (
    <div
      data-testid="workspace-hub"
      style={{
        minHeight: '100vh',
        height: '100vh',
        overflowY: 'auto',
        background: 'var(--paper-bg)',
        color: 'var(--ink)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Launcher Header */}
      <header className="top-bar" style={{ justifyContent: 'space-between', padding: '0 18px', height: 54 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="brand-logo" style={{ cursor: 'default' }}>
            <img src="./assets/devices/blue_firewall.png" alt="NetSketch Arena" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h1 style={{ fontSize: 15.5, fontWeight: 900, margin: 0 }}>
                NetSketch Arena <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>v{__APP_VERSION__}</span>
              </h1>
              <span className={`tag ${platform.kind === 'electron' ? 'teal' : 'amber'}`}>
                {platform.kind === 'electron'
                  ? bi('Electron Native · OpenSSL + LAN', '桌面原生版 · OpenSSL + LAN')
                  : bi('Web Sandbox', '浏览器沙盒版')}
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              {bi(
                'Modular Enterprise Network Engineering, Cryptography, DPI, Cyber Arena & Distributed Compute Suite',
                '模块化企业级网络工程、真实密码学、DPI 靶场、红蓝对抗与分布式算力套件'
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="tag blue" title={bi('Shared Artifacts across Workspaces', '跨工作台共享资产')}>
            <Package size={11} /> {artifacts.length} {bi('Artifacts', '共享资产')}
          </span>
          <button
            type="button"
            className="sketch-btn sm"
            data-testid="hub-diagnostics-btn"
            onClick={onOpenDiagnostics}
          >
            <Activity size={13} /> {bi('Diagnostics', '系统诊断')}
          </button>
          <button
            type="button"
            className="sketch-btn sm"
            data-testid="hub-theme-btn"
            onClick={toggleTheme}
            title={t.themeToggleTitle}
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
          </button>
          <button
            type="button"
            className="sketch-btn sm"
            data-testid="hub-locale-btn"
            onClick={toggleLocale}
            title={t.localeToggleTitle}
          >
            <Languages size={13} /> {isEn ? '中文' : 'EN'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main style={{ maxWidth: 1240, width: '100%', margin: '0 auto', padding: '22px 24px 36px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Intro Strip */}
        <section className="sketch-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '14px 18px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div style={{ fontSize: 17, fontWeight: 900, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Layers size={18} color="var(--blue)" />
              {bi('Choose an Independent Engineering Workspace', '选择一个独立工程工作台进入')}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
              {bi(
                'All 5 workspaces run on the same OOP shared core kernel (CryptoRuntime, DpiEngine, NetworkWorld, ArenaMatchSession, ComputeClusterRuntime) with full state isolation.',
                '五大工作台共享同一套面向对象底层内核（CryptoRuntime / DpiEngine / NetworkWorld / ArenaMatchSession / ComputeClusterRuntime），界面与运行状态完全物理隔离、互不干扰。'
              )}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="tag teal">{bi('Zero Cross-Module Coupling', '零模块间耦合')}</span>
            <span className="tag blue">{bi('Lazy Code-Split', '按需懒加载')}</span>
            <span className="tag amber">{bi('Artifact Bus Ready', '跨台资产互通')}</span>
          </div>
        </section>

        {/* 5 Independent Workspace Cards */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          {WORKSPACE_CATALOG.map((ws) => {
            const palette = TONE_COLORS[ws.accentTone];
            const tags = isEn ? ws.tagsEn : ws.tagsZh;
            return (
              <div
                key={ws.id}
                className="sketch-card"
                data-testid={`enter-workspace-${ws.id}`}
                role="button"
                tabIndex={0}
                onClick={() => onSelectWorkspace(ws.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectWorkspace(ws.id);
                  }
                }}
                style={{ cursor: 'pointer', padding: 16, display: 'flex', flexDirection: 'column', gap: 10, borderTop: `4px solid ${palette.fg}` }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ width: 42, height: 42, borderRadius: 10, border: `2px solid ${palette.fg}`, background: palette.bg, color: palette.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {WORKSPACE_ICONS[ws.id]}
                  </div>
                  <span className={`tag ${ws.accentTone}`}>{isEn ? ws.badgeEn : ws.badgeZh}</span>
                </div>
                <div>
                  <div style={{ fontSize: 15.5, fontWeight: 900, marginBottom: 2 }}>{isEn ? ws.titleEn : ws.titleZh}</div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: palette.fg }}>{isEn ? ws.subtitleEn : ws.subtitleZh}</div>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.5, flex: 1 }}>
                  {isEn ? ws.descriptionEn : ws.descriptionZh}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {tags.map((tag) => (
                    <span key={tag} style={{ fontSize: 10.5, padding: '2px 7px', borderRadius: 6, background: 'var(--paper-warm)', border: '1px solid var(--border-ink)', fontWeight: 700 }}>
                      {tag}
                    </span>
                  ))}
                </div>
                <div style={{ marginTop: 4, paddingTop: 10, borderTop: '1px dashed var(--border-ink)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 800, fontSize: 12, color: palette.fg }}>
                  <span>{bi('Launch Independent Workspace', '进入独立工作台')}</span>
                  <ArrowRight size={15} />
                </div>
              </div>
            );
          })}
        </section>

        {/* Bottom Dual Strips: Cross-Workspace Artifact Bus + Recent Saved Topologies */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
          <div className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="section-label">
              <span><Package size={13} style={{ verticalAlign: -2 }} /> {bi('Cross-Workspace Artifact Exchange Bus', '跨工作台共享资产总线')}</span>
              <span className="tag blue">{artifacts.length}</span>
            </div>
            {artifacts.length === 0 ? (
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                {bi(
                  'Publish a topology from Network Simulator, a custom protocol from DPI Range, or a sealed envelope from Crypto Lab to reuse it across workspaces without tight coupling.',
                  '在网络仿真器发布拓扑图、在 DPI 靶场发布自定义协议、或在密码学实验室发布封包后，可在此一键带入其他工作台复用。'
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {artifacts.slice(0, 6).map((art) => (
                  <div key={art.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 8px', borderRadius: 7, border: '1.5px solid var(--border-ink)', background: 'var(--paper-warm)', fontSize: 11.5 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{art.name}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>{art.kind} · {bi('from', '来源')} {art.sourceWorkspace}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                      <button type="button" className="sketch-btn sm primary" onClick={() => onSelectWorkspace(targetWorkspaceForArtifact(art.kind), art)}>
                        {bi('Open', '载入')}
                      </button>
                      <button type="button" className="sketch-btn sm danger" aria-label={bi('Remove artifact', '移除资产')} onClick={() => artifactExchange.remove(art.id)}>
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="section-label">
              <span><FolderOpen size={13} style={{ verticalAlign: -2 }} /> {bi('Saved Topologies (Network Simulator)', '最近保存的拓扑存档（网络仿真器）')}</span>
              <span className="tag teal">{saves.length}</span>
            </div>
            {saves.length === 0 ? (
              <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
                {bi(
                  'No named save slots yet. Open Network Architecture Simulator and press Ctrl+S to store your custom topologies safely.',
                  '暂无命名存档。进入「L1–L7 网络架构仿真器」后按 Ctrl+S 即可将自定义网络拓扑安全存档。'
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {saves.map((slot) => (
                  <button key={slot.id} type="button" className="sketch-btn sm" style={{ justifyContent: 'space-between', textAlign: 'left', padding: '7px 10px' }} onClick={() => onOpenSavedTopology(slot.id)}>
                    <span style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>💾 {slot.name}</span>
                    <span className="tag blue">{slot.nodes.length} {bi('hosts', '主机')}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
