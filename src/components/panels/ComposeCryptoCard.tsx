import React from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { AppProtocol, CryptoAlgorithm, HashAlgo, MediumType, SignatureMode } from '../../engine/types';
import {
  APP_PROTOCOLS,
  CRYPTO_CATALOG,
  HASH_CATALOG,
  MEDIUM_CATALOG,
  SIGNATURE_CATALOG,
} from '../../engine/catalog';
import { useT } from '../../i18n';
import { localizeCryptoName } from '../../i18n/catalogLabels';
import { useUiStore } from '../../store/uiStore';

interface ComposeTransportAndCryptoProps {
  protocol: AppProtocol;
  onChangeProtocol: (next: AppProtocol) => void;
  dstPort: number;
  onChangeDstPort: (port: number) => void;
  preferredMedium: MediumType | 'auto';
  onChangePreferredMedium: (medium: MediumType | 'auto') => void;
  crypto: CryptoAlgorithm;
  onChangeCrypto: (algo: CryptoAlgorithm) => void;
  signatureMode: SignatureMode;
  onChangeSignatureMode: (sig: SignatureMode) => void;
  hashAlgo: HashAlgo;
  onChangeHashAlgo: (hash: HashAlgo) => void;
}

export const ComposeTransportAndCrypto: React.FC<ComposeTransportAndCryptoProps> = ({
  protocol,
  onChangeProtocol,
  dstPort,
  onChangeDstPort,
  preferredMedium,
  onChangePreferredMedium,
  crypto,
  onChangeCrypto,
  signatureMode,
  onChangeSignatureMode,
  hashAlgo,
  onChangeHashAlgo,
}) => {
  const cryptoMeta = CRYPTO_CATALOG[crypto];
  const t = useT();
  const locale = useUiStore((s) => s.locale);

  return (
    <>
      <div className="sketch-card">
        <div className="section-label">
          <span>{t.composeTransportTitle}</span>
        </div>
        <div className="grid-2" style={{ marginBottom: 6 }}>
          <div className="field-row">
            <label>{t.composeProtocol}</label>
            <select
              className="sketch-select"
              value={protocol}
              onChange={(e) => {
                const next = e.target.value as AppProtocol;
                onChangeProtocol(next);
                const found = APP_PROTOCOLS.find((p) => p.id === next);
                if (found) onChangeDstPort(found.defaultPort);
                if (next === 'HTTP') onChangeCrypto('none');
                if (next === 'HTTPS') onChangeCrypto('tls13-aes-256-gcm');
              }}
            >
              {APP_PROTOCOLS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} ({p.layer} · :{p.defaultPort})
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>{t.composePort}</label>
            <input
              type="number"
              className="sketch-input"
              value={dstPort}
              min={0}
              max={65535}
              onChange={(e) => onChangeDstPort(Number(e.target.value) || 0)}
            />
          </div>
        </div>

        <div className="field-row">
          <label>{t.composePrefMedium}</label>
          <select
            className="sketch-select"
            value={preferredMedium}
            onChange={(e) => onChangePreferredMedium(e.target.value as MediumType | 'auto')}
          >
            <option value="auto">{t.composeAutoRoute}</option>
            {Object.values(MEDIUM_CATALOG).map((m) => (
              <option key={m.type} value={m.type}>
                {locale === 'en-US' ? `Prefer ${m.standard}` : `优先走 ${m.label}`}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={`sketch-card ${crypto === 'none' ? 'amber-tint' : 'teal-tint'}`}>
        <div className="section-label">
          <span>{t.composeCryptoTitle}</span>
          {crypto === 'none' ? (
            <span className="tag red">
              <ShieldAlert size={11} /> {t.composePlainRisk}
            </span>
          ) : (
            <span className="tag teal">
              <ShieldCheck size={11} /> {cryptoMeta.keyBits}-bit
            </span>
          )}
        </div>

        <div className="field-row" style={{ marginBottom: 6 }}>
          <label>{t.composeCipher}</label>
          <select
            className="sketch-select"
            value={crypto}
            onChange={(e) => onChangeCrypto(e.target.value as CryptoAlgorithm)}
          >
            {Object.values(CRYPTO_CATALOG).map((c) => (
              <option key={c.id} value={c.id}>
                {locale === 'en-US'
                  ? `${localizeCryptoName(c, locale)} (${c.standard})`
                  : `[${c.category}] ${c.name}`}
              </option>
            ))}
          </select>
        </div>

        <div className="grid-2" style={{ marginBottom: 6 }}>
          <div className="field-row">
            <label>{t.composeSignature}</label>
            <select
              className="sketch-select"
              value={signatureMode}
              onChange={(e) => onChangeSignatureMode(e.target.value as SignatureMode)}
            >
              {Object.entries(SIGNATURE_CATALOG).map(([k, v]) => (
                <option key={k} value={k}>
                  {locale === 'en-US' ? `${k} (${v.standard})` : v.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field-row">
            <label>{t.composeHash}</label>
            <select
              className="sketch-select"
              value={hashAlgo}
              onChange={(e) => onChangeHashAlgo(e.target.value as HashAlgo)}
            >
              {Object.entries(HASH_CATALOG).map(([k, v]) => (
                <option key={k} value={k}>
                  {locale === 'en-US' ? `${k.toUpperCase()} (${v.bits}b)` : v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ fontSize: 11, color: 'var(--ink-muted)', lineHeight: 1.38 }}>
          <b>{cryptoMeta.standard}</b>
          {locale === 'zh-CN' ? ` — ${cryptoMeta.summary}` : ` · ${cryptoMeta.keyBits}-bit`}
        </div>
      </div>
    </>
  );
};
