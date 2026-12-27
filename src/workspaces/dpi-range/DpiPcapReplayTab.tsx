import React, { useRef, useState } from 'react';
import { FileCode2, Play, Upload } from 'lucide-react';
import type { DpiEngine } from '../../core';
import type { DpiFirewallConfig, SimPacket } from '../../engine/types';
import { exportPacketsToPcap } from '../../engine/pcapExporter';
import { importPcapBytes, type ImportedPcapFrame } from '../../engine/pcapImporter';
import type { DpiEvalResult } from '../../engine/dpiEngine';
import { useBi } from '../../i18n';

interface DpiPcapReplayTabProps {
  dpiEngine: DpiEngine;
  dpi: DpiFirewallConfig;
}

interface ReplayAuditRow {
  frame: ImportedPcapFrame;
  result: DpiEvalResult;
}

function buildSampleAuditPcap(): Uint8Array {
  const now = Date.now();
  const base = (overrides: Partial<SimPacket> & { hexPayload?: string }): SimPacket => {
    const { hexPayload, ...rest } = overrides;
    const text = rest.plaintext ?? 'GET / HTTP/1.1\r\nHost: www.example.com\r\n\r\n';
    return {
      id: `sample-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: now,
      protocol: 'HTTPS',
      medium: 'ethernet',
      sourceId: 'c1',
      targetId: 's1',
      srcIp: '10.1.0.5',
      dstIp: '198.51.100.44',
      srcMac: '02:00:00:00:00:01',
      dstMac: '02:00:00:00:00:02',
      srcPort: 52000,
      dstPort: 443,
      ttl: 64,
      sizeBytes: Math.max(text.length, (hexPayload?.length ?? 0) / 2),
      plaintext: text,
      deliveredText: text,
      crypto: {
        algorithm: hexPayload ? 'aes-256-gcm' : 'none',
        backend: 'webcrypto-ts',
        keyBits: hexPayload ? 256 : 0,
        keyExchangeInfo: '',
        ciphertextHex: hexPayload ?? '',
        ciphertextBase64: '',
        ivHex: '',
        authTagHex: '',
        digestHex: '',
        hashAlgo: 'sha256',
        signatureMode: 'none',
        signatureHex: '',
        signatureValid: true,
        decryptedPreview: text,
      },
      pathNodeIds: ['c1', 's1'],
      hopIndex: 1,
      progress: 1,
      status: 'delivered',
      interceptedBy: [],
      attackerReadable: !hexPayload,
      attackKind: 'none',
      ...rest,
    };
  };

  // Deterministic high-entropy hex block for realistic Shadowsocks-like capture frame
  const highEntropyHex = Array.from({ length: 160 }, (_, i) => ((i * 73 + 19) & 0xff).toString(16).padStart(2, '0')).join('');
  // WireGuard Type-1 Initiation signature (01 00 00 00) padded to 148 bytes
  const wgHex = '01000000' + 'ab'.repeat(144);

  const samplePackets: SimPacket[] = [
    base({ timestamp: now + 10, protocol: 'HTTP', dstPort: 80, plaintext: 'GET /index.html HTTP/1.1\r\nHost: docs.example.org\r\n\r\n' }),
    base({ timestamp: now + 20, protocol: 'HTTPS', dstPort: 443, sniHost: 'blocked.example', plaintext: 'TLS ClientHello SNI=blocked.example' }),
    base({ timestamp: now + 30, protocol: 'TCP', dstPort: 8388, plaintext: 'SS', hexPayload: highEntropyHex }),
    base({ timestamp: now + 40, protocol: 'WIREGUARD', dstPort: 51820, plaintext: 'WG', hexPayload: wgHex }),
    base({ timestamp: now + 50, protocol: 'DNS', dstPort: 53, plaintext: 'DNS Q blocked.example' }),
  ];
  return exportPacketsToPcap(samplePackets);
}

export const DpiPcapReplayTab: React.FC<DpiPcapReplayTabProps> = ({ dpiEngine, dpi }) => {
  const bi = useBi();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<ReplayAuditRow[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');

  const runPcapBytes = (bytes: Uint8Array, label: string) => {
    setErrorMsg('');
    const parsed = importPcapBytes(bytes);
    if (!parsed.ok) {
      setErrorMsg(parsed.error || 'Failed to parse PCAP');
      setRows([]);
      return;
    }
    const evaluated: ReplayAuditRow[] = parsed.frames.map((frame) => {
      const result = dpiEngine.inspectStateless({
        firewallNodeId: 'dpi-pcap-auditor',
        dpi,
        protocol: frame.protocol,
        dstPort: frame.dstPort || 443,
        payload: frame.payloadText,
        srcIp: frame.srcIp,
        dstIp: frame.dstIp,
        wireBytes: frame.l7Bytes.length > 0 ? frame.l7Bytes : undefined,
      });
      return { frame, result };
    });
    setSourceLabel(label);
    setRows(evaluated);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = '';
    const buf = new Uint8Array(await f.arrayBuffer());
    runPcapBytes(buf, f.name);
  };

  const blockedCount = rows.filter((r) => r.result.action !== 'ALLOW').length;

  return (
    <div className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="section-label">
        <span>
          <FileCode2 size={13} style={{ verticalAlign: -2 }} />{' '}
          {bi('Offline Real .pcap / .pcapng DPI Replay Auditor', '真实 .pcap / .pcapng 抓包离线 DPI 审计回放')}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <input ref={fileRef} type="file" accept=".pcap,.pcapng" style={{ display: 'none' }} onChange={(e) => void handleFileChange(e)} />
          <button type="button" className="sketch-btn sm" onClick={() => fileRef.current?.click()}>
            <Upload size={12} /> {bi('Import .pcap / .pcapng', '导入外部 .pcap')}
          </button>
          <button
            type="button"
            className="sketch-btn sm primary"
            data-testid="dpi-sample-pcap-btn"
            onClick={() => runPcapBytes(buildSampleAuditPcap(), 'Built-in 5-Frame Sample Capture.pcap')}
          >
            <Play size={12} /> {bi('Replay Built-in Sample PCAP', '回放内置 5 帧样例抓包')}
          </button>
        </div>
      </div>

      {errorMsg && <div style={{ color: 'var(--red)', fontSize: 12, fontWeight: 700 }}>{errorMsg}</div>}

      {rows.length > 0 && (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11.5 }}>
            <b>{sourceLabel}</b>
            <span className="tag blue">{rows.length} frames</span>
            <span className="tag teal">{rows.length - blockedCount} ALLOW</span>
            <span className="tag red">{blockedCount} INTERCEPTED</span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="sketch-table" style={{ width: '100%', fontSize: 11 }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Proto</th>
                  <th>Endpoints</th>
                  <th>L7 Bytes</th>
                  <th>Entropy</th>
                  <th>Action</th>
                  <th>Rule / Detail</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ frame, result }) => (
                  <tr key={frame.index}>
                    <td>{frame.index + 1}</td>
                    <td><b>{frame.protocol}</b></td>
                    <td className="mono">{frame.srcIp}:{frame.srcPort} → {frame.dstIp}:{frame.dstPort}</td>
                    <td>{frame.l7Bytes.length} B</td>
                    <td>{result.measuredEntropy.toFixed(2)}</td>
                    <td>
                      <span className={`tag ${result.action === 'ALLOW' ? 'teal' : result.action === 'RST_INJECT' ? 'amber' : 'red'}`}>
                        {result.action}
                      </span>
                    </td>
                    <td>{result.ruleTriggered ? `[${result.ruleTriggered}] ` : ''}{result.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
