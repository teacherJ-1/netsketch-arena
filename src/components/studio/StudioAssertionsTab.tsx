import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { TopologyAssertion } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useSimRuntimeStore } from '../../store/simRuntimeStore';
import { useBi, useLocale } from '../../i18n';
import { getLocalizedAssertionLabel } from '../../i18n/scenarioLabels';

type AssertionKind = 'reachable' | 'unreachable' | 'sla_delivery_rate' | 'zero_plaintext_leak';

export const StudioAssertionsTab: React.FC = () => {
  const bi = useBi();
  const locale = useLocale();
  const nodes = useTopologyStore((s) => s.nodes);
  const assertions = useTopologyStore((s) => s.assertions);
  const setAssertions = useTopologyStore((s) => s.setAssertions);
  const assertionResults = useSimRuntimeStore((s) => s.assertionResults);

  const [asrtKind, setAsrtKind] = useState<AssertionKind>('reachable');
  const [asrtFromId, setAsrtFromId] = useState('');
  const [asrtToId, setAsrtToId] = useState('');

  const firstSrc = nodes[0]?.id || '';
  const firstDst = nodes[nodes.length - 1]?.id || '';

  const handleAddAssertion = () => {
    const id = `asrt-${Date.now()}`;
    const fId = asrtFromId || firstSrc;
    const tId = asrtToId || firstDst;
    let next: TopologyAssertion;
    if (asrtKind === 'reachable' || asrtKind === 'unreachable') {
      const fn = nodes.find((n) => n.id === fId)?.name || fId;
      const tn = nodes.find((n) => n.id === tId)?.name || tId;
      next = {
        id,
        label: bi(
          `${fn} ${asrtKind === 'reachable' ? 'reachable to' : 'isolated from'} ${tn} (HTTPS)`,
          `${fn} ${asrtKind === 'reachable' ? '可达' : '不可达'} ${tn} (HTTPS)`
        ),
        kind: asrtKind,
        fromId: fId,
        toId: tId,
        protocol: 'HTTPS',
        port: 443,
      };
    } else if (asrtKind === 'sla_delivery_rate') {
      next = {
        id,
        label: bi('Global SLA Delivery Rate ≥ 90%', '全网 SLA 交付率 ≥ 90%'),
        kind: 'sla_delivery_rate',
        minRatio: 0.9,
      };
    } else {
      next = {
        id,
        label: bi('Zero Plaintext Leaks Network-Wide', '全网零明文泄露'),
        kind: 'zero_plaintext_leak',
      };
    }
    setAssertions((prev) => [...prev, next]);
  };

  return (
    <div className="sketch-card teal-tint">
      <div className="section-label">
        <span>
          {bi('Read-Only Topology Probe Assertions (Live Dry-Run Verification)', '通用拓扑只读探针断言 (Dry-Run 实时验收)')}
        </span>
      </div>
      <div className="row-wrap" style={{ marginBottom: 8 }}>
        <select
          className="sketch-select"
          value={asrtKind}
          onChange={(e) => setAsrtKind(e.target.value as AssertionKind)}
        >
          <option value="reachable">{bi('Reachability Check (reachable)', '可达性验证 (reachable)')}</option>
          <option value="unreachable">{bi('Isolation Check (unreachable)', '隔离性验证 (unreachable)')}</option>
          <option value="sla_delivery_rate">{bi('Global SLA ≥ 90%', '全网 SLA ≥ 90%')}</option>
          <option value="zero_plaintext_leak">{bi('Zero Plaintext Leaks', '零明文泄露')}</option>
        </select>
        {(asrtKind === 'reachable' || asrtKind === 'unreachable') && (
          <>
            <select
              className="sketch-select"
              style={{ flex: 1 }}
              value={asrtFromId || firstSrc}
              onChange={(e) => setAsrtFromId(e.target.value)}
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {bi('Src:', '源:')} {n.name}
                </option>
              ))}
            </select>
            <select
              className="sketch-select"
              style={{ flex: 1 }}
              value={asrtToId || firstDst}
              onChange={(e) => setAsrtToId(e.target.value)}
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {bi('Dst:', '目标:')} {n.name}
                </option>
              ))}
            </select>
          </>
        )}
        <button className="sketch-btn sm primary" onClick={handleAddAssertion}>
          <Plus size={12} /> {bi('Add Assertion', '添加断言')}
        </button>
      </div>
      {assertions.length === 0 ? (
        <div className="text-xs text-muted">
          {bi(
            'No assertions defined for this scenario yet. Combine probes above to build custom checks.',
            '当前场景暂无通用断言，可在上方自由组合出题。'
          )}
        </div>
      ) : (
        <div className="stack-xs">
          {assertions.map((a) => {
            const res = assertionResults.find((r) => r.assertionId === a.id);
            return (
              <div
                key={a.id}
                className="sub-row-card row-between"
                style={{ background: res?.passed ? 'var(--teal-soft)' : 'var(--red-soft)' }}
              >
                <div>
                  <b>
                    {res?.passed ? '[PASS]' : '[FAIL]'} {getLocalizedAssertionLabel(a.id, a.label, locale)}
                  </b>
                  <div className="mono-xs text-muted">
                    {res?.detail || bi('Waiting for Worker probe evaluation...', '等待 Worker 探针评估...')}
                  </div>
                </div>
                <button
                  className="sketch-btn sm danger"
                  onClick={() => setAssertions((prev) => prev.filter((x) => x.id !== a.id))}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
