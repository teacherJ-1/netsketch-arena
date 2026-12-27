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
import {
  MODERN_INTERNET_PROTOCOLS,
  PROTOCOL_CATALOG,
  VPN_CIRCUMVENTION_PROTOCOLS,
} from '../../engine/protocols/protocolCatalog';
import { useProtocolStore } from '../../store/protocolStore';
import { useBi, useT } from '../../i18n';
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
  const bi = useBi();
  const locale = useUiStore((s) => s.locale);
  const customProtocols = useProtocolStore((s) => s.customProtocols);
  const activeCustomProtocolId = useProtocolStore((s) => s.activeCustomProtocolId);
  const activeCustom =
    customProtocols.find((p) => p.id === activeCustomProtocolId) ?? customProtocols[0];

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
                if (next === 'CUSTOM' && activeCustom) {
                  onChangeDstPort(activeCustom.defaultPort);
                  onChangeCrypto(activeCustom.cipher);
                  return;
                }
                const spec = PROTOCOL_CATALOG[next];
                if (spec) {
                  onChangeDstPort(spec.defaultPort);
                  onChangeCrypto(spec.defaultCrypto);
                } else {
                  const found = APP_PROTOCOLS.find((p) => p.id === next);
                  if (found) onChangeDstPort(found.defaultPort);
                }
              }}
            >
              <optgroup label={bi('Classic & Core Protocols', '经典基础协议')}>
                {APP_PROTOCOLS.filter((p) => p.id !== 'CUSTOM').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} ({p.layer} · :{p.defaultPort})
                  </option>
                ))}
              </optgroup>
              <optgroup label={bi('VPN / Tunnel / Circumvention', 'VPN 加密隧道与突破 DPI 协议')}>
                {VPN_CIRCUMVENTION_PROTOCOLS.map((id) => {
                  const p = PROTOCOL_CATALOG[id];
                  return (
                    <option key={id} value={id}>
                      {p.label} (:{p.defaultPort})
                    </option>
                  );
                })}
              </optgroup>
              <optgroup label={bi('Modern Web / Enterprise / Overlay', '现代互联网、企业域控与叠加网')}>
                {MODERN_INTERNET_PROTOCOLS.map((id) => {
                  const p = PROTOCOL_CATALOG[id];
                  return (
                    <option key={id} value={id}>
                      {p.label} (:{p.defaultPort})
                    </option>
                  );
                })}
              </optgroup>
              <optgroup label={bi('User Custom Protocol Forge', '自定义协议工坊')}>
                <option value="CUSTOM">
                  CUSTOM · {activeCustom?.name ?? 'Custom Protocol'} (:{activeCustom?.defaultPort ?? 443})
                </option>
              </optgroup>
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
