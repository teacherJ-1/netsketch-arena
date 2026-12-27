import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Cpu, Pause, Play, RotateCcw } from 'lucide-react';
import { createDesDistributedCrackPreset } from '../../engine/presets/desChallenge';
import { computeEffectiveLinks } from '../../engine/routerEngine';
import { convergeOspfNetwork } from '../../engine/routingProtocolEngine';
import { convergeBgpInternet } from '../../engine/bgpEngine';
import { discoverVpnTunnels } from '../../engine/cloudInfraEngine';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useNodeRuntimeStore } from '../../store/nodeRuntimeStore';
import { usePacketDispatcher } from '../../hooks/usePacketDispatcher';
import { useNodeRuntimeEngine } from '../../hooks/useNodeRuntimeEngine';
import { useStructuralNodes } from '../../hooks/useAppStores';
import { NetworkCanvas } from '../../components/canvas/NetworkCanvas';
import type { SettledPacketUpdate } from '../../components/canvas/PacketFlightLayer';
import { WorkspaceHeader } from '../../shared-ui';
import { useBi } from '../../i18n';
import type { WorkspaceProps } from '../catalog';
import { ComputeClusterControls } from './ComputeClusterControls';
import { ComputeCodeIde } from './ComputeCodeIde';

export const ComputeGridWorkspace: React.FC<WorkspaceProps> = ({
  onBackToHub,
  onOpenDiagnostics,
}) => {
  const bi = useBi();
  const nodes = useTopologyStore((s) => s.nodes);
  const manualLinks = useTopologyStore((s) => s.manualLinks);
  const walls = useTopologyStore((s) => s.walls);
  const subnets = useTopologyStore((s) => s.subnets);
  const scenarioLoadKey = useTopologyStore((s) => s.scenarioLoadKey);
  const packets = useSessionStore((s) => s.packets);
  const callouts = useSessionStore((s) => s.callouts);
  const computeRunning = useNodeRuntimeStore((s) => s.computeRunning);
  const setComputeRunning = useNodeRuntimeStore((s) => s.setComputeRunning);
  const resetAllRuntime = useNodeRuntimeStore((s) => s.resetAllRuntime);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Load isolated DES distributed cluster preset on entry (without running net-sim autosave persistence).
  useEffect(() => {
    const preset = createDesDistributedCrackPreset();
    const { links } = computeEffectiveLinks(preset.nodes, preset.links, preset.walls ?? []);
    const ospf = convergeOspfNetwork(preset.nodes, links);
    const bgp = convergeBgpInternet(ospf.updatedNodes, links, null, preset.subnets);
    const topo = useTopologyStore.getState();
    const session = useSessionStore.getState();
    topo.setActivePresetId(preset.id);
    topo.setSubnets(preset.subnets);
    topo.setNodes(bgp.updatedNodes);
    topo.setManualLinks(preset.links);
    topo.setWalls(preset.walls ?? []);
    topo.bumpScenarioLoadKey();
    session.resetSession();
    const firstWorker = bgp.updatedNodes.find((n) => n.type === 'pc')?.id ?? bgp.updatedNodes[0]?.id ?? null;
    setSelectedNodeId(firstWorker);
    return () => {
      useNodeRuntimeStore.getState().setComputeRunning(false);
    };
  }, []);

  const structuralNodes = useStructuralNodes(nodes);
  const { links: effectiveLinks, stp } = useMemo(
    () => computeEffectiveLinks(structuralNodes, manualLinks, walls),
    [structuralNodes, manualLinks, walls]
  );
  const vpnTunnels = useMemo(() => discoverVpnTunnels(structuralNodes), [structuralNodes]);

  useEffect(() => {
    useSessionStore.getState().setDerivedLinks(effectiveLinks, stp, vpnTunnels);
  }, [effectiveLinks, stp, vpnTunnels]);

  const { sendPacketCore } = usePacketDispatcher({});
  useNodeRuntimeEngine({ sendPacketCore });

  const handlePacketsSettled = useCallback((updates: SettledPacketUpdate[]) => {
    if (updates.length === 0) return;
    const statusMap = new Map(updates.map((u) => [u.id, u.status]));
    useSessionStore
      .getState()
      .setPackets((prev) =>
        prev.map((p) => (statusMap.has(p.id) ? { ...p, progress: 1, status: statusMap.get(p.id)! } : p))
      );
  }, []);

  const handleMoveNodes = useCallback((moves: Array<{ id: string; x: number; y: number }>) => {
    const map = new Map(moves.map((m) => [m.id, m]));
    useTopologyStore
      .getState()
      .setNodes((prev) => prev.map((n) => (map.has(n.id) ? { ...n, x: map.get(n.id)!.x, y: map.get(n.id)!.y } : n)));
  }, []);

  return (
    <div
      data-testid="workspace-compute-grid"
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--paper-bg)',
        color: 'var(--ink)',
      }}
    >
      <WorkspaceHeader
        title={bi('JS Distributed Compute Grid', 'JS 分布式节点算力平台')}
        subtitle={bi('Isolated Cluster Canvas · Sandboxed Worker IDE · LAN Device Bridge', '独立集群画布 · 沙盒多节点代码工坊 · 局域网真机算力接入')}
        badge={computeRunning ? bi('RUNNING', '运行中') : bi('IDLE', '已暂停')}
        badgeTone={computeRunning ? 'teal' : 'amber'}
        icon={<Cpu size={18} color="var(--teal)" />}
        onBackToHub={onBackToHub}
        onOpenDiagnostics={onOpenDiagnostics}
        center={
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`sketch-btn sm ${computeRunning ? 'danger' : 'primary'}`}
              data-testid="compute-run-toggle-btn"
              onClick={() => setComputeRunning(!computeRunning)}
            >
              {computeRunning ? <Pause size={13} /> : <Play size={13} />}{' '}
              {computeRunning ? bi('Pause Cluster', '暂停集群运行') : bi('Run Cluster', '启动全部节点程序')}
            </button>
            <button
              type="button"
              className="sketch-btn sm"
              data-testid="compute-reset-kv-btn"
              onClick={resetAllRuntime}
            >
              <RotateCcw size={13} /> {bi('Reset All KV', '彻底清空 KV 状态')}
            </button>
          </div>
        }
      />

      <main
        style={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'minmax(380px, 43%) minmax(420px, 57%)',
          gap: 12,
          padding: 12,
          overflow: 'hidden',
        }}
      >
        {/* Left: Live Cluster Topology Canvas + Judge/LAN Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0, overflowY: 'auto' }}>
          <div
            style={{
              flex: 1,
              minHeight: 280,
              border: '2px solid var(--border-ink)',
              borderRadius: 10,
              overflow: 'hidden',
              position: 'relative',
              background: 'var(--canvas-bg)',
            }}
          >
            <NetworkCanvas
              scenarioLoadKey={scenarioLoadKey}
              nodes={nodes}
              links={effectiveLinks}
              walls={walls}
              vpnTunnels={vpnTunnels}
              stp={stp}
              subnets={subnets}
              packets={packets}
              running={true}
              speed={1}
              onPacketsSettled={handlePacketsSettled}
              mitmSessions={[]}
              callouts={callouts}
              tool="select"
              connectMedium="ethernet"
              wallMaterial="concrete"
              selectedNodeId={selectedNodeId}
              selectedNodeIds={selectedNodeId ? [selectedNodeId] : []}
              selectedLinkId={null}
              selectedWallId={null}
              showSubnets={true}
              showRadios={false}
              showLinkLabels={false}
              showMinimap={false}
              onSelectNode={(id) => setSelectedNodeId(id)}
              onSelectNodeIds={(ids) => setSelectedNodeId(ids[0] ?? null)}
              onSelectLink={() => {}}
              onSelectWall={() => {}}
              onBeforeMoveNodes={() => {}}
              onMoveNodes={handleMoveNodes}
              onPlaceNodeAt={() => {}}
              onConnectNodes={() => {}}
              onAddWall={() => {}}
              onToggleSubnetCollapse={() => {}}
              onDeleteSelected={() => {}}
            />
          </div>
          <ComputeClusterControls />
        </div>

        {/* Right: Multi-Node JS Code IDE & Console */}
        <div style={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <ComputeCodeIde
            nodes={nodes}
            selectedNodeId={selectedNodeId}
            onSelectNodeId={setSelectedNodeId}
          />
        </div>
      </main>
    </div>
  );
};

export default ComputeGridWorkspace;
