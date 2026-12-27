import React, { useRef, useState } from 'react';
import { Download, KeyRound, Lock, ShieldCheck, Unlock, Upload } from 'lucide-react';
import {
  clearSealedChallengeRuntime,
  exportSealedBlueChallenge,
  getActiveSealedChallenge,
  loadSealedChallengeIntoRuntime,
  SealedChallengePackage,
  unlockSealedBlueChallenge,
  verifySealedFlagSubmission,
} from '../../engine/arena';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useProtocolStore } from '../../store/protocolStore';
import { useBi } from '../../i18n';

export const SealedChallengePanel: React.FC = () => {
  const bi = useBi();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('Enterprise Blue Defense Challenge');
  const [author, setAuthor] = useState('Blue-SecOps');
  const [description, setDescription] = useState('Zero-Knowledge sealed enterprise defense blueprint.');
  const [exportKey, setExportKey] = useState('');
  const [unlockKey, setUnlockKey] = useState('');
  const [flagInput, setFlagInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ tone: 'teal' | 'red'; text: string } | null>(null);
  const [activeChallenge, setActiveChallenge] = useState<SealedChallengePackage | null>(() => getActiveSealedChallenge());

  const handleExportSealed = () => {
    if (exportKey.trim().length < 6) {
      setStatusMsg({ tone: 'red', text: bi('Master key must be at least 6 characters.', '主密钥长度不能少于 6 位。') });
      return;
    }
    const topo = useTopologyStore.getState();
    const protoStore = useProtocolStore.getState();
    const pkg = exportSealedBlueChallenge({
      title,
      author,
      description,
      masterKey: exportKey,
      blueprint: {
        nodes: topo.nodes,
        links: topo.manualLinks,
        walls: topo.walls,
        subnets: topo.subnets,
        customProtocols: protoStore.customProtocols,
      },
    });
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pkg.challengeId.toLowerCase()}.nschallenge.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({
      tone: 'teal',
      text: bi(
        `Sealed ${pkg.challengeId} with Scrypt + XChaCha20-Poly1305! Share the file freely; nobody (not even the developer) can view Blue config without your Master Key.`,
        `已使用 Scrypt + XChaCha20-Poly1305 封存 ${pkg.challengeId}！可跨网自由分享；无主密钥时任何人（包括开发者）均无法解密查看蓝方配置。`
      ),
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    e.target.value = '';
    try {
      const parsed = JSON.parse(await f.text()) as SealedChallengePackage;
      if (parsed.format !== 'netsketch-sealed-challenge' || !loadSealedChallengeIntoRuntime(parsed)) {
        setStatusMsg({ tone: 'red', text: bi('Invalid or corrupted sealed challenge file.', '无效或已损坏的加密挑战包文件。') });
        return;
      }
      setActiveChallenge(parsed);
      const topo = useTopologyStore.getState();
      const session = useSessionStore.getState();
      topo.setSubnets(parsed.publicWorld.subnets);
      topo.setNodes(parsed.publicWorld.nodes);
      topo.setManualLinks(parsed.publicWorld.links);
      topo.setWalls([]);
      topo.bumpScenarioLoadKey();
      session.resetSession();
      setStatusMsg({
        tone: 'teal',
        text: bi(
          `Loaded Sealed Challenge "${parsed.title}" (${parsed.challengeId}). Blue defenses are encrypted & active in black-box mode!`,
          `已载入跨网加密挑战「${parsed.title}」(${parsed.challengeId})。蓝方策略已全加密隐藏并在黑盒引擎中实时生效！`
        ),
      });
    } catch {
      setStatusMsg({ tone: 'red', text: bi('Failed to parse sealed challenge JSON.', '解析加密挑战包失败。') });
    }
  };

  const handleUnlockWithMasterKey = () => {
    if (!activeChallenge) return;
    const res = unlockSealedBlueChallenge(activeChallenge, unlockKey);
    if (!res.ok) {
      setStatusMsg({ tone: 'red', text: bi('Master Key rejected (AEAD authentication failed). Blue config remains locked.', '主密钥核验失败（AEAD 认证未通过），蓝方配置保持加密锁定。') });
      return;
    }
    clearSealedChallengeRuntime();
    setActiveChallenge(null);
    const topo = useTopologyStore.getState();
    const protoStore = useProtocolStore.getState();
    topo.setSubnets(res.blueprint.subnets);
    topo.setNodes(res.blueprint.nodes.map((n) => ({ ...n, sealedBlue: false })));
    topo.setManualLinks(res.blueprint.links);
    topo.setWalls(res.blueprint.walls);
    if (res.blueprint.customProtocols.length > 0) protoStore.setCustomProtocols(res.blueprint.customProtocols);
    topo.bumpScenarioLoadKey();
    setUnlockKey('');
    setStatusMsg({
      tone: 'teal',
      text: bi('Master Key verified! Full Blue Team architecture decrypted and unlocked.', '主密钥核验通过！完整蓝方安全架构已解密还原。'),
    });
  };

  const handleVerifyFlag = () => {
    if (!activeChallenge) return;
    const matched = verifySealedFlagSubmission(activeChallenge, flagInput);
    setStatusMsg({
      tone: matched ? 'teal' : 'red',
      text: matched
        ? bi('FLAG VERIFIED! Defense breached — Blue configuration STILL remains encrypted without Master Key.', 'Flag 核验通过！红方成功突破防线（蓝方底层配置仍受主密钥严格加密保护，不会泄露）。')
        : bi('Incorrect Flag hash.', 'Flag 校验不匹配。'),
    });
  };

  return (
    <div className="stack-sm" data-testid="sealed-challenge-panel">
      {statusMsg && (
        <div className={`sketch-card ${statusMsg.tone === 'red' ? 'red-tint' : 'teal-tint'} text-xs`} style={{ fontWeight: 700 }}>
          {statusMsg.text}
        </div>
      )}

      {/* Export Sealed Blue Package */}
      <div className="sketch-card blue-tint stack-xs">
        <div className="row-between">
          <b className="row-xs">
            <Lock size={14} /> {bi('Export Cryptographically Sealed Blue Challenge (.nschallenge.json)', '导出跨网全加密蓝方对抗挑战包 (.nschallenge.json)')}
          </b>
          <span className="tag blue mono-xs">Scrypt + XChaCha20-Poly1305</span>
        </div>
        <div className="text-xs text-muted">
          {bi(
            'Blue architects harden the network, set a Master Key, and share this file across any network. Red Teams can attack the live black-box defense, but CANNOT view Blue configs even after breaching — only the Master Key unlocks the blueprint.',
            '蓝方预先完成企业安全布防并设定主密钥导出，可跨任何网络发送给红队盲测对抗；红方即使攻破防线也完全看不到蓝方具体配置，唯独核对主密钥方可解密查看！'
          )}
        </div>
        <div className="grid-2">
          <div className="field-row">
            <label>{bi('Challenge Title', '挑战名称')}</label>
            <input className="sketch-input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field-row">
            <label>{bi('Blue Architect / Org', '蓝方作者 / 团队')}</label>
            <input className="sketch-input" value={author} onChange={(e) => setAuthor(e.target.value)} />
          </div>
        </div>
        <div className="field-row">
          <label>{bi('Description (Public Briefing for Red Team)', '挑战简报（对红方公开）')}</label>
          <input className="sketch-input" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="row-xs">
          <input
            type="password"
            className="sketch-input"
            data-testid="sealed-export-key-input"
            value={exportKey}
            onChange={(e) => setExportKey(e.target.value)}
            placeholder={bi('Enter Master Passphrase (>= 6 chars, keep secret!)', '设置高强度主密钥（至少 6 位，请妥善保管！）')}
          />
          <button className="sketch-btn sm primary" data-testid="sealed-export-btn" onClick={handleExportSealed}>
            <Download size={12} /> {bi('Seal & Export', '加密封存导出')}
          </button>
        </div>
      </div>

      {/* Import & Play Sealed Challenge + Unlock */}
      <div className="sketch-card amber-tint stack-xs">
        <div className="row-between">
          <b className="row-xs">
            <Upload size={14} /> {bi('Load Cross-Network Sealed Challenge / Master Key Unlock', '导入跨网加密对抗包 / 主密钥核验解锁')}
          </b>
          <input ref={fileRef} type="file" accept=".json,.nschallenge.json" style={{ display: 'none' }} onChange={(e) => void handleImportFile(e)} />
          <button className="sketch-btn sm" onClick={() => fileRef.current?.click()}>
            <Upload size={12} /> {bi('Import .nschallenge.json', '导入加密挑战包')}
          </button>
        </div>

        {activeChallenge ? (
          <div className="stack-xs">
            <div className="row-between text-xs">
              <span>
                🔒 <b>{activeChallenge.title}</b> ({activeChallenge.challengeId}) — {bi('by', '作者')} {activeChallenge.author}
              </span>
              <span className="tag red">{bi('BLUE CONFIG LOCKED', '蓝方配置已锁定')}</span>
            </div>
            {activeChallenge.flagCommitment && (
              <div className="row-xs">
                <input
                  className="sketch-input mono-xs"
                  value={flagInput}
                  onChange={(e) => setFlagInput(e.target.value)}
                  placeholder="FLAG{...}"
                />
                <button className="sketch-btn sm teal" onClick={handleVerifyFlag}>
                  <ShieldCheck size={12} /> {bi('Verify Flag', '核验 Flag')}
                </button>
              </div>
            )}
            <div className="row-xs">
              <input
                type="password"
                className="sketch-input"
                data-testid="sealed-unlock-key-input"
                value={unlockKey}
                onChange={(e) => setUnlockKey(e.target.value)}
                placeholder={bi('Enter Master Key to decrypt Blue blueprint...', '输入蓝方主密钥以解密查看全部配置...')}
              />
              <button className="sketch-btn sm primary" data-testid="sealed-unlock-btn" onClick={handleUnlockWithMasterKey}>
                <Unlock size={12} /> {bi('Unlock Blueprint', '核验主密钥解锁')}
              </button>
            </div>
          </div>
        ) : (
          <div className="text-xs text-muted row-xs">
            <KeyRound size={12} /> {bi('No sealed challenge currently loaded.', '当前未载入加密对抗包。')}
          </div>
        )}
      </div>
    </div>
  );
};
