import React from 'react';
import {
  HostNode,
  MediumType,
  MitmSession,
  NetworkLink,
  SubnetZone,
} from '../../engine/types';
import { MEDIUM_CATALOG } from '../../engine/catalog';
import { selectEffectiveLinkLoads, useSimRuntimeStore } from '../../store/simRuntimeStore';
import { useUiStore } from '../../store/uiStore';
import { useBi, useLocale } from '../../i18n';
import { localizeMediumLabel } from '../../i18n/catalogLabels';
import { CanvasTool } from '../../store/uiTypes';

export type LinkCurveMode = 'straight' | 'curved' | 'orthogonal';

export interface DrillScope {
  sub: SubnetZone;
  internalIds: Set<string>;
  externalPortalIds: Set<string>;
}

export function buildLinkPath(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  mode: LinkCurveMode,
  parallelIndex = 0,
  parallelTotal = 1
): { d: string; midX: number; midY: number } {
  const dx = bx - ax;
  const dy = by - ay;
  if (parallelTotal > 1) {
    // Canonicalize normal orientation so opposite-direction parallel links (A->B vs B->A) bend apart instead of overlapping
    const flip = ax > bx || (ax === bx && ay > by) ? -1 : 1;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = (-dy / dist) * flip;
    const ny = (dx / dist) * flip;
    const offset = (parallelIndex - (parallelTotal - 1) / 2) * 34;
    const cx = (ax + bx) / 2 + nx * offset;
    const cy = (ay + by) / 2 + ny * offset;
    return {
      d: `M ${ax} ${ay} Q ${cx} ${cy}, ${bx} ${by}`,
      midX: (ax + 2 * cx + bx) / 4,
      midY: (ay + 2 * cy + by) / 4,
    };
  }
  if (mode === 'straight') {
    return { d: `M ${ax} ${ay} L ${bx} ${by}`, midX: (ax + bx) / 2, midY: (ay + by) / 2 };
  }
  if (mode === 'orthogonal') {
    const mx = (ax + bx) / 2;
    return {
      d: `M ${ax} ${ay} L ${mx} ${ay} L ${mx} ${by} L ${bx} ${by}`,
      midX: mx,
      midY: (ay + by) / 2,
    };
  }
  const c1x = ax + dx * 0.4;
  const c1y = ay + dy * 0.08;
  const c2x = bx - dx * 0.4;
  const c2y = by - dy * 0.08;
  return {
    d: `M ${ax} ${ay} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${bx} ${by}`,
    midX: (ax + bx) / 2,
    midY: (ay + by) / 2,
  };
}

interface CanvasLinkLayerProps {
  visibleLinks: NetworkLink[];
  drillScope: DrillScope | null;
  nodeMap: Map<string, HostNode>;
  getRenderPos: (node: HostNode) => { x: number; y: number; hidden: boolean };
  selectedLinkId: string | null;
  curveMode: LinkCurveMode;
  showLinkLabels: boolean;
  lodCompact: boolean;
  tool: CanvasTool;
  connectFromId: string | null;
  connectMedium: MediumType;
  mouseWorld: { x: number; y: number };
  mitmSessions: MitmSession[];
  onLinkClick: (linkId: string) => void;
  onLinkContextMenu: (linkId: string, clientX: number, clientY: number) => void;
}

export const CanvasLinkLayer: React.FC<CanvasLinkLayerProps> = React.memo(
  ({
    visibleLinks,
    drillScope,
    nodeMap,
    getRenderPos,
    selectedLinkId,
    curveMode,
    showLinkLabels,
    lodCompact,
    tool,
    connectFromId,
    connectMedium,
    mouseWorld,
    mitmSessions,
    onLinkClick,
    onLinkContextMenu,
  }) => {
    const linkLoads = useSimRuntimeStore(selectEffectiveLinkLoads);
    const theme = useUiStore((s) => s.theme);
    const locale = useLocale();
    const bi = useBi();
    const connectOrigin = connectFromId ? nodeMap.get(connectFromId) : undefined;
    const pairGroups = new Map<string, string[]>();
    for (const l of visibleLinks) {
      const key = l.sourceId < l.targetId ? `${l.sourceId}|${l.targetId}` : `${l.targetId}|${l.sourceId}`;
      const arr = pairGroups.get(key) ?? [];
      arr.push(l.id);
      pairGroups.set(key, arr);
    }

    return (
      <>
        {visibleLinks.map((link) => {
          if (drillScope) {
            const sIn = drillScope.internalIds.has(link.sourceId);
            const tIn = drillScope.internalIds.has(link.targetId);
            if (!sIn && !tIn) return null;
          }
          const a = nodeMap.get(link.sourceId);
          const b = nodeMap.get(link.targetId);
          if (!a || !b) return null;
          const pa = getRenderPos(a);
          const pb = getRenderPos(b);
          if (pa.hidden && pb.hidden && a.cidr === b.cidr) return null;

          const meta = MEDIUM_CATALOG[link.medium];
          const isSel = selectedLinkId === link.id;
          const isStpBlocked = link.stpState === 'blocking';
          const loadTel = linkLoads[link.id];
          const hasTraffic = Boolean(loadTel && loadTel.utilization > 0.04 && !link.jammed && !isStpBlocked);
          const heatColor =
            !hasTraffic || !loadTel
              ? null
              : loadTel.utilization >= 0.9
                ? '#DC3F3F'
                : loadTel.utilization >= 0.6
                  ? '#D97706'
                  : '#168A76';
          const baseColor =
            theme === 'dark' && meta.color.toLowerCase() === '#242936' ? '#94a3b8' : meta.color;
          const strokeColor = link.jammed ? '#DC3F3F' : isStpBlocked ? '#D97706' : heatColor || baseColor;
          const strokeW = isSel
            ? 4.8
            : hasTraffic && loadTel
              ? Math.min(7.5, 3.2 + loadTel.utilization * 2.8)
              : meta.wireless
                ? 2.4
                : 3.2;
          const pairKey = link.sourceId < link.targetId ? `${link.sourceId}|${link.targetId}` : `${link.targetId}|${link.sourceId}`;
          const siblings = pairGroups.get(pairKey) ?? [link.id];
          const parallelIdx = siblings.indexOf(link.id);
          const { d, midX, midY } = buildLinkPath(pa.x, pa.y, pb.x, pb.y, curveMode, parallelIdx, siblings.length);

          const badgeText = link.jammed
            ? bi('⚡ JAMMED', '⚡ 断连/干扰')
            : isStpBlocked
              ? '⛔ STP BLK'
              : hasTraffic && loadTel
                ? `${Math.round(loadTel.loadMbps)}M (${Math.round(loadTel.utilization * 100)}%)${
                    loadTel.queueDropRate > 0 ? ` ${bi('DROP', '丢')}${Math.round(loadTel.queueDropRate * 100)}%` : ''
                  }`
                : link.rssiDbm !== undefined
                  ? `${link.medium.replace('_6', '').replace('_', ' ').toUpperCase()} ${link.rssiDbm}dBm`
                  : `${link.medium.replace('_', ' ').toUpperCase()}${link.portMode === 'trunk' ? ' 802.1Q' : ''}`;
          const badgeW = Math.max(84, badgeText.length * 6.3 + 14);

          return (
            <g
              key={link.id}
              onClick={(e) => {
                e.stopPropagation();
                if (!link.autoWireless) onLinkClick(link.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!link.autoWireless) onLinkContextMenu(link.id, e.clientX, e.clientY);
              }}
              style={{ cursor: link.autoWireless ? 'default' : 'pointer' }}
            >
              <title>
                {`${a.name}${link.sourceIfId ? `/${link.sourceIfId}` : ''} ↔ ${b.name}${link.targetIfId ? `/${link.targetIfId}` : ''}\n${bi('Medium:', '介质:')} ${localizeMediumLabel(link.medium, meta.label, locale)} | ${bi('Cap:', '带宽上限:')} ${link.capacityMbps ?? link.bandwidthMbps} Mbps | ${bi('Base RTT:', '基础延迟:')} ${link.latencyMs}ms${
                  loadTel
                    ? `\n${bi('Load:', '实时负载:')} ${loadTel.loadMbps} Mbps (${Math.round(loadTel.utilization * 100)}%) | ${bi('Queue:', '排队延迟:')} +${loadTel.extraLatencyMs}ms | ${bi('Tail Drop:', '尾丢包率:')} ${Math.round(loadTel.queueDropRate * 100)}%`
                    : ''
                }`}
              </title>
              <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
              {hasTraffic && loadTel && loadTel.utilization >= 0.85 && (
                <path
                  d={d}
                  fill="none"
                  stroke="#DC3F3F"
                  strokeWidth={strokeW + 6}
                  strokeOpacity={0.22}
                  strokeLinecap="round"
                />
              )}
              <path
                d={d}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeW}
                strokeDasharray={link.jammed || isStpBlocked ? '5,5' : meta.dash || undefined}
                strokeLinecap="round"
                strokeOpacity={isStpBlocked ? 0.52 : link.autoWireless ? 0.72 : 0.92}
              />
              {showLinkLabels && !lodCompact && (
                <g transform={`translate(${midX}, ${midY})`}>
                  <rect
                    x={-badgeW / 2}
                    y={-10}
                    width={badgeW}
                    height={19}
                    rx={6}
                    fill={
                      link.jammed || (hasTraffic && loadTel && loadTel.utilization >= 0.85)
                        ? 'var(--red-soft)'
                        : isStpBlocked || (hasTraffic && loadTel && loadTel.utilization >= 0.5)
                          ? 'var(--amber-soft)'
                          : hasTraffic
                            ? 'var(--teal-soft)'
                            : 'var(--paper-card)'
                    }
                    stroke={isSel ? 'var(--blue)' : heatColor || (isStpBlocked ? 'var(--amber)' : 'var(--border-ink)')}
                    strokeWidth={1.35}
                  />
                  <text
                    x={0}
                    y={3}
                    textAnchor="middle"
                    fontSize={9.2}
                    fontWeight={800}
                    fill={link.jammed ? 'var(--red)' : isStpBlocked ? 'var(--amber)' : strokeColor}
                    fontFamily="var(--font-mono)"
                  >
                    {badgeText}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {tool === 'connect' && connectOrigin && (
          <line
            x1={connectOrigin.x}
            y1={connectOrigin.y}
            x2={mouseWorld.x}
            y2={mouseWorld.y}
            stroke={MEDIUM_CATALOG[connectMedium].color}
            strokeWidth={3}
            strokeDasharray="6,4"
            style={{ pointerEvents: 'none' }}
          />
        )}

        {mitmSessions
          .filter((m) => m.active)
          .map((m) => {
            if (
              drillScope &&
              !drillScope.internalIds.has(m.attackerId) &&
              !drillScope.internalIds.has(m.victimId) &&
              !drillScope.internalIds.has(m.targetId)
            ) {
              return null;
            }
            const att = nodeMap.get(m.attackerId);
            const vic = nodeMap.get(m.victimId);
            const tgt = nodeMap.get(m.targetId);
            if (!att || !vic || !tgt) return null;
            return (
              <g key={m.id} style={{ pointerEvents: 'none' }}>
                <path
                  d={`M ${vic.x} ${vic.y} Q ${(vic.x + att.x) / 2} ${(vic.y + att.y) / 2 - 30} ${att.x} ${att.y} Q ${(att.x + tgt.x) / 2} ${(att.y + tgt.y) / 2 - 30} ${tgt.x} ${tgt.y}`}
                  fill="none"
                  stroke="#DC3F3F"
                  strokeWidth={3}
                  strokeDasharray="8,6"
                  className="mitm-arc"
                />
              </g>
            );
          })}
      </>
    );
  }
);
