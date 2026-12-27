import React, { useMemo, useState } from 'react';
import { Cpu, Play } from 'lucide-react';
import type { DesCipherMode } from '../../engine/crypto/desCore';
import { createNodeCryptoToolkit } from '../../engine/nodeRuntime/cryptoToolkit';
import type { DesSearchBatchResult } from '../../engine/nodeRuntime/types';
import { useBi } from '../../i18n';

export const DesAnatomyTab: React.FC = () => {
  const bi = useBi();
  const toolkit = useMemo(() => createNodeCryptoToolkit(), []);
  const [sentence, setSentence] = useState(
    'NetSketch FIPS 46-3 DES Anatomy Lab: 56-bit effective keyspace benchmark!'
  );
  const [mode, setMode] = useState<DesCipherMode>('CBC');
  const [unknownBits, setUnknownBits] = useState(12);
  const [secretOffset, setSecretOffset] = useState(2719);
  const [searchResult, setSearchResult] = useState<DesSearchBatchResult | null>(null);

  const prefixHex = '133457799bb000';
  const ivHex = '0123456789abcdef';
  const keyspace = 1 << unknownBits;
  const clampedOffset = secretOffset % keyspace;
  const actualKey56Hex = useMemo(
    () => ((BigInt(`0x${prefixHex}`) + BigInt(clampedOffset)) & 0x00ffffffffffffffn).toString(16).padStart(14, '0'),
    [clampedOffset]
  );

  const plaintext128Hex = useMemo(() => toolkit.encodeChallenge128Hex(sentence), [toolkit, sentence]);
  const ciphertextHex = useMemo(
    () => toolkit.desEncrypt(plaintext128Hex, actualKey56Hex, mode, ivHex),
    [toolkit, plaintext128Hex, actualKey56Hex, mode]
  );

  const handleRunSearch = () => {
    const res = toolkit.desSearchBatch({
      ciphertextHex,
      mode,
      ivHex,
      keyPrefix56Hex: prefixHex,
      startOffset: 0,
      count: keyspace,
      minScore: 55,
    });
    setSearchResult(res);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1fr) minmax(340px, 1.15fr)', gap: 14 }}>
      <section className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <span>
            <Cpu size={13} style={{ verticalAlign: -2 }} />{' '}
            {bi('FIPS 46-3 DES-56 Encryption & Local Exhaustive Search', 'FIPS 46-3 DES-56 加密与本地穷举剖析')}
          </span>
        </div>

        <div className="field-row">
          <label>{bi('English Challenge Plaintext (128B block-padded)', '英文明文（自动 128 字节填充）')}</label>
          <input className="sketch-input" value={sentence} onChange={(e) => setSentence(e.target.value)} />
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Cipher Mode', '分组模式')}</label>
            <select className="sketch-select" value={mode} onChange={(e) => setMode(e.target.value as DesCipherMode)}>
              <option value="CBC">DES-CBC (128B)</option>
              <option value="ECB">DES-ECB (128B)</option>
            </select>
          </div>
          <div className="field-row">
            <label>{bi('Unknown Trailing Key Bits', '未知尾位空间')}</label>
            <select
              className="sketch-select"
              value={unknownBits}
              onChange={(e) => {
                setUnknownBits(Number(e.target.value));
                setSearchResult(null);
              }}
            >
              <option value={10}>10-bit (1,024 keys)</option>
              <option value={12}>12-bit (4,096 keys)</option>
              <option value={14}>14-bit (16,384 keys)</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="sketch-btn sm"
            onClick={() => {
              setSecretOffset(Math.floor(Math.random() * keyspace));
              setSearchResult(null);
            }}
          >
            {bi('Randomize Secret Key', '随机生成秘密密钥')}
          </button>
          <button type="button" className="sketch-btn primary" style={{ flex: 1 }} onClick={handleRunSearch}>
            <Play size={13} /> {bi(`Search ${keyspace.toLocaleString()} Keys`, `本地穷举 ${keyspace.toLocaleString()} 密钥`)}
          </button>
        </div>

        <div className="mono-box selectable" style={{ fontSize: 10.5, wordBreak: 'break-all' }}>
          <div><b>Key Prefix (56b):</b> 0x{prefixHex} · <b>Actual Secret Key:</b> 0x{actualKey56Hex}</div>
          <div><b>Parity Key (64b):</b> 0x{toolkit.desKey56ToBytesHex(actualKey56Hex)}</div>
          <div style={{ marginTop: 4 }}><b>Ciphertext (128B Hex):</b> {ciphertextHex}</div>
        </div>
      </section>

      <section className="sketch-card teal-tint" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <span>{bi('Keyspace Search Results & English Scorer', '穷举结果与英文明文评分器')}</span>
          {searchResult && (
            <span className="tag teal">
              {Math.round((searchResult.tested / Math.max(1, searchResult.durationMs)) * 1000).toLocaleString()} keys/s
            </span>
          )}
        </div>

        {!searchResult ? (
          <div style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '20px 8px', textAlign: 'center' }}>
            {bi(
              'Click "Search Keys" to execute real FIPS 46-3 DES decryption with L1 printable-ASCII pruning and English frequency scoring.',
              '点击「本地穷举」运行真实 FIPS 46-3 DES 解密（含首块可打印 ASCII 剪枝与英文字频评分）。'
            )}
          </div>
        ) : (
          <div className="mono-box selectable" style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div>
              <b>Tested:</b> {searchResult.tested.toLocaleString()} keys in <b>{searchResult.durationMs} ms</b> ·{' '}
              <b>Sample Hash:</b> 0x{searchResult.sampleHash}
            </div>
            {searchResult.candidates.length === 0 ? (
              <div style={{ color: 'var(--amber)' }}>{bi('No high-scoring English candidates found.', '未命中高分英文候选。')}</div>
            ) : (
              searchResult.candidates.map((cand) => (
                <div
                  key={cand.key56Hex}
                  style={{
                    padding: 8,
                    borderRadius: 6,
                    border: '1.5px solid var(--teal)',
                    background: 'var(--paper-card)',
                  }}
                >
                  <div>
                    <b>Recovered Key56:</b> 0x{cand.key56Hex} · <b>Score:</b> {cand.score.toFixed(1)}
                  </div>
                  <div style={{ color: 'var(--teal)', marginTop: 4 }}>
                    <b>Plaintext:</b> {cand.plaintext.trim()}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
