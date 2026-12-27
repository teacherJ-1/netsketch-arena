import React, { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Wifi,
  Copy,
  Check,
  Cpu,
  Map as MapIcon,
  Award,
  Code2,
} from 'lucide-react';
import { DesCipherMode } from '../../engine/crypto/desCore';
import { CONTEST_JUDGE_PROGRAM, generateDesChallengeProblem } from '../../engine/nodeRuntime';
import { createDesDistributedCrackPreset } from '../../engine/presets/desChallenge';
import { ScenarioPreset } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useUiStore } from '../../store/uiStore';
import { useNodeRuntimeStore } from '../../store/nodeRuntimeStore';
import type { LanNodeBridgeStatus } from '../../types/electronApi';
import { useBi } from '../../i18n';
import { QrCodeSvg } from './QrCodeSvg';
import { TopologyDslPanel } from './TopologyDslPanel';

interface NodeComputeHubPanelProps {
  onLoadPreset: (preset: ScenarioPreset) => void;
}

const EMPTY_LAN: LanNodeBridgeStatus = {
  running: false,
  port: 0,
  token: '',
  addresses: [],
  joinUrl: '',
};

export const NodeComputeHubPanel: React.FC<NodeComputeHubPanelProps> = ({ onLoadPreset }) => {
  const bi = useBi();
  const activePresetId = useTopologyStore((s) => s.activePresetId);
  const nodes = useTopologyStore((s) => s.nodes);
  const computeRunning = useNodeRuntimeStore((s) => s.computeRunning);
  const programs = useNodeRuntimeStore((s) => s.programs);
  const states = useNodeRuntimeStore((s) => s.states);
  const lanDevices = useNodeRuntimeStore((s) => s.lanDevices);
  const setComputeRunning = useNodeRuntimeStore((s) => s.setComputeRunning);
  const setProgram = useNodeRuntimeStore((s) => s.setProgram);
  const resetAllRuntime = useNodeRuntimeStore((s) => s.resetAllRuntime);

  const [lanStatus, setLanStatus] = useState<LanNodeBridgeStatus>(EMPTY_LAN);
  const [lanBusy, setLanBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sentence, setSentence] = useState(
    'Annual Security Summit Secret Key Challenge: distributed volunteers break 56-bit DES ciphertexts.'
  );
  const [mode, setMode] = useState<DesCipherMode>('CBC');
  const [unknownBits, setUnknownBits] = useState(16);

  useEffect(() => {
    void window.netSketchBridge?.getLanNodeBridgeStatus?.().then((st) => {
      if (st) setLanStatus(st);
    });
  }, []);

  const isElectron = Boolean(window.netSketchBridge?.startLanNodeBridge);
  const judgeProgram = programs['contest-judge'];
  const judgeState = states['contest-judge'];
  const judgeSolved = Boolean(judgeState?.kv.solved);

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

  const handleRegenerateProblem = () => {
    const { problem } = generateDesChallengeProblem({ sentence, mode, unknownBits });
    setProgram('contest-judge', {
      name: 'Contest Judge (Neutral Verifier)',
      code: CONTEST_JUDGE_PROGRAM,
      enabled: true,
      tickMs: 0,
      env: { ...problem },
    });
  };

  const handleOpenNodeEditor = (nodeId: string) => {
    const u = useUiStore.getState();
    u.setSelectedNodeId(nodeId);
    u.setDockTab('host');
    u.setHostSubTab('compute');
  };

  const scriptedEntries = Object.entries(programs);
  const lanList = Object.values(lanDevices);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Global Compute Runtime Control */}
      <div className="sketch-card amber-tint">
        <div className="section-label">
          <span>
            <Cpu size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Programmable Node Compute Runtime', '通用节点可编程算力引擎')}
          </span>
          <span className={`tag ${computeRunning ? 'teal' : ''}`}>
            {computeRunning ? bi('RUNNING', '运行中') : bi('IDLE', '已暂停')}
          </span>
        </div>

        <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 7 }}>
          {bi(
            'Select any node on the canvas -> Host -> App tab to write sandboxed JS (onInit / onTick / onPacket) with real L1-L7 packets, KV storage, and FIPS 46-3 DES / crypto primitives. Design your own architecture!',
            '点击画布任意节点 →「主机」→「程序」子页即可编写沙盒 JS（onInit / onTick / onPacket），调用真实 L1–L7 发包、KV 存储与标准 DES/密码学原语，完全由你自主设计解决方案！'
          )}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className={`sketch-btn ${computeRunning ? 'danger' : 'primary'}`}
            style={{ flex: 2 }}
            onClick={() => setComputeRunning(!computeRunning)}
          >
            {computeRunning ? <Pause size={13} /> : <Play size={13} />}{' '}
            {computeRunning ? bi('Pause Node Runtime', '暂停节点程序执行') : bi('Run All Node Programs', '启动全部节点程序')}
          </button>
          <button className="sketch-btn" style={{ flex: 1 }} onClick={resetAllRuntime}>
            <RotateCcw size={13} /> {bi('Reset KV', '清空状态')}
          </button>
        </div>
      </div>

      {/* Open Challenge Environment Box (Problem Only — Zero Solver Pre-Baked) */}
      <div className="sketch-card">
        <div className="section-label">
          <span>
            <Award size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Open Challenge Environment (Judge Only)', '开放式挑战环境（仅中立裁判，无预置答案）')}
          </span>
          {judgeProgram && (
            <span className={`tag ${judgeSolved ? 'teal' : 'amber'}`}>
              {judgeSolved ? bi('SOLVED', '已通过验答') : bi('UNSOLVED', '待破译')}
            </span>
          )}
        </div>

        {activePresetId !== 'des-distributed-crack' ? (
          <button
            className="sketch-btn primary"
            style={{ width: '100%' }}
            onClick={() => onLoadPreset(createDesDistributedCrackPreset())}
          >
            <MapIcon size={13} />{' '}
            {bi('Load Open 128B DES Challenge Environment', '加载 128B DES 秘密密钥空白挑战环境')}
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              {bi(
                'Contest-Judge (203.0.113.99) serves the 128B ciphertext on {"type":"GET_CHALLENGE"} and verifies {"type":"SUBMIT_ANSWER","key56Hex":"..."}. All other nodes start blank.',
                '裁判节点 Contest-Judge (203.0.113.99) 仅响应 {"type":"GET_CHALLENGE"} 下发 128B 密文，并在收到 {"type":"SUBMIT_ANSWER","key56Hex":"..."} 时用真 DES 解密验答；其余节点全部为空白，方案由你自由发挥。'
              )}
            </div>
            <div className="field-row">
              <label>{bi('Custom Challenge Plaintext (Encrypted to 128B)', '自定义赛题英文明文（加密生成 128B 密文）')}</label>
              <input className="sketch-input" value={sentence} onChange={(e) => setSentence(e.target.value)} />
            </div>
            <div className="grid-2">
              <select className="sketch-select" value={mode} onChange={(e) => setMode(e.target.value as DesCipherMode)}>
                <option value="CBC">DES-CBC (128B)</option>
                <option value="ECB">DES-ECB (128B)</option>
              </select>
              <select
                className="sketch-select"
                value={unknownBits}
                onChange={(e) => setUnknownBits(Number(e.target.value))}
              >
                <option value={12}>12-bit window (4,096)</option>
                <option value={14}>14-bit window (16,384)</option>
                <option value={16}>16-bit window (65,536)</option>
                <option value={18}>18-bit window (262,144)</option>
                <option value={20}>20-bit window (1,048,576)</option>
              </select>
            </div>
            <button className="sketch-btn" onClick={handleRegenerateProblem}>
              {bi('Generate Fresh 128B Ciphertext on Judge', '在裁判节点重新生成 128B 赛题密文')}
            </button>
            {judgeProgram?.env && (
              <div className="mono-box selectable" style={{ fontSize: 10 }}>
                <div>
                  <b>Ciphertext (128B):</b> {String(judgeProgram.env.ciphertextHex ?? '').slice(0, 64)}…
                </div>
                <div>
                  <b>Prefix Hint:</b> 0x{String(judgeProgram.env.keyPrefix56Hex ?? '')} ·{' '}
                  <b>Unknown:</b> {String(judgeProgram.env.unknownBits ?? '')} bits
                </div>
                {judgeSolved && (
                  <div style={{ color: 'var(--teal)', fontWeight: 800, marginTop: 3 }}>
                    WINNER: {String(judgeState?.kv.winner ?? '')} · Key: 0x{judgeState?.artifacts.recovered_key_56bit}
                    <br />
                    Plaintext: {judgeState?.artifacts.recovered_plaintext}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Generic Electron LAN Real-Device Bridge */}
      <div className="sketch-card blue-tint">
        <div className="section-label">
          <span>
            <Wifi size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('LAN Real Programmable Node Bridge', '局域网真机可编程节点接入桥 (Hybrid)')}
          </span>
          <span className={`tag ${lanStatus.running ? 'teal' : ''}`}>
            {lanList.length} {bi('LAN', '真机')}
          </span>
        </div>

        {isElectron ? (
          <>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 6 }}>
              {bi(
                'Any phone or laptop on the same Wi-Fi scans the QR code to join the canvas as a live programmable node running whatever custom script you deploy.',
                '同一 Wi-Fi 下的手机或电脑扫码即可作为真实可编程主机出现在画布上，运行你编写并部署的任意节点脚本（星型/P2P/中继均可）。'
              )}
            </div>
            <button
              className={`sketch-btn ${lanStatus.running ? 'danger' : 'primary'}`}
              style={{ width: '100%' }}
              disabled={lanBusy}
              onClick={() => void handleToggleLan()}
            >
              <Wifi size={13} />{' '}
              {lanStatus.running
                ? bi('Stop LAN Node Bridge', '停止局域网真机接入桥')
                : bi('Start LAN Node Bridge (Generate QR)', '开启局域网真机接入（生成扫码链接）')}
            </button>
            {lanStatus.running && lanStatus.joinUrl && (
              <div
                style={{
                  marginTop: 8,
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  background: 'var(--paper-card)',
                  border: '1.5px solid var(--border-ink)',
                  borderRadius: 8,
                  padding: 8,
                }}
              >
                <QrCodeSvg value={lanStatus.joinUrl} size={112} />
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div className="mono-box selectable" style={{ fontSize: 10, wordBreak: 'break-all', padding: '4px 6px' }}>
                    {lanStatus.joinUrl}
                  </div>
                  <button
                    className="sketch-btn"
                    style={{ fontSize: 11, padding: '4px 8px' }}
                    onClick={() => {
                      void navigator.clipboard?.writeText(lanStatus.joinUrl).then(() => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      });
                    }}
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}{' '}
                    {copied ? bi('Copied', '已复制') : bi('Copy Join URL', '复制接入链接')}
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
            {bi(
              'Web Demo runs full in-browser sandboxed node scripts. Launch Electron desktop build to attach real LAN phones/laptops via QR.',
              '当前在线 Web 版完整支持全部浏览器端可编程节点脚本；在 Electron 桌面版中可额外开启局域网真机扫码接入。'
            )}
          </div>
        )}
      </div>

      {/* Declarative Topology-as-Code YAML/DSL Builder */}
      <TopologyDslPanel onLoadPreset={onLoadPreset} />

      {/* Active Scripted & LAN Nodes Quick Navigator */}
      <div className="sketch-card">
        <div className="section-label">
          <span>
            <Code2 size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Programmable Nodes on Canvas', '画布可编程节点总览')}
          </span>
          <span className="tag">{scriptedEntries.length} {bi('active', '已写脚本')}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {nodes
            .filter((n) => n.type === 'pc' || n.type === 'server' || programs[n.id] || lanDevices[n.id])
            .slice(0, 12)
            .map((n) => {
              const prog = programs[n.id];
              const st = states[n.id];
              const isLan = Boolean(lanDevices[n.id]);
              return (
                <div
                  key={n.id}
                  onClick={() => handleOpenNodeEditor(n.id)}
                  style={{
                    padding: '5px 7px',
                    borderRadius: 7,
                    border: '1.5px solid var(--border-ink)',
                    background: 'var(--paper-card)',
                    cursor: 'pointer',
                    fontSize: 10.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                    <span>
                      {n.name}{' '}
                      {isLan && (
                        <span className="tag teal" style={{ marginLeft: 3 }}>
                          LAN
                        </span>
                      )}
                    </span>
                    <span className={`tag ${prog?.enabled ? 'blue' : ''}`}>
                      {prog?.enabled ? prog.name : bi('Blank · Edit', '空白 · 点击编写')}
                    </span>
                  </div>
                  {st && Object.keys(st.metrics).length > 0 && (
                    <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>
                      {Object.entries(st.metrics)
                        .slice(0, 3)
                        .map(([k, v]) => `${k}=${Math.round(v).toLocaleString()}`)
                        .join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};
