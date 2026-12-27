import React, { useEffect, useState } from 'react';
import { Code2, Play, Pause, UploadCloud, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { HostNode } from '../../engine/types';
import { NODE_PROGRAM_SKELETONS, validateNodeProgramCode } from '../../engine/nodeRuntime';
import { useNodeRuntimeStore } from '../../store/nodeRuntimeStore';
import { useTopologyStore } from '../../store/topologyStore';
import { useBi, useLocale } from '../../i18n';

interface HostComputeTabProps {
  node: HostNode;
  allNodes: HostNode[];
}

export const HostComputeTab: React.FC<HostComputeTabProps> = ({ node, allNodes }) => {
  const bi = useBi();
  const locale = useLocale();
  const program = useNodeRuntimeStore((s) => s.programs[node.id]);
  const state = useNodeRuntimeStore((s) => s.states[node.id]);
  const lanDevice = useNodeRuntimeStore((s) => s.lanDevices[node.id]);
  const computeRunning = useNodeRuntimeStore((s) => s.computeRunning);
  const setComputeRunning = useNodeRuntimeStore((s) => s.setComputeRunning);
  const setProgram = useNodeRuntimeStore((s) => s.setProgram);
  const removeProgram = useNodeRuntimeStore((s) => s.removeProgram);

  const [progName, setProgName] = useState(program?.name ?? `${node.name}-app`);
  const [code, setCode] = useState(program?.code ?? NODE_PROGRAM_SKELETONS[0]!.code);
  const [tickMs, setTickMs] = useState(program?.tickMs ?? 400);
  const [enabled, setEnabled] = useState(program?.enabled ?? true);
  const [deployFeedback, setDeployFeedback] = useState<string | null>(null);

  useEffect(() => {
    setProgName(program?.name ?? `${node.name}-app`);
    setCode(program?.code ?? NODE_PROGRAM_SKELETONS[0]!.code);
    setTickMs(program?.tickMs ?? 400);
    setEnabled(program?.enabled ?? true);
    setDeployFeedback(null);
    // Intentionally exclude program?.enabled so toggling execution never wipes unsaved editor code
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id, program?.code]);

  const progEnabled = program?.enabled;
  useEffect(() => {
    if (progEnabled !== undefined) setEnabled(progEnabled);
  }, [progEnabled]);

  const validation = validateNodeProgramCode(code);

  const handleDeploySelf = () => {
    if (!validation.ok) return;
    setProgram(node.id, {
      name: progName.trim() || `${node.name}-app`,
      code,
      enabled,
      tickMs: Math.max(0, Number(tickMs) || 0),
      env: program?.env,
    });
    useTopologyStore.getState().markDirty();
    setDeployFeedback(bi(`Deployed to ${node.name}`, `已部署至 ${node.name}`));
  };

  const handleDeployToPeerPcs = () => {
    if (!validation.ok) return;
    const targets = allNodes.filter((n) => n.type === 'pc' && n.team !== 'red');
    for (const target of targets) {
      setProgram(target.id, {
        name: progName.trim() || 'volunteer-app',
        code,
        enabled: true,
        tickMs: Math.max(0, Number(tickMs) || 0),
      });
    }
    useTopologyStore.getState().markDirty();
    setDeployFeedback(
      bi(`Batch deployed to ${targets.length} PC nodes`, `已批量部署到 ${targets.length} 台 PC/真机节点`)
    );
  };

  const metricEntries = Object.entries(state?.metrics ?? {});
  const artifactEntries = Object.entries(state?.artifacts ?? {});
  const kvEntries = Object.entries(state?.kv ?? {});

  return (
    <div className="stack-sm">
      <div className="sketch-card blue-tint">
        <div className="section-label">
          <span>
            <Code2 size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Programmable Node Script', '可编程节点算力脚本')}
          </span>
          <span className={`tag ${lanDevice ? 'teal' : program?.enabled ? 'blue' : program ? 'amber' : ''}`}>
            {lanDevice
              ? bi('REAL LAN DEVICE', '局域网真机')
              : program?.enabled
                ? bi('ACTIVE', '已挂载')
                : program
                  ? bi('PAUSED', '已暂停')
                  : bi('BLANK', '空白')}
          </span>
        </div>

        <div className="grid-2" style={{ marginBottom: 6 }}>
          <div className="field-row">
            <label>{bi('Program Name', '程序名称')}</label>
            <input className="sketch-input" value={progName} onChange={(e) => setProgName(e.target.value)} />
          </div>
          <div className="field-row">
            <label>{bi('onTick Interval (ms, 0=off)', 'onTick 周期 (ms, 0=禁用)')}</label>
            <input
              className="sketch-input"
              type="number"
              min={0}
              max={30000}
              step={50}
              value={tickMs}
              onChange={(e) => setTickMs(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="field-row" style={{ marginBottom: 6 }}>
          <label>{bi('Insert Minimal API Skeleton (Not a Solution)', '插入极简 API 骨架（非预置答案）')}</label>
          <select
            className="sketch-select"
            defaultValue=""
            onChange={(e) => {
              const sk = NODE_PROGRAM_SKELETONS.find((x) => x.id === e.target.value);
              if (sk) setCode(sk.code);
              e.target.value = '';
            }}
          >
            <option value="">{bi('-- Pick syntax skeleton --', '-- 选择基础语法骨架 --')}</option>
            {NODE_PROGRAM_SKELETONS.map((s) => (
              <option key={s.id} value={s.id}>
                {locale === 'en-US' ? s.labelEn : s.labelZh}
              </option>
            ))}
          </select>
        </div>

        <div className="field-row" style={{ marginBottom: 6 }}>
          <label>{bi('Sandboxed JS (onInit / onTick / onPacket)', '沙盒 JS 代码（onInit / onTick / onPacket）')}</label>
          <textarea
            className="sketch-textarea mono-xs"
            rows={11}
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            style={{ fontFamily: 'var(--font-mono)', fontSize: 11, lineHeight: 1.45 }}
          />
        </div>

        {!validation.ok && (
          <div style={{ color: 'var(--red)', fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
            <AlertTriangle size={12} style={{ verticalAlign: -2 }} /> {validation.error}
          </div>
        )}

        <label className="row-xs text-xs" style={{ marginBottom: 6, cursor: 'pointer' }}>
          <input
            type="checkbox"
            data-testid="node-program-enabled-checkbox"
            checked={enabled}
            onChange={(e) => {
              const nextEnabled = e.target.checked;
              setEnabled(nextEnabled);
              if (program) {
                setProgram(node.id, { ...program, enabled: nextEnabled });
                useTopologyStore.getState().markDirty();
              }
            }}
          />
          {bi('Enable script execution on this node', '启用本节点脚本执行（外部导入脚本默认暂停，审查后勾选启用）')}
        </label>

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          <button className="sketch-btn primary" style={{ flex: 2 }} disabled={!validation.ok} onClick={handleDeploySelf}>
            <UploadCloud size={12} /> {bi('Deploy to Node', '部署到当前节点')}
          </button>
          <button className="sketch-btn" style={{ flex: 1 }} onClick={() => setComputeRunning(!computeRunning)}>
            {computeRunning ? <Pause size={12} /> : <Play size={12} />}{' '}
            {computeRunning ? bi('Pause All', '全局暂停') : bi('Run All', '全局运行')}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 5, marginTop: 5 }}>
          <button
            className="sketch-btn"
            style={{ flex: 1, fontSize: 11 }}
            disabled={!validation.ok}
            onClick={handleDeployToPeerPcs}
          >
            {bi('Batch Deploy to All PCs', '批量部署到全部 PC/真机')}
          </button>
          {program && (
            <button
              className="sketch-btn danger"
              style={{ fontSize: 11 }}
              onClick={() => {
                removeProgram(node.id);
                useTopologyStore.getState().markDirty();
                setDeployFeedback(bi('Program removed', '已卸载节点程序'));
              }}
            >
              <Trash2 size={12} />
            </button>
          )}
        </div>

        {deployFeedback && (
          <div style={{ color: 'var(--teal)', fontSize: 11, fontWeight: 700, marginTop: 5 }}>
            <CheckCircle2 size={11} style={{ verticalAlign: -2 }} /> {deployFeedback}
          </div>
        )}
      </div>

      {/* Live Metrics & Artifacts */}
      {(metricEntries.length > 0 || artifactEntries.length > 0 || kvEntries.length > 0) && (
        <div className="sketch-card">
          <div className="section-label">
            <span>{bi('Live Node State & Artifacts', '节点实时状态、指标与产出')}</span>
            <span className="tag">{state?.execCount ?? 0} exec</span>
          </div>
          {metricEntries.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
              {metricEntries.map(([k, v]) => (
                <span key={k} className="tag teal">
                  {k}: {Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1)}
                </span>
              ))}
            </div>
          )}
          {artifactEntries.length > 0 && (
            <div className="mono-box selectable" style={{ fontSize: 10.5, marginBottom: 6 }}>
              {artifactEntries.map(([k, v]) => (
                <div key={k} style={{ wordBreak: 'break-all' }}>
                  <b>{k}:</b> {v}
                </div>
              ))}
            </div>
          )}
          {kvEntries.length > 0 && (
            <div className="mono-box" style={{ fontSize: 10, maxHeight: 90, overflowY: 'auto' }}>
              {kvEntries.slice(0, 12).map(([k, v]) => (
                <div key={k}>
                  <b>kv.{k}</b> = {typeof v === 'string' ? v.slice(0, 80) : JSON.stringify(v).slice(0, 80)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Node Runtime Console */}
      <div className="sketch-card">
        <div className="section-label">
          <span>{bi('Node Runtime Console', '节点运行日志')}</span>
          {state?.lastError && <span className="tag red">ERROR</span>}
        </div>
        <div className="mono-box" style={{ maxHeight: 150, overflowY: 'auto', fontSize: 10.5 }}>
          {(state?.logs ?? []).length === 0 ? (
            <span className="text-muted">
              {bi('No runtime logs yet. Deploy a script and click Run All.', '暂无运行日志。编写脚本部署后点击「全局运行」。')}
            </span>
          ) : (
            state!.logs.slice(0, 20).map((entry, idx) => (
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
                          : 'var(--ink)',
                  marginBottom: 2,
                }}
              >
                [{new Date(entry.ts).toTimeString().slice(0, 8)}] {entry.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
