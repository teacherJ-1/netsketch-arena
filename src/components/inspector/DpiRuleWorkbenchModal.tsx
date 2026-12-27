import React, { useMemo, useState } from 'react';
import { Code2, Flame, Play, Plus, Sliders, Trash2, X } from 'lucide-react';
import { AppProtocol, CustomDpiRule, DpiAction, DpiFirewallConfig, UsenixExemptionConfig } from '../../engine/types';
import {
  DEFAULT_USENIX_CONFIG,
  evaluateDpiFirewall,
  validateCustomDpiScript,
} from '../../engine/dpiEngine';
import { VPN_CIRCUMVENTION_PROTOCOLS } from '../../engine/protocols/protocolCatalog';
import { useProtocolStore } from '../../store/protocolStore';
import { useBi } from '../../i18n';

interface DpiRuleWorkbenchModalProps {
  open: boolean;
  nodeName: string;
  dpi: DpiFirewallConfig;
  onChangeDpi: (next: DpiFirewallConfig) => void;
  onClose: () => void;
}

const SAMPLE_DPI_SCRIPT = `// Sandboxed DPI Inspector: receives (bytes, stats, tls, flow, meta)
// Return { action: 'RST_INJECT' | 'DROP' | 'BLACKHOLE_DST' | 'ALLOW', reason: '...' }
if (meta.transport === 'TCP' && bytes.length >= 20 && bytes[0] === 0x4d && bytes[1] === 0x49) {
  return { action: 'RST_INJECT', reason: 'Caught custom MI-prefix tunnel via JS byte inspector' };
}
if (stats.shannonEntropy > 7.90 && !tls) {
  return { action: 'BLACKHOLE_DST', reason: 'Unframed extreme-entropy stream blackholed' };
}
return { action: 'ALLOW', reason: 'Passed custom JS inspector' };`;

const RULE_TEMPLATES: Array<{ label: string; rule: Omit<CustomDpiRule, 'id'> }> = [
  {
    label: 'WireGuard 01000000 @0',
    rule: { name: 'WG Initiation Bytes', enabled: true, priority: 10, transport: 'UDP', dstPort: 51820, byteOffset: 0, hexPattern: '01000000', minLength: 148, maxLength: 148, action: 'DROP' },
  },
  {
    label: 'QUIC v1 c300000001 @0',
    rule: { name: 'QUIC v1 Long Header', enabled: true, priority: 15, transport: 'UDP', byteOffset: 0, hexPattern: 'c300000001', action: 'DROP' },
  },
  {
    label: 'Mieru ASCII Prefix Trap',
    rule: { name: 'Catch Mieru Prefix', enabled: true, priority: 20, transport: 'TCP', asciiRegex: '^MIERU/', action: 'RST_INJECT' },
  },
  {
    label: 'AmneziaWG Custom Header',
    rule: { name: 'Catch AWG-V2 Header', enabled: true, priority: 25, transport: 'UDP', byteOffset: 0, hexPattern: '4157472d', action: 'BLACKHOLE_DST' },
  },
];

export const DpiRuleWorkbenchModal: React.FC<DpiRuleWorkbenchModalProps> = ({
  open,
  nodeName,
  dpi,
  onChangeDpi,
  onClose,
}) => {
  const bi = useBi();
  const customProtocols = useProtocolStore((s) => s.customProtocols);
  const [tab, setTab] = useState<'usenix' | 'rules' | 'script'>('usenix');
  const [ruleName, setRuleName] = useState('Custom Byte Signature');
  const [ruleTransport, setRuleTransport] = useState<CustomDpiRule['transport']>('ANY');
  const [rulePort, setRulePort] = useState('');
  const [ruleOffset, setRuleOffset] = useState('0');
  const [ruleHex, setRuleHex] = useState('');
  const [ruleRegex, setRuleRegex] = useState('');
  const [ruleJa4, setRuleJa4] = useState('');
  const [ruleAction, setRuleAction] = useState<DpiAction>('RST_INJECT');

  const [probeProto, setProbeProto] = useState<AppProtocol>('SHADOWSOCKS');
  const [probeSni, setProbeSni] = useState('cdn.cloudflare.net');

  const ux: UsenixExemptionConfig = { ...DEFAULT_USENIX_CONFIG, ...(dpi.usenix ?? {}) };
  const scriptVal = useMemo(() => validateCustomDpiScript(dpi.customScript ?? ''), [dpi.customScript]);

  const debugRes = useMemo(() => {
    const customProto = probeProto === 'CUSTOM' ? customProtocols[0] : undefined;
    return evaluateDpiFirewall({
      dpi,
      protocol: probeProto,
      payload: `WIRE_TEST proto=${probeProto}`,
      sniHost: probeSni,
      dstPort: customProto?.defaultPort ?? (probeProto === 'DNS' ? 53 : probeProto === 'WIREGUARD' || probeProto === 'AMNEZIAWG' ? 51820 : 443),
      customProtocol: customProto,
      stateless: true,
    });
  }, [dpi, probeProto, probeSni, customProtocols]);

  if (!open) return null;

  const patchUsenix = (partial: Partial<UsenixExemptionConfig>) => {
    onChangeDpi({ ...dpi, usenix: { ...ux, ...partial } });
  };

  const addRule = (ruleData: Omit<CustomDpiRule, 'id'>) => {
    const next: CustomDpiRule = { ...ruleData, id: `dpi-r-${Date.now().toString(36)}` };
    onChangeDpi({ ...dpi, customRules: [...(dpi.customRules ?? []), next] });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card stack-sm"
        data-testid="dpi-workbench-modal"
        style={{ width: 'min(820px, 95vw)', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <div className="row-sm">
            <Flame size={17} color="var(--red)" />
            <b style={{ fontSize: 15 }}>
              {bi(`Programmable USENIX-23 GFW & Byte-Level DPI Studio (${nodeName})`, `可编程论文级 GFW (USENIX '23) 与字节级 DPI 工坊 (${nodeName})`)}
            </b>
          </div>
          <button className="sketch-btn sm" onClick={onClose} aria-label={bi('Close', '关闭')}>
            <X size={14} />
          </button>
        </div>

        <div className="row-wrap">
          <button className={`sketch-btn sm ${tab === 'usenix' ? 'primary' : ''}`} onClick={() => setTab('usenix')}>
            <Sliders size={12} /> {bi("USENIX '23 Parameters", 'USENIX 23 论文算法参数')}
          </button>
          <button
            className={`sketch-btn sm ${tab === 'rules' ? 'primary' : ''}`}
            data-testid="dpi-tab-rules"
            onClick={() => setTab('rules')}
          >
            <Plus size={12} /> {bi('Custom Byte Rules', '自定义字节/JA4 规则')} ({dpi.customRules?.length ?? 0})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'script' ? 'primary' : ''}`}
            data-testid="dpi-tab-script"
            onClick={() => setTab('script')}
          >
            <Code2 size={12} /> {bi('Custom JS DPI Script', '沙盒 JS 深度检包脚本')}
          </button>
        </div>

        {/* TAB 1: Editable USENIX Security '23 Wu et al. Parameters */}
        {tab === 'usenix' && (
          <div className="sketch-card stack-xs">
            <div className="text-xs text-muted">
              {bi(
                'Exact Wu et al. (USENIX Security 2023) fully-encrypted traffic detector evaluated on raw wire bytes (zero protocol-name shortcuts). Tune any threshold live:',
                '严格依据 Wu et al. (USENIX Security 2023) 公开论文算法，直接对原始字节流计算 Hamming Popcount 与 5 条豁免规则（零协议名作弊），支持全参数实时自定义：'
              )}
            </div>
            <div className="grid-2">
              <div className="field-row">
                <label>{bi(`Ex1 Popcount Min (${ux.popcountMin})`, `豁免 1 · Popcount 下限 (${ux.popcountMin})`)}</label>
                <input type="number" step={0.1} min={0} max={8} className="sketch-input mono-xs" value={ux.popcountMin} onChange={(e) => patchUsenix({ popcountMin: Number(e.target.value) || 0 })} />
              </div>
              <div className="field-row">
                <label>{bi(`Ex1 Popcount Max (${ux.popcountMax})`, `豁免 1 · Popcount 上限 (${ux.popcountMax})`)}</label>
                <input type="number" step={0.1} min={0} max={8} className="sketch-input mono-xs" value={ux.popcountMax} onChange={(e) => patchUsenix({ popcountMax: Number(e.target.value) || 8 })} />
              </div>
            </div>
            <div className="grid-2">
              <div className="field-row">
                <label>{bi(`Ex2 First-N Printable ASCII (${ux.firstNPrintable} B)`, `豁免 2 · 前 N 字节全可打印 ASCII (${ux.firstNPrintable} B)`)}</label>
                <input type="number" min={1} max={64} className="sketch-input mono-xs" value={ux.firstNPrintable} onChange={(e) => patchUsenix({ firstNPrintable: Math.max(1, Number(e.target.value) || 6) })} />
              </div>
              <div className="field-row">
                <label>{bi(`Ex3 Printable Ratio > (${(ux.printableRatioMin * 100).toFixed(0)}%)`, `豁免 3 · 可打印占比阈值 (${(ux.printableRatioMin * 100).toFixed(0)}%)`)}</label>
                <input type="number" step={0.05} min={0.1} max={1} className="sketch-input mono-xs" value={ux.printableRatioMin} onChange={(e) => patchUsenix({ printableRatioMin: Math.max(0.05, Math.min(1, Number(e.target.value) || 0.5)) })} />
              </div>
            </div>
            <div className="grid-2">
              <div className="field-row">
                <label>{bi(`Ex4 Contiguous Printable >= (${ux.contiguousPrintableMin} B)`, `豁免 4 · 连续可打印串长度 (${ux.contiguousPrintableMin} B)`)}</label>
                <input type="number" min={4} max={256} className="sketch-input mono-xs" value={ux.contiguousPrintableMin} onChange={(e) => patchUsenix({ contiguousPrintableMin: Math.max(4, Number(e.target.value) || 20) })} />
              </div>
              <div className="field-row">
                <label>{bi('Dynamic Blackhole Duration (ticks)', '主动探测触发动态黑洞时长 (Ticks)')}</label>
                <input type="number" min={10} max={3600} className="sketch-input mono-xs" value={dpi.blackholeDurationTicks ?? 180} onChange={(e) => onChangeDpi({ ...dpi, blackholeDurationTicks: Math.max(10, Number(e.target.value) || 180) })} />
              </div>
            </div>
            <label className="row-xs text-xs" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={ux.exemptStandardTlsHttp} onChange={(e) => patchUsenix({ exemptStandardTlsHttp: e.target.checked })} />
              {bi('Ex5 Exempt standard TLS (16 03 01..03) / HTTP / SSH headers', '豁免 5 · 放行标准 TLS (16 03 01..03) / HTTP / SSH 协议头')}
            </label>
          </div>
        )}

        {/* TAB 2: Unlimited Custom Byte-Level / Hex / JA4 / Regex Rules */}
        {tab === 'rules' && (
          <div className="sketch-card stack-xs">
            <div className="row-wrap">
              <span className="text-xs text-muted">{bi('Quick Templates:', '科研规则模板:')}</span>
              {RULE_TEMPLATES.map((tpl) => (
                <button key={tpl.label} className="sketch-btn sm" onClick={() => addRule(tpl.rule)}>
                  <Plus size={10} /> {tpl.label}
                </button>
              ))}
            </div>
            <div className="grid-2">
              <input className="sketch-input" value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder={bi('Rule name', '规则名')} />
              <div className="row-xs">
                <select className="sketch-select" value={ruleTransport} onChange={(e) => setRuleTransport(e.target.value as CustomDpiRule['transport'])}>
                  <option value="ANY">ANY</option>
                  <option value="TCP">TCP</option>
                  <option value="UDP">UDP</option>
                </select>
                <input className="sketch-input mono-xs" style={{ width: 76 }} value={rulePort} onChange={(e) => setRulePort(e.target.value)} placeholder="Port" />
                <select className="sketch-select" value={ruleAction} onChange={(e) => setRuleAction(e.target.value as DpiAction)}>
                  <option value="RST_INJECT">RST_INJECT</option>
                  <option value="DROP">DROP</option>
                  <option value="BLACKHOLE_DST">BLACKHOLE_DST</option>
                  <option value="THROTTLE_QOS">THROTTLE_QOS</option>
                  <option value="ALLOW">ALLOW</option>
                </select>
              </div>
            </div>
            <div className="grid-2">
              <div className="row-xs">
                <input className="sketch-input mono-xs" style={{ width: 64 }} value={ruleOffset} onChange={(e) => setRuleOffset(e.target.value)} placeholder="Off" title={bi('Byte offset', '字节偏移')} />
                <input className="sketch-input mono-xs" value={ruleHex} onChange={(e) => setRuleHex(e.target.value)} placeholder={bi('Hex pattern (e.g. 01000000 or c3??0001)', 'Hex 字节特征 (如 01000000 或 c3??0001)')} />
              </div>
              <div className="row-xs">
                <input className="sketch-input mono-xs" value={ruleRegex} onChange={(e) => setRuleRegex(e.target.value)} placeholder={bi('ASCII regex (e.g. ^MIERU/)', 'ASCII 正则 (如 ^MIERU/)')} />
                <input className="sketch-input mono-xs" style={{ width: 110 }} value={ruleJa4} onChange={(e) => setRuleJa4(e.target.value)} placeholder="JA4 prefix" />
                <button
                  className="sketch-btn sm primary"
                  data-testid="add-custom-dpi-rule-btn"
                  onClick={() =>
                    addRule({
                      name: ruleName.trim() || 'Byte Rule',
                      enabled: true,
                      priority: 10 + (dpi.customRules?.length ?? 0),
                      transport: ruleTransport,
                      dstPort: rulePort ? Number(rulePort) : undefined,
                      byteOffset: Number(ruleOffset) || 0,
                      hexPattern: ruleHex.trim() || undefined,
                      asciiRegex: ruleRegex.trim() || undefined,
                      ja4Prefix: ruleJa4.trim() || undefined,
                      action: ruleAction,
                    })
                  }
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>
            <div className="stack-xs" style={{ maxHeight: 130, overflowY: 'auto' }}>
              {(dpi.customRules ?? []).map((r) => (
                <div key={r.id} className="sub-row-card row-between mono-xs">
                  <span>
                    <b>{r.name}</b> [{r.transport}{r.dstPort ? `:${r.dstPort}` : ''}]
                    {r.hexPattern ? ` @${r.byteOffset ?? 0}=${r.hexPattern}` : ''}
                    {r.asciiRegex ? ` /${r.asciiRegex}/` : ''}
                    {r.ja4Prefix ? ` JA4:${r.ja4Prefix}` : ''} → <b>{r.action}</b>
                  </span>
                  <button
                    className="sketch-btn sm danger"
                    style={{ padding: '1px 5px' }}
                    onClick={() => onChangeDpi({ ...dpi, customRules: (dpi.customRules ?? []).filter((x) => x.id !== r.id) })}
                  >
                    <Trash2 size={10} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: Sandboxed JS DPI Inspector */}
        {tab === 'script' && (
          <div className="sketch-card stack-xs">
            <div className="row-between">
              <span className="text-xs text-muted">
                {bi('Write any custom detection algorithm in sandboxed JS: `(bytes, stats, tls, flow, meta) => { action, reason }`', '使用沙盒 JS 编写任意新型检包算法：`(bytes, stats, tls, flow, meta) => { action, reason }`')}
              </span>
              <button className="sketch-btn sm" onClick={() => onChangeDpi({ ...dpi, customScript: SAMPLE_DPI_SCRIPT })}>
                {bi('Load Example Script', '载入示例脚本')}
              </button>
            </div>
            <textarea
              className="sketch-input mono-xs"
              data-testid="dpi-custom-script-input"
              style={{ height: 145, fontFamily: 'var(--font-mono)' }}
              value={dpi.customScript ?? ''}
              onChange={(e) => onChangeDpi({ ...dpi, customScript: e.target.value })}
              placeholder={SAMPLE_DPI_SCRIPT}
            />
            {!scriptVal.ok && (
              <div className="tag red text-xs">{scriptVal.error}</div>
            )}
          </div>
        )}

        {/* LIVE BYTE-LEVEL WIRE DEBUGGER */}
        <div className="sketch-card teal-tint stack-xs">
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
            <b className="row-xs text-xs">
              <Play size={12} /> {bi('Live Raw-Byte Wire Debugger (Real Binary Parser)', '实时原始字节抓包与论文算法调试台')}
            </b>
            <div className="row-xs">
              <select className="sketch-select" style={{ width: 155 }} value={probeProto} onChange={(e) => setProbeProto(e.target.value as AppProtocol)}>
                {VPN_CIRCUMVENTION_PROTOCOLS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
                <option value="DNS">DNS (UDP/53)</option>
                <option value="DOH">DoH</option>
                <option value="CUSTOM">CUSTOM ({customProtocols[0]?.name ?? 'Custom'})</option>
              </select>
              <input className="sketch-input mono-xs" style={{ width: 150 }} value={probeSni} onChange={(e) => setProbeSni(e.target.value)} placeholder="SNI" />
            </div>
          </div>

          <div className="row-wrap mono-xs">
            <span className={`tag ${debugRes.action === 'ALLOW' ? 'teal' : 'red'}`}>{debugRes.action}</span>
            <span className="tag blue">Len {debugRes.byteStats.length}B</span>
            <span className="tag amber">Popcount {debugRes.byteStats.avgPopcount.toFixed(2)} b/B</span>
            <span className="tag plum">H {debugRes.measuredEntropy.toFixed(2)} b/B</span>
            <span className="tag gray">1stASCII {debugRes.byteStats.firstNPrintableCount}B</span>
            {debugRes.parsedTls?.ja4 && <span className="tag teal">JA4 {debugRes.parsedTls.ja4}</span>}
          </div>

          <div className="mono-box mono-xs" style={{ maxHeight: 54, overflowY: 'auto', wordBreak: 'break-all' }}>
            <b>HEX[0..63]:</b> {debugRes.hexPreview}
          </div>
          <div className="mono-box mono-xs" style={{ maxHeight: 96, overflowY: 'auto' }}>
            {debugRes.checks.map((c, idx) => (
              <div key={idx} style={{ color: c.passed ? 'var(--teal)' : 'var(--red)' }}>
                {c.passed ? '[PASS]' : '[HIT]'} {c.rule}: {c.detail}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
