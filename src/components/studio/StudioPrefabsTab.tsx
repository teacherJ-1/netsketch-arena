import React, { useState } from 'react';
import { Download, Play, Plus } from 'lucide-react';
import { ArchitecturePrefab } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';

interface StudioPrefabsTabProps {
  onCreatePrefabFromSelection: (name?: string) => ArchitecturePrefab | null;
  onInstantiatePrefab: (prefab: ArchitecturePrefab, anchorX?: number, anchorY?: number) => void;
  onClose: () => void;
}

export const StudioPrefabsTab: React.FC<StudioPrefabsTabProps> = ({
  onCreatePrefabFromSelection,
  onInstantiatePrefab,
  onClose,
}) => {
  const prefabs = useTopologyStore((s) => s.prefabs);
  const [prefabName, setPrefabName] = useState('');

  const handleExportPrefab = (p: ArchitecturePrefab) => {
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.id}.netsketch-prefab.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="sketch-card">
      <div className="section-label">
        <span>可复用架构蓝图 (自动递增 CIDR / AS 避免冲突)</span>
      </div>
      <div className="row-sm" style={{ marginBottom: 10 }}>
        <input
          className="sketch-input"
          value={prefabName}
          onChange={(e) => setPrefabName(e.target.value)}
          placeholder="输入蓝图名称（先在画布框选节点）"
        />
        <button
          className="sketch-btn sm amber"
          onClick={() => {
            const created = onCreatePrefabFromSelection(prefabName.trim() || undefined);
            if (created) setPrefabName('');
          }}
        >
          <Plus size={12} /> 封装当前选区为蓝图
        </button>
      </div>
      <div className="grid-2">
        {prefabs.map((p) => (
          <div key={p.id} className="sub-row-card stack-xs" style={{ padding: 10 }}>
            <div style={{ fontWeight: 900, fontSize: 13 }}>{p.name}</div>
            <div className="text-xs text-muted">{p.description}</div>
            <div className="mono-xs">
              {p.nodes.length} 台设备 · {p.links.length} 条链路 · {p.subnets.length} 子网
            </div>
            <div className="row-sm" style={{ marginTop: 'auto' }}>
              <button
                className="sketch-btn sm primary"
                data-testid={`instantiate-prefab-${p.id}`}
                onClick={() => {
                  onInstantiatePrefab(
                    p,
                    560 + Math.round(Math.random() * 160),
                    280 + Math.round(Math.random() * 140)
                  );
                  onClose();
                }}
              >
                <Play size={12} /> 一键实例化到画布
              </button>
              <button
                className="sketch-btn sm"
                onClick={() => handleExportPrefab(p)}
                title="导出 .netsketch-prefab.json"
              >
                <Download size={12} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
