import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Circle,
  FileText,
  GitBranch,
  Globe,
  PlayCircle,
  PlusCircle,
  ShieldCheck,
  Skull,
  Trash2,
} from 'lucide-react';
import {
  CUSTOM_RULE_TEMPLATES,
  CYBER_MISSIONS,
  evaluateCustomMission,
  MissionContext,
} from '../../engine/missions';
import { SCENARIO_PRESETS } from '../../engine/presets';
import { BgpHijackEvent, CustomMissionRule, CustomMissionSpec, ScenarioPreset } from '../../engine/types';
import { useBi, useLocale } from '../../i18n';
import {
  localizeCustomRuleTemplate,
  localizeDifficulty,
  localizeMission,
  localizeMissionObjective,
} from '../../i18n/catalogLabels';

interface MissionsPanelProps {
  ctx: MissionContext;
  activePresetId: string;
  bgpHijack: BgpHijackEvent | null;
  dnsPoisonActive: boolean;
  customMissions: CustomMissionSpec[];
  onSelectPreset: (preset: ScenarioPreset) => void;
  onTriggerOspfConverge: () => void;
  onTriggerBgpConverge: () => void;
  onToggleBgpHijack: () => void;
  onEnableRpkiAll: () => void;
  onToggleDnsPoison: () => void;
  onExportAuditReport: () => void;
  onAddCustomMission: (m: CustomMissionSpec) => void;
  onDeleteCustomMission: (id: string) => void;
}

export const MissionsPanel: React.FC<MissionsPanelProps> = ({
  ctx,
  activePresetId,
  bgpHijack,
  dnsPoisonActive,
  customMissions,
  onSelectPreset,
  onTriggerOspfConverge,
  onTriggerBgpConverge,
  onToggleBgpHijack,
  onEnableRpkiAll,
  onToggleDnsPoison,
  onExportAuditReport,
  onAddCustomMission,
  onDeleteCustomMission,
}) => {
  const locale = useLocale();
  const bi = useBi();
  const [editorOpen, setEditorOpen] = useState(false);
  const defaultTitle =
    locale === 'en-US' ? 'Custom Lab: Zero-Leak Compliance Audit' : '自定义关卡：企业零泄露合规验收';
  const defaultBrief =
    locale === 'en-US'
      ? 'Achieve target encryption coverage, zero plaintext leaks, and active RF or RPKI defense-in-depth.'
      : '确保全网加密率达标、零明文泄露，并部署物理或 RPKI 纵深防护。';
  const [mTitle, setMTitle] = useState(defaultTitle);
  const [mDiff, setMDiff] = useState<'入门' | '进阶' | '专家'>('进阶');
  const [mBrief, setMBrief] = useState(defaultBrief);

  useEffect(() => {
    setMTitle((prev) =>
      prev === 'Custom Lab: Zero-Leak Compliance Audit' || prev === '自定义关卡：企业零泄露合规验收'
        ? defaultTitle
        : prev
    );
    setMBrief((prev) =>
      prev ===
        'Achieve target encryption coverage, zero plaintext leaks, and active RF or RPKI defense-in-depth.' ||
      prev === '确保全网加密率达标、零明文泄露，并部署物理或 RPKI 纵深防护。'
        ? defaultBrief
        : prev
    );
  }, [defaultTitle, defaultBrief]);
  const [selectedRuleTypes, setSelectedRuleTypes] = useState<CustomMissionRule['type'][]>([
    'enc_rate_min',
    'zero_plaintext_leak',
    'rpki_enabled',
  ]);

  const totalNatCount = ctx.nodes.reduce((acc, n) => acc + (n.natTable?.length || 0), 0);
  const totalMacCount = ctx.nodes.reduce((acc, n) => acc + (n.macTable?.length || 0), 0);
  const hijackedCount = ctx.nodes.filter((n) =>
    n.bgpTable?.some((b) => b.hijacked && n.team !== 'red')
  ).length;

  const toggleRule = (t: CustomMissionRule['type']) => {
    setSelectedRuleTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleCreateMission = () => {
    if (!mTitle.trim() || selectedRuleTypes.length === 0) return;
    const rules: CustomMissionRule[] = selectedRuleTypes.map((t, i) => {
      const tmpl = CUSTOM_RULE_TEMPLATES.find((x) => x.type === t)!;
      return {
        id: `cr-${Date.now()}-${i}`,
        type: t,
        threshold: tmpl.defaultThreshold,
        label: localizeCustomRuleTemplate(t, tmpl.defaultLabel, locale),
      };
    });
    onAddCustomMission({
      id: `ugc-${Date.now()}`,
      title: mTitle.trim(),
      difficulty: mDiff,
      briefing: mBrief.trim(),
      rules,
    });
    setEditorOpen(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Internet BGP / OSPF / STP / DNSSEC Operations */}
      <div className="sketch-card teal-tint">
        <div className="section-label">
          <span>
            <Globe size={12} style={{ verticalAlign: -2 }} />{' '}
            {bi('Backbone Routing & Security Controls', '互联网骨干路由与安全控制')}
          </span>
          <span className="tag teal">BGP-4 + OSPF + STP</span>
        </div>

        <div className="mono-box" style={{ marginBottom: 8 }}>
          {bi('STP Root:', 'STP 根桥:')} <b>{ctx.stp.rootBridgeName}</b> (
          {bi(`Blocked ${ctx.stp.blockedLinkIds.length}`, `阻塞 ${ctx.stp.blockedLinkIds.length}`)}) | MAC:{' '}
          <b>{totalMacCount}</b> | NAT: <b>{totalNatCount}</b>
          <br />
          {bi('OSPF Conv:', 'OSPF 收敛:')} <b>{ctx.scores.ospfConvergences}</b> |{' '}
          {bi('BGP Updates:', 'BGP 更新:')} <b>{ctx.scores.bgpUpdates}</b> | {bi('CDN Hits:', 'CDN 命中:')}{' '}
          <b>{ctx.scores.cdnHits}</b>
          {hijackedCount > 0 && (
            <div style={{ color: 'var(--red)', fontWeight: 800 }}>
              {bi(
                `⚠️ Alert: ${hijackedCount} backbone router(s) are under BGP prefix hijack!`,
                `⚠️ 警报：${hijackedCount} 台骨干路由器正遭受 BGP 前缀劫持！`
              )}
            </div>
          )}
        </div>

        <div className="grid-2" style={{ gap: 5, marginBottom: 5 }}>
          <button className="sketch-btn sm teal" onClick={onTriggerOspfConverge}>
            <GitBranch size={12} /> {bi('OSPF LSA Converge', 'OSPF LSA 收敛')}
          </button>
          <button className="sketch-btn sm primary" onClick={onTriggerBgpConverge}>
            <Globe size={12} /> {bi('BGP Inter-AS Converge', 'BGP 跨 AS 收敛')}
          </button>
          <button
            className={`sketch-btn sm ${bgpHijack?.active ? 'danger' : 'amber'}`}
            onClick={onToggleBgpHijack}
          >
            <Skull size={12} />{' '}
            {bgpHijack?.active
              ? bi('Stop BGP Hijack', '停止 BGP 劫持')
              : bi('Launch BGP Hijack', '发起 BGP 前缀劫持')}
          </button>
          <button className="sketch-btn sm primary" onClick={onEnableRpkiAll}>
            <ShieldCheck size={12} /> {bi('Enable RPKI Everywhere', '开启全网 RPKI 防劫持')}
          </button>
          <button className={`sketch-btn sm ${dnsPoisonActive ? 'danger' : ''}`} onClick={onToggleDnsPoison}>
            ☠️{' '}
            {dnsPoisonActive
              ? bi('Stop DNS Poisoning', '关闭 DNS 投毒')
              : bi('Simulate DNS Poisoning', '模拟 DNS 缓存投毒')}
          </button>
          <button className="sketch-btn sm amber" onClick={onExportAuditReport}>
            <FileText size={12} /> {bi('Export Audit (.md)', '导出审计报告 (.md)')}
          </button>
        </div>
      </div>

      {/* UGC Custom Mission Editor */}
      <div className="sketch-card blue-tint">
        <div className="section-label">
          <span>
            {bi('✏️ Custom Mission Builder (Saved with Scenario)', '✏️ 自建闯关任务 (UGC 编辑器 · 随存档分享)')}
          </span>
          <button className="sketch-btn sm primary" onClick={() => setEditorOpen((v) => !v)}>
            <PlusCircle size={12} /> {editorOpen ? bi('Hide', '收起') : bi('New Lab', '新建关卡')}
          </button>
        </div>

        {editorOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
            <div className="grid-2">
              <input
                className="sketch-input"
                value={mTitle}
                onChange={(e) => setMTitle(e.target.value)}
                placeholder={bi('Mission title', '任务名称')}
              />
              <select
                className="sketch-select"
                value={mDiff}
                onChange={(e) => setMDiff(e.target.value as '入门' | '进阶' | '专家')}
              >
                <option value="入门">{bi('Level: Starter', '难度：入门')}</option>
                <option value="进阶">{bi('Level: Intermediate', '难度：进阶')}</option>
                <option value="专家">{bi('Level: Expert', '难度：专家')}</option>
              </select>
            </div>
            <input
              className="sketch-input"
              value={mBrief}
              onChange={(e) => setMBrief(e.target.value)}
              placeholder={bi('Brief mission description...', '简短任务背景说明...')}
            />
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-muted)' }}>
              {bi(
                `Select completion rules (${selectedRuleTypes.length} selected):`,
                `勾选通关判定条件 (${selectedRuleTypes.length} 条):`
              )}
            </div>
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 150, overflowY: 'auto' }}
            >
              {CUSTOM_RULE_TEMPLATES.map((t) => (
                <label
                  key={t.type}
                  style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={selectedRuleTypes.includes(t.type)}
                    onChange={() => toggleRule(t.type)}
                  />
                  {localizeCustomRuleTemplate(t.type, t.defaultLabel, locale)}
                </label>
              ))}
            </div>
            <button
              className="sketch-btn sm teal"
              disabled={!mTitle.trim() || selectedRuleTypes.length === 0}
              onClick={handleCreateMission}
            >
              {bi('Save Custom Lab to Scenario', '保存自定义关卡到当前场景')}
            </button>
          </div>
        )}

        {customMissions.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {customMissions.map((cm) => {
              const objs = evaluateCustomMission(cm, ctx);
              const doneCount = objs.filter((o) => o.done).length;
              const allDone = doneCount === objs.length;
              return (
                <div
                  key={cm.id}
                  className={`sketch-card ${allDone ? 'teal-tint' : ''}`}
                  style={{ background: allDone ? undefined : 'var(--paper-card)' }}
                >
                  <div
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}
                  >
                    <b style={{ fontSize: 12 }}>⭐ {cm.title}</b>
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <span className={`tag ${allDone ? 'teal' : 'blue'}`}>
                        {allDone ? bi('Cleared', '已通关') : `${doneCount}/${objs.length}`}
                      </span>
                      <button
                        className="sketch-btn sm"
                        style={{ padding: '1px 4px' }}
                        onClick={() => onDeleteCustomMission(cm.id)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>{cm.briefing}</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 5 }}>
                    {objs.map((o) => (
                      <div key={o.id} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
                        {o.done ? (
                          <CheckCircle2 size={13} color="var(--teal)" />
                        ) : (
                          <Circle size={13} color="#9ca3af" />
                        )}
                        <span style={{ textDecoration: o.done ? 'line-through' : 'none' }}>{o.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Built-in Cyber Range Missions */}
      <div className="section-label">
        <span>
          <Award size={12} style={{ verticalAlign: -2 }} />{' '}
          {bi('Built-in Red-Blue Cyber Labs', '内置红蓝实战关卡')} ({CYBER_MISSIONS.length})
        </span>
      </div>

      {CYBER_MISSIONS.map((m) => {
        const objs = m.evaluate(ctx);
        const doneCount = objs.filter((o) => o.done).length;
        const allDone = doneCount === objs.length;
        const isCurrentPreset = activePresetId === m.presetId;
        const localizedMission = localizeMission(m.id, { title: m.title, briefing: m.briefing }, locale);

        return (
          <div
            key={m.id}
            className={`sketch-card ${allDone ? 'teal-tint' : isCurrentPreset ? 'amber-tint' : ''}`}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div style={{ fontWeight: 900, fontSize: 12 }}>{localizedMission.title}</div>
              <span className={`tag ${allDone ? 'teal' : m.difficulty === '专家' ? 'red' : 'blue'}`}>
                {allDone
                  ? bi('Cleared', '已通关')
                  : `${doneCount}/${objs.length} · ${localizeDifficulty(m.difficulty, locale)}`}
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 3, lineHeight: 1.38 }}>
              {localizedMission.briefing}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
              {objs.map((o) => {
                const locObj = localizeMissionObjective(m.id, o.id, { label: o.label, hint: o.hint }, locale);
                return (
                  <div key={o.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 5, fontSize: 11 }}>
                    {o.done ? (
                      <CheckCircle2 size={13} style={{ flexShrink: 0, marginTop: 1, color: 'var(--teal)' }} />
                    ) : (
                      <Circle size={13} style={{ flexShrink: 0, marginTop: 1, color: '#9ca3af' }} />
                    )}
                    <div>
                      <div
                        style={{
                          fontWeight: o.done ? 800 : 600,
                          textDecoration: o.done ? 'line-through' : 'none',
                        }}
                      >
                        {locObj.label}
                      </div>
                      {!o.done && (
                        <div style={{ fontSize: 10.2, color: 'var(--ink-muted)' }}>
                          {bi('Hint:', '提示:')} {locObj.hint}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {!isCurrentPreset && (
              <button
                className="sketch-btn sm primary"
                style={{ width: '100%', marginTop: 6 }}
                onClick={() => {
                  const targetPreset = SCENARIO_PRESETS.find((p) => p.id === m.presetId);
                  if (targetPreset) onSelectPreset(targetPreset);
                }}
              >
                <PlayCircle size={12} /> {bi('Load Recommended Scenario', '载入本关卡推荐场景')}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
