import React, { Suspense, lazy, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Send, Swords, Cpu, Network, KeyRound, Award } from 'lucide-react';
import {
  HostNode,
  MitmRule,
  NetworkLink,
  RfWall,
  ScenarioPreset,
  StpSummary,
  TrafficFlowSpec,
} from '../../engine/types';
import { PacketDispatchOutcome, SendPacketRequest } from '../../engine/dispatch/packetDispatchCore';
import { HandshakeSequenceRequest } from '../../engine/dispatch/handshakeRunner';
import { deleteNodes } from '../../hooks/deleteNodes';
import { assignHostToSubnetWithNicSync, updateSubnetWithMemberSync } from './dockHelpers';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useUiStore } from '../../store/uiStore';
import { useBi, useT } from '../../i18n';
import { PanelErrorBoundary } from './PanelErrorBoundary';
import { ComposePanel } from '../panels/ComposePanel';

const WarfarePanel = lazy(() => import('../panels/WarfarePanel').then((m) => ({ default: m.WarfarePanel })));
const HostInspector = lazy(() => import('../inspector/HostInspector').then((m) => ({ default: m.HostInspector })));
const SubnetPanel = lazy(() => import('../panels/SubnetPanel').then((m) => ({ default: m.SubnetPanel })));
const CryptoLabPanel = lazy(() => import('../panels/CryptoLabPanel').then((m) => ({ default: m.CryptoLabPanel })));
const MissionsPanel = lazy(() => import('../panels/MissionsPanel').then((m) => ({ default: m.MissionsPanel })));

interface RightDockPanelProps {
  selectedNode: HostNode | null;
  selectedLink: NetworkLink | null;
  effectiveLinks: NetworkLink[];
  stp: StpSummary;
  sendPacketCore: (req: SendPacketRequest) => Promise<PacketDispatchOutcome>;
  onRunHandshakeSequence: (opts: HandshakeSequenceRequest) => Promise<void>;
  onRunDhcpDora: (clientId: string) => Promise<void>;
  onRunDnsQuery: (clientId: string, domain: string) => Promise<string>;
  onUpsertFlow: (flow: TrafficFlowSpec) => void;
  onLoadPreset: (preset: ScenarioPreset) => void;
  onDeleteNodeById: (nodeId: string) => void;
  onDeleteLinkById: (linkId: string) => void;
  onStartMitm: (
    attackerId: string,
    victimId: string,
    targetId: string,
    tamperEnabled: boolean,
    tamperText: string,
    rule?: MitmRule
  ) => string;
  onPortScan: (attackerId: string, targetId: string) => Promise<string>;
  onSynFlood: (attackerId: string, targetId: string) => Promise<void>;
  onRfJam: (attackerId: string) => void;
  onReplayLatest: () => void;
  onBlueHardenAll: () => void;
  onBlueEnableDaiAll: () => void;
  onBlueToggleIpsAll: (enabled: boolean) => void;
  onBlueQuarantineRed: (quarantine: boolean) => void;
  onAddAclDeny: (hostId: string, ip: string) => void;
  onTriggerOspfConverge: () => Promise<void>;
  onTriggerBgpConverge: () => void;
  onToggleBgpHijack: () => void;
  onEnableRpkiAll: () => void;
  onExportAuditReport: () => Promise<void>;
  onExportDiagnostics: () => Promise<void>;
  onArenaUpdateNode?: (id: string, patch: Partial<HostNode>) => boolean;
  onArenaDeleteWall?: (id: string) => boolean;
  onArenaStopAllMitm?: () => void;
  onArenaTerminalCommand?: (nodeId: string, command: string) => Promise<string[] | null>;
  allowedTabs?: ReadonlyArray<'compose' | 'warfare' | 'host' | 'subnets' | 'crypto' | 'missions'>;
}

export const RightDockPanel: React.FC<RightDockPanelProps> = ({
  selectedNode,
  selectedLink,
  effectiveLinks,
  stp,
  sendPacketCore,
  onRunHandshakeSequence,
  onRunDhcpDora,
  onRunDnsQuery,
  onUpsertFlow,
  onLoadPreset,
  onDeleteNodeById,
  onDeleteLinkById,
  onStartMitm,
  onPortScan,
  onSynFlood,
  onRfJam,
  onReplayLatest,
  onBlueHardenAll,
  onBlueEnableDaiAll,
  onBlueToggleIpsAll,
  onBlueQuarantineRed,
  onAddAclDeny,
  onTriggerOspfConverge,
  onTriggerBgpConverge,
  onToggleBgpHijack,
  onEnableRpkiAll,
  onExportAuditReport,
  onExportDiagnostics,
  onArenaUpdateNode,
  onArenaDeleteWall,
  onArenaStopAllMitm,
  onArenaTerminalCommand,
  allowedTabs,
}) => {
  const topo = useTopologyStore(
    useShallow((s) => ({
      activePresetId: s.activePresetId,
      customMissions: s.customMissions,
      nodes: s.nodes,
      subnets: s.subnets,
      walls: s.walls,
      markDirty: s.markDirty,
      pushHistory: s.pushHistory,
      setCustomMissions: s.setCustomMissions,
      setFlows: s.setFlows,
      setManualLinks: s.setManualLinks,
      setNodes: s.setNodes,
      setSubnets: s.setSubnets,
      setWalls: s.setWalls,
    }))
  );
  const ui = useUiStore(
    useShallow((s) => ({
      dockTab: s.dockTab,
      rightDockWidth: s.rightDockWidth,
      selectedNodeId: s.selectedNodeId,
      selectedNodeIds: s.selectedNodeIds,
      selectedWallId: s.selectedWallId,
      setActiveSubnetId: s.setActiveSubnetId,
      setDockTab: s.setDockTab,
      setSelectedNodeId: s.setSelectedNodeId,
      setSelectedNodeIds: s.setSelectedNodeIds,
      setSelectedWallId: s.setSelectedWallId,
    }))
  );
  const session = useSessionStore(
    useShallow((s) => ({
      bgpHijack: s.bgpHijack,
      dnsPoisonActive: s.dnsPoisonActive,
      mitmSessions: s.mitmSessions,
      packets: s.packets,
      scores: s.scores,
      tcpSessions: s.tcpSessions,
      vpnTunnels: s.vpnTunnels,
      pushEvent: s.pushEvent,
      setDnsPoisonActive: s.setDnsPoisonActive,
      setMitmSessions: s.setMitmSessions,
    }))
  );
  const t = useT();
  const bi = useBi();
  const lastHistoryCoalesceRef = useRef<{ key: string; at: number } | null>(null);

  const handleUpdateNode = (id: string, patch: Partial<HostNode>, opts?: { coalesceKey?: string }) => {
    if (onArenaUpdateNode?.(id, patch)) return;
    const now = Date.now();
    if (opts?.coalesceKey) {
      const prev = lastHistoryCoalesceRef.current;
      if (!prev || prev.key !== opts.coalesceKey || now - prev.at > 1200) {
        topo.pushHistory();
      }
      lastHistoryCoalesceRef.current = { key: opts.coalesceKey, at: now };
    } else {
      lastHistoryCoalesceRef.current = null;
      topo.pushHistory();
    }
    topo.setNodes((p) => p.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    topo.markDirty();
  };

  const selectedWall = topo.walls.find((w) => w.id === ui.selectedWallId) ?? null;
  const selectedNodes =
    ui.selectedNodeIds.length > 1
      ? topo.nodes.filter((n) => ui.selectedNodeIds.includes(n.id))
      : [];

  const handleUpdateWall = (id: string, patch: Partial<RfWall>) => {
    topo.pushHistory();
    topo.setWalls((p) => p.map((w) => (w.id === id ? { ...w, ...patch } : w)));
    topo.markDirty();
  };

  const handleDeleteWall = (id: string) => {
    if (onArenaDeleteWall?.(id)) return;
    topo.pushHistory();
    topo.setWalls((p) => p.filter((w) => w.id !== id));
    if (ui.selectedWallId === id) ui.setSelectedWallId(null);
    topo.markDirty();
  };

  const handleBatchUpdateNodes = (ids: string[], patch: Partial<HostNode>) => {
    const idSet = new Set(ids);
    topo.pushHistory();
    topo.setNodes((p) => p.map((n) => (idSet.has(n.id) ? { ...n, ...patch } : n)));
    topo.markDirty();
  };

  const handleBatchDeleteNodes = (ids: string[]) => {
    if (ids.length === 0) return;
    topo.pushHistory();
    deleteNodes(new Set(ids));
    topo.markDirty();
  };

  const handleUpdateSubnet = updateSubnetWithMemberSync;

  const allTabDefs = [
    ['compose', Send, t.tabCompose],
    ['warfare', Swords, t.tabWarfare],
    ['host', Cpu, t.tabHost],
    ['subnets', Network, t.tabSubnets],
    ['crypto', KeyRound, t.tabCrypto],
    ['missions', Award, t.tabMissions],
  ] as const;
  const visibleTabs = allowedTabs ? allTabDefs.filter(([k]) => allowedTabs.includes(k)) : allTabDefs;
  const activeTab = visibleTabs.some(([k]) => k === ui.dockTab)
    ? ui.dockTab
    : (visibleTabs[0]?.[0] ?? 'compose');

  return (
    <aside className="right-dock" style={{ width: ui.rightDockWidth }}>
      <div className="dock-tabs">
        {visibleTabs.map(([key, Icon, label]) => (
          <button
            key={key}
            className={`dock-tab ${activeTab === key ? 'active' : ''}`}
            onClick={() => ui.setDockTab(key)}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      <div className="dock-content">
        <PanelErrorBoundary panelName={bi('Right Dock', '右侧控制台')} onExportDiagnostics={onExportDiagnostics}>
          <Suspense
            fallback={
              <div className="sketch-card text-xs text-muted" style={{ textAlign: 'center', padding: 18 }}>
                {bi('Loading panel…', '正在加载面板…')}
              </div>
            }
          >
            {activeTab === 'compose' && (
            <ComposePanel
              nodes={topo.nodes}
              selectedNodeId={ui.selectedNodeId}
              onSendPacket={async (o) => {
                await sendPacketCore(o);
              }}
              onRunHandshakeSequence={onRunHandshakeSequence}
              onRunDhcpDora={onRunDhcpDora}
              onRunDnsQuery={async (cid, dom) => {
                await onRunDnsQuery(cid, dom);
              }}
            />
          )}
          {activeTab === 'warfare' && (
            <WarfarePanel
              nodes={topo.nodes}
              mitmSessions={session.mitmSessions}
              hasCapturedPacket={session.packets.length > 0}
              onToggleSniff={(id, enabled) => {
                handleUpdateNode(id, { sniffing: enabled });
                session.pushEvent('red', 'info', bi(`Promiscuous sniffing ${enabled ? 'enabled' : 'disabled'}`, `混杂嗅探已${enabled ? '开启' : '关闭'}`), '', id);
              }}
              onStartMitm={onStartMitm}
              onStopAllMitm={() => {
                if (onArenaStopAllMitm) onArenaStopAllMitm();
                else session.setMitmSessions([]);
                session.pushEvent('system', 'info', bi('Stopped all MITM sessions', '已停止全部 MITM 会话'), '');
              }}
              onStartBotnetFlow={(flow) => {
                topo.setFlows((prev) => [...prev, flow]);
                onUpsertFlow(flow);
                session.pushEvent('red', 'critical', flow.name, bi(`Target ${flow.targetId} injected into congestion engine.`, `目标 ${flow.targetId}，已注入拥塞引擎。`));
              }}
              onPortScan={(a, tgt) => {
                void onPortScan(a, tgt);
              }}
              onSynFlood={(a, tgt) => {
                void onSynFlood(a, tgt);
              }}
              onRfJam={onRfJam}
              onReplayLatest={onReplayLatest}
              onBlueHardenAll={onBlueHardenAll}
              onBlueEnableDaiAll={onBlueEnableDaiAll}
              onBlueToggleIpsAll={onBlueToggleIpsAll}
              onBlueQuarantineRed={onBlueQuarantineRed}
              onBlueAddAclBlock={onAddAclDeny}
            />
          )}
          {activeTab === 'host' && (
            <HostInspector
              node={selectedNode}
              selectedLink={selectedLink}
              selectedWall={selectedWall}
              selectedNodes={selectedNodes}
              allNodes={topo.nodes}
              subnets={topo.subnets}
              onUpdateNode={handleUpdateNode}
              onUpdateLink={(id, patch) => {
                lastHistoryCoalesceRef.current = null;
                topo.pushHistory();
                topo.setManualLinks((p) => p.map((l) => (l.id === id ? { ...l, ...patch } : l)));
                topo.markDirty();
              }}
              onUpdateWall={handleUpdateWall}
              onDeleteNode={onDeleteNodeById}
              onDeleteLink={onDeleteLinkById}
              onDeleteWall={handleDeleteWall}
              onBatchUpdateNodes={handleBatchUpdateNodes}
              onBatchDeleteNodes={handleBatchDeleteNodes}
              onReconvergeBgp={onTriggerBgpConverge}
              terminalActions={{
                allLinks: effectiveLinks,
                walls: topo.walls,
                vpnTunnels: session.vpnTunnels,
                recentPackets: session.packets,
                onSendPacket: async (o) =>
                  (
                    await sendPacketCore({
                      sourceId: o.sourceId,
                      targetId: o.targetId,
                      protocol: o.protocol,
                      dstPort: o.dstPort,
                      payload: o.payload,
                      crypto: o.crypto,
                      preferredMedium: o.medium,
                      wirePacket: o.wirePacket,
                    })
                  ).summary,
                onPortScan,
                onStartArpSpoof: (a, v, tgt) => onStartMitm(a, v, tgt, false, ''),
                onToggleSniff: (id, enabled) => {
                  topo.setNodes((p) => p.map((n) => (n.id === id ? { ...n, sniffing: enabled } : n)));
                  topo.markDirty();
                },
                onAddFirewallDeny: onAddAclDeny,
                onUpdateHost: (id, patch) => handleUpdateNode(id, patch),
                onDnsLookup: onRunDnsQuery,
                onRunRemoteCommand: onArenaTerminalCommand,
              }}
            />
          )}
          {activeTab === 'subnets' && (
            <SubnetPanel
              subnets={topo.subnets}
              nodes={topo.nodes}
              onAddSubnet={(s) => {
                topo.pushHistory();
                topo.setSubnets((p) => [...p, s]);
                ui.setActiveSubnetId(s.id);
                topo.markDirty();
                session.pushEvent('system', 'success', bi(`Added CIDR subnet: ${s.cidr}`, `新增 CIDR 子网：${s.cidr}`), s.name);
              }}
              onUpdateSubnet={handleUpdateSubnet}
              onDeleteSubnet={(id) => {
                topo.pushHistory();
                topo.setSubnets((p) => p.filter((s) => s.id !== id));
                topo.markDirty();
              }}
              onAssignHostToSubnet={assignHostToSubnetWithNicSync}
            />
          )}
          {activeTab === 'crypto' && <CryptoLabPanel onLoadPreset={onLoadPreset} />}
          {activeTab === 'missions' && (
            <MissionsPanel
              ctx={{
                nodes: topo.nodes,
                links: effectiveLinks,
                walls: topo.walls,
                mitmSessions: session.mitmSessions,
                packets: session.packets,
                tcpSessions: session.tcpSessions,
                scores: session.scores,
                stp,
              }}
              activePresetId={topo.activePresetId}
              bgpHijack={session.bgpHijack}
              dnsPoisonActive={session.dnsPoisonActive}
              customMissions={topo.customMissions}
              onSelectPreset={onLoadPreset}
              onTriggerOspfConverge={onTriggerOspfConverge}
              onTriggerBgpConverge={onTriggerBgpConverge}
              onToggleBgpHijack={onToggleBgpHijack}
              onEnableRpkiAll={onEnableRpkiAll}
              onToggleDnsPoison={() => session.setDnsPoisonActive((v) => !v)}
              onExportAuditReport={onExportAuditReport}
              onAddCustomMission={(m) => {
                topo.setCustomMissions((p) => [m, ...p]);
                topo.markDirty();
              }}
              onDeleteCustomMission={(id) => {
                topo.setCustomMissions((p) => p.filter((m) => m.id !== id));
                topo.markDirty();
              }}
            />
          )}
          </Suspense>
        </PanelErrorBoundary>
      </div>
    </aside>
  );
};
