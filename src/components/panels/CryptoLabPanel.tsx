import React, { useState } from 'react';
import { KeyRound, Play, CheckCircle2 } from 'lucide-react';
import { CryptoAlgorithm, CryptoResult, HashAlgo, SignatureMode } from '../../engine/types';
import { CRYPTO_CATALOG, HASH_CATALOG, SIGNATURE_CATALOG } from '../../engine/catalog';
import { runCryptoEngine } from '../../engine/cryptoEngine';

export const CryptoLabPanel: React.FC = () => {
  const [algo, setAlgo] = useState<CryptoAlgorithm>('aes-256-gcm');
  const [sig, setSig] = useState<SignatureMode>('ed25519');
  const [hash, setHash] = useState<HashAlgo>('sha256');
  const [input, setInput] = useState('NetSketch Secret Payload: 2026-RedBlue-SessionKey-Alpha');
  const [result, setResult] = useState<CryptoResult | null>(null);
  const [busy, setBusy] = useState(false);

  const runTest = async () => {
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  };

  const meta = CRYPTO_CATALOG[algo];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="sketch-card amber-tint">
        <div className="section-label">
          <span>
            <KeyRound size={12} style={{ verticalAlign: -2 }} /> 真实密码学实验台
          </span>
          <span className="tag teal">
            {window.netSketchBridge?.isElectron ? 'Node OpenSSL 引擎' : 'WebCrypto 引擎'}
          </span>
        </div>

        <div className="field-row" style={{ marginBottom: 6 }}>
          <label>加密算法 / 协议安全套件 (14 种主流公开标准)</label>
          <select
            className="sketch-select"
            value={algo}
            onChange={(e) => setAlgo(e.target.value as CryptoAlgorithm)}
          >
            {Object.values(CRYPTO_CATALOG).map((c) => (
              <option key={c.id} value={c.id}>
                [{c.category}] {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid-2" style={{ marginBottom: 6 }}>
          <div className="field-row">
            <label>签名 / MAC 算法</label>
            <select
              className="sketch-select"
              value={sig}
              onChange={(e) => setSig(e.target.value as SignatureMode)}
            >
              {Object.entries(SIGNATURE_CATALOG).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>摘要哈希</label>
            <select
              className="sketch-select"
              value={hash}
              onChange={(e) => setHash(e.target.value as HashAlgo)}
            >
              {Object.entries(HASH_CATALOG).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-row" style={{ marginBottom: 7 }}>
          <label>测试明文</label>
          <textarea
            className="sketch-textarea"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </div>

        <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginBottom: 7 }}>
          标准: <b>{meta.standard}</b> · 强度: {'★'.repeat(meta.strength)}
          {'☆'.repeat(5 - meta.strength)} · AEAD 防篡改: <b>{meta.aeadIntegrity ? '支持' : '无'}</b> · 抗重放:{' '}
          <b>{meta.replayProtected ? '支持' : '弱'}</b>
        </div>

        <button className="sketch-btn primary" style={{ width: '100%' }} disabled={busy} onClick={runTest}>
          <Play size={13} /> {busy ? '运算中...' : '执行真实加密 + 签名 + 解密验证'}
        </button>
      </div>

      {result && (
        <div className="sketch-card">
          <div className="section-label">
            <span>实测加密输出 ({result.backend})</span>
            <span className="tag teal">
              <CheckCircle2 size={11} /> 解密校验通过
            </span>
          </div>
          <div className="mono-box selectable" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {result.actualPrimitive && (
              <div>
                <b>底层真实原语:</b> {result.actualPrimitive}
              </div>
            )}
            {result.keyExchangeInfo && (
              <div>
                <b>密钥协商:</b> {result.keyExchangeInfo}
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
              <b>密文 (Hex):</b> {result.ciphertextHex.slice(0, 180)}
              {result.ciphertextHex.length > 180 ? '…' : ''}
            </div>
            <div>
              <b>密文 (Base64):</b> {result.ciphertextBase64.slice(0, 120)}
              {result.ciphertextBase64.length > 120 ? '…' : ''}
            </div>
            <div>
              <b>{result.hashAlgo.toUpperCase()} 摘要:</b> {result.digestHex}
            </div>
            {result.signatureHex && (
              <div>
                <b>{result.signatureMode.toUpperCase()} 签名:</b> {result.signatureHex.slice(0, 96)}… (
                {result.signatureValid ? 'VALID ✓' : 'INVALID ✗'})
              </div>
            )}
            <div style={{ color: 'var(--teal)' }}>
              <b>接收端还原明文:</b> {result.decryptedPreview}
            </div>
          </div>
        </div>
      )}

      {/* Algorithm Quick Matrix */}
      <div className="sketch-card">
        <div className="section-label">
          <span>已映射主流公开算法总览 ({Object.keys(CRYPTO_CATALOG).length})</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {Object.values(CRYPTO_CATALOG).map((c) => (
            <div
              key={c.id}
              onClick={() => setAlgo(c.id)}
              style={{
                padding: '5px 7px',
                borderRadius: 7,
                border: '1.5px solid var(--border-ink)',
                background: algo === c.id ? 'var(--blue-soft)' : '#fff',
                cursor: 'pointer',
                fontSize: 11,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
                <span>{c.name}</span>
                <span className={`tag ${c.strength >= 5 ? 'teal' : c.strength >= 4 ? 'blue' : 'red'}`}>
                  {c.keyBits > 0 ? `${c.keyBits}b` : '明文'}
                </span>
              </div>
              <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>{c.standard}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
