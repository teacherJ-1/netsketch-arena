import React, { useEffect, useState } from 'react';
import { Award, Check, Copy, Wifi } from 'lucide-react';
import type { DesCipherMode } from '../../engine/crypto/desCore';
import { CONTEST_JUDGE_PROGRAM, generateDesChallengeProblem } from '../../engine/nodeRuntime';
import { useNodeRuntimeStore } from '../../store/nodeRuntimeStore';
import type { LanNodeBridgeStatus } from '../../types/electronApi';
import { QrCodeSvg } from '../../components/panels/QrCodeSvg';
import { useBi } from '../../i18n';

const EMPTY_LAN: LanNodeBridgeStatus = {
  running: false,
  port: 0,
  token: '',
  addresses: [],
  joinUrl: '',
};

export const ComputeClusterControls: React.FC = () => {
  const bi = useBi();
  const programs = useNodeRuntimeStore((s) => s.programs);
  const states = useNodeRuntimeStore((s) => s.states);
  const lanDevices = useNodeRuntimeStore((s) => s.lanDevices);
  const setProgram = useNodeRuntimeStore((s) => s.setProgram);
  const resetAllRuntime = useNodeRuntimeStore((s) => s.resetAllRuntime);

  const [sentence, setSentence] = useState(
    'Annual Security Summit Secret Key Challenge: distributed volunteers break 56-bit DES ciphertexts.'
  );
  const [mode, setMode] = useState<DesCipherMode>('CBC');
  const [unknownBits, setUnknownBits] = useState(16);
  const [lanStatus, setLanStatus] = useState<LanNodeBridgeStatus>(EMPTY_LAN);
  const [lanBusy, setLanBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const isElectron = Boolean(window.netSketchBridge?.startLanNodeBridge);
  const judgeProgram = programs['contest-judge'];
  const judgeState = states['contest-judge'];
  const judgeSolved = Boolean(judgeState?.kv.solved);

  useEffect(() => {
    void window.netSketchBridge?.getLanNodeBridgeStatus?.().then((st) => {
      if (st) setLanStatus(st);
    });
  }, []);

  const handleRegenerateProblem = () => {
    resetAllRuntime();
    const { problem } = generateDesChallengeProblem({ sentence, mode, unknownBits });
    setProgram('contest-judge', {
      name: 'Contest Judge (Neutral Verifier)',
      code: CONTEST_JUDGE_PROGRAM,
      enabled: true,
      tickMs: 0,
      env: { ...problem },
    });
  };

  const handleToggleLan = async () => {
    const bridge = window.netSketchBridge;
    if (!bridge?.startLanNodeBridge || !bridge.stopLanNodeBridge) return;
    setLanBusy(true);
    try {
      const next = lanStatus.running ? await bridge.stopLanNodeBridge() : await bridge.startLanNodeBridge(47891);
      setLanStatus(next);
    } finally {
      setLanBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Open DES Challenge Judge */}
      <div className="sketch-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="section-label">
          <span>
            <Award size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Neutral Challenge Judge (DES-128B)', '中立赛题裁判 (DES-128B)')}
          </span>
          <span className={`tag ${judgeSolved ? 'teal' : 'amber'}`}>
            {judgeSolved ? bi('SOLVED', '已验答通过') : bi('UNSOLVED', '待破译')}
          </span>
        </div>

        <input
          className="sketch-input"
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder={bi('Challenge English sentence…', '自定义英文挑战明文…')}
        />

        <div style={{ display: 'flex', gap: 6 }}>
          <select className="sketch-select" style={{ flex: 1 }} value={mode} onChange={(e) => setMode(e.target.value as DesCipherMode)}>
            <option value="CBC">DES-CBC</option>
            <option value="ECB">DES-ECB</option>
          </select>
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={unknownBits}
            onChange={(e) => setUnknownBits(Number(e.target.value))}
          >
            <option value={12}>12-bit (4K)</option>
            <option value={14}>14-bit (16K)</option>
            <option value={16}>16-bit (65K)</option>
            <option value={18}>18-bit (262K)</option>
          </select>
          <button type="button" className="sketch-btn sm primary" onClick={handleRegenerateProblem}>
            {bi('Fresh Ciphertext', '重置新赛题')}
          </button>
        </div>

        {judgeProgram?.env && (
          <div className="mono-box selectable" style={{ fontSize: 10 }}>
            <div><b>CT:</b> {String(judgeProgram.env.ciphertextHex ?? '').slice(0, 56)}…</div>
            <div><b>Prefix:</b> 0x{String(judgeProgram.env.keyPrefix56Hex ?? '')} · <b>Unknown:</b> {String(judgeProgram.env.unknownBits ?? '')}b</div>
            {judgeSolved && (
              <div style={{ color: 'var(--teal)', fontWeight: 800 }}>
                WINNER: {String(judgeState?.kv.winner ?? '')} · 0x{judgeState?.artifacts.recovered_key_56bit}
              </div>
            )}
          </div>
        )}
      </div>

      {/* LAN Real-Device Bridge */}
      <div className="sketch-card blue-tint" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="section-label">
          <span>
            <Wifi size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('LAN Real Device Bridge (Mobile / PC)', '局域网真机算力桥接（手机/电脑扫码）')}
          </span>
          <span className={`tag ${lanStatus.running ? 'teal' : ''}`}>
            {Object.keys(lanDevices).length} {bi('LAN', '真机')}
          </span>
        </div>

        {isElectron ? (
          <>
            <button
              type="button"
              className={`sketch-btn sm ${lanStatus.running ? 'danger' : 'primary'}`}
              disabled={lanBusy}
              onClick={() => void handleToggleLan()}
            >
              <Wifi size={12} />{' '}
              {lanStatus.running
                ? bi('Stop LAN Bridge', '停止真机接入桥')
                : bi('Start LAN Bridge (Generate QR)', '启动局域网扫码接入桥')}
            </button>
            {lanStatus.running && lanStatus.joinUrl && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                <QrCodeSvg value={lanStatus.joinUrl} size={104} />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div className="mono-box selectable" style={{ fontSize: 10, wordBreak: 'break-all' }}>
                    {lanStatus.joinUrl}
                  </div>
                  <button
                    type="button"
                    className="sketch-btn sm"
                    onClick={() => {
                      void navigator.clipboard?.writeText(lanStatus.joinUrl).then(() => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1400);
                      });
                    }}
                  >
                    {copied ? <Check size={11} /> : <Copy size={11} />} {copied ? bi('Copied', '已复制') : bi('Copy Link', '复制链接')}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
            {bi(
              'In-browser Web Worker cluster is active. Launch Electron Desktop build to join real LAN phones/laptops via QR.',
              '浏览器端 Web Worker 分布式集群已就绪；使用 Electron 桌面版可额外扫码接入真实局域网手机与电脑。'
            )}
          </div>
        )}
      </div>
    </div>
  );
};
