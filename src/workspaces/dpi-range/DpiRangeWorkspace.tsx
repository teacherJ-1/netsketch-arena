import React, { useEffect, useRef, useState } from 'react';
import { FileCode2, Flame, Play, RotateCcw, Send, ShieldAlert, Sliders } from 'lucide-react';
import { DpiEngine, type DpiEngineStats } from '../../core';
import type { AppProtocol, DpiFirewallConfig } from '../../engine/types';
import { GFW_CLASS_DPI_PROFILE, type DpiEvalResult } from '../../engine/dpiEngine';
import { VPN_CIRCUMVENTION_PROTOCOLS } from '../../engine/protocols/protocolCatalog';
import { artifactExchange } from '../../platform';
import { useProtocolStore } from '../../store/protocolStore';
import { ProtocolForgeTab } from '../../components/studio/ProtocolForgeTab';
import { WorkspaceHeader } from '../../shared-ui';
import { useBi } from '../../i18n';
import type { WorkspaceProps } from '../catalog';
import { DpiProfileWorkbenchTab } from './DpiProfileWorkbenchTab';
import { DpiPcapReplayTab } from './DpiPcapReplayTab';

type DpiTab = 'forge' | 'rules' | 'pcap';

const PROBE_PROTOCOLS: AppProtocol[] = [
  'HTTPS',
  'HTTP',
  'DNS',
  ...VPN_CIRCUMVENTION_PROTOCOLS,
  'CUSTOM',
];

export const DpiRangeWorkspace: React.FC<WorkspaceProps> = ({
  onBackToHub,
  onOpenDiagnostics,
  pendingArtifact,
  onConsumeArtifact,
}) => {
  const bi = useBi();
  const engineRef = useRef<DpiEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new DpiEngine('workspace-dpi-range');
  }
  const dpiEngine = engineRef.current;

  const customProtocols = useProtocolStore((s) => s.customProtocols);
  const activeCustomProtocolId = useProtocolStore((s) => s.activeCustomProtocolId);
  const upsertCustomProtocol = useProtocolStore((s) => s.upsertCustomProtocol);

  const [tab, setTab] = useState<DpiTab>('forge');
  const [dpi, setDpi] = useState<DpiFirewallConfig>(() => structuredClone(GFW_CLASS_DPI_PROFILE));
  const [probeProto, setProbeProto] = useState<AppProtocol>('SHADOWSOCKS');
  const [probeSni, setProbeSni] = useState('cdn.cloudflare.net');
  const [probePort, setProbePort] = useState(443);
  const [tick, setTick] = useState(1);
  const [lastResult, setLastResult] = useState<DpiEvalResult | null>(null);
  const [stats, setStats] = useState<DpiEngineStats>(() => dpiEngine.getStats());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (pendingArtifact?.kind === 'dpi-profile') {
      setDpi(structuredClone(pendingArtifact.payload));
      setTab('rules');
      onConsumeArtifact();
    } else if (pendingArtifact?.kind === 'custom-protocol') {
      upsertCustomProtocol(structuredClone(pendingArtifact.payload));
      setTab('forge');
      onConsumeArtifact();
    }
  }, [pendingArtifact, onConsumeArtifact, upsertCustomProtocol]);

  useEffect(
    () => () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    []
  );

  const activeCustom =
    customProtocols.find((p) => p.id === activeCustomProtocolId) ?? customProtocols[0];

  const handleFireProbe = () => {
    const nextTick = tick + 1;
    setTick(nextTick);
    const res = dpiEngine.inspect({
      firewallNodeId: 'gfw-range-wall',
      dpi,
      protocol: probeProto,
      dstPort: probeProto === 'CUSTOM' && activeCustom ? activeCustom.defaultPort : probePort,
      payload: `DPI_PROBE proto=${probeProto} sni=${probeSni}`,
      srcIp: '10.0.1.5',
      dstIp: '198.51.100.44',
      sniHost: probeSni,
      tick: nextTick,
      customProtocol: probeProto === 'CUSTOM' ? activeCustom : undefined,
    });
    setLastResult(res);
    setStats(dpiEngine.getStats());
  };

  const handlePublishProtocol = () => {
    if (!activeCustom) return;
    artifactExchange.publish('custom-protocol', activeCustom.name, 'dpi-range', activeCustom);
    setNote(bi(`Published protocol "${activeCustom.name}" to Artifact Exchange.`, `已将自定义协议「${activeCustom.name}」发布至共享资产总线。`));
  };

  const handlePublishProfile = () => {
    artifactExchange.publish('dpi-profile', dpi.profileName || 'Custom DPI Profile', 'dpi-range', dpi);
    setNote(bi(`Published DPI profile "${dpi.profileName}" to Artifact Exchange.`, `已将 DPI 策略「${dpi.profileName}」发布至共享资产总线。`));
  };

  const verdictColor = !lastResult
    ? 'var(--border-ink)'
    : lastResult.action === 'ALLOW'
      ? 'var(--teal)'
      : lastResult.action === 'RST_INJECT'
        ? 'var(--amber)'
        : lastResult.action === 'DNS_POISON'
          ? 'var(--plum)'
          : 'var(--red)';

  return (
    <div
      data-testid="workspace-dpi-range"
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--paper-bg)',
        color: 'var(--ink)',
      }}
    >
      <WorkspaceHeader
        title={bi('GFW DPI & Protocol Forge Range', 'GFW DPI 靶场与协议工坊')}
        subtitle={bi('Isolated DpiEngine · USENIX-23 · Active Probing · PCAP Audit', '独立 DpiEngine 实例 · USENIX-23 规则 · 协议锻造 · PCAP 回放')}
        badge="DPI RANGE"
        badgeTone="plum"
        icon={<ShieldAlert size={18} color="var(--plum)" />}
        onBackToHub={onBackToHub}
        onOpenDiagnostics={onOpenDiagnostics}
        center={
          <div style={{ display: 'flex', gap: 5 }}>
            <button type="button" className={`sketch-btn sm ${tab === 'forge' ? 'primary' : ''}`} onClick={() => setTab('forge')}>
              <Flame size={12} /> {bi('Protocol Forge', '协议工坊与压测')}
            </button>
            <button type="button" className={`sketch-btn sm ${tab === 'rules' ? 'primary' : ''}`} onClick={() => setTab('rules')}>
              <Sliders size={12} /> {bi('DPI Policy & JS VM', 'DPI 策略与沙盒脚本')}
            </button>
            <button type="button" className={`sketch-btn sm ${tab === 'pcap' ? 'primary' : ''}`} onClick={() => setTab('pcap')}>
              <FileCode2 size={12} /> {bi('PCAP Replay Audit', 'PCAP 抓包回放')}
            </button>
          </div>
        }
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span className="tag blue">{bi('Flows', '会话')} {stats.activeFlows}</span>
            <span className="tag red">{bi('Blackholes', '黑洞')} {stats.activeBlackholes}</span>
            <button
              type="button"
              className="sketch-btn sm"
              onClick={() => {
                dpiEngine.reset();
                setLastResult(null);
                setStats(dpiEngine.getStats());
              }}
              title={bi('Reset stateful flow & blackhole tables', '清空流表与黑洞状态')}
            >
              <RotateCcw size={12} />
            </button>
          </div>
        }
      />

      <main style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        <div style={{ maxWidth: 1380, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Visual 3-Node Stateful DPI Probe Pipeline */}
          <section className="sketch-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <select
                className="sketch-select"
                style={{ width: 170 }}
                data-testid="dpi-probe-proto-select"
                value={probeProto}
                onChange={(e) => setProbeProto(e.target.value as AppProtocol)}
              >
                {PROBE_PROTOCOLS.map((p) => (
                  <option key={p} value={p}>
                    {p === 'CUSTOM' && activeCustom ? `CUSTOM (${activeCustom.name})` : p}
                  </option>
                ))}
              </select>
              <input
                className="sketch-input"
                style={{ width: 190 }}
                value={probeSni}
                onChange={(e) => setProbeSni(e.target.value)}
                placeholder="SNI Host"
              />
              <input
                className="sketch-input"
                style={{ width: 76 }}
                type="number"
                value={probePort}
                onChange={(e) => setProbePort(Number(e.target.value) || 443)}
              />
              <button
                type="button"
                className="sketch-btn sm primary"
                data-testid="dpi-fire-probe-btn"
                onClick={handleFireProbe}
              >
                <Play size={12} /> {bi('Fire Probe Through DPI', '发射探测流穿过 DPI')}
              </button>
              <button type="button" className="sketch-btn sm teal" onClick={handlePublishProtocol}>
                <Send size={12} /> {bi('Publish Protocol', '发布协议资产')}
              </button>
              <button type="button" className="sketch-btn sm" onClick={handlePublishProfile}>
                <Send size={12} /> {bi('Publish DPI Policy', '发布 DPI 策略')}
              </button>
              {note && <span style={{ fontSize: 11, color: 'var(--teal)', fontWeight: 700 }}>{note}</span>}
            </div>

            {/* Clean 3-node visual conduit */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto 1.2fr auto 1fr',
                alignItems: 'center',
                gap: 10,
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--paper-warm)',
                border: `2px solid ${verdictColor}`,
              }}
            >
              <div style={{ textAlign: 'center', fontSize: 12 }}>
                <div style={{ fontWeight: 900 }}>💻 Client (10.0.1.5)</div>
                <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>{probeProto} → :{probePort}</div>
              </div>
              <div style={{ fontWeight: 900, color: verdictColor }}>━━━▶</div>
              <div style={{ textAlign: 'center', fontSize: 12 }}>
                <div style={{ fontWeight: 900 }}>🧱 {dpi.profileName || 'Stateful DPI Wall'}</div>
                <div data-testid="dpi-probe-verdict" style={{ fontSize: 11, fontWeight: 800, color: verdictColor }}>
                  {lastResult
                    ? `${lastResult.action}${lastResult.ruleTriggered ? ` (${lastResult.ruleTriggered})` : ''} · H=${lastResult.measuredEntropy.toFixed(2)}`
                    : bi('Ready · Click "Fire Probe" to inspect raw wire bytes', '就绪 · 点击「发射探测流」执行纯字节流检测')}
                </div>
              </div>
              <div style={{ fontWeight: 900, color: verdictColor }}>
                {lastResult && lastResult.action !== 'ALLOW' ? '━━✗' : '━━━▶'}
              </div>
              <div style={{ textAlign: 'center', fontSize: 12 }}>
                <div style={{ fontWeight: 900 }}>🌐 Overseas Server</div>
                <div style={{ fontSize: 10.5, color: 'var(--ink-muted)' }}>
                  {lastResult?.poisonedIp ? `Poisoned → ${lastResult.poisonedIp}` : '198.51.100.44'}
                </div>
              </div>
            </div>

            {lastResult && (
              <div className="mono-box selectable" style={{ fontSize: 10.5 }}>
                <div><b>Verdict Detail:</b> {lastResult.detail}</div>
                <div>
                  <b>Popcount/Byte:</b> {lastResult.byteStats.avgPopcount.toFixed(2)} ·{' '}
                  <b>Printable Ratio:</b> {(lastResult.byteStats.printableRatio * 100).toFixed(1)}% ·{' '}
                  <b>Wire Preview:</b> {lastResult.hexPreview.slice(0, 96)}
                </div>
              </div>
            )}
          </section>

          {/* Active Workspace Tab */}
          {tab === 'forge' && <ProtocolForgeTab />}
          {tab === 'rules' && <DpiProfileWorkbenchTab dpiEngine={dpiEngine} dpi={dpi} onChangeDpi={setDpi} />}
          {tab === 'pcap' && <DpiPcapReplayTab dpiEngine={dpiEngine} dpi={dpi} />}
        </div>
      </main>
    </div>
  );
};

export default DpiRangeWorkspace;
