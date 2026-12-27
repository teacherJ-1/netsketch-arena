import React, { useEffect, useRef, useState } from 'react';
import { Activity, Download, RefreshCw, ShieldCheck, X, Server } from 'lucide-react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBi } from '../../i18n';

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
  const bi = useBi();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open);
  const desktop = window.netSketchBridge?.isElectron === true;
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [updater, setUpdater] = useState<UpdaterState | null>(null);
  const [feedInput, setFeedInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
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
      setStatusMsg(`⚠️ ${res.error || bi('Failed to save update feed', '更新源设置失败')}`);
      return;
    }
    if (res.state) setUpdater(res.state);
    setStatusMsg(
      feedInput.trim()
        ? bi('✅ Private update feed saved (atomic write)', '✅ 内网更新源已保存（原子落盘）')
        : bi('✅ Switched to offline air-gapped mode', '✅ 已切换为离线隔离模式')
    );
  };

  const handleCheckUpdate = async () => {
    if (!window.netSketchBridge?.checkUpdatesNow) return;
    setBusy(true);
    setStatusMsg('');
    try {
      const st = await window.netSketchBridge.checkUpdatesNow(feedInput);
      setUpdater(st);
      if (!st) {
        setStatusMsg(bi('Update service currently unavailable', '更新服务当前不可用'));
      } else if (st.status === 'update_available') {
        const hasDigest = /^[a-f0-9]{64}$/i.test(st.expectedSha256 || '');
        setStatusMsg(
          hasDigest
            ? bi(
                `Manifest fetched: v${st.latestVersion} available (unverified until downloaded — click "Download & Verify SHA-256")`,
                `已拉取清单：发现新版本 v${st.latestVersion}（尚未下载校验，请点击「下载并校验 SHA-256」）`
              )
            : bi(
                `Manifest fetched: v${st.latestVersion} available (warning: manifest missing 64-hex SHA-256 digest; download disabled)`,
                `已拉取清单：发现新版本 v${st.latestVersion}（警告：清单缺少有效 SHA-256 摘要，已禁止下载）`
              )
        );
      } else if (st.status === 'up_to_date') {
        setStatusMsg(bi(`Already up to date (v${st.currentVersion})`, `当前已是最新版本 v${st.currentVersion}`));
      } else if (st.error) {
        setStatusMsg(st.error);
      }
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const handleDownloadAndVerify = async () => {
    if (!window.netSketchBridge?.downloadAndVerifyUpdate || !updater?.downloadUrl || !updater.expectedSha256) {
      return;
    }
    setDownloading(true);
    setStatusMsg(bi('Downloading installer and computing SHA-256…', '正在下载安装包并计算 SHA-256…'));
    try {
      const res = await window.netSketchBridge.downloadAndVerifyUpdate(
        updater.downloadUrl,
        updater.expectedSha256
      );
      if (!res.ok || !res.verified) {
        setStatusMsg(
          `⚠️ ${bi('Download/verification failed:', '下载或校验失败：')} ${res.error || 'UNKNOWN'}`
        );
      } else if (res.canceled) {
        setStatusMsg(
          bi(
            `✅ Installer SHA-256 verified (${res.bytes ?? 0} B), save dialog canceled`,
            `✅ 安装包 SHA-256 校验通过（${res.bytes ?? 0} B），已取消保存`
          )
        );
      } else {
        setStatusMsg(
          bi(
            `✅ Installer downloaded & SHA-256 verified (${res.bytes ?? 0} B)`,
            `✅ 安装包已下载并通过 SHA-256 完整性校验（${res.bytes ?? 0} B）`
          )
        );
      }
    } finally {
      setDownloading(false);
      void refresh();
    }
  };

  const canDownloadVerified =
    updater?.status === 'update_available' &&
    Boolean(updater.downloadUrl) &&
    /^[a-f0-9]{64}$/i.test(updater.expectedSha256 || '');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={bi('System Diagnostics', '系统健康诊断')}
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
            <Activity size={18} color="var(--blue)" />
            <span>
              {bi(
                'System Diagnostics · Rotating Logs · Enterprise Updater',
                '系统健康诊断 · 轮转日志 · 企业更新通道'
              )}
            </span>
          </div>
          <button className="sketch-btn sm" onClick={onClose} aria-label={bi('Close diagnostics', '关闭系统诊断')}>
            <X size={14} />
          </button>
        </div>

        {/* Security & Runtime Posture */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            background: 'var(--paper-card)',
            border: '2px solid var(--border-ink)',
            borderRadius: 10,
            padding: 10,
            fontSize: 11.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={15} color="var(--teal)" />
            <span>
              <b>{bi('Runtime:', '运行环境：')}</b>{' '}
              {desktop ? 'Electron Sandbox ON' : bi('Web Browser', 'Web 浏览器')}
            </span>
          </div>
          <div>
            <b>{bi('Version:', '版本：')}</b> v{__APP_VERSION__}
          </div>
          <div>
            <b>{bi('Crypto:', '加密底座：')}</b>{' '}
            {desktop
              ? bi('OpenSSL / BoringSSL + GM', 'OpenSSL / BoringSSL + 国密')
              : bi('WebCrypto + @noble/curves + GM', 'WebCrypto + @noble/curves + 国密')}
          </div>
        </div>

        {/* Private Intranet Update Feed */}
        <div
          style={{
            background: 'var(--blue-soft)',
            border: '2px solid var(--blue)',
            borderRadius: 10,
            padding: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 900, fontSize: 12.5 }}>
            <Server size={14} color="var(--blue)" />
            <span>
              {bi(
                'Private / Intranet Update Feed (JSON / latest.yml + SHA-256; leave blank for air-gapped)',
                '内网/私有更新源（支持 JSON / latest.yml 清单与 SHA-256 校验，留空为离线隔离）'
              )}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="sketch-input"
              style={{ flex: 1, fontSize: 12, fontFamily: 'var(--font-mono)' }}
              placeholder={bi(
                'e.g. https://updates.corp.internal/netsketch/manifest.json',
                '例如 https://updates.corp.internal/netsketch/manifest.json'
              )}
              value={feedInput}
              onChange={(e) => setFeedInput(e.target.value)}
            />
            <button className="sketch-btn sm" onClick={handleSaveFeed}>
              {bi('Save Feed', '保存源')}
            </button>
            <button className="sketch-btn sm primary" disabled={busy || downloading} onClick={handleCheckUpdate}>
              <RefreshCw size={12} /> {busy ? bi('Checking…', '检查中…') : bi('Check Updates', '检查更新')}
            </button>
            {canDownloadVerified && (
              <button
                className="sketch-btn sm teal"
                disabled={downloading || busy}
                onClick={handleDownloadAndVerify}
              >
                <Download size={12} />{' '}
                {downloading ? bi('Verifying…', '校验中…') : bi('Download & Verify SHA-256', '下载并校验 SHA-256')}
              </button>
            )}
          </div>
          {statusMsg && <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--ink)' }}>{statusMsg}</div>}
        </div>

        {/* Structured Rotating Log Tail */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 900, fontSize: 12.5 }}>
            {bi(
              `📋 Structured Rotating Logs (latest ${logs.length}, paths & keys redacted)`,
              `📋 结构化轮转日志（最近 ${logs.length} 条，自动脱敏路径与密钥）`
            )}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="sketch-btn sm" onClick={() => void refresh()}>
              <RefreshCw size={12} /> {bi('Refresh Logs', '刷新日志')}
            </button>
            <button
              className="sketch-btn sm primary"
              onClick={async () => {
                await onExportDiagnostics();
                setStatusMsg(
                  bi(
                    '✅ Exported sanitized diagnostic bundle (logs + redacted topology + runtime)',
                    '✅ 已导出脱敏诊断包（含日志 + 脱敏拓扑结构 + 运行时信息）'
                  )
                );
              }}
            >
              <Download size={12} /> {bi('Export Sanitized Diagnostics', '一键导出脱敏诊断包')}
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
                ? bi('No log entries yet.', '暂无日志记录')
                : bi(
                    'Running in browser preview mode. Electron desktop automatically enables rotating logs and crash capture.',
                    '当前运行于纯浏览器预览模式，Electron 桌面版自动启用本地轮转日志与崩溃捕获。'
                  )}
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
