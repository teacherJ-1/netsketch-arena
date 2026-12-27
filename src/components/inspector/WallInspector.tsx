import React from 'react';
import { Shield, Trash2 } from 'lucide-react';
import { RfWall, WallMaterial } from '../../engine/types';
import { WALL_CATALOG } from '../../engine/catalog';
import { useBi, useLocale } from '../../i18n';
import { EN_WALL_NAMES, getLocalizedWallName, getLocalizedWallOption } from '../../i18n/detectLocale';

const DEFAULT_WALL_NAMES = new Set<string>([
  ...Object.keys(EN_WALL_NAMES),
  ...Object.values(EN_WALL_NAMES),
  'Glass',
  'Brick',
  'Concrete',
  'Faraday',
  'Glass Partition',
  'Reinforced Concrete',
  'Faraday Metal Shield',
]);

interface WallInspectorProps {
  wall: RfWall;
  onUpdateWall: (id: string, patch: Partial<RfWall>) => void;
  onDeleteWall: (id: string) => void;
}

export const WallInspector: React.FC<WallInspectorProps> = React.memo(
  ({ wall, onUpdateWall, onDeleteWall }) => {
    const bi = useBi();
    const locale = useLocale();
    const meta = WALL_CATALOG[wall.material];

    return (
      <div className="stack-md">
        <div className="sketch-card amber-tint stack-sm">
          <div className="section-label">
            <span>
              <Shield size={12} style={{ verticalAlign: -2 }} />{' '}
              {bi('RF Attenuation Wall Inspector', '物理 RF 信号墙体编辑器')}
            </span>
            <span className="tag red">-{wall.attenuationDb} dB</span>
          </div>

          <div className="field-row">
            <label>{bi('Wall Name', '墙体名称')}</label>
            <input
              className="sketch-input"
              value={getLocalizedWallName(wall.name, wall.material, locale)}
              onChange={(e) => onUpdateWall(wall.id, { name: e.target.value })}
            />
          </div>

          <div className="field-row">
            <label>{bi('Wall Material', '物理材质类型')}</label>
            <select
              className="sketch-select"
              value={wall.material}
              onChange={(e) => {
                const mat = e.target.value as WallMaterial;
                const nextMeta = WALL_CATALOG[mat];
                const isDefaultName = DEFAULT_WALL_NAMES.has(wall.name.trim());
                const nextName = isDefaultName
                  ? (getLocalizedWallOption(mat, nextMeta, locale).label.split(' (')[0] ?? nextMeta.label)
                  : wall.name;
                onUpdateWall(wall.id, {
                  material: mat,
                  attenuationDb: nextMeta.attenuationDb,
                  name: nextName,
                });
              }}
            >
              {Object.values(WALL_CATALOG).map((w) => {
                const loc = getLocalizedWallOption(w.material, w, locale);
                return (
                  <option key={w.material} value={w.material}>
                    {loc.label}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="field-row">
            <label>
              {bi('Custom RF Attenuation (dB)', '自定义无线衰减 (dB)')} ({wall.attenuationDb} dB)
            </label>
            <input
              type="number"
              min={0}
              max={90}
              className="sketch-input mono-sm"
              value={wall.attenuationDb}
              onChange={(e) =>
                onUpdateWall(wall.id, {
                  attenuationDb: Math.max(0, Math.min(90, Number(e.target.value) || 0)),
                })
              }
            />
          </div>

          <div className="mono-box mono-xs">
            {bi('Endpoints:', '端点坐标:')} ({Math.round(wall.x1)}, {Math.round(wall.y1)}) → (
            {Math.round(wall.x2)}, {Math.round(wall.y2)})
            <br />
            {getLocalizedWallOption(wall.material, meta, locale).desc}
          </div>

          <button className="sketch-btn sm danger" onClick={() => onDeleteWall(wall.id)}>
            <Trash2 size={12} /> {bi('Delete RF Wall', '删除该墙体')}
          </button>
        </div>
      </div>
    );
  }
);
