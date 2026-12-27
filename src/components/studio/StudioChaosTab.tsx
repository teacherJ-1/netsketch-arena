import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ScenarioTrigger, TrafficFlowSpec } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useSimRuntimeStore } from '../../store/simRuntimeStore';
import { useBi, useLocale } from '../../i18n';
import { getLocalizedFlowName, getLocalizedTriggerName } from '../../i18n/scenarioLabels';

interface StudioChaosTabProps {
  onUpsertFlow: (flow: TrafficFlowSpec) => void;
  onRemoveFlow: (flowId: string) => void;
}

type TriggerKind =
  | 'cut_link'
  | 'rtbh_blackhole'
  | 'soar_rtbh_on_util'
  | 'killchain_after_prev'
  | 'packet_match_callout';

export const StudioChaosTab: React.FC<StudioChaosTabProps> = ({ onUpsertFlow, onRemoveFlow }) => {
  const bi = useBi();
  const locale = useLocale();
  const nodes = useTopologyStore((s) => s.nodes);
  const links = useTopologyStore((s) => s.manualLinks);
  const triggers = useTopologyStore((s) => s.triggers);
  const flows = useTopologyStore((s) => s.flows);
  const setTriggers = useTopologyStore((s) => s.setTriggers);
  const setFlows = useTopologyStore((s) => s.setFlows);

  const firedTriggerIds = useSimRuntimeStore((s) => s.firedTriggerIds);
  const workerFlows = useSimRuntimeStore((s) => s.activeFlows);

  const displayFlows = useMemo(() => {
    const map = new Map<string, TrafficFlowSpec>();
    for (const f of flows) map.set(f.id, f);
    for (const wf of workerFlows) map.set(wf.id, wf);
    return Array.from(map.values());
  }, [flows, workerFlows]);

  const [flowSrcId, setFlowSrcId] = useState('');
  const [flowDstId, setFlowDstId] = useState('');
  const [flowRate, setFlowRate] = useState(600);
  const [trgTick, setTrgTick] = useState(40);
  const [trgLinkId, setTrgLinkId] = useState('');
  const [trgKind, setTrgKind] = useState<TriggerKind>('cut_link');
  const [trgPayloadMatch, setTrgPayloadMatch] = useState('/admin');

  const firstSrc = flowSrcId || nodes[0]?.id || '';
  const firstDst = flowDstId || nodes[nodes.length - 1]?.id || '';
  const firstLink = trgLinkId || links[0]?.id || '';

  const handleAddFlow = () => {
    if (!firstSrc || !firstDst || firstSrc === firstDst) return;
    const srcNode = nodes.find((n) => n.id === firstSrc);
    const dstNode = nodes.find((n) => n.id === firstDst);
    const nextFlow: TrafficFlowSpec = {
      id: `flow-${Date.now()}`,
      name: `${srcNode?.name || firstSrc} → ${dstNode?.name || firstDst} (${flowRate} Mbps)`,
      sourceIds: [firstSrc],
      targetId: firstDst,
      protocol: 'HTTPS',
      dstPort: 443,
      rateMbps: Math.max(10, Number(flowRate) || 100),
      crypto: 'tls13-aes-256-gcm',
      active: true,
    };
    setFlows((prev) => [...prev, nextFlow]);
    onUpsertFlow(nextFlow);
  };

  const handleAddTrigger = () => {
    const id = `trg-${Date.now()}`;
    const bgpSpeaker = nodes.find((n) => n.bgpEnabled || n.type === 'router') || nodes[0];
    const victim = nodes.find((n) => n.type === 'server') || nodes[nodes.length - 1];
    if (trgKind === 'cut_link' && firstLink) {
      setTriggers((prev) => [
        ...prev,
        {
          id,
          name: bi(`T+${trgTick} Cut Link ${firstLink}`, `T+${trgTick} 切断链路 ${firstLink}`),
          once: true,
          enabled: true,
          when: { type: 'at_tick', tick: Math.max(1, Number(trgTick) || 30) },
          actions: [{ type: 'set_link_active', linkId: firstLink, active: false }],
        },
      ]);
    } else if (trgKind === 'soar_rtbh_on_util' && firstLink && bgpSpeaker && victim) {
      setTriggers((prev) => [
        ...prev,
        {
          id,
          name: bi(
            `Blue SOAR: Auto RTBH 65535:666 when ${firstLink} util >90%`,
            `蓝队 SOAR：${firstLink} 负载 >90% 自动 RTBH 65535:666 黑洞清洗`
          ),
          once: true,
          enabled: true,
          when: { type: 'on_link_util_above', linkId: firstLink, threshold: 0.9 },
          actions: [
            {
              type: 'inject_bgp_announce',
              nodeId: bgpSpeaker.id,
              prefix: victim.cidr,
              asPath: [bgpSpeaker.asNumber || 65001],
              community: '65535:666',
            },
            {
              type: 'callout',
              nodeId: bgpSpeaker.id,
              text: bi('🛡️ SOAR Auto RTBH', '🛡️ SOAR 自动 RTBH 清洗'),
              tone: 'blue',
            },
          ],
        },
      ]);
    } else if (trgKind === 'killchain_after_prev' && triggers.length > 0 && victim) {
      const prevTrig = triggers[triggers.length - 1];
      const red = nodes.find((n) => n.type === 'red_attacker') ?? nodes[0];
      if (!prevTrig || !red) return;
      setTriggers((prev) => [
        ...prev,
        {
          id,
          name: bi(
            `Kill Chain: Flood +15 Ticks after "${prevTrig.name.slice(0, 12)}"`,
            `Kill Chain：在「${prevTrig.name.slice(0, 12)}」后 +15 Tick 自动洪泛`
          ),
          once: true,
          enabled: true,
          when: { type: 'on_trigger_fired', triggerId: prevTrig.id, delayTicks: 15 },
          actions: [
            {
              type: 'start_flow',
              sourceIds: [red.id],
              targetId: victim.id,
              protocol: 'TCP',
              dstPort: 443,
              rateMbps: 850,
              attackKind: 'syn_flood',
            },
            {
              type: 'callout',
              nodeId: red.id,
              text: bi('🦊 Stage-2 Chained Flood', '🦊 链式二阶段洪泛'),
              tone: 'red',
            },
          ],
        },
      ]);
    } else if (trgKind === 'packet_match_callout' && victim) {
      setTriggers((prev) => [
        ...prev,
        {
          id,
          name: bi(
            `Revoke cert & alert when payload matches "${trgPayloadMatch}"`,
            `报文命中 "${trgPayloadMatch}" 时自动吊销证书告警`
          ),
          once: true,
          enabled: true,
          when: { type: 'on_packet_match', payloadContains: trgPayloadMatch.trim() || '/admin' },
          actions: [
            { type: 'revoke_cert', nodeId: victim.id },
            {
              type: 'callout',
              nodeId: victim.id,
              text: bi(`🚨 Match ${trgPayloadMatch}`, `🚨 命中 ${trgPayloadMatch}`),
              tone: 'amber',
            },
          ],
        },
      ]);
    } else if (trgKind === 'rtbh_blackhole' && bgpSpeaker && victim) {
      const t: ScenarioTrigger = {
        id,
        name: bi(
          `T+${trgTick} Inject RTBH 65535:666 (${victim.cidr})`,
          `T+${trgTick} 注入 RTBH 65535:666 黑洞 (${victim.cidr})`
        ),
        once: true,
        enabled: true,
        when: { type: 'at_tick', tick: Math.max(1, Number(trgTick) || 30) },
        actions: [
          {
            type: 'inject_bgp_announce',
            nodeId: bgpSpeaker.id,
            prefix: victim.cidr,
            asPath: [bgpSpeaker.asNumber || 65001],
            community: '65535:666',
          },
          {
            type: 'callout',
            nodeId: bgpSpeaker.id,
            text: bi('🕳️ RTBH 65535:666 Scrub', '🕳️ RTBH 65535:666 清洗'),
            tone: 'blue',
          },
        ],
      };
      setTriggers((prev) => [...prev, t]);
    }
  };

  return (
    <div className="stack-md">
      <div className="sketch-card blue-tint">
        <div className="section-label">
          <span>
            {bi(
              'Continuous Bandwidth Flow Generator (Drives Link Congestion & TAIL_DROP)',
              '持续带宽流量发生器（实时驱动链路拥塞与 TAIL_DROP）'
            )}
          </span>
        </div>
        <div className="row-wrap" style={{ marginBottom: 8 }}>
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={firstSrc}
            onChange={(e) => setFlowSrcId(e.target.value)}
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {bi('Src:', '源:')} {n.name}
              </option>
            ))}
          </select>
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={firstDst}
            onChange={(e) => setFlowDstId(e.target.value)}
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {bi('Dst:', '目标:')} {n.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            className="sketch-input"
            style={{ width: 92 }}
            value={flowRate}
            onChange={(e) => setFlowRate(Number(e.target.value))}
            placeholder="Mbps"
          />
          <button className="sketch-btn sm primary" onClick={handleAddFlow}>
            <Plus size={12} /> {bi('Inject Flow', '注入流量')}
          </button>
        </div>
        {displayFlows.length === 0 ? (
          <div className="text-xs text-muted">
            {bi(
              'No active continuous flows. Add a high-bandwidth flow to watch live link heatmaps.',
              '当前无持续流量，添加高带宽流后链路将实时热力变色。'
            )}
          </div>
        ) : (
          <div className="stack-xs">
            {displayFlows.map((f) => (
              <div key={f.id} className="sub-row-card row-between">
                <span>
                  <b>{getLocalizedFlowName(f.id, f.name, locale)}</b> · {f.rateMbps} Mbps
                </span>
                <button
                  className="sketch-btn sm danger"
                  onClick={() => {
                    setFlows((prev) => prev.filter((x) => x.id !== f.id));
                    onRemoveFlow(f.id);
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sketch-card amber-tint">
        <div className="section-label">
          <span>
            {bi('Declarative Chaos Triggers, Kill Chain & Blue SOAR', '声明式混沌触发器、Kill Chain 与蓝队 SOAR')}
          </span>
        </div>
        <div className="row-wrap" style={{ marginBottom: 8 }}>
          <input
            type="number"
            className="sketch-input"
            style={{ width: 76 }}
            value={trgTick}
            onChange={(e) => setTrgTick(Number(e.target.value))}
            placeholder="Tick"
          />
          <select
            className="sketch-select"
            style={{ flex: 1 }}
            value={trgKind}
            onChange={(e) => setTrgKind(e.target.value as TriggerKind)}
          >
            <option value="cut_link">{bi('Timed: Cut Selected Link', '定时：切断指定链路')}</option>
            <option value="rtbh_blackhole">
              {bi('Timed: Inject BGP RTBH (65535:666)', '定时：注入 BGP RTBH (65535:666) 黑洞')}
            </option>
            <option value="soar_rtbh_on_util">
              {bi('Blue SOAR: Auto RTBH when Link >90%', '蓝队 SOAR：链路负载 >90% 自动 RTBH 黑洞')}
            </option>
            <option value="killchain_after_prev">
              {bi('Red Kill Chain: Delayed Flood after Prev Trigger', '红队 Kill Chain：前置触发器后延迟洪泛')}
            </option>
            <option value="packet_match_callout">
              {bi('Packet Payload Match Trigger', '报文内容命中触发（条件联动）')}
            </option>
          </select>
          {(trgKind === 'cut_link' || trgKind === 'soar_rtbh_on_util') && (
            <select
              className="sketch-select"
              style={{ flex: 1 }}
              value={firstLink}
              onChange={(e) => setTrgLinkId(e.target.value)}
            >
              {links.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id} ({l.sourceId}↔{l.targetId})
                </option>
              ))}
            </select>
          )}
          {trgKind === 'packet_match_callout' && (
            <input
              className="sketch-input"
              style={{ width: 120 }}
              value={trgPayloadMatch}
              onChange={(e) => setTrgPayloadMatch(e.target.value)}
              placeholder={bi('Payload keyword', '匹配载荷关键词')}
            />
          )}
          <button className="sketch-btn sm amber" onClick={handleAddTrigger}>
            <Plus size={12} /> {bi('Add Trigger', '添加触发器')}
          </button>
        </div>
        <div className="stack-xs">
          {triggers.map((t) => (
            <div key={t.id} className="sub-row-card row-between">
              <span>
                <b>{getLocalizedTriggerName(t.id, t.name, locale)}</b>{' '}
                {t.fired || firedTriggerIds.includes(t.id) ? (
                  <span className="tag teal">{bi('Fired', '已触发')}</span>
                ) : (
                  <span className="tag gray">{bi('Armed', '待命')}</span>
                )}
              </span>
              <button
                className="sketch-btn sm danger"
                onClick={() => setTriggers((prev) => prev.filter((x) => x.id !== t.id))}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
