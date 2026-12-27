import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Lock,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type { CryptoRuntime, CryptoRuntimeTelemetry } from '../../core';
import type { CryptoAlgorithm, HashAlgo, SignatureMode, SimPacket } from '../../engine/types';
import { CRYPTO_CATALOG, HASH_CATALOG, SIGNATURE_CATALOG } from '../../engine/catalog';
import type { OpenVerifyOutcome, SealedWireEnvelope } from '../../engine/cryptoEngine';
import { exportPacketsToPcap } from '../../engine/pcapExporter';
import { artifactExchange } from '../../platform';
import { useBi, useLocale } from '../../i18n';
import {
  localizeCryptoCategory,
  localizeCryptoName,
  localizeHashLabel,
  localizeSignatureLabel,
} from '../../i18n/catalogLabels';

interface CryptoWireLabTabProps {
  runtime: CryptoRuntime;
  initialEnvelope?: SealedWireEnvelope | null;
  onTelemetryChange: (t: CryptoRuntimeTelemetry) => void;
}

function flipFirstHexByte(hex: string): string {
  if (!hex || hex.length < 2) return 'ff';
  const b = parseInt(hex.slice(0, 2), 16);
  const flipped = Number.isNaN(b) ? 0xff : (b ^ 0xff) & 0xff;
  return flipped.toString(16).padStart(2, '0') + hex.slice(2);
}

export const CryptoWireLabTab: React.FC<CryptoWireLabTabProps> = ({
  runtime,
  initialEnvelope,
  onTelemetryChange,
}) => {
  const bi = useBi();
  const locale = useLocale();
  const [algo, setAlgo] = useState<CryptoAlgorithm>(initialEnvelope?.algorithm ?? 'aes-256-gcm');
  const [sig, setSig] = useState<SignatureMode>(initialEnvelope?.signatureMode ?? 'ed25519');
  const [hash, setHash] = useState<HashAlgo>(initialEnvelope?.hashAlgo ?? 'sha256');
  const [plaintext, setPlaintext] = useState('NetSketch Enterprise Wire Frame: Transfer=100000 USD; Nonce=2026-Q4');
  const [originalEnv, setOriginalEnv] = useState<SealedWireEnvelope | null>(initialEnvelope ?? null);
  const [wireEnv, setWireEnv] = useState<SealedWireEnvelope | null>(initialEnvelope ?? null);
  const [tamperLog, setTamperLog] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<OpenVerifyOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState('');

  const meta = CRYPTO_CATALOG[algo];

  const handleSeal = async () => {
    setBusy(true);
    setStatusNote('');
    try {
      const env = await runtime.seal({
        algorithm: algo,
        plaintext,
        senderId: 'lab-sender',
        receiverId: 'lab-receiver',
        signatureMode: sig,
        hashAlgo: hash,
      });
      setOriginalEnv(structuredClone(env));
      setWireEnv(structuredClone(env));
      setTamperLog([]);
      setOutcome(null);
      onTelemetryChange(runtime.getTelemetry());
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const applyTamper = (label: string, mutator: (env: SealedWireEnvelope) => SealedWireEnvelope) => {
    if (!wireEnv) return;
    setWireEnv(mutator(structuredClone(wireEnv)));
    setTamperLog((prev) => [...prev, label]);
    setOutcome(null);
  };

  const handleVerify = async (checkReplay: boolean) => {
    if (!wireEnv) return;
    setBusy(true);
    try {
      const res = await runtime.open(wireEnv, checkReplay);
      setOutcome(res);
      onTelemetryChange(runtime.getTelemetry());
    } finally {
      setBusy(false);
    }
  };

  const handlePublishArtifact = () => {
    if (!wireEnv) return;
    artifactExchange.publish(
      'crypto-envelope',
      `${wireEnv.algorithm.toUpperCase()} · ${wireEnv.envelopeId.slice(0, 14)}`,
      'crypto-lab',
      wireEnv
    );
    setStatusNote(bi('Published sealed envelope to Cross-Workspace Artifact Bus.', '已将封包发布至跨工作台共享资产总线。'));
  };

  const handleExportPcap = () => {
    if (!wireEnv) return;
    const payload = wireEnv.ciphertextHex || plaintext;
    const pkt: SimPacket = {
      id: `pkt-${Date.now()}`, timestamp: Date.now(), protocol: 'HTTPS', medium: 'ethernet',
      sourceId: 'lab-sender', targetId: 'lab-receiver', srcIp: '10.10.0.10', dstIp: '10.10.0.20',
      srcMac: '02:aa:bb:cc:dd:01', dstMac: '02:aa:bb:cc:dd:02', srcPort: 54321, dstPort: 443,
      ttl: 64, sizeBytes: payload.length, plaintext, deliveredText: payload,
      crypto: {
        algorithm: wireEnv.algorithm, backend: wireEnv.backend, actualPrimitive: wireEnv.actualPrimitive,
        keyBits: CRYPTO_CATALOG[wireEnv.algorithm].keyBits, keyExchangeInfo: wireEnv.keyExchangeInfo ?? '',
        ciphertextHex: wireEnv.ciphertextHex, ciphertextBase64: wireEnv.ciphertextBase64,
        ivHex: wireEnv.ivHex, authTagHex: wireEnv.authTagHex, digestHex: wireEnv.digestHex,
        hashAlgo: wireEnv.hashAlgo, signatureMode: wireEnv.signatureMode,
        signatureHex: wireEnv.signatureHex, signatureValid: true, decryptedPreview: plaintext,
      },
      pathNodeIds: ['lab-sender', 'lab-receiver'], hopIndex: 1, progress: 1, status: 'delivered',
      interceptedBy: [], attackerReadable: wireEnv.algorithm === 'none', attackKind: 'none',
    };
    const bytes = exportPacketsToPcap([pkt]);
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy], { type: 'application/vnd.tcpdump.pcap' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `netsketch-crypto-${wireEnv.algorithm}.pcap`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) minmax(320px, 1.15fr) minmax(300px, 1fr)', gap: 14 }}>
      {/* Stage 1: Sender Seal */}
      <section className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <span>
            <Lock size={13} style={{ verticalAlign: -2 }} /> {bi('Stage 1 · Sender Seal & Sign', '阶段 1 · 发送端加密与签名封包')}
          </span>
          <span className="tag blue">{Object.keys(CRYPTO_CATALOG).length} suites</span>
        </div>

        <div className="field-row">
          <label>{bi('Cipher / Protocol Suite', '密码套件 / 协议标准')}</label>
          <select
            className="sketch-select"
            data-testid="crypto-algo-select"
            value={algo}
            onChange={(e) => setAlgo(e.target.value as CryptoAlgorithm)}
          >
            {Object.values(CRYPTO_CATALOG).map((c) => (
              <option key={c.id} value={c.id}>
                [{localizeCryptoCategory(c.category, locale)}] {localizeCryptoName(c, locale)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Signature / MAC', '签名 / MAC')}</label>
            <select className="sketch-select" value={sig} onChange={(e) => setSig(e.target.value as SignatureMode)}>
              {Object.entries(SIGNATURE_CATALOG).map(([k, v]) => (
                <option key={k} value={k}>
                  {localizeSignatureLabel(k as SignatureMode, v.label, locale)}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>{bi('Digest Hash', '摘要哈希')}</label>
            <select className="sketch-select" value={hash} onChange={(e) => setHash(e.target.value as HashAlgo)}>
              {Object.entries(HASH_CATALOG).map(([k, v]) => (
                <option key={k} value={k}>
                  {localizeHashLabel(k as HashAlgo, v.label, locale)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-row">
          <label>{bi('Application Plaintext', '原始明文载荷')}</label>
          <textarea
            className="sketch-textarea"
            rows={4}
            value={plaintext}
            onChange={(e) => setPlaintext(e.target.value)}
          />
        </div>

        <div style={{ fontSize: 11, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
          <b>{meta.standard}</b> · {bi('Strength', '强度')} {'★'.repeat(meta.strength)}
          {'☆'.repeat(5 - meta.strength)} · AEAD: <b>{meta.aeadIntegrity ? 'YES' : 'NO'}</b> · Anti-Replay:{' '}
          <b>{meta.replayProtected ? 'YES' : 'NO'}</b>
        </div>

        <button
          type="button"
          className="sketch-btn primary"
          data-testid="crypto-seal-btn"
          disabled={busy}
          onClick={() => void handleSeal()}
        >
          <Play size={13} /> {busy ? bi('Sealing…', '封包中…') : bi('Seal Wire Envelope', '执行真实加密封包')}
        </button>

        {wireEnv && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="sketch-btn sm teal" style={{ flex: 1 }} onClick={handlePublishArtifact}>
              <Send size={12} /> {bi('Publish Artifact', '发布共享资产')}
            </button>
            <button type="button" className="sketch-btn sm" style={{ flex: 1 }} onClick={handleExportPcap}>
              <Download size={12} /> {bi('Export .pcap', '导出 .pcap')}
            </button>
          </div>
        )}
        {statusNote && <div style={{ fontSize: 11, color: 'var(--teal)', fontWeight: 700 }}>{statusNote}</div>}
      </section>

      {/* Stage 2: Wire Inspector & In-Transit Tampering */}
      <section className="sketch-card amber-tint" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <span>
            <ShieldAlert size={13} style={{ verticalAlign: -2 }} />{' '}
            {bi('Stage 2 · Wire Frame & MITM Tampering', '阶段 2 · 在途字节流与 MITM 篡改测试')}
          </span>
          {wireEnv && (
            <span className={`tag ${tamperLog.length > 0 ? 'red' : 'teal'}`}>
              {tamperLog.length > 0 ? bi(`${tamperLog.length} tampered`, `已篡改 ${tamperLog.length} 次`) : bi('INTACT', '完好')}
            </span>
          )}
        </div>

        {!wireEnv ? (
          <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '24px 8px', textAlign: 'center' }}>
            {bi('Click "Seal Wire Envelope" on Stage 1 to inspect raw wire fields and test byte-level attacks.', '点击阶段 1 的「执行真实加密封包」生成真实线缆帧，随后可在此发起字节级篡改攻击。')}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              <button
                type="button"
                className="sketch-btn sm danger"
                data-testid="crypto-tamper-ct-btn"
                onClick={() => applyTamper('Flip Ciphertext Byte', (e) => runtime.tamper(e, 'FORGED_BY_MITM'))}
              >
                {bi('Flip Ciphertext Byte', '翻转密文字节')}
              </button>
              <button
                type="button"
                className="sketch-btn sm danger"
                onClick={() =>
                  applyTamper('Corrupt AuthTag', (e) => ({ ...e, authTagHex: flipFirstHexByte(e.authTagHex || '00') }))
                }
              >
                {bi('Corrupt AuthTag/MAC', '破坏 AuthTag/MAC')}
              </button>
              <button
                type="button"
                className="sketch-btn sm danger"
                onClick={() =>
                  applyTamper('Corrupt IV/Nonce', (e) => ({ ...e, ivHex: flipFirstHexByte(e.ivHex || '00') }))
                }
              >
                {bi('Corrupt IV/Nonce', '破坏 IV/Nonce')}
              </button>
              <button
                type="button"
                className="sketch-btn sm danger"
                onClick={() =>
                  applyTamper('Forge env-clr- Prefix', (e) => ({ ...e, envelopeId: `env-clr-forged-${Date.now()}` }))
                }
              >
                {bi('Forge env-clr- ID', '伪造 env-clr- 头')}
              </button>
              <button
                type="button"
                className="sketch-btn sm amber"
                onClick={() => {
                  runtime.evictEnvelope(wireEnv.envelopeId);
                  setTamperLog((p) => [...p, 'Evicted Envelope Key from LRU']);
                  setOutcome(null);
                  onTelemetryChange(runtime.getTelemetry());
                }}
              >
                {bi('Simulate Key LRU Evict', '模拟密钥淘汰')}
              </button>
              {originalEnv && (
                <button
                  type="button"
                  className="sketch-btn sm"
                  onClick={() => {
                    setWireEnv(structuredClone(originalEnv));
                    setTamperLog([]);
                    setOutcome(null);
                  }}
                >
                  <RefreshCw size={11} /> {bi('Restore Wire', '恢复原帧')}
                </button>
              )}
            </div>

            <div className="mono-box selectable" style={{ fontSize: 10.5, maxHeight: 340, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div><b>Backend:</b> {wireEnv.backend} · <b>Primitive:</b> {wireEnv.actualPrimitive}</div>
              <div><b>Envelope ID:</b> {wireEnv.envelopeId}</div>
              {wireEnv.keyExchangeInfo && <div><b>Key Exchange:</b> {wireEnv.keyExchangeInfo}</div>}
              {wireEnv.ivHex && <div><b>IV:</b> {wireEnv.ivHex}</div>}
              {wireEnv.nonceHex && <div><b>Nonce:</b> {wireEnv.nonceHex}</div>}
              {wireEnv.authTagHex && <div><b>AuthTag / MAC:</b> {wireEnv.authTagHex}</div>}
              <div style={{ wordBreak: 'break-all' }}><b>Ciphertext (Hex):</b> {wireEnv.ciphertextHex}</div>
              <div style={{ wordBreak: 'break-all' }}><b>{wireEnv.hashAlgo.toUpperCase()} Digest:</b> {wireEnv.digestHex}</div>
              {wireEnv.signatureHex && (
                <div style={{ wordBreak: 'break-all' }}><b>{wireEnv.signatureMode.toUpperCase()} Sig:</b> {wireEnv.signatureHex}</div>
              )}
            </div>

            {tamperLog.length > 0 && (
              <div style={{ fontSize: 11, color: 'var(--red)', fontWeight: 700 }}>
                {bi('Applied Mutations:', '已施加篡改：')} {tamperLog.join(' → ')}
              </div>
            )}
          </>
        )}
      </section>

      {/* Stage 3: Independent Receiver Verification */}
      <section className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <span>
            <Unlock size={13} style={{ verticalAlign: -2 }} />{' '}
            {bi('Stage 3 · Receiver Open & Replay Gate', '阶段 3 · 接收端独立验签解密与重放门禁')}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="sketch-btn primary"
            data-testid="crypto-verify-btn"
            style={{ flex: 1 }}
            disabled={!wireEnv || busy}
            onClick={() => void handleVerify(true)}
          >
            <ShieldCheck size={13} /> {bi('Verify & Open', '验签并解密')}
          </button>
          <button
            type="button"
            className="sketch-btn amber"
            data-testid="crypto-replay-btn"
            style={{ flex: 1 }}
            disabled={!wireEnv || busy}
            onClick={() => void handleVerify(true)}
          >
            <RefreshCw size={13} /> {bi('Replay Frame', '重放同一帧')}
          </button>
        </div>

        {outcome ? (
          <div
            data-testid="crypto-verify-verdict"
            className={`sketch-card ${outcome.ok ? 'teal-tint' : 'red-tint'}`}
            style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 900, fontSize: 13.5, color: outcome.ok ? 'var(--teal)' : 'var(--red)' }}>
              {outcome.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              {outcome.ok
                ? bi('AUTHENTICATED & DECRYPTED', '验签解密通过（完整无篡改）')
                : outcome.replayRejected
                  ? bi('REPLAY ATTACK BLOCKED', '重放攻击已拦截！')
                  : bi('TAMPER / AUTH FAILURE CAUGHT', '篡改 / 密钥失效已拦截！')}
            </div>

            {outcome.error && (
              <div className="mono-box selectable" style={{ fontSize: 11, color: 'var(--red)' }}>
                {outcome.error}
              </div>
            )}

            {outcome.ok && (
              <div className="mono-box selectable" style={{ fontSize: 11.5, color: 'var(--teal)' }}>
                <b>{bi('Recovered Plaintext:', '还原明文：')}</b>
                <div style={{ marginTop: 4 }}>{outcome.decryptedText}</div>
              </div>
            )}

            <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
              Signature Valid: <b>{outcome.signatureValid ? 'TRUE' : 'FALSE'}</b> · Replay Rejected:{' '}
              <b>{outcome.replayRejected ? 'TRUE' : 'FALSE'}</b>
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '20px 8px', textAlign: 'center' }}>
            {bi(
              'Click "Verify & Open" to run independent constant-time AEAD/MAC verification. Click it twice on the same sealed frame to trigger the sliding-window anti-replay gate.',
              '点击「验签并解密」由接收端独立执行恒定时间 AEAD/MAC 校验；对同一封包连续点击两次即可触发滑动窗口重放拦截。'
            )}
          </div>
        )}
      </section>
    </div>
  );
};
