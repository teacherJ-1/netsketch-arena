import React, { useEffect, useRef, useState } from 'react';
import { Cpu, KeyRound, RotateCcw, ShieldCheck } from 'lucide-react';
import { CryptoRuntime, type CryptoRuntimeTelemetry } from '../../core';
import type { SealedWireEnvelope } from '../../engine/cryptoEngine';
import { WorkspaceHeader } from '../../shared-ui';
import { useBi } from '../../i18n';
import type { WorkspaceProps } from '../catalog';
import { CryptoWireLabTab } from './CryptoWireLabTab';
import { PkiSandboxTab } from './PkiSandboxTab';
import { DesAnatomyTab } from './DesAnatomyTab';

type CryptoLabTab = 'wire' | 'pki' | 'des';

export const CryptoLabWorkspace: React.FC<WorkspaceProps> = ({
  onBackToHub,
  onOpenDiagnostics,
  pendingArtifact,
  onConsumeArtifact,
}) => {
  const bi = useBi();
  const runtimeRef = useRef<CryptoRuntime | null>(null);
  if (!runtimeRef.current) {
    runtimeRef.current = new CryptoRuntime('workspace-crypto-lab');
  }
  const runtime = runtimeRef.current;

  const [activeTab, setActiveTab] = useState<CryptoLabTab>('wire');
  const [telemetry, setTelemetry] = useState<CryptoRuntimeTelemetry>(() => runtime.getTelemetry());
  const [importedEnvelope, setImportedEnvelope] = useState<SealedWireEnvelope | null>(null);

  useEffect(() => {
    if (pendingArtifact?.kind === 'crypto-envelope') {
      setImportedEnvelope(structuredClone(pendingArtifact.payload));
      setActiveTab('wire');
      onConsumeArtifact();
    }
  }, [pendingArtifact, onConsumeArtifact]);

  useEffect(
    () => () => {
      runtimeRef.current?.dispose();
      runtimeRef.current = null;
    },
    []
  );

  const handleResetRuntime = () => {
    runtime.reset();
    setTelemetry(runtime.getTelemetry());
  };

  return (
    <div
      data-testid="workspace-crypto-lab"
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--paper-bg)',
        color: 'var(--ink)',
      }}
    >
      <WorkspaceHeader
        title={bi('Cryptography & PKI Lab', '真实密码学与 PKI 实验室')}
        subtitle={bi('Isolated CryptoRuntime · 15 Real Suites · RFC 6125 PKI · DES-56', '独立 CryptoRuntime 实例 · 15 套真实原语 · 证书链 · DES 破译')}
        badge="CRYPTO"
        badgeTone="amber"
        icon={<KeyRound size={18} color="var(--amber)" />}
        onBackToHub={onBackToHub}
        onOpenDiagnostics={onOpenDiagnostics}
        center={
          <div style={{ display: 'flex', gap: 5 }}>
            <button
              type="button"
              className={`sketch-btn sm ${activeTab === 'wire' ? 'primary' : ''}`}
              onClick={() => setActiveTab('wire')}
            >
              <KeyRound size={12} /> {bi('Wire Seal & Tamper', '三阶段封包与篡改')}
            </button>
            <button
              type="button"
              className={`sketch-btn sm ${activeTab === 'pki' ? 'primary' : ''}`}
              onClick={() => setActiveTab('pki')}
            >
              <ShieldCheck size={12} /> {bi('PKI & Cert Pinning', 'PKI 证书链')}
            </button>
            <button
              type="button"
              className={`sketch-btn sm ${activeTab === 'des' ? 'primary' : ''}`}
              onClick={() => setActiveTab('des')}
            >
              <Cpu size={12} /> {bi('DES-56 Anatomy', 'DES-56 破译剖析')}
            </button>
          </div>
        }
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="tag blue">{bi('Sealed', '封包')} {telemetry.sealedCount}</span>
            <span className="tag teal">{bi('Verified', '通过')} {telemetry.verifiedOkCount}</span>
            <span className="tag red">{bi('Caught', '拦截')} {telemetry.tamperCaughtCount + telemetry.replayBlockedCount}</span>
            <button type="button" className="sketch-btn sm" onClick={handleResetRuntime} title={bi('Reset CryptoRuntime state', '重置密码学运行时状态')}>
              <RotateCcw size={12} />
            </button>
          </div>
        }
      />

      <main style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
        <div style={{ maxWidth: 1380, margin: '0 auto' }}>
          {activeTab === 'wire' && (
            <CryptoWireLabTab
              runtime={runtime}
              initialEnvelope={importedEnvelope}
              onTelemetryChange={setTelemetry}
            />
          )}
          {activeTab === 'pki' && <PkiSandboxTab runtime={runtime} />}
          {activeTab === 'des' && <DesAnatomyTab />}
        </div>
      </main>
    </div>
  );
};

export default CryptoLabWorkspace;
