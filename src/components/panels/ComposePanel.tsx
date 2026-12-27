import React, { useEffect, useState } from 'react';
import { Send, Zap, Workflow, Globe, Server, Wrench } from 'lucide-react';
import {
  AppProtocol,
  CryptoAlgorithm,
  CustomProtocolSpec,
  CustomWirePacket,
  HashAlgo,
  HostNode,
  MediumType,
  SignatureMode,
} from '../../engine/types';
import { useProtocolStore } from '../../store/protocolStore';
import { useBi, useT } from '../../i18n';
import { PacketCrafterForm } from './PacketCrafterForm';
import { ComposeTransportAndCrypto } from './ComposeCryptoCard';

interface ComposePanelProps {
  nodes: HostNode[];
  selectedNodeId: string | null;
  onSendPacket: (opts: {
    sourceId: string;
    targetId: string;
    protocol: AppProtocol;
    dstPort: number;
    payload: string;
    crypto: CryptoAlgorithm;
    signatureMode: SignatureMode;
    hashAlgo: HashAlgo;
    preferredMedium?: MediumType;
    burstCount?: number;
    wirePacket?: CustomWirePacket;
    customProtocol?: CustomProtocolSpec;
  }) => Promise<void>;
  onRunHandshakeSequence: (opts: {
    sourceId: string;
    targetId: string;
    protocol: AppProtocol;
    dstPort: number;
    payload: string;
    crypto: CryptoAlgorithm;
    signatureMode: SignatureMode;
    hashAlgo: HashAlgo;
    preferredMedium?: MediumType;
    includeArp: boolean;
    includeTls: boolean;
    includeTeardown: boolean;
    forceDropOnce: boolean;
  }) => Promise<void>;
  onRunDhcpDora: (clientId: string) => Promise<void>;
  onRunDnsQuery: (clientId: string, domain: string) => Promise<void>;
}

const SAMPLE_PAYLOADS = [
  'POST /api/transfer {"from":"Alice","amount":50000,"token":"sk_live_9821","note":"Q4_settlement"}',
  'MQTT topic=home/frontdoor/lock payload={"cmd":"UNLOCK","pin":"492011","sensor":"zb-01"}',
  'SSH-2.0-OpenSSH_9.6 admin@vault-db: SELECT user_id, balance FROM treasury_accounts;',
  'SM2/SM4 National Crypto Finance Settlement Order #20261220-CNY-880000',
  '5G-Telemetry: drone-07 lat=31.2304 lon=121.4737 alt=120m battery=82%',
];

export const ComposePanel: React.FC<ComposePanelProps> = ({
  nodes,
  selectedNodeId,
  onSendPacket,
  onRunHandshakeSequence,
  onRunDhcpDora,
  onRunDnsQuery,
}) => {
  const [sourceId, setSourceId] = useState<string>(nodes[0]?.id || '');
  const [targetId, setTargetId] = useState<string>(nodes[nodes.length - 1]?.id || '');
  const [protocol, setProtocol] = useState<AppProtocol>('HTTPS');
  const [dstPort, setDstPort] = useState<number>(443);
  const [preferredMedium, setPreferredMedium] = useState<MediumType | 'auto'>('auto');
  const [crypto, setCrypto] = useState<CryptoAlgorithm>('tls13-aes-256-gcm');
  const [signatureMode, setSignatureMode] = useState<SignatureMode>('ed25519');
  const [hashAlgo, setHashAlgo] = useState<HashAlgo>('sha256');
  const [payload, setPayload] = useState<string>(SAMPLE_PAYLOADS[0] ?? '');
  const [includeArp, setIncludeArp] = useState(true);
  const [includeTls, setIncludeTls] = useState(true);
  const [includeTeardown, setIncludeTeardown] = useState(true);
  const [forceDropOnce, setForceDropOnce] = useState(true);
  const [sending, setSending] = useState(false);
  const t = useT();
  const bi = useBi();
  const [crafterOpen, setCrafterOpen] = useState(false);
  const [spoofedSrcIp, setSpoofedSrcIp] = useState('');
  const [customTtl, setCustomTtl] = useState(64);
  const [customSrcPort, setCustomSrcPort] = useState(0);
  const [tcpFlags, setTcpFlags] = useState<('SYN' | 'ACK' | 'FIN' | 'RST' | 'PSH' | 'URG')[]>([]);
  const [l7Kind, setL7Kind] = useState<'raw' | 'http' | 'dns' | 'icmp'>('raw');
  const [httpMethod, setHttpMethod] = useState<'GET' | 'POST' | 'PUT' | 'DELETE'>('POST');
  const [httpPath, setHttpPath] = useState('/api/login');
  const [httpHeadersText, setHttpHeadersText] = useState(
    'Authorization: Bearer demo-token\nContent-Type: application/json'
  );
  const [httpBody, setHttpBody] = useState('{"user":"alice","action":"transfer"}');
  const [dnsQname, setDnsQname] = useState('api.corp.internal');
  const [dnsQtype, setDnsQtype] = useState<'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX'>('A');

  useEffect(() => {
    const first = nodes[0];
    if (!first) return;
    const validSrc = nodes.some((n) => n.id === sourceId) ? sourceId : first.id;
    if (validSrc !== sourceId) setSourceId(validSrc);
    if (!nodes.some((n) => n.id === targetId) || targetId === validSrc) {
      const preferredTarget =
        nodes.find(
          (n) =>
            n.id !== validSrc && (n.type === 'server' || n.type === 'load_balancer' || n.type === 'cdn_edge')
        ) ??
        nodes.find((n) => n.id !== validSrc) ??
        first;
      setTargetId(preferredTarget.id);
    }
  }, [nodes, sourceId, targetId]);

  // Only sync Source Host when canvas selection actually changes (never snap back on 2s node-telemetry ticks).
  useEffect(() => {
    if (selectedNodeId) {
      setSourceId(selectedNodeId);
    }
  }, [selectedNodeId]);

  const handleSend = async (burstCount = 1) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setSending(true);
    try {
      let wirePacket: CustomWirePacket | undefined;
      let finalPayload = payload;
      if (crafterOpen) {
        const parsedHeaders: Record<string, string> = {};
        for (const line of httpHeadersText.split(/\r?\n/)) {
          const idx = line.indexOf(':');
          if (idx > 0) parsedHeaders[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
        }
        wirePacket = {
          l3: {
            spoofedSrcIp: spoofedSrcIp.trim() || undefined,
            ttl: Math.max(1, Math.min(255, Number(customTtl) || 64)),
          },
          l4: {
            srcPort: customSrcPort > 0 ? customSrcPort : 40000 + Math.floor(Math.random() * 20000),
            dstPort,
            tcpFlags: tcpFlags.length > 0 ? tcpFlags : undefined,
          },
          l7:
            l7Kind === 'http'
              ? {
                  kind: 'http',
                  http: { method: httpMethod, path: httpPath, headers: parsedHeaders, body: httpBody },
                }
              : l7Kind === 'dns'
                ? { kind: 'dns', dns: { qname: dnsQname, qtype: dnsQtype, rd: true } }
                : l7Kind === 'icmp'
                  ? { kind: 'icmp', rawHexOrText: payload }
                  : { kind: 'raw', rawHexOrText: payload },
        };
        if (l7Kind === 'http') {
          const hdrStr = Object.entries(parsedHeaders)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n');
          finalPayload = `${httpMethod} ${httpPath} HTTP/1.1\n${hdrStr}\n\n${httpBody}`;
        } else if (l7Kind === 'dns') {
          finalPayload = `DNS QUERY ${dnsQname} IN ${dnsQtype}`;
        }
      }
      const protoState = useProtocolStore.getState();
      const customProtocol =
        protocol === 'CUSTOM'
          ? protoState.customProtocols.find((p) => p.id === protoState.activeCustomProtocolId) ?? protoState.customProtocols[0]
          : undefined;
      await onSendPacket({
        sourceId,
        targetId,
        protocol,
        dstPort,
        payload: finalPayload,
        crypto,
        signatureMode,
        hashAlgo,
        preferredMedium: preferredMedium === 'auto' ? undefined : preferredMedium,
        burstCount,
        wirePacket,
        customProtocol,
      });
    } finally {
      setSending(false);
    }
  };

  const handleFullHandshake = async () => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setSending(true);
    try {
      await onRunHandshakeSequence({
        sourceId,
        targetId,
        protocol,
        dstPort,
        payload,
        crypto,
        signatureMode,
        hashAlgo,
        preferredMedium: preferredMedium === 'auto' ? undefined : preferredMedium,
        includeArp,
        includeTls,
        includeTeardown,
        forceDropOnce,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
      <div className="sketch-card">
        <div className="section-label">
          <span>{t.composeEndpoints}</span>
          <span className="tag blue">{t.composeRealStack}</span>
        </div>
        <div className="grid-2">
          <div className="field-row">
            <label>{t.composeSource}</label>
            <select className="sketch-select" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.ip})
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>{t.composeTarget}</label>
            <select className="sketch-select" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name} ({n.ip})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Stateful Handshake & DORA/DNS Quick Controls */}
      <div className="sketch-card blue-tint">
        <div className="section-label">
          <span>
            <Workflow size={12} style={{ verticalAlign: -2 }} /> {t.composeHandshakeTitle}
          </span>
          <span className="tag blue">RFC 9293 + 8446</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 11, marginBottom: 7 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 3, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeArp} onChange={(e) => setIncludeArp(e.target.checked)} />
            ARP
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 3, cursor: 'pointer' }}>
            <input type="checkbox" checked={includeTls} onChange={(e) => setIncludeTls(e.target.checked)} />
            TLS 1.3
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 3, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={forceDropOnce}
              onChange={(e) => setForceDropOnce(e.target.checked)}
            />
            {bi('Drop / Retransmit', '模拟丢包重传')}
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 3, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeTeardown}
              onChange={(e) => setIncludeTeardown(e.target.checked)}
            />
            {bi('FIN 4-Way', 'FIN 四次挥手')}
          </label>
        </div>
        <button
          className="sketch-btn primary"
          style={{ width: '100%', marginBottom: 6 }}
          disabled={sending || !sourceId || !targetId || sourceId === targetId}
          onClick={handleFullHandshake}
        >
          <Workflow size={14} /> {t.composeRunHandshake}
        </button>
        <div className="grid-2">
          <button
            className="sketch-btn sm teal"
            disabled={sending || !sourceId}
            onClick={() => onRunDhcpDora(sourceId)}
          >
            <Server size={12} /> {t.composeDhcp}
          </button>
          <button
            className="sketch-btn sm amber"
            disabled={sending || !sourceId}
            onClick={() => onRunDnsQuery(sourceId, 'api.corp.internal')}
          >
            <Globe size={12} /> {t.composeDns}
          </button>
        </div>
      </div>

      <ComposeTransportAndCrypto
        protocol={protocol}
        onChangeProtocol={setProtocol}
        dstPort={dstPort}
        onChangeDstPort={setDstPort}
        preferredMedium={preferredMedium}
        onChangePreferredMedium={setPreferredMedium}
        crypto={crypto}
        onChangeCrypto={setCrypto}
        signatureMode={signatureMode}
        onChangeSignatureMode={setSignatureMode}
        hashAlgo={hashAlgo}
        onChangeHashAlgo={setHashAlgo}
      />

      {/* Expert Packet Crafter (L3 Spoof/TTL + L4 TCP Flags + Structured L7 HTTP/DNS/ICMP) */}
      <div className="sketch-card">
        <div className="section-label">
          <span>
            <Wrench size={12} style={{ verticalAlign: -2 }} /> {t.packetCrafter}
          </span>
          <button
            className={`sketch-btn sm ${crafterOpen ? 'primary' : ''}`}
            data-testid="toggle-packet-crafter-btn"
            onClick={() => setCrafterOpen((v) => !v)}
          >
            {crafterOpen ? t.packetCrafterClose : t.packetCrafterOpen}
          </button>
        </div>
        {crafterOpen && (
          <div style={{ marginTop: 6 }}>
            <PacketCrafterForm
              spoofedSrcIp={spoofedSrcIp}
              onChangeSpoofedSrcIp={setSpoofedSrcIp}
              customTtl={customTtl}
              onChangeCustomTtl={setCustomTtl}
              customSrcPort={customSrcPort}
              onChangeCustomSrcPort={setCustomSrcPort}
              l7Kind={l7Kind}
              onChangeL7Kind={setL7Kind}
              tcpFlags={tcpFlags}
              onToggleTcpFlag={(fl, checked) =>
                setTcpFlags((prev) => (checked ? [...prev, fl] : prev.filter((x) => x !== fl)))
              }
              httpMethod={httpMethod}
              onChangeHttpMethod={setHttpMethod}
              httpPath={httpPath}
              onChangeHttpPath={setHttpPath}
              httpHeadersText={httpHeadersText}
              onChangeHttpHeadersText={setHttpHeadersText}
              httpBody={httpBody}
              onChangeHttpBody={setHttpBody}
              dnsQname={dnsQname}
              onChangeDnsQname={setDnsQname}
              dnsQtype={dnsQtype}
              onChangeDnsQtype={setDnsQtype}
            />
          </div>
        )}
      </div>

      <div className="sketch-card">
        <div className="section-label">
          <span>{t.composePayloadTitle}</span>
          <button
            className="sketch-btn sm"
            onClick={() =>
              setPayload(
                SAMPLE_PAYLOADS[(SAMPLE_PAYLOADS.indexOf(payload) + 1) % SAMPLE_PAYLOADS.length] ?? ''
              )
            }
          >
            {t.composeNextSample}
          </button>
        </div>
        <textarea
          className="sketch-textarea"
          rows={2}
          value={payload}
          onChange={(e) => setPayload(e.target.value)}
        />
        <div className="grid-2" style={{ marginTop: 7 }}>
          <button
            className="sketch-btn primary"
            disabled={sending || !sourceId || !targetId || sourceId === targetId}
            onClick={() => handleSend(1)}
          >
            <Send size={13} /> {t.quickSend}
          </button>
          <button
            className="sketch-btn amber"
            disabled={sending || !sourceId || !targetId || sourceId === targetId}
            onClick={() => handleSend(4)}
          >
            <Zap size={13} /> {t.burstSend}
          </button>
        </div>
      </div>
    </div>
  );
};
