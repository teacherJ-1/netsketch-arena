import React, { useEffect, useState } from 'react';
import { KeyRound, Play, CheckCircle2, AlertTriangle, Cpu } from 'lucide-react';
import {
  CryptoAlgorithm,
  CryptoResult,
  HashAlgo,
  ScenarioPreset,
  SignatureMode,
} from '../../engine/types';
import { CRYPTO_CATALOG, HASH_CATALOG, SIGNATURE_CATALOG } from '../../engine/catalog';
import { runCryptoEngine } from '../../engine/cryptoEngine';
import { useTopologyStore } from '../../store/topologyStore';
import { useBi, useLocale } from '../../i18n';
import {
  localizeCryptoCategory,
  localizeCryptoName,
  localizeHashLabel,
  localizeSignatureLabel,
} from '../../i18n/catalogLabels';
import { NodeComputeHubPanel } from './NodeComputeHubPanel';

interface CryptoLabPanelProps {
  onLoadPreset?: (preset: ScenarioPreset) => void;
}

export const CryptoLabPanel: React.FC<CryptoLabPanelProps> = ({ onLoadPreset }) => {
  const locale = useLocale();
  const bi = useBi();
  const activePresetId = useTopologyStore((s) => s.activePresetId);
  const [subMode, setSubMode] = useState<'suites' | 'compute'>(
    activePresetId === 'des-distributed-crack' ? 'compute' : 'suites'
  );
  useEffect(() => {
    if (activePresetId === 'des-distributed-crack') setSubMode('compute');
  }, [activePresetId]);
  const [algo, setAlgo] = useState<CryptoAlgorithm>('aes-256-gcm');
  const [sig, setSig] = useState<SignatureMode>('ed25519');
  const [hash, setHash] = useState<HashAlgo>('sha256');
  const [input, setInput] = useState('NetSketch Secret Payload: 2026-RedBlue-SessionKey-Alpha');
  const [result, setResult] = useState<CryptoResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const runTest = async () => {
    setBusy(true);
    setRunError(null);
    try {
      const res = await runCryptoEngine({
        algorithm: algo,
        plaintext: input,
        senderId: 'lab-alice',
        receiverId: 'lab-bob',
        signatureMode: sig,
        hashAlgo: hash,
      });
      setResult(res);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const meta = CRYPTO_CATALOG[algo];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <button
          className={`sketch-btn ${subMode === 'suites' ? 'primary' : ''}`}
          style={{ flex: 1, fontSize: 11, padding: '5px 8px' }}
          onClick={() => setSubMode('suites')}
        >
          <KeyRound size={12} /> {bi('Cipher Suites', '密码套件实验')}
        </button>
        <button
          className={`sketch-btn ${subMode === 'compute' ? 'primary' : ''}`}
          style={{ flex: 1, fontSize: 11, padding: '5px 8px' }}
          onClick={() => setSubMode('compute')}
        >
          <Cpu size={12} /> {bi('Compute & LAN', '节点算力与实机')}
        </button>
      </div>

      {subMode === 'compute' && onLoadPreset ? (
        <NodeComputeHubPanel onLoadPreset={onLoadPreset} />
      ) : (
        <>
      <div className="sketch-card amber-tint">
        <div className="section-label">
          <span>
            <KeyRound size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Real Cryptography Lab', '真实密码学实验台')}
          </span>
          <span className="tag teal">
            {window.netSketchBridge?.isElectron
              ? bi('Node OpenSSL Engine', 'Node OpenSSL 引擎')
              : bi('WebCrypto Engine', 'WebCrypto 引擎')}
          </span>
        </div>

        <div className="field-row" style={{ marginBottom: 6 }}>
          <label>
            {bi(
              `Cipher / Protocol Suite (${Object.keys(CRYPTO_CATALOG).length} Open Standards)`,
              `加密算法 / 协议安全套件 (${Object.keys(CRYPTO_CATALOG).length} 种主流公开标准)`
            )}
          </label>
          <select
            className="sketch-select"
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

        <div className="grid-2" style={{ marginBottom: 6 }}>
          <div className="field-row">
            <label>{bi('Signature / MAC', '签名 / MAC 算法')}</label>
            <select
              className="sketch-select"
              value={sig}
              onChange={(e) => setSig(e.target.value as SignatureMode)}
            >
              {Object.entries(SIGNATURE_CATALOG).map(([k, v]) => (
                <option key={k} value={k}>
                  {localizeSignatureLabel(k as SignatureMode, v.label, locale)}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>{bi('Digest Hash', '摘要哈希')}</label>
            <select
              className="sketch-select"
              value={hash}
              onChange={(e) => setHash(e.target.value as HashAlgo)}
            >
              {Object.entries(HASH_CATALOG).map(([k, v]) => (
                <option key={k} value={k}>
                  {localizeHashLabel(k as HashAlgo, v.label, locale)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-row" style={{ marginBottom: 7 }}>
          <label>{bi('Test Plaintext', '测试明文')}</label>
          <textarea
            className="sketch-textarea"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </div>

        <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 7 }}>
          {bi('Standard:', '标准:')} <b>{meta.standard}</b> · {bi('Strength:', '强度:')}{' '}
          {'★'.repeat(meta.strength)}
          {'☆'.repeat(5 - meta.strength)} · {bi('AEAD Integrity:', 'AEAD 防篡改:')}{' '}
          <b>{meta.aeadIntegrity ? bi('Yes', '支持') : bi('No', '无')}</b> · {bi('Anti-Replay:', '抗重放:')}{' '}
          <b>{meta.replayProtected ? bi('Yes', '支持') : bi('Weak', '弱')}</b>
        </div>

        <button className="sketch-btn primary" style={{ width: '100%' }} disabled={busy} onClick={runTest}>
          <Play size={13} />{' '}
          {busy
            ? bi('Computing...', '运算中...')
            : bi('Run Real Encrypt + Sign + Decrypt Verify', '执行真实加密 + 签名 + 解密验证')}
        </button>
      </div>

      {runError && (
        <div className="sketch-card red-tint text-xs" style={{ color: 'var(--red)', fontWeight: 700 }}>
          <AlertTriangle size={12} style={{ verticalAlign: -2 }} /> {runError}
        </div>
      )}

      {result && (
        <div className="sketch-card">
          <div className="section-label">
            <span>
              {bi('Live Crypto Output', '实测加密输出')} ({result.backend})
            </span>
            {result.verifyError || (result.signatureMode !== 'none' && !result.signatureValid) ? (
              <span className="tag red">
                <AlertTriangle size={11} /> {bi('Verification Failed', '解密/验签失败')}
              </span>
            ) : (
              <span className="tag teal">
                <CheckCircle2 size={11} /> {bi('Decryption Verified', '解密校验通过')}
              </span>
            )}
          </div>
          <div className="mono-box selectable" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {result.actualPrimitive && (
              <div>
                <b>{bi('Primitive:', '底层真实原语:')}</b> {result.actualPrimitive}
              </div>
            )}
            {result.keyExchangeInfo && (
              <div>
                <b>{bi('Key Exchange:', '密钥协商:')}</b> {result.keyExchangeInfo}
              </div>
            )}
            {result.ivHex && (
              <div>
                <b>IV / Nonce:</b> {result.ivHex}
              </div>
            )}
            {result.authTagHex && (
              <div>
                <b>Auth Tag / MAC:</b> {result.authTagHex}
              </div>
            )}
            <div>
              <b>{bi('Ciphertext (Hex):', '密文 (Hex):')}</b> {result.ciphertextHex.slice(0, 180)}
              {result.ciphertextHex.length > 180 ? '…' : ''}
            </div>
            <div>
              <b>{bi('Ciphertext (Base64):', '密文 (Base64):')}</b> {result.ciphertextBase64.slice(0, 120)}
              {result.ciphertextBase64.length > 120 ? '…' : ''}
            </div>
            <div>
              <b>
                {result.hashAlgo.toUpperCase()} {bi('Digest:', '摘要:')}
              </b>{' '}
              {result.digestHex}
            </div>
            {result.signatureHex && (
              <div>
                <b>
                  {result.signatureMode.toUpperCase()} {bi('Signature:', '签名:')}
                </b>{' '}
                {result.signatureHex.slice(0, 96)}… ({result.signatureValid ? 'VALID ✓' : 'INVALID ✗'})
              </div>
            )}
            <div style={{ color: 'var(--teal)' }}>
              <b>{bi('Decrypted Plaintext:', '接收端还原明文:')}</b> {result.decryptedPreview}
            </div>
          </div>
        </div>
      )}

      {/* Algorithm Quick Matrix */}
      <div className="sketch-card">
        <div className="section-label">
          <span>
            {bi('Mapped Public Cipher Catalog', '已映射主流公开算法总览')} ({Object.keys(CRYPTO_CATALOG).length})
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {Object.values(CRYPTO_CATALOG).map((c) => (
            <div
              key={c.id}
              role="button"
              tabIndex={0}
              onClick={() => setAlgo(c.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setAlgo(c.id);
                }
              }}
              style={{
                padding: '5px 7px',
                borderRadius: 7,
                border: '1.5px solid var(--border-ink)',
                background: algo === c.id ? 'var(--blue-soft)' : 'var(--paper-card)',
                cursor: 'pointer',
                fontSize: 11,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                <span>{localizeCryptoName(c, locale)}</span>
                <span className={`tag ${c.strength >= 5 ? 'teal' : c.strength >= 4 ? 'blue' : 'red'}`}>
                  {c.keyBits > 0 ? `${c.keyBits}b` : bi('Plain', '明文')}
                </span>
              </div>
              <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>{c.standard}</div>
            </div>
          ))}
        </div>
      </div>
        </>
      )}
    </div>
  );
};
