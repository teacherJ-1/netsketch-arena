import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import type { CryptoRuntime } from '../../core';
import type { HostNode, TlsCertificate } from '../../engine/types';
import { SafeNumberInput } from '../../shared-ui';
import { useBi } from '../../i18n';

interface PkiSandboxTabProps {
  runtime: CryptoRuntime;
}

function makeDummyHost(overrides: Partial<HostNode>): HostNode {
  return {
    id: 'pki-host', name: 'Host', type: 'server', os: 'Linux 6.8', team: 'blue',
    x: 0, y: 0, ip: '10.0.0.1', cidr: '10.0.0.0/24', gateway: '10.0.0.254', mac: '02:00:00:00:00:01',
    subnetId: 's1', vlanId: 1, wirelessRadius: 0, cpuLoad: 12,
    defaultCrypto: 'tls13-aes-256-gcm', keyFingerprint: 'fp-pki-lab',
    daiEnabled: false, idsEnabled: false, ipsAutoBlock: false, honeypot: false,
    status: 'online', sniffing: false, services: [],
    firewallRules: [], routes: [], arpTable: [], dnsRecords: [], logs: [],
    ...overrides,
  };
}

export const PkiSandboxTab: React.FC<PkiSandboxTabProps> = ({ runtime }) => {
  const bi = useBi();
  const [subjectCn, setSubjectCn] = useState('*.corp.local');
  const [expectedHost, setExpectedHost] = useState('api.corp.local');
  const [issuerCaId, setIssuerCaId] = useState('corp-pki-root');
  const [currentTick, setCurrentTick] = useState(500);
  const [validFromTick, setValidFromTick] = useState(0);
  const [validToTick, setValidToTick] = useState(10000);
  const [revoked, setRevoked] = useState(false);
  const [pinEnabled, setPinEnabled] = useState(true);
  const [forgedMitmCert, setForgedMitmCert] = useState(false);

  const serverCert: TlsCertificate = useMemo(
    () => ({
      subjectCn,
      issuerCaId,
      validFromTick,
      validToTick,
      revoked,
      fingerprint: 'sha256:9f86d081884c7d659a2feaa0c55ad015',
      pinnedFingerprint: pinEnabled ? 'sha256:9f86d081884c7d659a2feaa0c55ad015' : undefined,
    }),
    [subjectCn, issuerCaId, validFromTick, validToTick, revoked, pinEnabled]
  );

  const presentedCert: TlsCertificate | undefined = useMemo(
    () =>
      forgedMitmCert
        ? {
            subjectCn,
            issuerCaId: 'corp-pki-root',
            validFromTick: 0,
            validToTick: 99999,
            revoked: false,
            fingerprint: 'sha256:deadbeef00000000forgedmitmcert99',
          }
        : undefined,
    [forgedMitmCert, subjectCn]
  );

  const result = useMemo(() => {
    const server = makeDummyHost({ id: 'pki-srv', name: 'TLS-Server', tlsCert: serverCert });
    const client = makeDummyHost({ id: 'pki-cli', name: 'TLS-Client', trustedCaIds: ['corp-pki-root'] });
    return runtime.verifyCertificate({ server, client, currentTick, expectedHost, presentedCert });
  }, [runtime, serverCert, currentTick, expectedHost, presentedCert]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1.2fr) minmax(300px, 1fr)', gap: 14 }}>
      <section className="sketch-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <span>
            <ShieldCheck size={13} style={{ verticalAlign: -2 }} />{' '}
            {bi('X.509 Certificate & RFC 6125 Hostname Sandbox', 'X.509 证书链与 RFC 6125 主机名匹配沙盒')}
          </span>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Certificate Subject CN', '证书 Subject CN')}</label>
            <input className="sketch-input" value={subjectCn} onChange={(e) => setSubjectCn(e.target.value)} />
          </div>
          <div className="field-row">
            <label>{bi('Client Requested Hostname', '客户端请求域名')}</label>
            <input className="sketch-input" value={expectedHost} onChange={(e) => setExpectedHost(e.target.value)} />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Issuer Root CA', '签发机构 Root CA')}</label>
            <select className="sketch-select" value={issuerCaId} onChange={(e) => setIssuerCaId(e.target.value)}>
              <option value="corp-pki-root">corp-pki-root (Trusted)</option>
              <option value="global-root-ca">global-root-ca (Trusted)</option>
              <option value="rogue-untrusted-ca">rogue-untrusted-ca (Untrusted)</option>
            </select>
          </div>
          <div className="field-row">
            <label>{bi('Current Verification Tick', '当前时钟 Tick')}</label>
            <SafeNumberInput value={currentTick} min={-100} max={99999} onCommit={setCurrentTick} />
          </div>
        </div>

        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Valid From Tick', '生效起始 Tick')}</label>
            <SafeNumberInput value={validFromTick} min={0} max={99999} onCommit={setValidFromTick} />
          </div>
          <div className="field-row">
            <label>{bi('Valid To Tick', '过期截止 Tick')}</label>
            <SafeNumberInput value={validToTick} min={0} max={99999} onCommit={setValidToTick} />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input type="checkbox" checked={pinEnabled} onChange={(e) => setPinEnabled(e.target.checked)} />
            {bi('Enforce Certificate Pinning', '启用证书固定 (Pinning)')}
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input type="checkbox" checked={revoked} onChange={(e) => setRevoked(e.target.checked)} />
            {bi('Revoke via CRL/OCSP', 'CRL/OCSP 吊销证书')}
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer', color: 'var(--red)', fontWeight: 700 }}>
            <input type="checkbox" checked={forgedMitmCert} onChange={(e) => setForgedMitmCert(e.target.checked)} />
            {bi('Attack: Present Forged MITM Cert', '攻击：MITM 冒充伪造证书')}
          </label>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="sketch-btn sm"
            onClick={() => {
              setSubjectCn('*.corp.local');
              setExpectedHost('sub.api.corp.local');
            }}
          >
            {bi('Test RFC 6125 Multi-Label Wildcard Reject', '测试 RFC 6125 多级通配符拒绝')}
          </button>
          <button
            type="button"
            className="sketch-btn sm"
            onClick={() => {
              setSubjectCn('*.corp.local');
              setExpectedHost('api.corp.local');
              setIssuerCaId('corp-pki-root');
              setRevoked(false);
              setForgedMitmCert(false);
              setCurrentTick(500);
            }}
          >
            {bi('Reset Valid Chain', '重置合法证书链')}
          </button>
        </div>
      </section>

      <section
        className={`sketch-card ${result.valid ? 'teal-tint' : 'red-tint'}`}
        style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 900, fontSize: 15, color: result.valid ? 'var(--teal)' : 'var(--red)' }}>
          {result.valid ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          {result.valid ? bi('PKI CHAIN VERIFIED (OK)', 'PKI 证书链校验通过') : `REJECTED (${result.code})`}
        </div>
        <div className="mono-box selectable" style={{ fontSize: 11.5 }}>
          <div><b>Code:</b> {result.code}</div>
          <div><b>Subject CN:</b> {subjectCn}</div>
          <div><b>Expected Host:</b> {expectedHost}</div>
          <div><b>Pinned FP:</b> {serverCert.pinnedFingerprint ?? '(disabled)'}</div>
          <div><b>Presented FP:</b> {presentedCert?.fingerprint ?? serverCert.fingerprint}</div>
          {result.reason && <div style={{ color: 'var(--red)', marginTop: 6 }}>{result.reason}</div>}
        </div>
      </section>
    </div>
  );
};
