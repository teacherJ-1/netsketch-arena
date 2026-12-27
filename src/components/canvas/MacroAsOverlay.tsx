import React from 'react';
import { Layers, ArrowRight } from 'lucide-react';
import { HostNode, LinkLoadTelemetry, NetworkLink, SubnetZone } from '../../engine/types';
import { useBi, useLocale } from '../../i18n';
import { getLocalizedSubnetName } from '../../i18n/detectLocale';

interface MacroAsOverlayProps {
  subnets: SubnetZone[];
  nodes: HostNode[];
  links: NetworkLink[];
  linkLoads: Record<string, LinkLoadTelemetry>;
  onDrillDown: (subnetId: string) => void;
  onExitMacro: () => void;
}

/**
 * Global AS / Sub-Canvas Macro Topology View:
 * Collapses every SubnetZone / Autonomous System into a crisp architectural Cloud Card
 * connected by aggregated inter-AS trunks with live congestion heatmaps and BGP policy tags.
 * Double-click (or click "钻入") any AS Card to zoom into its dedicated Sub-Canvas.
 */
export const MacroAsOverlay: React.FC<MacroAsOverlayProps> = ({
  subnets,
  nodes,
  links,
  linkLoads,
  onDrillDown,
  onExitMacro,
}) => {
  const locale = useLocale();
  const bi = useBi();
  const asCounts = new Map<number, number>();
  for (const s of subnets) {
    if (s.asNumber !== undefined) asCounts.set(s.asNumber, (asCounts.get(s.asNumber) ?? 0) + 1);
  }
  const claimedNodeIds = new Set<string>();
  const groups = subnets.map((sub, idx) => {
    const uniqueAs = sub.asNumber !== undefined && asCounts.get(sub.asNumber) === 1;
    const members = nodes.filter((n) => {
      if (claimedNodeIds.has(n.id)) return false;
      const matches =
        n.subnetId === sub.id ||
        n.cidr === sub.cidr ||
        (uniqueAs && n.asNumber === sub.asNumber);
      if (matches) claimedNodeIds.add(n.id);
      return matches;
    });
    const hasAnycast = members.some((m) => Boolean(m.anycastIp));
    const hasLeak = members.some((m) => m.bgpTable?.some((b) => b.leaked));
    const hasHijack = members.some((m) => m.bgpTable?.some((b) => b.hijacked && m.team !== 'red'));
    const cols = Math.max(2, Math.ceil(Math.sqrt(Math.max(1, subnets.length))));
    const gx = 155 + (idx % cols) * 390;
    const gy = 125 + Math.floor(idx / cols) * 235;
    return { sub, members, hasAnycast, hasLeak, hasHijack, x: gx, y: gy };
  });
  const gridCols = Math.max(2, Math.ceil(Math.sqrt(Math.max(1, subnets.length))));
  const gridRows = Math.max(1, Math.ceil(groups.length / gridCols));

  const nodeToGroup = new Map<string, (typeof groups)[number]>();
  for (const g of groups) {
    for (const m of g.members) {
      if (!nodeToGroup.has(m.id)) nodeToGroup.set(m.id, g);
    }
  }

  // Aggregate inter-AS links
  const edgeMap = new Map<
    string,
    {
      a: (typeof groups)[number];
      b: (typeof groups)[number];
      count: number;
      totalLoadMbps: number;
      totalCapMbps: number;
      maxUtil: number;
    }
  >();
  for (const l of links) {
    if (!l.active || l.jammed) continue;
    const ga = nodeToGroup.get(l.sourceId);
    const gb = nodeToGroup.get(l.targetId);
    if (!ga || !gb || ga.sub.id === gb.sub.id) continue;
    const key = [ga.sub.id, gb.sub.id].sort().join('::');
    const tel = linkLoads[l.id];
    const prev = edgeMap.get(key);
    const load = tel?.loadMbps ?? 0;
    const cap = tel?.capacityMbps ?? l.capacityMbps ?? l.bandwidthMbps;
    const util = tel?.utilization ?? 0;
    if (prev) {
      prev.count += 1;
      prev.totalLoadMbps += load;
      prev.totalCapMbps += cap;
      prev.maxUtil = Math.max(prev.maxUtil, util);
    } else {
      edgeMap.set(key, { a: ga, b: gb, count: 1, totalLoadMbps: load, totalCapMbps: cap, maxUtil: util });
    }
  }

  const edges = Array.from(edgeMap.values());

  return (
    <div
      data-testid="macro-as-overlay"
      style={{
        position: 'absolute',
        inset: 0,
        background: 'var(--canvas-hud-bg)',
        zIndex: 18,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'auto',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 14px',
          background: 'var(--paper-card)',
          borderBottom: '2px solid var(--border-ink)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{ fontWeight: 900, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <Layers size={15} /> 🌐 {bi('Global AS Backbone Macro View (Drill-Down)', '全球 AS 骨干宏观视图（分层钻取）')}
          </span>
          <span className="tag blue">{bi(`${groups.length} AS / VPCs`, `${groups.length} 个自治域 / VPC`)}</span>
          <span className="tag teal">{bi(`${edges.length} Inter-AS Trunks`, `${edges.length} 条跨 AS 聚合干线`)}</span>
          <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
            {bi('Double-click any AS card to drill into its sub-canvas', '双击任意 AS 卡片钻入内部精细子画布')}
          </span>
        </div>
        <button className="sketch-btn sm primary" onClick={onExitMacro}>
          {bi('Back to Flat View', '切回全景平面图')}
        </button>
      </div>

      <div
        style={{
          position: 'relative',
          flex: 1,
          minWidth: Math.max(760, gridCols * 390 + 40),
          minHeight: Math.max(480, gridRows * 235 + 110),
        }}
      >
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          {edges.map((e, i) => {
            const stroke = e.maxUtil >= 0.9 ? '#DC3F3F' : e.maxUtil >= 0.6 ? '#D97706' : '#168A76';
            const mx = (e.a.x + e.b.x) / 2;
            const my = (e.a.y + e.b.y) / 2;
            return (
              <g key={i}>
                <line
                  x1={e.a.x}
                  y1={e.a.y}
                  x2={e.b.x}
                  y2={e.b.y}
                  stroke={stroke}
                  strokeWidth={Math.min(8, 3 + e.count * 1.4)}
                  strokeLinecap="round"
                />
                <rect
                  x={mx - 62}
                  y={my - 11}
                  width={124}
                  height={22}
                  rx={7}
                  fill="var(--canvas-card-bg)"
                  stroke={stroke}
                  strokeWidth={1.6}
                />
                <text
                  x={mx}
                  y={my + 4}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={800}
                  fill="var(--ink)"
                  fontFamily="var(--font-mono)"
                >
                  {e.count}{bi('L', '链路')} · {Math.round(e.totalLoadMbps)}/{Math.round(e.totalCapMbps)}M
                </text>
              </g>
            );
          })}
        </svg>

        {groups.map((g) => (
          <div
            key={g.sub.id}
            data-testid={`macro-as-card-${g.sub.id}`}
            onDoubleClick={() => onDrillDown(g.sub.id)}
            style={{
              position: 'absolute',
              left: g.x - 112,
              top: g.y - 64,
              width: 224,
              padding: '10px 12px',
              background: 'var(--paper-card)',
              border: `2.5px solid ${g.sub.color}`,
              borderRadius: 14,
              boxShadow: 'var(--shadow-sm)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 900, fontSize: 12.5, color: g.sub.color }}>
                {g.sub.asNumber ? `AS${g.sub.asNumber}` : `VLAN ${g.sub.vlanId}`}
              </span>
              <span className="tag gray">
                {bi(
                  g.members.length === 1 ? '1 device' : `${g.members.length} devices`,
                  `${g.members.length} 台设备`
                )}
              </span>
            </div>
            <div style={{ fontWeight: 800, fontSize: 12.5 }}>{getLocalizedSubnetName(g.sub.name, locale)}</div>
            <div style={{ fontSize: 10.5, fontFamily: 'var(--font-mono)', color: 'var(--ink-muted)' }}>
              {g.sub.cidr}
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {g.hasAnycast && <span className="tag teal">🌐 Anycast</span>}
              {g.hasLeak && <span className="tag red">⚠️ {bi('Route Leak', '路由泄漏')}</span>}
              {g.hasHijack && <span className="tag red">🦊 {bi('BGP Hijack', 'BGP 劫持')}</span>}
            </div>
            <button
              className="sketch-btn sm primary"
              data-testid={`drilldown-as-btn-${g.sub.id}`}
              style={{ marginTop: 2, justifyContent: 'center' }}
              onClick={() => onDrillDown(g.sub.id)}
            >
              {bi('Drill Into Sub-Canvas', '钻入子画布')} <ArrowRight size={12} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
