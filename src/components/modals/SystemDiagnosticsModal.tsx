import React, { useEffect, useState } from 'react';
import { Activity, Download, RefreshCw, ShieldCheck, X, Server } from 'lucide-react';

interface LogEntry {
  ts: string;
  level: string;
  scope: string;
  message: string;
}

interface UpdaterState {
  currentVersion: string;
  feedUrl: string;
  status: string;
  latestVersion: string;
  downloadUrl: string;
  expectedSha256: string;
  releaseNotes: string;
  lastCheckedAt: number;
  error: string;
}

interface SystemDiagnosticsModalProps {
  open: boolean;
  onClose: () => void;
  onExportDiagnostics: () => Promise<void>;
}

export const SystemDiagnosticsModal: React.FC<SystemDiagnosticsModalProps> = ({
  open,
  onClose,
  onExportDiagnostics,
}) => {
  const desktop = window.netSketchBridge?.isElectron === true;
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [, setUpdater] = useState<UpdaterState | null>(null);
  const [feedInput, setFeedInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const refresh = async () => {
    if (!window.netSketchBridge) return;
    if (window.netSketchBridge.getDiagnosticLogs) {
      const tail = await window.netSketchBridge.getDiagnosticLogs(80);
      setLogs(tail || []);
    }
    if (window.netSketchBridge.getUpdaterStatus) {
      const st = await window.netSketchBridge.getUpdaterStatus();
      setUpdater(st);
      setFeedInput(st.feedUrl || '');
    }
  };

  useEffect(() => {
    if (open) {
      setStatusMsg('');
      void refresh();
    }
  }, [open]);

  if (!open) return null;

  const handleSaveFeed = async () => {
    if (!window.netSketchBridge?.setUpdateFeedUrl) return;
    const res = await window.netSketchBridge.setUpdateFeedUrl(feedInput);
    if (!res.ok) {
      setStatusMsg(`⚠️ ${res.error || '更新源设置失败'}`);
      return;
    }
    if (res.state) setUpdater(res.state);
    setStatusMsg(feedInput.trim() ? '✅ 内网更新源已保存（原子落盘）' : '✅ 已切换为离线隔离模式');
  };

  const handleCheckUpdate = async () => {
    if (!window.netSketchBridge?.checkUpdatesNow) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const st = await window.netSketchBridge.checkUpdatesNow(feedInput);
      setUpdater(st);
      if (!st) {
        setStatusMsg('更新服务当前不可用');
      } else if (st.status === 'update_available') {
        setStatusMsg(`发现新版本 v${st.latestVersion}（支持 SHA-256 校验）`);
      } else if (st.status === 'up_to_date') {
        setStatusMsg(`当前已是最新版本 v${st.currentVersion}`);
      } else if (st.error) {
        setStatusMsg(st.error);
      }
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{
          width: 680,
          maxWidth: '94vw',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 900, fontSize: 16 }}>
            <Activity size={18} color="#2563EB" />
            <span>系统健康诊断 · 轮转日志 · 企业更新通道</span>
          </div>
          <button className="sketch-btn sm" onClick={onClose} aria-label="关闭系统诊断">
            <X size={14} />
          </button>
        </div>

        {/* Security & Runtime Posture */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            background: '#FFFDF7',
            border: '2px solid var(--border-ink)',
            borderRadius: 10,
            padding: 10,
            fontSize: 11.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={15} color="#168A76" />
            <span>
              <b>运行环境：</b>
              {desktop ? 'Electron Sandbox ON' : 'Web 浏览器'}
            </span>
          </div>
          <div>
            <b>版本：</b>v{__APP_VERSION__}
          </div>
          <div>
            <b>加密底座：</b> {desktop ? 'OpenSSL / BoringSSL + 国密' : 'Web 模式'}
          </div>
        </div>

        {/* Private Intranet Update Feed */}
        <div
          style={{
            background: '#F4F8FF',
            border: '2px solid #2563EB',
            borderRadius: 10,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 900, fontSize: 12.5 }}>
            <Server size={14} color="#2563EB" />
            <span>内网/私有更新源（支持 JSON / latest.yml 清单与 SHA-256 校验，留空为离线隔离）</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="sketch-input"
              style={{ flex: 1, fontSize: 12, fontFamily: 'var(--font-mono)' }}
              placeholder="例如 https://updates.corp.internal/netsketch/manifest.json"
              value={feedInput}
              onChange={(e) => setFeedInput(e.target.value)}
            />
            <button className="sketch-btn sm" onClick={handleSaveFeed}>
              保存源
            </button>
            <button className="sketch-btn sm primary" disabled={busy} onClick={handleCheckUpdate}>
              <RefreshCw size={12} /> {busy ? '检查中…' : '检查更新'}
            </button>
          </div>
          {statusMsg && <div style={{ fontSize: 11.5, fontWeight: 800, color: '#1F2430' }}>{statusMsg}</div>}
        </div>

        {/* Structured Rotating Log Tail */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 900, fontSize: 12.5 }}>
            📋 结构化轮转日志（最近 {logs.length} 条，自动脱敏路径与密钥）
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="sketch-btn sm" onClick={() => void refresh()}>
              <RefreshCw size={12} /> 刷新日志
            </button>
            <button
              className="sketch-btn sm primary"
              onClick={async () => {
                await onExportDiagnostics();
                setStatusMsg('✅ 已导出脱敏诊断包（含日志 + 脱敏拓扑结构 + 运行时信息）');
              }}
            >
              <Download size={12} /> 一键导出脱敏诊断包
            </button>
          </div>
        </div>

        <div
          style={{
            flex: 1,
            minHeight: 170,
            maxHeight: 260,
            overflowY: 'auto',
            background: '#1E2430',
            color: '#E5ECF6',
            borderRadius: 8,
            padding: 10,
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            lineHeight: 1.55,
          }}
        >
          {logs.length === 0 ? (
            <div style={{ color: '#9CA3AF' }}>
              {window.netSketchBridge?.isElectron
                ? '暂无日志记录'
                : '当前运行于纯浏览器预览模式，Electron 桌面版自动启用本地轮转日志与崩溃捕获。'}
            </div>
          ) : (
            logs.map((entry, idx) => (
              <div key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '2px 0' }}>
                <span style={{ color: '#94A3B8' }}>{entry.ts.slice(11, 23)}</span>{' '}
                <span
                  style={{
                    color:
                      entry.level === 'error' ? '#F87171' : entry.level === 'warn' ? '#FBBF24' : '#34D399',
                    fontWeight: 700,
                  }}
                >
                  [{entry.level.toUpperCase()}]
                </span>{' '}
                <span style={{ color: '#93C5FD' }}>{entry.scope}</span>: {entry.message}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
