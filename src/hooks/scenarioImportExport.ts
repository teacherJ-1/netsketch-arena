import { BgpHijackEvent, HostNode, NetworkLink, RfWall, SubnetZone } from '../engine/types';
import { validateTopologyPayload, ValidatedTopologyPayload } from '../engine/topologyValidation';
import { clearSealedChallengeRuntime } from '../engine/arena/sealedVaultRuntime';
import { clearDpiRuntimeState } from '../engine/dpi/gfwUsenixEngine';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { useNodeRuntimeStore } from '../store/nodeRuntimeStore';
import { bi } from '../i18n';

export function restoreTopologyData(
  data: ValidatedTopologyPayload,
  nodes: HostNode[],
  pauseImportedPrograms = false
): void {
  const { links, subnets, walls, customMissions, triggers, assertions, flows, nodePrograms } = data;
  useTopologyStore.setState({
    nodes,
    manualLinks: links,
    subnets,
    walls,
    customMissions,
    triggers,
    assertions,
    flows,
  });
  const programsToLoad =
    pauseImportedPrograms && nodePrograms
      ? Object.fromEntries(Object.entries(nodePrograms).map(([nid, spec]) => [nid, { ...spec, enabled: false }]))
      : (nodePrograms ?? {});
  useNodeRuntimeStore.getState().setProgramsBulk(programsToLoad, true);
}

export async function exportCurrentTopologyJson(): Promise<void> {
  const topo = useTopologyStore.getState();
  const session = useSessionStore.getState();
  try {
    const payload = JSON.stringify(
      {
        version: 5,
        activePresetId: topo.activePresetId,
        subnets: topo.subnets,
        nodes: topo.nodes,
        links: topo.manualLinks,
        walls: topo.walls,
        customMissions: topo.customMissions,
        triggers: topo.triggers,
        assertions: topo.assertions,
        flows: topo.flows,
        nodePrograms: useNodeRuntimeStore.getState().programs,
      },
      null,
      2
    );
    if (window.netSketchBridge?.isElectron) {
      const res = await window.netSketchBridge.saveTopologyJson(
        `netsketch-${topo.activePresetId}.json`,
        payload
      );
      if (!res.canceled) {
        session.pushEvent('system', 'success', bi('Topology exported (JSON)', '拓扑已导出 (JSON)'), res.filePath || '');
        session.showToast(bi('Topology JSON exported', '拓扑 JSON 已导出'), 'success');
      }
      return;
    }
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `netsketch-${topo.activePresetId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    session.showToast(bi('Topology JSON downloaded', '拓扑 JSON 已下载'), 'success');
  } catch (err) {
    session.showToast(
      bi(`Export failed: ${err instanceof Error ? err.message : String(err)}`, `导出失败：${err instanceof Error ? err.message : String(err)}`),
      'error'
    );
  }
}

export function applyImportedTopologyJson(
  text: string,
  convergeAllRouting: (
    rawNodes: HostNode[],
    rawLinks: NetworkLink[],
    rawWalls: RfWall[],
    rawSubnets: SubnetZone[],
    hijack: BgpHijackEvent | null
  ) => { nodes: HostNode[] },
  onClearActiveSave: () => void
): void {
  const session = useSessionStore.getState();
  try {
    const parsed = JSON.parse(text);
    const validated = validateTopologyPayload(parsed);
    if (!validated.ok) {
      session.pushEvent('system', 'warning', bi('Import failed (Schema validation error)', '导入失败（Schema 校验未通过）'), validated.error);
      session.showToast(bi(`Import failed: ${validated.error}`, `导入失败: ${validated.error}`), 'error');
      return;
    }
    const { subnets: s, nodes: n, links: l, walls: w } = validated.data;
    const res = convergeAllRouting(n, l, w, s, null);
    const topo = useTopologyStore.getState();
    const ui = useUiStore.getState();
    clearSealedChallengeRuntime();
    clearDpiRuntimeState();
    topo.pushHistory();
    onClearActiveSave();
    const importedProgramCount = Object.keys(validated.data.nodePrograms ?? {}).length;
    restoreTopologyData(validated.data, res.nodes, true);
    session.resetSession();
    ui.setActiveSubnetId(s[0]?.id || '');
    ui.setSelectedNodeId(n[0]?.id || null);
    ui.setSelectedNodeIds([]);
    ui.setSelectedLinkId(null);
    ui.setSelectedWallId(null);
    ui.setAutoBattle(false);
    ui.setCanvasViewMode('flat');
    ui.setDrillDownSubnetId(null);
    topo.bumpScenarioLoadKey();
    topo.markDirty();
    const progNotice =
      importedProgramCount > 0
        ? bi(` (${importedProgramCount} imported script(s) paused until reviewed)`, `（${importedProgramCount} 个外部节点脚本已默认暂停，审查后可手动启用）`)
        : '';
    session.pushEvent(
      'system',
      'success',
      bi('Topology imported', '拓扑导入成功'),
      bi(`Loaded ${n.length} devices · ${s.length} subnets${progNotice}`, `加载 ${n.length} 台设备 · ${s.length} 个子网${progNotice}`)
    );
    session.showToast(bi(`Imported ${n.length} devices${progNotice}`, `已导入 ${n.length} 台设备${progNotice}`), 'success');
  } catch {
    session.pushEvent('system', 'warning', bi('Import failed', '导入失败'), bi('Invalid JSON syntax', 'JSON 语法解析失败'));
    session.showToast(bi('Invalid JSON syntax', 'JSON 语法解析失败'), 'error');
  }
}
