import React, { useState } from 'react';
import { CheckCircle2, Code2, Package, Puzzle, X, Zap } from 'lucide-react';
import { ArchitecturePrefab, TrafficFlowSpec } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useSimRuntimeStore } from '../../store/simRuntimeStore';
import { useBi } from '../../i18n';
import { StudioChaosTab } from './StudioChaosTab';
import { StudioAssertionsTab } from './StudioAssertionsTab';
import { StudioPrefabsTab } from './StudioPrefabsTab';
import { StudioPacksTab } from './StudioPacksTab';
import { StudioScriptsTab } from './StudioScriptsTab';

interface ScenarioStudioModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePrefabFromSelection: (name?: string) => ArchitecturePrefab | null;
  onInstantiatePrefab: (prefab: ArchitecturePrefab, anchorX?: number, anchorY?: number) => void;
  onImportExtensionPack: (rawJson: string) => { ok: boolean; message: string };
  onUpsertFlow: (flow: TrafficFlowSpec) => void;
  onRemoveFlow: (flowId: string) => void;
}

type StudioTab = 'chaos' | 'assertions' | 'prefabs' | 'packs' | 'script';

export const ScenarioStudioModal: React.FC<ScenarioStudioModalProps> = ({
  open,
  onClose,
  onCreatePrefabFromSelection,
  onInstantiatePrefab,
  onImportExtensionPack,
  onUpsertFlow,
  onRemoveFlow,
}) => {
  const bi = useBi();
  const [tab, setTab] = useState<StudioTab>('chaos');
  const triggers = useTopologyStore((s) => s.triggers);
  const assertions = useTopologyStore((s) => s.assertions);
  const flows = useTopologyStore((s) => s.flows);
  const prefabs = useTopologyStore((s) => s.prefabs);
  const extensionPacks = useTopologyStore((s) => s.extensionPacks);
  const workerFlows = useSimRuntimeStore((s) => s.activeFlows);
  const tick = useSimRuntimeStore((s) => s.tick);

  if (!open) return null;

  const activeFlowCount = new Set([...flows.map((f) => f.id), ...workerFlows.map((f) => f.id)]).size;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        data-testid="v5-studio-modal"
        style={{ width: 780, maxWidth: '94vw', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 17 }}>{bi('Scenario & Rules Studio', '场景与规则工坊')}</h2>
            <div className="text-xs text-muted">
              {bi(
                `Discrete-Event Clock (T+${tick}) · Chaos Triggers · Topology Assertions · Prefabs · JSON Packs · Sandboxed Micro-Scripts`,
                `离散事件时钟 (T+${tick}) · 混沌触发器 · 拓扑探针断言 · 架构蓝图 · JSON 扩展包 · 受限微脚本`
              )}
            </div>
          </div>
          <button className="sketch-btn sm" onClick={onClose}>
            <X size={14} /> {bi('Close', '关闭')}
          </button>
        </div>

        <div className="row-wrap" style={{ marginBottom: 10 }}>
          <button
            className={`sketch-btn sm ${tab === 'chaos' ? 'primary' : ''}`}
            onClick={() => setTab('chaos')}
          >
            <Zap size={13} /> {bi('Chaos & Flows', '混沌剧本与流量')} ({activeFlowCount + triggers.length})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'assertions' ? 'primary' : ''}`}
            onClick={() => setTab('assertions')}
          >
            <CheckCircle2 size={13} /> {bi('Assertions', '拓扑断言')} ({assertions.length})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'prefabs' ? 'primary' : ''}`}
            data-testid="studio-tab-prefabs"
            onClick={() => setTab('prefabs')}
          >
            <Puzzle size={13} /> {bi('Prefabs', '架构蓝图')} ({prefabs.length})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'packs' ? 'primary' : ''}`}
            onClick={() => setTab('packs')}
          >
            <Package size={13} /> {bi('Packs', '扩展包')} ({extensionPacks.length})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'script' ? 'primary' : ''}`}
            data-testid="studio-tab-script"
            onClick={() => setTab('script')}
          >
            <Code2 size={13} /> {bi('Micro-Scripts', '微脚本沙盒')}
          </button>
        </div>

        <div className="stack-md" style={{ overflowY: 'auto', flex: 1, paddingRight: 4 }}>
          {tab === 'chaos' && <StudioChaosTab onUpsertFlow={onUpsertFlow} onRemoveFlow={onRemoveFlow} />}
          {tab === 'assertions' && <StudioAssertionsTab />}
          {tab === 'prefabs' && (
            <StudioPrefabsTab
              onCreatePrefabFromSelection={onCreatePrefabFromSelection}
              onInstantiatePrefab={onInstantiatePrefab}
              onClose={onClose}
            />
          )}
          {tab === 'packs' && <StudioPacksTab onImportExtensionPack={onImportExtensionPack} />}
          {tab === 'script' && <StudioScriptsTab />}
        </div>
      </div>
    </div>
  );
};
