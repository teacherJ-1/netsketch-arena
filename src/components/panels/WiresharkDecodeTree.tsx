import React, { useMemo } from 'react';
import { ShieldAlert } from 'lucide-react';
import { HostNode, SimPacket } from '../../engine/types';
import { CRYPTO_CATALOG, MEDIUM_CATALOG } from '../../engine/catalog';
import { buildPacketWireFrame } from '../../engine/pcapExporter';
import { localizeCryptoName } from '../../i18n/catalogLabels';
import { useUiStore } from '../../store/uiStore';

export function formatFrameShortId(id: string): string {
  const seg = id.split('-').filter(Boolean).pop();
  return seg || id.slice(-4);
}

interface WiresharkDecodeTreeProps {
  packet: SimPacket;
  nodeMap: Map<string, HostNode>;
}

export const PacketStatusBadge: React.FC<{ packet: SimPacket; isEn: boolean }> = React.memo(
  ({ packet: p, isEn }) => {
    if (p.status === 'dropped') return <span className="tag red">💥 {isEn ? 'Dropped' : '链路丢包'}</span>;
    if (p.status === 'tamper_rejected')
      return <span className="tag blue">🛡️ {isEn ? 'Tamper Rejected' : '篡改被拒'}</span>;
    if (p.status === 'blocked') return <span className="tag blue">🚫 {isEn ? 'Blocked' : '防火墙拦截'}</span>;
    if (p.interceptedBy.length > 0) {
      return (
        <span className={`tag ${p.attackerReadable ? 'red' : 'plum'}`}>
          🦊{' '}
          {p.attackerReadable
            ? isEn
              ? 'Plaintext Leak!'
              : '明文泄露!'
            : isEn
              ? 'Cipher Tapped'
              : '截获密文'}
        </span>
      );
    }
    if (p.status === 'in_flight') return <span className="tag amber">✈ {isEn ? 'In Flight' : '传输中'}</span>;
    return <span className="tag teal">✓ {isEn ? 'Delivered' : '已送达'}</span>;
  }
);

export const WiresharkDecodeTree: React.FC<WiresharkDecodeTreeProps> = React.memo(({ packet, nodeMap }) => {
  const locale = useUiStore((s) => s.locale);
  const isEn = locale === 'en-US';
  const wireBytesLen = useMemo(() => buildPacketWireFrame(packet, 0).length, [packet]);
  return (
    <>
      <div className="mono-box stack-xs">
        <details open>
          <summary style={{ cursor: 'pointer', fontWeight: 800 }}>
            ▸ Frame #{formatFrameShortId(packet.id)}: {wireBytesLen} bytes on wire
            {packet.extraLatencyMs
              ? ` (+${packet.extraLatencyMs}ms ${isEn ? 'queue delay' : '拥塞排队'})`
              : ''}
          </summary>
          <div style={{ paddingLeft: 12 }} className="text-muted">
            {isEn ? 'Path' : '路径'}:{' '}
            {packet.pathNodeIds.map((id) => nodeMap.get(id)?.name || id).join(' → ')}
            {packet.inReplyToId ? ` | In-Reply-To: #${formatFrameShortId(packet.inReplyToId)}` : ''}
          </div>
        </details>

        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 800 }}>
            ▸ Ethernet II / L1-L2: {packet.srcMac} → {packet.dstMac} (VLAN {packet.vlanTag ?? 1})
          </summary>
          <div style={{ paddingLeft: 12 }} className="text-muted">
            {isEn ? 'Medium' : '介质'}: {MEDIUM_CATALOG[packet.medium].standard}
            {packet.rssiDbm !== undefined ? ` | RSSI=${packet.rssiDbm}dBm` : ''}
          </div>
        </details>

        <details open>
          <summary style={{ cursor: 'pointer', fontWeight: 800 }}>
            ▸ IPv4 & Transport (L3/L4): {packet.srcIp}:{packet.srcPort} → {packet.dstIp}:{packet.dstPort}{' '}
            (TTL=
            {packet.ttl})
          </summary>
          <div style={{ paddingLeft: 12 }} className="text-muted">
            {packet.natTranslatedIp ? `SNAT/PAT: ${packet.natTranslatedIp} | ` : ''}
            {packet.tcpFlags
              ? `TCP [${packet.tcpFlags}] seq=${packet.seqNum ?? 0} ack=${packet.ackNum ?? 0} win=${packet.windowSize ?? 64240}`
              : `Proto: ${packet.protocol}`}
          </div>
        </details>

        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 800 }}>
            ▸ TLS / Cryptography ({packet.crypto.backend}):{' '}
            {packet.crypto.actualPrimitive || localizeCryptoName(CRYPTO_CATALOG[packet.crypto.algorithm], locale)}
          </summary>
          <div style={{ paddingLeft: 12 }} className="text-muted">
            Sig: {packet.crypto.signatureMode} ({packet.crypto.signatureValid ? 'VALID' : 'INVALID'}) | Hash(
            {packet.crypto.hashAlgo}): {packet.crypto.digestHex.slice(0, 26)}…
          </div>
        </details>

        {packet.pipelineTrace && packet.pipelineTrace.length > 0 && (
          <details open>
            <summary style={{ cursor: 'pointer', fontWeight: 800, color: 'var(--blue)' }}>
              ▸{' '}
              {isEn
                ? `9-Stage Pipeline Trace (${packet.pipelineTrace.length} hops)`
                : `9-Stage Pipeline 逐跳审计追踪 (${packet.pipelineTrace.length} 步)`}
            </summary>
            <div className="row-wrap" style={{ paddingLeft: 12, gap: 4, marginTop: 2 }}>
              {packet.pipelineTrace.map((step, idx) => (
                <span key={idx} className="tag blue" style={{ fontSize: 10 }}>
                  {step}
                </span>
              ))}
            </div>
          </details>
        )}
      </div>

      <div className="grid-2">
        <div
          className="mono-box"
          style={{
            background: packet.attackerReadable ? 'var(--red-soft)' : 'var(--plum-soft)',
            borderColor: packet.attackerReadable ? 'var(--red)' : 'var(--plum)',
          }}
        >
          <b>{isEn ? 'Red Wiretap View (Hex/Raw):' : '红队窃听视角 (Wire Hex/Raw):'}</b>
          <br />
          {packet.attackerReadable ? (
            <span style={{ color: 'var(--red)', fontWeight: 700 }}>
              {isEn ? '[PLAINTEXT]' : '[明文暴露]'} {packet.plaintext}
            </span>
          ) : packet.crypto.algorithm === 'none' ? (
            <span className="text-muted">
              {isEn
                ? '[NOT INTERCEPTED · PLAINTEXT]'
                : '[未被窃听 · 明文帧]'}
              {packet.plaintext ? ` ${packet.plaintext.slice(0, 68)}` : ''}
            </span>
          ) : (
            <span>
              {isEn ? '[CIPHERTEXT]' : '[密文不可读]'} {packet.crypto.ciphertextHex.slice(0, 68)}…
              {packet.crypto.authTagHex && (
                <>
                  <br />
                  Tag/C3: {packet.crypto.authTagHex.slice(0, 24)}…
                </>
              )}
            </span>
          )}
        </div>

        <div
          className="mono-box"
          style={{
            background:
              packet.status === 'tamper_rejected' || packet.status === 'blocked'
                ? 'var(--blue-soft)'
                : packet.status === 'dropped'
                  ? 'var(--red-soft)'
                  : 'var(--teal-soft)',
          }}
        >
          <b>{isEn ? 'Receiver / Blue Result:' : '接收端 / 蓝队结果:'}</b>
          <br />
          {packet.status === 'dropped' ? (
            <span style={{ color: 'var(--red)', fontWeight: 700 }}>
              {isEn
                ? 'Link/queue drop; TCP sender halves cwnd and retransmits.'
                : '链路/队列丢包，TCP 发送端触发拥塞窗口减半并重传。'}
            </span>
          ) : packet.status === 'tamper_rejected' ? (
            <span style={{ color: 'var(--blue)', fontWeight: 700 }}>
              <ShieldAlert size={11} style={{ verticalAlign: -1 }} />{' '}
              {isEn ? 'Integrity check failed; tampered packet rejected' : '完整性校验失败，已拒收篡改包'} (
              {packet.blockReason})
            </span>
          ) : packet.status === 'blocked' ? (
            <span style={{ color: 'var(--blue)', fontWeight: 700 }}>
              {isEn ? 'Blocked' : '已拦截'}: {packet.blockReason}
            </span>
          ) : (
            <span>
              {packet.tamperedBy ? (
                <span style={{ color: 'var(--red)', fontWeight: 700 }}>
                  {isEn ? '[TAMPERED]' : '[明文已被篡改]'} {packet.deliveredText}
                </span>
              ) : (
                packet.crypto.decryptedPreview
              )}
            </span>
          )}
        </div>
      </div>
    </>
  );
});
