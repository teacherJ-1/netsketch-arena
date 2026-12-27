import React from 'react';
import { HostNode, StpSummary } from '../../engine/types';
import { DEVICE_CATALOG } from '../../engine/catalog';
import { NodeCallout } from '../../store/sessionStore';
import { useBi, useLocale } from '../../i18n';
import { getLocalizedCalloutText } from '../../i18n/scenarioLabels';
import { CanvasTool } from '../layout/DevicePalette';
import { CollapsedSubnetAnchor } from './CanvasGridAndSubnets';
import { DrillScope } from './CanvasLinkLayer';

interface CanvasNodeLayerProps {
  visibleNodes: HostNode[];
  collapsedCidrAnchor: Map<string, CollapsedSubnetAnchor>;
  drillScope: DrillScope | null;
  selectedNodeId: string | null;
  selectedNodeIds: string[];
  connectFromId: string | null;
  stp: StpSummary;
  spaceHeld: boolean;
  tool: CanvasTool;
  callouts: NodeCallout[];
  nodeMap: Map<string, HostNode>;
  getRenderPos: (node: HostNode) => { x: number; y: number; hidden: boolean };
  marqueeDraft: { x1: number; y1: number; x2: number; y2: number } | null;
  viewScale: number;
  lodCompact?: boolean;
  onNodeMouseDown: (e: React.MouseEvent, node: HostNode) => void;
  onNodeContextMenu: (node: HostNode, clientX: number, clientY: number) => void;
}

export const CanvasNodeLayer: React.FC<CanvasNodeLayerProps> = React.memo(
  ({
    visibleNodes,
    collapsedCidrAnchor,
    drillScope,
    selectedNodeId,
    selectedNodeIds,
    connectFromId,
    stp,
    spaceHeld,
    tool,
    callouts,
    nodeMap,
    getRenderPos,
    marqueeDraft,
    viewScale,
    lodCompact = false,
    onNodeMouseDown,
    onNodeContextMenu,
  }) => {
    const bi = useBi();
    const locale = useLocale();
    const nodeCursor = spaceHeld
      ? 'grab'
      : tool === 'connect'
        ? 'pointer'
        : tool === 'wall'
          ? 'crosshair'
          : 'grab';

    return (
      <>
        {visibleNodes.map((node) => {
          if (collapsedCidrAnchor.has(node.cidr)) return null;
          if (
            drillScope &&
            !drillScope.internalIds.has(node.id) &&
            !drillScope.externalPortalIds.has(node.id)
          ) {
            return null;
          }
          const isExternalPortal = Boolean(drillScope && drillScope.externalPortalIds.has(node.id));
          const meta = DEVICE_CATALOG[node.type];
          const isSel = selectedNodeId === node.id || selectedNodeIds.includes(node.id);
          const isConnectStart = connectFromId === node.id;
          const hasPoisonedArp = node.arpTable.some((a) => a.type === 'poisoned');
          const hasBgpHijack = node.bgpTable?.some((b) => b.hijacked && node.team !== 'red');
          const isStpRoot = stp.rootBridgeId === node.id && node.type === 'switch';

          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              onMouseDown={(e) => onNodeMouseDown(e, node)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onNodeContextMenu(node, e.clientX, e.clientY);
              }}
              style={{ cursor: nodeCursor }}
            >
              {(isSel ||
                isConnectStart ||
                node.status === 'under_attack' ||
                node.status === 'quarantined' ||
                hasBgpHijack) && (
                <circle
                  cx={0}
                  cy={0}
                  r={41}
                  fill={
                    node.status === 'quarantined' || node.status === 'under_attack' || hasBgpHijack
                      ? 'rgba(220,63,63,0.16)'
                      : isSel
                        ? 'rgba(37,99,235,0.15)'
                        : 'rgba(212,130,21,0.18)'
                  }
                  stroke={
                    node.status === 'under_attack' || node.status === 'quarantined' || hasBgpHijack
                      ? '#DC3F3F'
                      : isSel
                        ? '#2563EB'
                        : '#D48215'
                  }
                  strokeWidth={2.5}
                  strokeDasharray={isSel ? undefined : '5,4'}
                />
              )}

              <image
                href={meta.iconPath}
                x={-33}
                y={-34}
                width={66}
                height={66}
                opacity={node.status === 'quarantined' || node.status === 'offline' ? 0.45 : 1}
                filter={lodCompact ? undefined : 'url(#sketchShadow)'}
              />

              <g transform="translate(20, -32)">
                {isStpRoot && (
                  <g transform="translate(-20, -4)">
                    <circle r={9.5} fill="#FEF4E2" stroke="#D97706" strokeWidth={1.6} />
                    <text y={3.5} textAnchor="middle" fontSize={10}>
                      👑
                    </text>
                  </g>
                )}
                {(node.daiEnabled || node.rpkiEnabled) && (
                  <g transform="translate(0, 0)">
                    <circle r={9} fill="#E8F0FE" stroke="#242936" strokeWidth={1.5} />
                    <text y={3.5} textAnchor="middle" fontSize={10}>
                      🛡️
                    </text>
                  </g>
                )}
                {node.defaultCrypto !== 'none' && (
                  <g transform={`translate(${node.daiEnabled || node.rpkiEnabled ? 17 : 0}, 0)`}>
                    <circle r={9} fill="#E4F6F2" stroke="#242936" strokeWidth={1.5} />
                    <text y={3.5} textAnchor="middle" fontSize={9.5}>
                      🔒
                    </text>
                  </g>
                )}
                {(hasPoisonedArp || hasBgpHijack) && (
                  <g transform="translate(-44, 0)">
                    <circle r={9.5} fill="#FDEAEA" stroke="#DC3F3F" strokeWidth={1.6} />
                    <text y={3.5} textAnchor="middle" fontSize={10}>
                      ⚠️
                    </text>
                  </g>
                )}
                {node.honeypot && (
                  <g transform="translate(-44, 18)">
                    <circle r={9} fill="#FEF4E2" stroke="#D48215" strokeWidth={1.5} />
                    <text y={3.5} textAnchor="middle" fontSize={10}>
                      🍯
                    </text>
                  </g>
                )}
              </g>

              {node.status === 'quarantined' && (
                <g transform="rotate(-12)">
                  <rect
                    x={-34}
                    y={-11}
                    width={68}
                    height={20}
                    rx={4}
                    fill="var(--red-soft)"
                    stroke="var(--red)"
                    strokeWidth={2}
                  />
                  <text x={0} y={3} textAnchor="middle" fontSize={10} fontWeight={900} fill="var(--red)">
                    {bi('ISOLATED', '已隔离')}
                  </text>
                </g>
              )}

              <g transform="translate(0, 38)">
                <rect
                  x={-62}
                  y={-8}
                  width={124}
                  height={30}
                  rx={8}
                  fill={
                    node.team === 'red'
                      ? 'var(--canvas-card-red)'
                      : node.team === 'blue'
                        ? 'var(--canvas-card-blue)'
                        : 'var(--canvas-card-bg)'
                  }
                  stroke={isSel ? 'var(--blue)' : 'var(--border-ink)'}
                  strokeWidth={isSel ? 2.2 : 1.7}
                />
                <text x={0} y={4} textAnchor="middle" fontSize={10.8} fontWeight={800} fill="var(--ink)">
                  {node.name}
                </text>
                <text
                  x={0}
                  y={17}
                  textAnchor="middle"
                  fontSize={9.2}
                  fontWeight={700}
                  fill="var(--ink-muted)"
                  fontFamily="var(--font-mono)"
                >
                  {isExternalPortal
                    ? bi('↗ External Border', '↗ 外部互联边界')
                    : node.anycastIp
                      ? `🌐 Anycast ${node.anycastIp}`
                      : `${node.asNumber ? `AS${node.asNumber} · ` : ''}${node.ip}`}
                </text>
              </g>
            </g>
          );
        })}

        {callouts.map((c) => {
          const node = nodeMap.get(c.nodeId);
          if (!node) return null;
          const pos = getRenderPos(node);
          const bg =
            c.tone === 'red'
              ? 'var(--red-soft)'
              : c.tone === 'blue'
                ? 'var(--blue-soft)'
                : c.tone === 'teal'
                  ? 'var(--teal-soft)'
                  : 'var(--amber-soft)';
          const stroke =
            c.tone === 'red'
              ? 'var(--red)'
              : c.tone === 'blue'
                ? 'var(--blue)'
                : c.tone === 'teal'
                  ? 'var(--teal)'
                  : 'var(--amber)';
          const labelText = getLocalizedCalloutText(c.text, locale);
          const w = Math.max(120, Math.min(240, labelText.length * 8.2 + 26));
          return (
            <g key={c.id} transform={`translate(${pos.x}, ${pos.y - 68})`} style={{ pointerEvents: 'none' }}>
              <rect
                x={-w / 2}
                y={-18}
                width={w}
                height={26}
                rx={10}
                fill={bg}
                stroke={stroke}
                strokeWidth={2}
              />
              <polygon points="-6,8 6,8 0,16" fill={bg} stroke={stroke} strokeWidth={1.8} />
              <text x={0} y={-1} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="var(--ink)">
                {labelText}
              </text>
            </g>
          );
        })}

        {marqueeDraft && (
          <rect
            x={Math.min(marqueeDraft.x1, marqueeDraft.x2)}
            y={Math.min(marqueeDraft.y1, marqueeDraft.y2)}
            width={Math.abs(marqueeDraft.x2 - marqueeDraft.x1)}
            height={Math.abs(marqueeDraft.y2 - marqueeDraft.y1)}
            fill="rgba(37, 99, 235, 0.12)"
            stroke="#2563EB"
            strokeWidth={2 / viewScale}
            strokeDasharray={`${6 / viewScale},${4 / viewScale}`}
            style={{ pointerEvents: 'none' }}
          />
        )}
      </>
    );
  }
);
