import React, { useMemo, useState } from 'react';
import { Code2, Plus, Shield, Trash2 } from 'lucide-react';
import type { DpiEngine } from '../../core';
import type { CustomDpiRule, DpiAction, DpiFirewallConfig } from '../../engine/types';
import { DEFAULT_USENIX_CONFIG, ENTERPRISE_NGFW_DPI_PROFILE, GFW_CLASS_DPI_PROFILE } from '../../engine/dpiEngine';
import { SafeNumberInput } from '../../shared-ui';
import { useBi } from '../../i18n';

interface DpiProfileWorkbenchTabProps {
  dpiEngine: DpiEngine;
  dpi: DpiFirewallConfig;
  onChangeDpi: (next: DpiFirewallConfig) => void;
}

const SAMPLE_SCRIPT = `// Sandboxed DPI VM: receives (bytes, stats, tls, flow, meta)
if (meta.transport === 'TCP' && bytes.length >= 4 && bytes[0] === 0x4d && bytes[1] === 0x49) {
  return { action: 'RST_INJECT', reason: 'Caught custom MI-prefix tunnel' };
}
if (stats.shannonEntropy > 7.90 && !tls) {
  return { action: 'ACTIVE_PROBE', reason: 'High-entropy unframed stream -> active probe' };
}
return { action: 'ALLOW', reason: 'Passed custom JS inspector' };`;

export const DpiProfileWorkbenchTab: React.FC<DpiProfileWorkbenchTabProps> = ({
  dpiEngine,
  dpi,
  onChangeDpi,
}) => {
  const bi = useBi();
  const [ruleName, setRuleName] = useState('Custom Byte Signature');
  const [ruleTransport, setRuleTransport] = useState<CustomDpiRule['transport']>('ANY');
  const [rulePort, setRulePort] = useState('');
  const [ruleOffset, setRuleOffset] = useState(0);
  const [ruleHex, setRuleHex] = useState('');
  const [ruleRegex, setRuleRegex] = useState('');
  const [ruleAction, setRuleAction] = useState<DpiAction>('RST_INJECT');

  const ux = { ...DEFAULT_USENIX_CONFIG, ...(dpi.usenix ?? {}) };
  const scriptCheck = useMemo(() => dpiEngine.validateScript(dpi.customScript ?? ''), [dpiEngine, dpi.customScript]);

  const handleAddRule = () => {
    const rule: CustomDpiRule = {
      id: `rule-${Date.now().toString(36)}`,
      name: ruleName.trim() || 'Custom Rule',
      enabled: true,
      priority: 10 + (dpi.customRules?.length ?? 0) * 5,
      transport: ruleTransport,
      dstPort: rulePort.trim() ? Number(rulePort) || undefined : undefined,
      byteOffset: ruleHex.trim() ? ruleOffset : undefined,
      hexPattern: ruleHex.trim() || undefined,
      asciiRegex: ruleRegex.trim() || undefined,
      action: ruleAction,
    };
    onChangeDpi({ ...dpi, customRules: [...(dpi.customRules ?? []), rule] });
    setRuleHex('');
    setRuleRegex('');
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1fr) minmax(360px, 1.2fr)', gap: 14 }}>
      {/* Left: Core Stateful Policy & USENIX-23 Thresholds */}
      <section className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <span>
            <Shield size={13} style={{ verticalAlign: -2 }} />{' '}
            {bi('Stateful GFW / NGFW Policy & USENIX-23 Engine', '状态化 GFW / NGFW 策略与 USENIX-23 规则')}
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" className="sketch-btn sm" onClick={() => onChangeDpi(structuredClone(GFW_CLASS_DPI_PROFILE))}>
              GFW USENIX-23
            </button>
            <button type="button" className="sketch-btn sm" onClick={() => onChangeDpi(structuredClone(ENTERPRISE_NGFW_DPI_PROFILE))}>
              Enterprise NGFW
            </button>
          </div>
        </div>

        <div className="grid-2" style={{ fontSize: 12 }}>
          {(
            [
              ['sniInspection', bi('SNI Inspection', 'SNI 域名深度检测')],
              ['ja4StrictFilter', bi('JA4 Strict Filter', 'JA4 指纹严格过滤')],
              ['entropyFilter', bi('USENIX-23 Entropy Filter', 'USENIX-23 熵值检测')],
              ['activeProbing', bi('Active Probing + Blackhole', '主动探测与动态黑洞')],
              ['blockWireguardSig', bi('Block WireGuard Sig', '封锁 WireGuard 握手')],
              ['blockQuicUdp', bi('Block QUIC/HTTP3 UDP', '封锁 QUIC/UDP')],
              ['dnsPoisoning', bi('DNS Poisoning', 'DNS 投毒重定向')],
              ['detectTlsInTls', bi('Detect TLS-in-TLS', '检测 TLS-in-TLS 嵌套')],
            ] as const
          ).map(([field, label]) => (
            <label key={field} style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(dpi[field])}
                onChange={(e) => onChangeDpi({ ...dpi, [field]: e.target.checked })}
              />
              {label}
            </label>
          ))}
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Shannon Entropy Threshold (0–8)', '香农熵阈值 (0–8)')}</label>
            <SafeNumberInput
              value={dpi.entropyThreshold}
              min={1}
              max={8}
              step={0.05}
              onCommit={(v) => onChangeDpi({ ...dpi, entropyThreshold: v })}
            />
          </div>
          <div className="field-row">
            <label>{bi('Blackhole Duration (ticks)', '动态黑洞持续时间 (Ticks)')}</label>
            <SafeNumberInput
              value={dpi.blackholeDurationTicks ?? 180}
              min={10}
              max={5000}
              onCommit={(v) => onChangeDpi({ ...dpi, blackholeDurationTicks: v })}
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('USENIX Popcount Low', 'USENIX 比特密度下限')}</label>
            <SafeNumberInput
              value={ux.popcountMin}
              min={1}
              max={4}
              step={0.1}
              onCommit={(v) => onChangeDpi({ ...dpi, usenix: { ...ux, popcountMin: v } })}
            />
          </div>
          <div className="field-row">
            <label>{bi('USENIX Popcount High', 'USENIX 比特密度上限')}</label>
            <SafeNumberInput
              value={ux.popcountMax}
              min={4}
              max={7.5}
              step={0.1}
              onCommit={(v) => onChangeDpi({ ...dpi, usenix: { ...ux, popcountMax: v } })}
            />
          </div>
        </div>

        <div className="field-row">
          <label>{bi('Blocked SNI Patterns (comma-separated)', '封锁 SNI 域名列表（逗号分隔）')}</label>
          <input
            className="sketch-input"
            value={dpi.blockedSniPatterns.join(', ')}
            onChange={(e) =>
              onChangeDpi({
                ...dpi,
                blockedSniPatterns: e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
          />
        </div>
      </section>

      {/* Right: Custom Byte Rules + Sandboxed JS DPI Script */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="section-label">
            <span>{bi('Custom Byte-Offset / Regex / Active-Probe Rules', '自定义字节偏移 / 正则 / 主动探测规则')}</span>
            <span className="tag blue">{dpi.customRules?.length ?? 0}</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.7fr 0.6fr 0.8fr', gap: 6 }}>
            <input className="sketch-input" placeholder={bi('Rule Name', '规则名')} value={ruleName} onChange={(e) => setRuleName(e.target.value)} />
            <select
              className="sketch-select"
              value={ruleTransport}
              onChange={(e) => setRuleTransport(e.target.value as CustomDpiRule['transport'])}
            >
              <option value="ANY">ANY</option>
              <option value="TCP">TCP</option>
              <option value="UDP">UDP</option>
            </select>
            <input className="sketch-input" placeholder="Port" value={rulePort} onChange={(e) => setRulePort(e.target.value)} />
            <select className="sketch-select" value={ruleAction} onChange={(e) => setRuleAction(e.target.value as DpiAction)}>
              <option value="RST_INJECT">RST_INJECT</option>
              <option value="DROP">DROP</option>
              <option value="ACTIVE_PROBE">ACTIVE_PROBE</option>
              <option value="BLACKHOLE_DST">BLACKHOLE_DST</option>
              <option value="ALLOW">ALLOW</option>
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '0.5fr 1fr 1fr auto', gap: 6 }}>
            <SafeNumberInput value={ruleOffset} min={0} max={2048} onCommit={setRuleOffset} />
            <input className="sketch-input" placeholder="Hex e.g. 01000000" value={ruleHex} onChange={(e) => setRuleHex(e.target.value)} />
            <input className="sketch-input" placeholder="ASCII Regex e.g. ^MIERU/" value={ruleRegex} onChange={(e) => setRuleRegex(e.target.value)} />
            <button type="button" className="sketch-btn sm primary" onClick={handleAddRule}>
              <Plus size={12} /> {bi('Add', '添加')}
            </button>
          </div>

          {(dpi.customRules ?? []).length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {(dpi.customRules ?? []).map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--border-ink)',
                    fontSize: 11,
                  }}
                >
                  <span>
                    <b>{r.name}</b> ({r.transport}
                    {r.dstPort ? `:${r.dstPort}` : ''}
                    {r.hexPattern ? ` hex@${r.byteOffset ?? 0}=${r.hexPattern}` : ''}
                    {r.asciiRegex ? ` /${r.asciiRegex}/` : ''}) → <b>{r.action}</b>
                  </span>
                  <button
                    type="button"
                    className="sketch-btn sm danger"
                    onClick={() =>
                      onChangeDpi({ ...dpi, customRules: (dpi.customRules ?? []).filter((x) => x.id !== r.id) })
                    }
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="section-label">
            <span>
              <Code2 size={13} style={{ verticalAlign: -2 }} />{' '}
              {bi('Sandboxed JS DPI Inspector Script', '沙盒 JS DPI 检测脚本')}
            </span>
            <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
              <span className={`tag ${scriptCheck.ok ? 'teal' : 'red'}`}>
                {scriptCheck.ok ? 'AST OK ✓' : 'INVALID ✗'}
              </span>
              <button
                type="button"
                className="sketch-btn sm"
                onClick={() => onChangeDpi({ ...dpi, customScript: SAMPLE_SCRIPT })}
              >
                {bi('Load Sample', '载入示例')}
              </button>
            </div>
          </div>

          <textarea
            className="sketch-textarea"
            rows={7}
            spellCheck={false}
            value={dpi.customScript ?? ''}
            onChange={(e) => onChangeDpi({ ...dpi, customScript: e.target.value })}
            placeholder={bi('// Write custom JS inspector logic…', '// 编写沙盒 DPI 检测逻辑…')}
            style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
          />
          {!scriptCheck.ok && (
            <div style={{ color: 'var(--red)', fontSize: 11, fontWeight: 700 }}>{scriptCheck.error}</div>
          )}
        </div>
      </section>
    </div>
  );
};
