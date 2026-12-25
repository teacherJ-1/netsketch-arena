import { useCallback } from 'react';
import {
  ArchitecturePrefab,
  BgpHijackEvent,
  HostNode,
  NetworkLink,
  RfWall,
  SubnetZone,
} from '../engine/types';
import { createPrefabFromSelection, instantiatePrefab } from '../engine/prefab';
import { registerExtensionPack } from '../engine/extensionPack';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { bi } from '../i18n';
import { getLocalizedPrefab, getLocalizedSubnetName } from '../i18n/detectLocale';

type ConvergeFn = (
  rawNodes: HostNode[],
  rawLinks: NetworkLink[],
  rawWalls: RfWall[],
  rawSubnets: SubnetZone[],
  hijack: BgpHijackEvent | null
) => { nodes: HostNode[] };

export function usePrefabAndPackOps(convergeAllRouting: ConvergeFn) {
  const handleCreatePrefabFromSelection = useCallback((customName?: string) => {
    const topo = useTopologyStore.getState();
    const ui = useUiStore.getState();
    const session = useSessionStore.getState();
    const ids =
      ui.selectedNodeIds.length > 0 ? ui.selectedNodeIds : ui.selectedNodeId ? [ui.selectedNodeId] : [];
    if (ids.length === 0) {
      session.pushEvent(
        'system',
        'warning',
        bi('Cannot Create Prefab', '无法封装蓝图'),
        bi('Select or box-select at least 1 device on the canvas first.', '请先在画布框选或选中至少 1 台设备。')
      );
      return null;
    }
    const pf = createPrefabFromSelection({
      name: customName || bi(`Prefab Module (${ids.length} nodes)`, `蓝图模块 (${ids.length}节点)`),
      description: bi(
        'Reusable architecture module packaged from canvas selection',
        '用户从画布选区封装的可复用架构子模块'
      ),
      selectedNodeIds: ids,
      nodes: topo.nodes,
      links: topo.manualLinks,
      walls: topo.walls,
      subnets: topo.subnets,
    });
    topo.addPrefab(pf);
    session.pushEvent(
      'system',
      'success',
      bi(`Created prefab: ${pf.name}`, `已封装架构蓝图：${pf.name}`),
      bi(`${pf.nodes.length} nodes`, `含 ${pf.nodes.length} 台节点`)
    );
    return pf;
  }, []);

  const handleInstantiatePrefab = useCallback(
    (prefab: ArchitecturePrefab, centerX = 540, centerY = 290) => {
      const topo = useTopologyStore.getState();
      const ui = useUiStore.getState();
      topo.pushHistory();
      const inst = instantiatePrefab({
        prefab,
        targetX: centerX,
        targetY: centerY,
        existingNodes: topo.nodes,
        existingSubnets: topo.subnets,
      });
      const locale = ui.locale;
      const localizedPf = getLocalizedPrefab(prefab.id, { name: prefab.name, desc: prefab.description }, locale);
      const localizedInstSubnets = inst.subnets.map((s) => ({
        ...s,
        name: getLocalizedSubnetName(s.name, locale),
      }));
      const nextSubnets = [...topo.subnets, ...localizedInstSubnets];
      const nextNodes = [...topo.nodes, ...inst.nodes];
      const nextLinks = [...topo.manualLinks, ...inst.links];
      const nextWalls = [...topo.walls, ...inst.walls];
      const res = convergeAllRouting(
        nextNodes,
        nextLinks,
        nextWalls,
        nextSubnets,
        useSessionStore.getState().bgpHijack
      );
      topo.setSubnets(nextSubnets);
      topo.setNodes(res.nodes);
      topo.setManualLinks(nextLinks);
      topo.setWalls(nextWalls);
      ui.setSelectedNodeIds(inst.nodes.map((n) => n.id));
      ui.setSelectedNodeId(inst.nodes[0]?.id || null);
      topo.markDirty();
      useSessionStore
        .getState()
        .pushEvent(
          'system',
          'success',
          bi(`Instantiated prefab: ${localizedPf.name}`, `实例化蓝图：${prefab.name}`),
          bi(
            `Allocated CIDR ${inst.allocatedCidrs.join(', ') || '-'} / AS${inst.allocatedAsNumbers.join(',') || '-'}, added ${inst.nodes.length} nodes`,
            `已分配 CIDR ${inst.allocatedCidrs.join(', ') || '-'} / AS${inst.allocatedAsNumbers.join(',') || '-'}，新增 ${inst.nodes.length} 台节点`
          )
        );
    },
    [convergeAllRouting]
  );

  const handleImportExtensionPack = useCallback((rawJson: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(rawJson);
      const res = registerExtensionPack(parsed);
      if (!res.ok) return { ok: false, message: res.error };
      useTopologyStore.getState().addExtensionPack(res.pack);
      useSessionStore
        .getState()
        .pushEvent(
          'system',
          'success',
          bi(`Imported extension pack: ${res.pack.name}`, `导入扩展包：${res.pack.name}`),
          bi(
            `Added ${res.pack.devices?.length || 0} device templates / ${res.pack.scenarios?.length || 0} scenarios`,
            `新增 ${res.pack.devices?.length || 0} 个设备模板 / ${res.pack.scenarios?.length || 0} 个剧本`
          )
        );
      return {
        ok: true,
        message: bi(`Imported extension pack "${res.pack.name}"`, `已导入扩展包「${res.pack.name}」`),
      };
    } catch (err) {
      return {
        ok: false,
        message: bi(
          `JSON parse failed: ${err instanceof Error ? err.message : String(err)}`,
          `JSON 解析失败: ${err instanceof Error ? err.message : String(err)}`
        ),
      };
    }
  }, []);

  return {
    handleCreatePrefabFromSelection,
    handleInstantiatePrefab,
    handleImportExtensionPack,
  };
}
