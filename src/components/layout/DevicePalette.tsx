import React from 'react';
import { MousePointer2, Link2, PlusCircle, Radio, Layers, BrickWall, BoxSelect, Puzzle } from 'lucide-react';
import { DEVICE_CATALOG, MEDIUM_CATALOG, WALL_CATALOG } from '../../engine/catalog';
import { defaultPipelineRegistry } from '../../engine/pipeline/registry';
import { ArchitecturePrefab, DeviceType, MediumType, SubnetZone, WallMaterial } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useUiStore } from '../../store/uiStore';
import type { CanvasTool } from '../../store/uiTypes';
import { useBi, useT } from '../../i18n';
import {
  getLocalizedDeviceShortLabel,
  getLocalizedPrefab,
  getLocalizedSubnetName,
  getLocalizedWallOption,
} from '../../i18n/detectLocale';

export type { CanvasTool };

interface DevicePaletteProps {
  tool: CanvasTool;
  onChangeTool: (t: CanvasTool) => void;
  placeDeviceType: DeviceType;
  onSelectPlaceType: (d: DeviceType) => void;
  onQuickAddDevice: (d: DeviceType) => void;
  connectMedium: MediumType;
  onChangeConnectMedium: (m: MediumType) => void;
  wallMaterial: WallMaterial;
  onChangeWallMaterial: (m: WallMaterial) => void;
  subnets: SubnetZone[];
  activeSubnetId: string;
  onChangeActiveSubnet: (id: string) => void;
  showSubnets: boolean;
  onToggleSubnets: () => void;
  showRadios: boolean;
  onToggleRadios: () => void;
  showLinkLabels: boolean;
  onToggleLinkLabels: () => void;
  showMinimap: boolean;
  onToggleMinimap: () => void;
  onInstantiatePrefab?: (prefab: ArchitecturePrefab) => void;
}

const CORE_DEVICES: DeviceType[] = [
  'pc',
  'server',
  'router',
  'switch',
  'wifi_ap',
  'cellular_5g',
  'iot_hub',
  'red_attacker',
  'blue_firewall',
];

const CLOUD_DEVICES: DeviceType[] = ['load_balancer', 'cdn_edge', 'dns_root', 'vpn_gateway'];

export const DevicePalette: React.FC<DevicePaletteProps> = React.memo(
  ({
    tool,
    onChangeTool,
    placeDeviceType,
    onSelectPlaceType,
    onQuickAddDevice,
    connectMedium,
    onChangeConnectMedium,
    wallMaterial,
    onChangeWallMaterial,
    subnets,
    activeSubnetId,
    onChangeActiveSubnet,
    showSubnets,
    onToggleSubnets,
    showRadios,
    onToggleRadios,
    showLinkLabels,
    onToggleLinkLabels,
    showMinimap,
    onToggleMinimap,
    onInstantiatePrefab,
  }) => {
    const prefabs = useTopologyStore((s) => s.prefabs);
    const extensionPacks = useTopologyStore((s) => s.extensionPacks);
    const customDevices = React.useMemo(
      () => defaultPipelineRegistry.getCustomDevices(),
      // Re-read registry whenever extensionPacks change
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [extensionPacks]
    );
    const leftRailWidth = useUiStore((s) => s.leftRailWidth);
    const locale = useUiStore((s) => s.locale);
    const t = useT();
    const bi = useBi();
    const renderTile = (dtype: DeviceType) => {
      const meta = DEVICE_CATALOG[dtype];
      const shortName = getLocalizedDeviceShortLabel(dtype, meta.shortLabel, locale);
      const isSelected = tool === 'place' && placeDeviceType === dtype;
      return (
        <div
          key={dtype}
          role="button"
          tabIndex={0}
          className={`device-tile ${isSelected ? 'selected' : ''}`}
          data-testid={`palette-device-${dtype}`}
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData('application/x-netsketch-device', dtype);
            e.dataTransfer.effectAllowed = 'copy';
          }}
          title={bi(
            `${shortName} — Drag to canvas / Click / Double-click`,
            `${shortName} — 拖拽到画布 / 单击放置 / 双击快添`
          )}
          onClick={() => {
            onSelectPlaceType(dtype);
            onChangeTool('place');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectPlaceType(dtype);
              onChangeTool('place');
            }
          }}
          onDoubleClick={() => onQuickAddDevice(dtype)}
        >
          <img src={meta.iconPath} alt={shortName} draggable={false} />
          <span>{shortName}</span>
        </div>
      );
    };

    return (
      <aside className="left-rail" style={{ width: leftRailWidth }}>
        <div>
          <div className="section-label">
            <span>{t.paletteTools}</span>
            <span className="tag amber">
              {tool === 'select'
                ? t.toolSelect.split('(')[0]
                : tool === 'marquee'
                  ? t.toolMarquee.split('(')[0]
                  : tool === 'connect'
                    ? t.toolConnect.split('(')[0]
                    : tool === 'wall'
                      ? t.toolWall.split('(')[0]
                      : t.toolPlace}
            </span>
          </div>
          <div className="grid-2" style={{ gap: 5 }}>
            <button
              className={`sketch-btn sm ${tool === 'select' ? 'active' : ''}`}
              onClick={() => onChangeTool('select')}
              title={t.toolSelect}
            >
              <MousePointer2 size={13} /> {t.toolSelect}
            </button>
            <button
              className={`sketch-btn sm ${tool === 'marquee' ? 'active' : ''}`}
              onClick={() => onChangeTool('marquee')}
              title={t.toolMarquee}
            >
              <BoxSelect size={13} /> {t.toolMarquee}
            </button>
            <button
              className={`sketch-btn sm ${tool === 'connect' ? 'active' : ''}`}
              onClick={() => onChangeTool('connect')}
              title={t.toolConnect}
            >
              <Link2 size={13} /> {t.toolConnect}
            </button>
            <button
              className={`sketch-btn sm ${tool === 'wall' ? 'active' : ''}`}
              onClick={() => onChangeTool('wall')}
              title={t.toolWall}
            >
              <BrickWall size={13} /> {t.toolWall}
            </button>
          </div>
        </div>

        {tool === 'wall' ? (
          <div className="sketch-card amber-tint">
            <div className="section-label">
              <span>
                <BrickWall size={12} style={{ verticalAlign: -2 }} /> {t.paletteWallMaterial}
              </span>
            </div>
            <select
              className="sketch-select"
              value={wallMaterial}
              onChange={(e) => onChangeWallMaterial(e.target.value as WallMaterial)}
            >
              {Object.values(WALL_CATALOG).map((w) => (
                <option key={w.material} value={w.material}>
                  {getLocalizedWallOption(w.material, { label: w.label, desc: w.desc }, locale).label}
                </option>
              ))}
            </select>
            <div style={{ fontSize: 10.8, color: 'var(--ink-muted)', marginTop: 4, lineHeight: 1.35 }}>
              {getLocalizedWallOption(wallMaterial, { label: WALL_CATALOG[wallMaterial].label, desc: WALL_CATALOG[wallMaterial].desc }, locale).desc}
            </div>
          </div>
        ) : (
          <div className="sketch-card">
            <div className="section-label">
              <span>
                <Radio size={12} style={{ verticalAlign: -2 }} /> {t.paletteMedium}
              </span>
            </div>
            <select
              className="sketch-select"
              value={connectMedium}
              onChange={(e) => {
                onChangeConnectMedium(e.target.value as MediumType);
                onChangeTool('connect');
              }}
            >
              {Object.values(MEDIUM_CATALOG).map((m) => (
                <option key={m.type} value={m.type}>
                  {locale === 'en-US' ? m.standard : m.label} (
                  {m.bandwidthMbps >= 1 ? `${m.bandwidthMbps}M` : `${m.bandwidthMbps * 1000}K`})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <div className="section-label">
            <span>{t.paletteSubnet}</span>
          </div>
          <select
            className="sketch-select"
            value={activeSubnetId}
            onChange={(e) => onChangeActiveSubnet(e.target.value)}
          >
            {subnets.map((s) => (
              <option key={s.id} value={s.id}>
                {getLocalizedSubnetName(s.name, locale)} ({s.cidr})
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="section-label">
            <span>{t.paletteCloudDevices}</span>
            <span className="tag teal">ISP / Cloud</span>
          </div>
          <div className="device-grid">{CLOUD_DEVICES.map(renderTile)}</div>
        </div>

        <div>
          <div className="section-label">
            <span>{t.paletteCoreDevices}</span>
          </div>
          <div className="device-grid">{CORE_DEVICES.map(renderTile)}</div>
          <button
            className="sketch-btn sm primary"
            style={{ width: '100%', marginTop: 7 }}
            onClick={() => onQuickAddDevice(placeDeviceType)}
          >
            <PlusCircle size={13} />{' '}
            {locale === 'en-US'
              ? `${t.addDevicePrefix}${getLocalizedDeviceShortLabel(placeDeviceType, DEVICE_CATALOG[placeDeviceType].shortLabel, locale)}`
              : `添加「${DEVICE_CATALOG[placeDeviceType].shortLabel}」`}
          </button>
        </div>

        {customDevices.length > 0 && (
          <div className="sketch-card blue-tint">
            <div className="section-label">
              <span>{bi('Extension Pack Devices', '扩展包自定义设备')}</span>
              <span className="tag blue">{customDevices.length}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {customDevices.map((dev) => (
                <button
                  key={dev.id}
                  type="button"
                  className="sketch-btn sm"
                  style={{ justifyContent: 'space-between', fontSize: 11 }}
                  title={dev.description}
                  onClick={() => onQuickAddDevice(dev.baseType)}
                >
                  <span>{dev.shortLabel || dev.label}</span>
                  <span className="tag teal">{dev.baseType}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {onInstantiatePrefab && prefabs.length > 0 && (
          <div className="sketch-card teal-tint">
            <div className="section-label">
              <span>
                <Puzzle size={12} style={{ verticalAlign: -2 }} /> {t.palettePrefabs} ({prefabs.length})
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {prefabs.slice(0, 5).map((pf) => {
                const locPf = getLocalizedPrefab(pf.id, { name: pf.name, desc: pf.description }, locale);
                return (
                  <button
                    key={pf.id}
                    className="sketch-btn sm"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-netsketch-prefab', pf.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    style={{ justifyContent: 'space-between', textAlign: 'left', fontSize: 11 }}
                    onClick={() => onInstantiatePrefab(pf)}
                    title={locPf.desc}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {locPf.name}
                    </span>
                    <span className="tag teal">{pf.nodes.length}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="sketch-card">
          <div className="section-label">
            <span>
              <Layers size={12} style={{ verticalAlign: -2 }} /> {t.paletteLayers}
            </span>
          </div>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11.5,
              marginBottom: 3,
              cursor: 'pointer',
            }}
          >
            <input type="checkbox" checked={showSubnets} onChange={onToggleSubnets} />
            {t.layerSubnets}
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11.5,
              marginBottom: 3,
              cursor: 'pointer',
            }}
          >
            <input type="checkbox" checked={showRadios} onChange={onToggleRadios} />
            {t.layerRadios}
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11.5,
              marginBottom: 3,
              cursor: 'pointer',
            }}
          >
            <input type="checkbox" checked={showLinkLabels} onChange={onToggleLinkLabels} />
            {t.layerLabels}
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, cursor: 'pointer' }}>
            <input type="checkbox" checked={showMinimap} onChange={onToggleMinimap} />
            {t.layerMinimap}
          </label>
        </div>
      </aside>
    );
  }
);
