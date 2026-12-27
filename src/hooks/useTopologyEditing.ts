import { addDeviceNode } from './addDeviceNode';
import { deleteNodes } from './deleteNodes';
import { useCallback } from 'react';
import {
  BgpHijackEvent,
  DeviceType,
  HostNode,
  NetworkLink,
  RfWall,
  ScenarioPreset,
  SubnetZone,
} from '../engine/types';
import { MEDIUM_CATALOG, WALL_CATALOG } from '../engine/catalog';
import { allocateNextIp, generateMac } from '../engine/subnet';
import { computeEffectiveLinks } from '../engine/routerEngine';
import { convergeOspfNetwork } from '../engine/routingProtocolEngine';
import { convergeBgpInternet } from '../engine/bgpEngine';
import { ensureNodeInterfaces } from '../engine/migrations';
import { clearSealedChallengeRuntime } from '../engine/arena/sealedVaultRuntime';
import { clearDpiRuntimeState } from '../engine/dpi/gfwUsenixEngine';
import { cloneData, useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { bi } from '../i18n';
import { getLocalizedPresetName, getLocalizedPresetSubtitle, getLocalizedWallOption } from '../i18n/detectLocale';
import { localizeMediumLabel } from '../i18n/catalogLabels';
import { usePrefabAndPackOps } from './usePrefabAndPackOps';

interface UseTopologyEditingOptions {
  onPresetLoaded?: () => void;
}

export function useTopologyEditing(opts: UseTopologyEditingOptions = {}) {
  const { onPresetLoaded } = opts;

  const convergeAllRouting = useCallback(
    (
      rawNodes: HostNode[],
      rawLinks: NetworkLink[],
      rawWalls: RfWall[],
      rawSubnets: SubnetZone[],
      hijack: BgpHijackEvent | null
    ) => {
      const normalized = rawNodes.map(ensureNodeInterfaces);
      const eff = computeEffectiveLinks(normalized, rawLinks, rawWalls);
      const ospf = convergeOspfNetwork(normalized, eff.links);
      const bgp = convergeBgpInternet(ospf.updatedNodes, eff.links, hijack, rawSubnets);
      return { nodes: bgp.updatedNodes, eff, ospf, bgp };
    },
    []
  );

  const loadPreset = useCallback(
    (preset: ScenarioPreset) => {
      const cloned = cloneData({
        subnets: preset.subnets,
        nodes: preset.nodes,
        links: preset.links,
        walls: preset.walls || [],
        customMissions: preset.customMissions || [],
        triggers: preset.triggers || [],
        assertions: preset.assertions || [],
        flows: preset.flows || [],
      });
      const res = convergeAllRouting(cloned.nodes, cloned.links, cloned.walls, cloned.subnets, null);
      const topo = useTopologyStore.getState();
      const session = useSessionStore.getState();
      const ui = useUiStore.getState();

      topo.setActivePresetId(preset.id);
      clearSealedChallengeRuntime();
      clearDpiRuntimeState();
      onPresetLoaded?.();
      topo.setSubnets(cloned.subnets);
      topo.setNodes(res.nodes);
      topo.setManualLinks(cloned.links);
      topo.setWalls(cloned.walls);
      topo.setCustomMissions(cloned.customMissions);
      topo.setTriggers(cloned.triggers);
      topo.setAssertions(cloned.assertions);
      topo.setFlows(cloned.flows);
      topo.clearHistory();
      session.resetSession();
      ui.setActiveSubnetId(cloned.subnets[0]?.id || '');
      ui.setSelectedNodeId(cloned.nodes[0]?.id || null);
      ui.setSelectedNodeIds([]);
      ui.setSelectedLinkId(null);
      ui.setSelectedWallId(null);
      ui.setAutoBattle(false);
      ui.setCanvasViewMode('flat');
      ui.setDrillDownSubnetId(null);
      topo.bumpScenarioLoadKey();
      topo.markDirty();
      const locName = getLocalizedPresetName(preset.id, preset.name, ui.locale);
      const locSub = getLocalizedPresetSubtitle(preset.id, preset.subtitle, ui.locale);
      session.pushEvent(
        'system',
        'info',
        bi(`Loaded scenario: ${locName}`, `切换场景：${locName}`),
        `${locSub}${res.bgp.updatesExchanged > 0 ? bi(` | BGP exchanged ${res.bgp.updatesExchanged} inter-AS routes`, ` | BGP 交换 ${res.bgp.updatesExchanged} 条跨 AS 路由`) : ''}`
      );
    },
    [convergeAllRouting, onPresetLoaded]
  );

  const handleConnectNodes = useCallback((sourceId: string, targetId: string) => {
    const topo = useTopologyStore.getState();
    const ui = useUiStore.getState();
    const exists = topo.manualLinks.some(
      (l) =>
        (l.sourceId === sourceId && l.targetId === targetId) ||
        (l.sourceId === targetId && l.targetId === sourceId)
    );
    if (exists) return;
    topo.pushHistory();
    const meta = MEDIUM_CATALOG[ui.connectMedium];
    topo.setManualLinks((prev) => [
      ...prev,
      {
        id: `lnk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        sourceId,
        targetId,
        medium: ui.connectMedium,
        bandwidthMbps: meta.bandwidthMbps,
        capacityMbps: meta.bandwidthMbps,
        latencyMs: meta.latencyMs,
        lossRate: meta.lossRate,
        linkSecurity: meta.defaultSecurity,
        active: true,
        jammed: false,
        portMode: 'access',
        ospfCost: Math.max(1, Math.min(65535, Math.round(100000 / Math.max(1, meta.bandwidthMbps)))),
      },
    ]);
    topo.markDirty();
    const mediumName = localizeMediumLabel(ui.connectMedium, meta.label, ui.locale);
    useSessionStore
      .getState()
      .pushEvent('system', 'info', bi(`Created ${mediumName} link`, `建立 ${mediumName} 链路`), meta.standard);
  }, []);

  const handleAddWall = useCallback((x1: number, y1: number, x2: number, y2: number) => {
    const topo = useTopologyStore.getState();
    const ui = useUiStore.getState();
    topo.pushHistory();
    const meta = WALL_CATALOG[ui.wallMaterial];
    topo.setWalls((prev) => [
      ...prev,
      {
        id: `wall-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        name: getLocalizedWallOption(ui.wallMaterial, { label: meta.label, desc: meta.desc }, ui.locale).label.split(' (')[0] ?? meta.label,
        material: ui.wallMaterial,
        x1,
        y1,
        x2,
        y2,
        attenuationDb: meta.attenuationDb,
      },
    ]);
    topo.markDirty();
    const wallLabel = getLocalizedWallOption(ui.wallMaterial, { label: meta.label, desc: meta.desc }, ui.locale).label;
    useSessionStore
      .getState()
      .pushEvent(
        'blue',
        'info',
        bi(`Added RF wall: ${wallLabel}`, `绘制物理 RF 墙体：${wallLabel}`),
        bi('Wireless links crossing this wall will attenuate RSSI.', '无线射线穿透该墙体时将自动衰减 RSSI。')
      );
  }, []);

  const handleDuplicateNode = useCallback((nodeId: string) => {
    const topo = useTopologyStore.getState();
    const ui = useUiStore.getState();
    const target = topo.nodes.find((n) => n.id === nodeId);
    if (!target) return;
    topo.pushHistory();
    const newId = `${target.type}-${Date.now()}-${Math.floor(Math.random() * 100)}`;
    const newIp = allocateNextIp(
      target.cidr,
      topo.nodes.map((n) => n.ip)
    );
    const cloned: HostNode = ensureNodeInterfaces({
      ...cloneData(target),
      id: newId,
      name: `${target.name}-Copy`,
      x: target.x + 56,
      y: target.y + 42,
      ip: newIp,
      mac: generateMac(newId),
      interfaces: target.interfaces?.map((nic, idx) =>
        idx === 0
          ? { ...nic, ip: newIp, mac: generateMac(newId) }
          : { ...nic, mac: generateMac(`${newId}-${idx}`) }
      ),
      arpTable: [],
      conntrack: [],
      sessionTable: [],
    });
    topo.setNodes((prev) => [...prev, cloned]);
    ui.setSelectedNodeId(newId);
    ui.setSelectedNodeIds([newId]);
    topo.markDirty();
    useSessionStore
      .getState()
      .pushEvent(
        'system',
        'info',
        bi(`Duplicated node: ${cloned.name}`, `复制节点：${cloned.name}`),
        bi(`Assigned IP ${newIp} (${cloned.cidr})`, `已自动分配 IP ${newIp} (${cloned.cidr})`),
        newId
      );
  }, []);

  const handleToggleQuarantineNode = useCallback((nodeId: string) => {
    const topo = useTopologyStore.getState();
    topo.pushHistory();
    topo.setNodes((prev) =>
      prev.map((n) =>
        n.id === nodeId ? { ...n, status: n.status === 'quarantined' ? 'online' : 'quarantined' } : n
      )
    );
    topo.markDirty();
  }, []);

  const handleToggleLinkJammed = useCallback((linkId: string) => {
    const topo = useTopologyStore.getState();
    topo.pushHistory();
    topo.setManualLinks((prev) => prev.map((l) => (l.id === linkId ? { ...l, jammed: !l.jammed } : l)));
    topo.markDirty();
  }, []);

  const handleDeleteNodeById = useCallback((nodeId: string) => {
    const topo = useTopologyStore.getState();
    const ui = useUiStore.getState();
    topo.pushHistory();
    deleteNodes(new Set([nodeId]));
    if (ui.selectedNodeId === nodeId) ui.setSelectedNodeId(null);
    ui.setSelectedNodeIds(ui.selectedNodeIds.filter((id) => id !== nodeId));
    topo.markDirty();
  }, []);

  const handleDeleteLinkById = useCallback((linkId: string) => {
    const topo = useTopologyStore.getState();
    const ui = useUiStore.getState();
    topo.pushHistory();
    topo.setManualLinks((prev) => prev.filter((l) => l.id !== linkId));
    if (ui.selectedLinkId === linkId) ui.setSelectedLinkId(null);
    topo.markDirty();
  }, []);

  const handleQuickAddDevice = useCallback((d: DeviceType) => {
    const count = useTopologyStore.getState().nodes.length;
    addDeviceNode(d, 190 + (count % 4) * 96, 160 + Math.floor(count / 4) * 104);
  }, []);

  const handleSelectNode = useCallback((id: string | null) => {
    const ui = useUiStore.getState();
    ui.setSelectedNodeId(id);
    if (id) {
      ui.setSelectedLinkId(null);
      ui.setSelectedWallId(null);
    }
  }, []);

  const handleSelectLink = useCallback((id: string | null) => {
    const ui = useUiStore.getState();
    ui.setSelectedLinkId(id);
    if (id) {
      ui.setSelectedNodeId(null);
      ui.setSelectedNodeIds([]);
      ui.setSelectedWallId(null);
      ui.setDockTab('host');
    }
  }, []);

  const handleSelectWall = useCallback((id: string | null) => {
    const ui = useUiStore.getState();
    ui.setSelectedWallId(id);
    if (id) {
      ui.setSelectedNodeId(null);
      ui.setSelectedNodeIds([]);
      ui.setSelectedLinkId(null);
      ui.setDockTab('host');
    }
  }, []);

  const handleMoveNodes = useCallback((moves: { id: string; x: number; y: number }[]) => {
    const map = new Map(moves.map((m) => [m.id, m]));
    const topo = useTopologyStore.getState();
    topo.setNodes((prev) =>
      prev.map((n) => {
        const mv = map.get(n.id);
        return mv ? { ...n, x: mv.x, y: mv.y } : n;
      })
    );
  }, []);

  const handlePlaceNodeAt = useCallback(
    (x: number, y: number) => addDeviceNode(useUiStore.getState().placeDeviceType, x, y),
    []
  );

  const handleToggleSubnetCollapse = useCallback((sid: string) => {
    const topo = useTopologyStore.getState();
    topo.setSubnets((prev) => prev.map((s) => (s.id === sid ? { ...s, collapsed: !s.collapsed } : s)));
    topo.markDirty();
  }, []);

  const handleDeleteSelected = useCallback(() => {
    const topo = useTopologyStore.getState();
    const ui = useUiStore.getState();
    const ids = ui.selectedNodeIds.length ? ui.selectedNodeIds : ui.selectedNodeId ? [ui.selectedNodeId] : [];
    if (!ids.length && !ui.selectedLinkId && !ui.selectedWallId) return;
    topo.pushHistory();
    if (ids.length) {
      deleteNodes(new Set(ids));
      ui.setSelectedNodeIds([]);
      ui.setSelectedNodeId(null);
    } else if (ui.selectedLinkId) {
      const lid = ui.selectedLinkId;
      topo.setManualLinks((p) => p.filter((l) => l.id !== lid));
      ui.setSelectedLinkId(null);
    } else if (ui.selectedWallId) {
      const wid = ui.selectedWallId;
      topo.setWalls((p) => p.filter((w) => w.id !== wid));
      ui.setSelectedWallId(null);
    }
    topo.markDirty();
  }, []);

  const prefabAndPack = usePrefabAndPackOps(convergeAllRouting);

  return {
    convergeAllRouting,
    loadPreset,
    addDeviceNode,
    handleConnectNodes,
    handleAddWall,
    handleDuplicateNode,
    handleToggleQuarantineNode,
    handleToggleLinkJammed,
    handleDeleteNodeById,
    handleDeleteLinkById,
    handleQuickAddDevice,
    handleSelectNode,
    handleSelectLink,
    handleSelectWall,
    handleMoveNodes,
    handlePlaceNodeAt,
    handleToggleSubnetCollapse,
    handleDeleteSelected,
    ...prefabAndPack,
  };
}
