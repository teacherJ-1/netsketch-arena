import React from 'react';
import { HostNode, RfWall, SubnetZone, VpnTunnel, WallMaterial } from '../../engine/types';
import { MEDIUM_CATALOG, WALL_CATALOG } from '../../engine/catalog';
import { discoverOverlayTunnels } from '../../engine/overlayEngine';
import { useUiStore } from '../../store/uiStore';
import { getLocalizedSubnetName, getLocalizedWallName } from '../../i18n/detectLocale';
import type { DrillScope } from './CanvasLinkLayer';

export interface SubnetBoxLayout {
  subnet: SubnetZone;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  count: number;
}

export interface CollapsedSubnetAnchor {
  x: number;
  y: number;
  subnet: SubnetZone;
  count: number;
}

interface CanvasGridAndSubnetsProps {
  showSubnets: boolean;
  showRadios: boolean;
  lodCompact: boolean;
  drillScope?: DrillScope | null;
  subnetBoxes: SubnetBoxLayout[];
  collapsedCidrAnchor: Map<string, CollapsedSubnetAnchor>;
  visibleNodes: HostNode[];
  visibleWalls: RfWall[];
  vpnTunnels: VpnTunnel[];
  nodeMap: Map<string, HostNode>;
  getRenderPos: (node: HostNode) => { x: number; y: number; hidden: boolean };
  selectedWallId: string | null;
  wallDraft: { x1: number; y1: number; x2: number; y2: number } | null;
  wallMaterial: WallMaterial;
  onToggleSubnetCollapse: (subnetId: string) => void;
  onSelectWall: (wallId: string) => void;
}

export const CanvasGridAndSubnets: React.FC<CanvasGridAndSubnetsProps> = React.memo(
  ({
    showSubnets,
    showRadios,
    lodCompact,
    drillScope,
    subnetBoxes,
    collapsedCidrAnchor,
    visibleNodes,
    visibleWalls,
    vpnTunnels,
    nodeMap,
    getRenderPos,
    selectedWallId,
    wallDraft,
    wallMaterial,
    onToggleSubnetCollapse,
    onSelectWall,
  }) => {
    const locale = useUiStore((s) => s.locale);
    const isEn = locale === 'en-US';
    return (
      <>
        {showSubnets &&
          subnetBoxes
            .filter((b) => !drillScope || b.subnet.id === drillScope.sub.id)
            .map(({ subnet, x, y, w, h, cx, cy, count }) => {
            const subDisplayName = getLocalizedSubnetName(subnet.name, locale);
            if (subnet.collapsed) {
              return (
                <g
                  key={subnet.id}
                  transform={`translate(${cx}, ${cy})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSubnetCollapse(subnet.id);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={-110}
                    y={-46}
                    width={220}
                    height={92}
                    rx={16}
                    fill="var(--canvas-card-bg)"
                    stroke={subnet.color}
                    strokeWidth={3}
                    strokeDasharray="8,4"
                    filter="url(#sketchShadow)"
                  />
                  <text x={0} y={-14} textAnchor="middle" fontSize={12.5} fontWeight={900} fill="var(--ink)">
                    📦 {subDisplayName}
                  </text>
                  <text
                    x={0}
                    y={6}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={700}
                    fill={subnet.color}
                    fontFamily="var(--font-mono)"
                  >
                    {subnet.cidr} · {count} {isEn ? 'nodes collapsed' : '台节点已折叠'}
                  </text>
                  <rect x={-46} y={16} width={92} height={20} rx={6} fill={subnet.color} />
                  <text x={0} y={29} textAnchor="middle" fontSize={10} fontWeight={800} fill="#fff">
                    {isEn ? '+ Expand VPC' : '+ 点击展开 VPC'}
                  </text>
                </g>
              );
            }

            const fullLabel = `${subnet.asNumber ? `AS${subnet.asNumber} · ` : ''}${subnet.cidr} · ${subDisplayName} (${count})`;
            const maxPillW = Math.max(185, w - 24);
            const rawPillW = Math.max(185, Math.round(fullLabel.length * 7.2 + 44));
            const pillW = Math.min(maxPillW, rawPillW);
            const maxChars = Math.max(18, Math.floor((pillW - 44) / 7.2));
            const labelText = fullLabel.length > maxChars ? `${fullLabel.slice(0, maxChars - 1)}…` : fullLabel;
            return (
              <g key={subnet.id}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={18}
                  fill={subnet.color}
                  fillOpacity={0.065}
                  stroke={subnet.color}
                  strokeWidth={2.2}
                  strokeDasharray="9,6"
                />
                <g transform={`translate(${x + 12}, ${y - 12})`}>
                  <title>{fullLabel}</title>
                  <rect
                    x={0}
                    y={0}
                    width={pillW}
                    height={24}
                    rx={7}
                    fill="var(--canvas-card-bg)"
                    stroke="var(--border-ink)"
                    strokeWidth={1.8}
                  />
                  <circle cx={11} cy={12} r={4.5} fill={subnet.color} />
                  <text
                    x={21}
                    y={15.5}
                    fontSize={10.8}
                    fontWeight={800}
                    fill="var(--ink)"
                    fontFamily="var(--font-mono)"
                  >
                    {labelText}
                  </text>
                  <g
                    transform={`translate(${pillW - 22}, 3)`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSubnetCollapse(subnet.id);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={18}
                      height={18}
                      rx={4}
                      fill="var(--paper-warm)"
                      stroke="var(--border-ink)"
                      strokeWidth={1.3}
                    />
                    <text x={9} y={13} textAnchor="middle" fontSize={12} fontWeight={900} fill="var(--ink)">
                      −
                    </text>
                  </g>
                </g>
              </g>
            );
          })}

        {showRadios &&
          !lodCompact &&
          visibleNodes
            .filter(
              (n) =>
                n.wirelessRadius > 0 &&
                n.status !== 'offline' &&
                n.status !== 'quarantined' &&
                !collapsedCidrAnchor.has(n.cidr)
            )
            .map((n) => {
              const isRed = n.type === 'red_attacker';
              const medium = n.wirelessMedium || 'wifi_6';
              const color = isRed ? '#DC3F3F' : MEDIUM_CATALOG[medium].color;
              return (
                <g key={`radio-${n.id}`} style={{ pointerEvents: 'none' }}>
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={n.wirelessRadius}
                    fill={color}
                    fillOpacity={isRed ? (n.sniffing ? 0.065 : 0.02) : 0.055}
                    stroke={color}
                    strokeWidth={isRed ? 1.8 : 1.5}
                    strokeDasharray={isRed ? '6,5' : '8,6'}
                    className="wireless-ring"
                  />
                </g>
              );
            })}

        {vpnTunnels.map((tun) => {
          if (drillScope && !drillScope.internalIds.has(tun.peerAId) && !drillScope.internalIds.has(tun.peerBId)) {
            return null;
          }
          const a = nodeMap.get(tun.peerAId);
          const b = nodeMap.get(tun.peerBId);
          if (!a || !b) return null;
          const pa = getRenderPos(a);
          const pb = getRenderPos(b);
          const mx = (pa.x + pb.x) / 2;
          const my = Math.min(pa.y, pb.y) - 68;
          return (
            <g key={tun.id} style={{ pointerEvents: 'none' }}>
              <path
                d={`M ${pa.x} ${pa.y} Q ${mx} ${my} ${pb.x} ${pb.y}`}
                fill="none"
                stroke="#168A76"
                strokeWidth={11}
                strokeOpacity={0.18}
                strokeLinecap="round"
              />
              <path
                d={`M ${pa.x} ${pa.y} Q ${mx} ${my} ${pb.x} ${pb.y}`}
                fill="none"
                stroke="#168A76"
                strokeWidth={2.6}
                strokeDasharray="8,5"
                className="mitm-arc"
              />
              <g transform={`translate(${mx}, ${(pa.y + pb.y) / 4 + my / 2})`}>
                <rect
                  x={-78}
                  y={-11}
                  width={156}
                  height={21}
                  rx={8}
                  fill="var(--teal-soft)"
                  stroke="var(--teal)"
                  strokeWidth={1.8}
                />
                <text
                  x={0}
                  y={3}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={900}
                  fill="var(--teal)"
                  fontFamily="var(--font-mono)"
                >
                  🔒 {isEn ? 'VPN Tunnel' : 'VPN 加密隧道'} ({tun.cipher})
                </text>
              </g>
            </g>
          );
        })}

        {discoverOverlayTunnels(visibleNodes).map((ov) => {
          const a = [...nodeMap.values()].find((n) => n.ip === ov.localVtepIp) ?? nodeMap.get(ov.peerNodeId);
          const b = nodeMap.get(ov.peerNodeId);
          if (!a || !b || a.id === b.id) return null;
          if (drillScope && !drillScope.internalIds.has(a.id) && !drillScope.internalIds.has(b.id)) return null;
          const pa = getRenderPos(a);
          const pb = getRenderPos(b);
          const mx = (pa.x + pb.x) / 2;
          const my = Math.max(pa.y, pb.y) + 56;
          return (
            <g key={`ov-${ov.id}`} style={{ pointerEvents: 'none' }}>
              <path
                d={`M ${pa.x} ${pa.y} Q ${mx} ${my} ${pb.x} ${pb.y}`}
                fill="none"
                stroke="#7C3AED"
                strokeWidth={2.4}
                strokeDasharray="6,4"
                strokeOpacity={0.8}
              />
              <g transform={`translate(${mx}, ${(pa.y + pb.y) / 4 + my / 2})`}>
                <rect x={-64} y={-10} width={128} height={19} rx={7} fill="var(--paper-card)" stroke="#7C3AED" strokeWidth={1.5} />
                <text x={0} y={3} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#7C3AED" fontFamily="var(--font-mono)">
                  {ov.type === 'vxlan' ? `VXLAN VNI ${ov.vniOrLabel}` : `MPLS LSP ${ov.vniOrLabel}`}
                </text>
              </g>
            </g>
          );
        })}

        {(!drillScope ? visibleWalls : []).map((w) => {
          const meta = WALL_CATALOG[w.material];
          const isSel = selectedWallId === w.id;
          const mx = (w.x1 + w.x2) / 2;
          const my = (w.y1 + w.y2) / 2;
          return (
            <g
              key={w.id}
              onClick={(e) => {
                e.stopPropagation();
                onSelectWall(w.id);
              }}
              style={{ cursor: 'pointer' }}
            >
              <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke="transparent" strokeWidth={20} />
              <line
                x1={w.x1}
                y1={w.y1}
                x2={w.x2}
                y2={w.y2}
                stroke="#1F2430"
                strokeWidth={meta.strokeWidth + 4}
                strokeLinecap="round"
              />
              <line
                x1={w.x1}
                y1={w.y1}
                x2={w.x2}
                y2={w.y2}
                stroke={isSel ? '#2563EB' : meta.color}
                strokeWidth={meta.strokeWidth}
                strokeDasharray={meta.dash || undefined}
                strokeLinecap="round"
              />
              <g transform={`translate(${mx}, ${my})`}>
                <rect
                  x={-52}
                  y={-11}
                  width={104}
                  height={20}
                  rx={6}
                  fill="var(--canvas-card-bg)"
                  stroke={isSel ? 'var(--blue)' : 'var(--border-ink)'}
                  strokeWidth={1.6}
                />
                <text x={0} y={3} textAnchor="middle" fontSize={9.5} fontWeight={900} fill="var(--ink)">
                  {w.material === 'metal_shield' ? '🛡️' : '🧱'} {getLocalizedWallName(w.name, w.material, locale).slice(0, 10)} -{w.attenuationDb}dB
                </text>
              </g>
            </g>
          );
        })}

        {wallDraft && (
          <line
            x1={wallDraft.x1}
            y1={wallDraft.y1}
            x2={wallDraft.x2}
            y2={wallDraft.y2}
            stroke={WALL_CATALOG[wallMaterial].color}
            strokeWidth={WALL_CATALOG[wallMaterial].strokeWidth}
            strokeDasharray="6,4"
            strokeLinecap="round"
            style={{ pointerEvents: 'none' }}
          />
        )}
      </>
    );
  }
);
