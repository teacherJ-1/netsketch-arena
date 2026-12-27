import React, { useRef, useState } from 'react';
import { CheckCircle2, Code2, Cpu, FileCode2, Package, Puzzle, X, Zap } from 'lucide-react';
import { ArchitecturePrefab, TrafficFlowSpec } from '../../engine/types';
import { useTopologyStore } from '../../store/topologyStore';
import { useSimRuntimeStore } from '../../store/simRuntimeStore';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { useBi } from '../../i18n';
import { StudioChaosTab } from './StudioChaosTab';
import { StudioAssertionsTab } from './StudioAssertionsTab';
import { StudioPrefabsTab } from './StudioPrefabsTab';
import { StudioPacksTab } from './StudioPacksTab';
import { StudioScriptsTab } from './StudioScriptsTab';
import { ProtocolForgeTab } from './ProtocolForgeTab';
import { BlueprintExportTab } from './BlueprintExportTab';

interface ScenarioStudioModalProps {
  open: boolean;
  onClose: () => void;
  onCreatePrefabFromSelection: (name?: string) => ArchitecturePrefab | null;
  onInstantiatePrefab: (prefab: ArchitecturePrefab, anchorX?: number, anchorY?: number) => void;
  onImportExtensionPack: (rawJson: string) => { ok: boolean; message: string };
  onUpsertFlow: (flow: TrafficFlowSpec) => void;
  onRemoveFlow: (flowId: string) => void;
}

type StudioTab = 'chaos' | 'assertions' | 'prefabs' | 'packs' | 'script' | 'protocol' | 'blueprint';

const StudioClockSubtitle: React.FC = () => {
  const bi = useBi();
  const tick = useSimRuntimeStore((s) => s.tick);
  return (
    <div className="text-xs text-muted">
      {bi(
        `Discrete-Event Clock (T+${tick}) · Chaos Triggers · Topology Assertions · Prefabs · JSON Packs · Sandboxed Micro-Scripts`,
        `离散事件时钟 (T+${tick}) · 混沌触发器 · 拓扑探针断言 · 架构蓝图 · JSON 扩展包 · 受限微脚本`
      )}
    </div>
  );
};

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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(dialogRef, open);
  const [tab, setTab] = useState<StudioTab>('chaos');
  const triggersCount = useTopologyStore((s) => s.triggers.length);
  const assertionsCount = useTopologyStore((s) => s.assertions.length);
  const flows = useTopologyStore((s) => s.flows);
  const prefabsCount = useTopologyStore((s) => s.prefabs.length);
  const extensionPacksCount = useTopologyStore((s) => s.extensionPacks.length);
  const workerFlows = useSimRuntimeStore((s) => s.activeFlows);

  if (!open) return null;

  const activeFlowCount = new Set([...flows.map((f) => f.id), ...workerFlows.map((f) => f.id)]).size;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        data-testid="v5-studio-modal"
        style={{ width: 780, maxWidth: '94vw', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between" style={{ marginBottom: 10 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 17 }}>{bi('Scenario & Rules Studio', '场景与规则工坊')}</h2>
            <StudioClockSubtitle />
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
            <Zap size={13} /> {bi('Chaos & Flows', '混沌剧本与流量')} ({activeFlowCount + triggersCount})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'assertions' ? 'primary' : ''}`}
            onClick={() => setTab('assertions')}
          >
            <CheckCircle2 size={13} /> {bi('Assertions', '拓扑断言')} ({assertionsCount})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'prefabs' ? 'primary' : ''}`}
            data-testid="studio-tab-prefabs"
            onClick={() => setTab('prefabs')}
          >
            <Puzzle size={13} /> {bi('Prefabs', '架构蓝图')} ({prefabsCount})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'packs' ? 'primary' : ''}`}
            onClick={() => setTab('packs')}
          >
            <Package size={13} /> {bi('Packs', '扩展包')} ({extensionPacksCount})
          </button>
          <button
            className={`sketch-btn sm ${tab === 'script' ? 'primary' : ''}`}
            data-testid="studio-tab-script"
            onClick={() => setTab('script')}
          >
            <Code2 size={13} /> {bi('Micro-Scripts', '微脚本沙盒')}
          </button>
          <button
            className={`sketch-btn sm ${tab === 'protocol' ? 'primary' : ''}`}
            data-testid="studio-tab-protocol"
            onClick={() => setTab('protocol')}
          >
            <Cpu size={13} /> {bi('Protocol Forge', '自定义协议工坊')}
          </button>
          <button
            className={`sketch-btn sm ${tab === 'blueprint' ? 'primary' : ''}`}
            data-testid="studio-tab-blueprint"
            onClick={() => setTab('blueprint')}
          >
            <FileCode2 size={13} /> {bi('Prod Export', '导出生产配置')}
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
          {tab === 'protocol' && <ProtocolForgeTab />}
          {tab === 'blueprint' && <BlueprintExportTab />}
        </div>
      </div>
    </div>
  );
};
