import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Code2, Trash2, UploadCloud } from 'lucide-react';
import type { HostNode } from '../../engine/types';
import { NODE_PROGRAM_SKELETONS, validateNodeProgramCode } from '../../engine/nodeRuntime';
import { useNodeRuntimeStore } from '../../store/nodeRuntimeStore';
import { SafeNumberInput } from '../../shared-ui';
import { useBi, useLocale } from '../../i18n';

interface ComputeCodeIdeProps {
  nodes: HostNode[];
  selectedNodeId: string | null;
  onSelectNodeId: (id: string) => void;
}

export const ComputeCodeIde: React.FC<ComputeCodeIdeProps> = ({
  nodes,
  selectedNodeId,
  onSelectNodeId,
}) => {
  const bi = useBi();
  const locale = useLocale();
  const programs = useNodeRuntimeStore((s) => s.programs);
  const states = useNodeRuntimeStore((s) => s.states);
  const lanDevices = useNodeRuntimeStore((s) => s.lanDevices);
  const setProgram = useNodeRuntimeStore((s) => s.setProgram);
  const removeProgram = useNodeRuntimeStore((s) => s.removeProgram);

  const programmableNodes = nodes.filter(
    (n) => n.type === 'pc' || n.type === 'server' || Boolean(programs[n.id]) || Boolean(lanDevices[n.id])
  );
  const activeNode =
    programmableNodes.find((n) => n.id === selectedNodeId) ?? programmableNodes[0] ?? null;
  const activeId = activeNode?.id ?? '';
  const activeProg = activeId ? programs[activeId] : undefined;
  const activeState = activeId ? states[activeId] : undefined;

  const [progName, setProgName] = useState(activeProg?.name ?? 'node-app');
  const [code, setCode] = useState(activeProg?.code ?? NODE_PROGRAM_SKELETONS[0]!.code);
  const [tickMs, setTickMs] = useState(activeProg?.tickMs ?? 350);
  const [enabled, setEnabled] = useState(activeProg?.enabled ?? true);
  const [consoleTab, setConsoleTab] = useState<'logs' | 'kv' | 'metrics'>('logs');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setProgName(activeProg?.name ?? `${activeNode?.name ?? 'node'}-app`);
    setCode(activeProg?.code ?? NODE_PROGRAM_SKELETONS[0]!.code);
    setTickMs(activeProg?.tickMs ?? 350);
    setEnabled(activeProg?.enabled ?? true);
    setFeedback('');
    // Preserve unsaved code when toggling enabled
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, activeProg?.code]);

  const validation = validateNodeProgramCode(code);

  const handleDeploySelf = () => {
    if (!activeNode || !validation.ok) return;
    setProgram(activeNode.id, {
      name: progName.trim() || `${activeNode.name}-app`,
      code,
      enabled,
      tickMs: Math.max(0, tickMs),
      env: activeProg?.env,
    });
    setFeedback(bi(`Deployed script to ${activeNode.name}`, `已部署至 ${activeNode.name}`));
  };

  const handleDeployAllPcs = () => {
    if (!validation.ok) return;
    const targets = nodes.filter((n) => n.type === 'pc' && n.team !== 'red');
    for (const target of targets) {
      setProgram(target.id, {
        name: progName.trim() || 'cluster-worker',
        code,
        enabled: true,
        tickMs: Math.max(0, tickMs),
      });
    }
    setFeedback(bi(`Batch deployed to ${targets.length} peer PCs`, `已批量部署至 ${targets.length} 台算力节点`));
  };

  if (!activeNode) {
    return (
      <div className="sketch-card" style={{ padding: 20, textAlign: 'center', color: 'var(--ink-muted)' }}>
        {bi('No programmable nodes in current cluster.', '当前集群暂无可编程节点。')}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, height: '100%', minHeight: 0 }}>
      {/* Node Tab Strip */}
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
        {programmableNodes.map((n) => {
          const p = programs[n.id];
          const isLan = Boolean(lanDevices[n.id]);
          const isSel = n.id === activeNode.id;
          return (
            <button
              key={n.id}
              type="button"
              className={`sketch-btn sm ${isSel ? 'primary' : ''}`}
              onClick={() => onSelectNodeId(n.id)}
            >
              <span>{n.name}</span>
              {isLan && <span className="tag teal">LAN</span>}
              {p?.enabled && <span className="tag amber">ON</span>}
            </button>
          );
        })}
      </div>

      {/* Code Editor Card */}
      <div className="sketch-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
        <div className="section-label">
          <span>
            <Code2 size={13} style={{ verticalAlign: -2 }} />{' '}
            {activeNode.name} ({activeNode.ip})
          </span>
          <span className={`tag ${validation.ok ? 'teal' : 'red'}`} data-testid="compute-code-validation">
            {validation.ok ? bi('SANDBOX SAFE ✓', '沙盒语法安全 ✓') : bi('BLOCKED ✗', '沙盒拦截 ✗')}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.7fr 1.2fr', gap: 8 }}>
          <div className="field-row">
            <label>{bi('Program Name', '程序名称')}</label>
            <input className="sketch-input" value={progName} onChange={(e) => setProgName(e.target.value)} />
          </div>
          <div className="field-row">
            <label>{bi('onTick (ms)', 'onTick 间隔')}</label>
            <SafeNumberInput value={tickMs} min={0} max={30000} step={50} onCommit={setTickMs} />
          </div>
          <div className="field-row">
            <label>{bi('Insert API Skeleton', '插入 API 骨架')}</label>
            <select
              className="sketch-select"
              defaultValue=""
              onChange={(e) => {
                const sk = NODE_PROGRAM_SKELETONS.find((x) => x.id === e.target.value);
                if (sk) setCode(sk.code);
                e.target.value = '';
              }}
            >
              <option value="">{bi('-- Skeleton --', '-- 选择骨架 --')}</option>
              {NODE_PROGRAM_SKELETONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {locale === 'en-US' ? s.labelEn : s.labelZh}
                </option>
              ))}
            </select>
          </div>
        </div>

        <textarea
          className="sketch-textarea"
          data-testid="compute-code-editor"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          style={{
            flex: 1,
            minHeight: 190,
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            lineHeight: 1.5,
            resize: 'vertical',
          }}
        />

        {!validation.ok && (
          <div style={{ color: 'var(--red)', fontSize: 11.5, fontWeight: 700 }}>
            <AlertTriangle size={12} style={{ verticalAlign: -2 }} /> {validation.error}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, cursor: 'pointer', marginRight: 6 }}>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => {
                const v = e.target.checked;
                setEnabled(v);
                if (activeProg) setProgram(activeNode.id, { ...activeProg, enabled: v });
              }}
            />
            {bi('Enabled', '启用执行')}
          </label>
          <button
            type="button"
            className="sketch-btn sm primary"
            data-testid="compute-deploy-btn"
            disabled={!validation.ok}
            onClick={handleDeploySelf}
          >
            <UploadCloud size={12} /> {bi('Deploy Node', '部署当前节点')}
          </button>
          <button
            type="button"
            className="sketch-btn sm teal"
            disabled={!validation.ok}
            onClick={handleDeployAllPcs}
          >
            {bi('Batch Deploy All PCs', '批量部署全集群 PC')}
          </button>
          {activeProg && (
            <button
              type="button"
              className="sketch-btn sm danger"
              onClick={() => {
                removeProgram(activeNode.id);
                setFeedback(bi('Program removed', '已卸载节点程序'));
              }}
            >
              <Trash2 size={12} />
            </button>
          )}
          {feedback && (
            <span style={{ fontSize: 11, color: 'var(--teal)', fontWeight: 700, marginLeft: 'auto' }}>
              <CheckCircle2 size={11} style={{ verticalAlign: -2 }} /> {feedback}
            </span>
          )}
        </div>
      </div>

      {/* Bottom Tabbed Runtime Console */}
      <div className="sketch-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6, height: 185 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 5 }}>
            <button type="button" className={`sketch-btn sm ${consoleTab === 'logs' ? 'primary' : ''}`} onClick={() => setConsoleTab('logs')}>
              {bi('Logs', '运行日志')} ({activeState?.logs.length ?? 0})
            </button>
            <button type="button" className={`sketch-btn sm ${consoleTab === 'kv' ? 'primary' : ''}`} onClick={() => setConsoleTab('kv')}>
              KV ({Object.keys(activeState?.kv ?? {}).length})
            </button>
            <button type="button" className={`sketch-btn sm ${consoleTab === 'metrics' ? 'primary' : ''}`} onClick={() => setConsoleTab('metrics')}>
              {bi('Metrics & Artifacts', '指标与产出')}
            </button>
          </div>
          <span className="tag">{activeState?.execCount ?? 0} exec</span>
        </div>

        <div className="mono-box selectable" style={{ flex: 1, overflowY: 'auto', fontSize: 10.5 }}>
          {consoleTab === 'logs' &&
            ((activeState?.logs ?? []).length === 0 ? (
              <span style={{ color: 'var(--ink-muted)' }}>
                {bi('Deploy a script and click "Run Cluster" in the header.', '部署节点脚本后点击顶部「启动集群」开始运行。')}
              </span>
            ) : (
              activeState!.logs.map((entry, idx) => (
                <div
                  key={`${entry.ts}-${idx}`}
                  style={{
                    color:
                      entry.level === 'error'
                        ? 'var(--red)'
                        : entry.level === 'success'
                          ? 'var(--teal)'
                          : entry.level === 'warn'
                            ? 'var(--amber)'
                            : 'inherit',
                  }}
                >
                  [{new Date(entry.ts).toTimeString().slice(0, 8)}] {entry.text}
                </div>
              ))
            ))}

          {consoleTab === 'kv' &&
            (Object.keys(activeState?.kv ?? {}).length === 0 ? (
              <span style={{ color: 'var(--ink-muted)' }}>(empty KV)</span>
            ) : (
              Object.entries(activeState!.kv).map(([k, v]) => (
                <div key={k}>
                  <b>kv.{k}</b> = {typeof v === 'string' ? v : JSON.stringify(v)}
                </div>
              ))
            ))}

          {consoleTab === 'metrics' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {Object.entries(activeState?.metrics ?? {}).map(([k, v]) => (
                <div key={`m-${k}`}><b>metric.{k}:</b> {v}</div>
              ))}
              {Object.entries(activeState?.artifacts ?? {}).map(([k, v]) => (
                <div key={`a-${k}`} style={{ color: 'var(--teal)', wordBreak: 'break-all' }}>
                  <b>artifact.{k}:</b> {v}
                </div>
              ))}
              {Object.keys(activeState?.metrics ?? {}).length === 0 &&
                Object.keys(activeState?.artifacts ?? {}).length === 0 && (
                  <span style={{ color: 'var(--ink-muted)' }}>(no metrics or artifacts yet)</span>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
