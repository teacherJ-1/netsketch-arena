import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Activity, Cpu, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { CryptoAlgorithm, CustomProtocolSpec } from '../../engine/types';
import { CRYPTO_CATALOG } from '../../engine/catalog';
import { PROTOCOL_CATALOG, VPN_CIRCUMVENTION_PROTOCOLS } from '../../engine/protocols/protocolCatalog';
import { benchmarkCustomProtocol } from '../../engine/protocols/customProtocolEngine';
import { ENTERPRISE_NGFW_DPI_PROFILE, GFW_CLASS_DPI_PROFILE } from '../../engine/dpiEngine';
import { useProtocolStore } from '../../store/protocolStore';
import { useBi, useLocale } from '../../i18n';

export const ProtocolForgeTab: React.FC = () => {
  const bi = useBi();
  const locale = useLocale();
  const { customProtocols, activeCustomProtocolId, upsertCustomProtocol, deleteCustomProtocol, setActiveCustomProtocolId } =
    useProtocolStore(
      useShallow((s) => ({
        customProtocols: s.customProtocols,
        activeCustomProtocolId: s.activeCustomProtocolId,
        upsertCustomProtocol: s.upsertCustomProtocol,
        deleteCustomProtocol: s.deleteCustomProtocol,
        setActiveCustomProtocolId: s.setActiveCustomProtocolId,
      }))
    );

  const selected = customProtocols.find((p) => p.id === activeCustomProtocolId) ?? customProtocols[0];
  const [draft, setDraft] = useState<CustomProtocolSpec>(
    () =>
      selected ?? {
        id: `proto-${Date.now()}`,
        name: 'MyCustomStealth-v1',
        transport: 'TCP',
        defaultPort: 443,
        cipher: 'tls13-aes-256-gcm',
        handshakeRtts: 1,
        headerOverheadBytes: 28,
        paddingStrategy: 'tls_record_mimic',
        multiplexing: 'smux',
        mimicry: 'tls13_chrome_sni',
        sniDomain: 'cdn.cloudflare.net',
        activeProbeFallback: 'decoy_https_reality',
        antiReplay: true,
        forwardSecrecy: true,
      }
  );
  const [targetDpi, setTargetDpi] = useState<'gfw' | 'ngfw'>('gfw');

  const report = useMemo(
    () => benchmarkCustomProtocol(draft, targetDpi === 'gfw' ? GFW_CLASS_DPI_PROFILE : ENTERPRISE_NGFW_DPI_PROFILE),
    [draft, targetDpi]
  );

  const selectProtocol = (p: CustomProtocolSpec) => {
    setActiveCustomProtocolId(p.id);
    setDraft({ ...p });
  };

  return (
    <div className="stack-sm" data-testid="protocol-forge-tab">
      <div className="sketch-card teal-tint stack-xs">
        <div className="row-between">
          <b>{bi('Custom Protocol Forge & DPI Benchmark SDK', '全自定义协议工坊 & DPI 穿透压测引擎')}</b>
          <button
            className="sketch-btn sm primary"
            onClick={() => {
              const fresh: CustomProtocolSpec = {
                ...draft,
                id: `proto-${Date.now().toString(36)}`,
                name: `CustomProto-${customProtocols.length + 1}`,
              };
              upsertCustomProtocol(fresh);
              setDraft(fresh);
            }}
          >
            <Plus size={12} /> {bi('New Protocol', '新建协议')}
          </button>
        </div>

        <div className="row-wrap">
          {customProtocols.map((p) => (
            <div key={p.id} className="row-xs">
              <button
                className={`sketch-btn sm ${draft.id === p.id ? 'primary' : ''}`}
                onClick={() => selectProtocol(p)}
              >
                <Cpu size={11} /> {p.name}
              </button>
              {customProtocols.length > 1 && (
                <button
                  className="sketch-btn sm danger"
                  style={{ padding: '2px 4px' }}
                  aria-label={bi('Delete protocol', '删除协议')}
                  onClick={() => {
                    const remaining = customProtocols.filter((x) => x.id !== p.id);
                    deleteCustomProtocol(p.id);
                    if (draft.id === p.id && remaining[0]) {
                      setDraft({ ...remaining[0] });
                    }
                  }}
                >
                  <Trash2 size={10} />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Protocol Name', '协议名称')}</label>
            <input
              className="sketch-input"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div className="grid-2">
            <div className="field-row">
              <label>{bi('Transport', '底层传输')}</label>
              <select
                className="sketch-select"
                value={draft.transport}
                onChange={(e) => setDraft({ ...draft, transport: e.target.value as CustomProtocolSpec['transport'] })}
              >
                <option value="TCP">TCP</option>
                <option value="UDP">UDP</option>
                <option value="ICMP_TUNNEL">ICMP Tunnel</option>
                <option value="DNS_TUNNEL">DNS Tunnel</option>
              </select>
            </div>
            <div className="field-row">
              <label>{bi('Port', '默认端口')}</label>
              <input
                type="number"
                className="sketch-input mono-xs"
                value={draft.defaultPort}
                onChange={(e) => setDraft({ ...draft, defaultPort: Math.max(1, Math.min(65535, Number(e.target.value) || 443)) })}
              />
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Cipher Suite', '加密套件')}</label>
            <select
              className="sketch-select"
              value={draft.cipher}
              onChange={(e) => setDraft({ ...draft, cipher: e.target.value as CryptoAlgorithm })}
            >
              {Object.values(CRYPTO_CATALOG).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} ({c.keyBits}b)
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>{bi('Traffic Mimicry / Outer Framing', '外层协议伪装 / 帧头')}</label>
            <select
              className="sketch-select"
              value={draft.mimicry}
              onChange={(e) => setDraft({ ...draft, mimicry: e.target.value as CustomProtocolSpec['mimicry'] })}
            >
              <option value="none">{bi('None (Raw High-Entropy)', '无伪装（裸高熵值密文）')}</option>
              <option value="tls13_chrome_sni">TLS 1.3 Chrome JA4 + SNI</option>
              <option value="http3_quic">HTTP/3 QUIC Masquerade</option>
              <option value="https_websocket">HTTPS WebSocket Upgrade</option>
              <option value="dns_over_https">DNS-over-HTTPS (RFC 8484)</option>
            </select>
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Padding Strategy', '填充策略')}</label>
            <select
              className="sketch-select"
              value={draft.paddingStrategy}
              onChange={(e) => setDraft({ ...draft, paddingStrategy: e.target.value as CustomProtocolSpec['paddingStrategy'] })}
            >
              <option value="none">{bi('None', '无填充')}</option>
              <option value="fixed_64">Fixed 64B</option>
              <option value="random_uniform">Random Uniform</option>
              <option value="tls_record_mimic">TLS Record Mimic</option>
            </select>
          </div>
          <div className="field-row">
            <label>{bi('Active Probe Fallback', '防主动探测回落策略')}</label>
            <select
              className="sketch-select"
              value={draft.activeProbeFallback}
              onChange={(e) =>
                setDraft({ ...draft, activeProbeFallback: e.target.value as CustomProtocolSpec['activeProbeFallback'] })
              }
            >
              <option value="decoy_https_reality">{bi('Reality / Genuine HTTPS Decoy', 'Reality / 真实 HTTPS 站点回落')}</option>
              <option value="silent_drop">{bi('Silent Drop', '静默丢弃')}</option>
              <option value="reset">{bi('TCP Reset', '直接 RST')}</option>
            </select>
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('SNI / Decoy Domain', 'SNI 伪装域名')}</label>
            <input
              className="sketch-input mono-xs"
              value={draft.sniDomain ?? ''}
              placeholder="cdn.cloudflare.net"
              onChange={(e) => setDraft({ ...draft, sniDomain: e.target.value })}
            />
          </div>
          <div className="grid-2">
            <div className="field-row">
              <label>{bi('Handshake RTTs', '握手 RTT')}</label>
              <input
                type="number"
                min={0}
                max={3}
                className="sketch-input mono-xs"
                value={draft.handshakeRtts}
                onChange={(e) => setDraft({ ...draft, handshakeRtts: Math.max(0, Math.min(3, Number(e.target.value) || 0)) })}
              />
            </div>
            <div className="field-row">
              <label>{bi('Header Bytes', '帧头字节')}</label>
              <input
                type="number"
                min={0}
                max={256}
                className="sketch-input mono-xs"
                value={draft.headerOverheadBytes}
                onChange={(e) =>
                  setDraft({ ...draft, headerOverheadBytes: Math.max(0, Math.min(256, Number(e.target.value) || 0)) })
                }
              />
            </div>
          </div>
        </div>

        <div className="row-between">
          <div className="row-sm text-xs">
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={draft.forwardSecrecy}
                onChange={(e) => setDraft({ ...draft, forwardSecrecy: e.target.checked })}
              />
              {bi('Forward Secrecy (ECDHE)', '前向保密 (ECDHE)')}
            </label>
            <label className="row-xs" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={draft.antiReplay}
                onChange={(e) => setDraft({ ...draft, antiReplay: e.target.checked })}
              />
              {bi('Anti-Replay Window', '抗重放窗口')}
            </label>
          </div>
          <button
            className="sketch-btn sm teal"
            data-testid="save-custom-proto-btn"
            onClick={() => upsertCustomProtocol(draft)}
          >
            <ShieldCheck size={12} /> {bi('Save & Activate in Compose/Pentest', '保存并注入发包与渗透引擎')}
          </button>
        </div>
      </div>

      {/* Live Cryptographic + Stateful DPI Benchmark Report */}
      <div className="sketch-card stack-xs">
        <div className="row-between">
          <b className="row-xs">
            <Activity size={13} /> {bi('Live Protocol Efficiency & DPI Survival Benchmark', '实时协议效率、熵值与 DPI 穿透压测报告')}
          </b>
          <select
            className="sketch-select"
            style={{ width: 220 }}
            value={targetDpi}
            onChange={(e) => setTargetDpi(e.target.value as 'gfw' | 'ngfw')}
          >
            <option value="gfw">{bi('vs National Stateful DPI (GFW-Class)', '对抗：国家级状态 DPI (GFW 级)')}</option>
            <option value="ngfw">{bi('vs Fortune-500 Zero-Trust NGFW', '对抗：大厂零信任 NGFW (含 QUIC 阻断)')}</option>
          </select>
        </div>

        <div className="row-wrap mono-xs">
          <span className={`tag ${report.verdict === 'PRODUCTION_READY' ? 'teal' : report.verdict === 'BLOCKED_BY_DPI' ? 'red' : 'amber'}`}>
            {report.verdict}
          </span>
          <span className="tag blue">{bi('Goodput', '有效载荷率')} {(report.goodputRatio * 100).toFixed(1)}% (+{report.overheadPercent}%)</span>
          <span className="tag gray">1st-Byte {report.firstByteLatencyMs}ms</span>
          <span className="tag amber">{bi('Shannon Entropy', '真实香农熵')} {report.shannonEntropyBits.toFixed(2)} b/B</span>
          <span className="tag teal">{bi('Security', '安全分')} {report.securityScore}/100</span>
          <span className="tag plum">{bi('DPI Evasion', 'DPI 穿透')} {report.dpiEvasionScore}/100</span>
        </div>

        <div className="mono-box mono-xs">
          {report.dpiChecks.map((c) => (
            <div key={c.rule} style={{ color: c.passed ? 'var(--teal)' : 'var(--red)' }}>
              {c.passed ? '[PASS]' : '[FAIL]'} {c.rule}: {c.detail}
            </div>
          ))}
        </div>
      </div>

      {/* Built-in VPN / Circumvention Protocol Reference */}
      <div className="sketch-card stack-xs">
        <b className="text-xs">{bi('Built-in Modern VPN & Circumvention Protocols (Ready in Compose & Pentest)', '内置主流与前沿 VPN/隧道协议库（发包器与渗透台直接可用）')}</b>
        <div className="stack-xs" style={{ maxHeight: 150, overflowY: 'auto' }}>
          {VPN_CIRCUMVENTION_PROTOCOLS.map((id) => {
            const p = PROTOCOL_CATALOG[id];
            return (
              <div key={id} className="sub-row-card text-xs">
                <div className="row-between">
                  <b>{p.label}</b>
                  <span className="mono-xs text-muted">
                    {p.transport}:{p.defaultPort} · {p.handshakeRtts}RTT · H={p.typicalEntropy} b/B
                  </span>
                </div>
                <div className="text-muted">{locale === 'en-US' ? p.summaryEn : p.summaryZh}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
