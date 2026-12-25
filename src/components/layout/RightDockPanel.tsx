import React, { useRef } from 'react';
import { Send, Swords, Cpu, Network, KeyRound, Award } from 'lucide-react';
import {
  HostNode,
  MitmRule,
  NetworkLink,
  ScenarioPreset,
  StpSummary,
  TrafficFlowSpec,
} from '../../engine/types';
import { allocateNextIp } from '../../engine/subnet';
import { PacketDispatchOutcome, SendPacketRequest } from '../../engine/dispatch/packetDispatchCore';
import { HandshakeSequenceRequest } from '../../engine/dispatch/handshakeRunner';
import { useTopologyStore } from '../../store/topologyStore';
import { useSessionStore } from '../../store/sessionStore';
import { useUiStore } from '../../store/uiStore';
import { useBi, useT } from '../../i18n';
import { PanelErrorBoundary } from './PanelErrorBoundary';
import { ComposePanel } from '../panels/ComposePanel';
import { WarfarePanel } from '../panels/WarfarePanel';
import { HostInspector } from '../inspector/HostInspector';
import { SubnetPanel } from '../panels/SubnetPanel';
import { CryptoLabPanel } from '../panels/CryptoLabPanel';
import { MissionsPanel } from '../panels/MissionsPanel';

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
}) => {
  const topo = useTopologyStore();
  const ui = useUiStore();
  const session = useSessionStore();
  const t = useT();
  const bi = useBi();
  const lastHistoryCoalesceRef = useRef<{ key: string; at: number } | null>(null);

  const handleUpdateNode = (id: string, patch: Partial<HostNode>, opts?: { coalesceKey?: string }) => {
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

  return (
    <aside className="right-dock" style={{ width: ui.rightDockWidth }}>
      <div className="dock-tabs">
        {(
          [
            ['compose', Send, t.tabCompose],
            ['warfare', Swords, t.tabWarfare],
            ['host', Cpu, t.tabHost],
            ['subnets', Network, t.tabSubnets],
            ['crypto', KeyRound, t.tabCrypto],
            ['missions', Award, t.tabMissions],
          ] as const
        ).map(([key, Icon, label]) => (
          <button
            key={key}
            className={`dock-tab ${ui.dockTab === key ? 'active' : ''}`}
            onClick={() => ui.setDockTab(key)}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      <div className="dock-content">
        <PanelErrorBoundary panelName={bi('Right Dock', '右侧控制台')} onExportDiagnostics={onExportDiagnostics}>
          {ui.dockTab === 'compose' && (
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
          {ui.dockTab === 'warfare' && (
            <WarfarePanel
              nodes={topo.nodes}
              mitmSessions={session.mitmSessions}
              hasCapturedPacket={session.packets.length > 0}
              onToggleSniff={(id, enabled) => {
                topo.pushHistory();
                topo.setNodes((p) => p.map((n) => (n.id === id ? { ...n, sniffing: enabled } : n)));
                topo.markDirty();
                session.pushEvent('red', 'info', bi(`Promiscuous sniffing ${enabled ? 'enabled' : 'disabled'}`, `混杂嗅探已${enabled ? '开启' : '关闭'}`), '', id);
              }}
              onStartMitm={onStartMitm}
              onStopAllMitm={() => {
                session.setMitmSessions([]);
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
          {ui.dockTab === 'host' && (
            <HostInspector
              node={selectedNode}
              selectedLink={selectedLink}
              allNodes={topo.nodes}
              subnets={topo.subnets}
              onUpdateNode={handleUpdateNode}
              onUpdateLink={(id, patch) => {
                lastHistoryCoalesceRef.current = null;
                topo.pushHistory();
                topo.setManualLinks((p) => p.map((l) => (l.id === id ? { ...l, ...patch } : l)));
                topo.markDirty();
              }}
              onDeleteNode={onDeleteNodeById}
              onDeleteLink={onDeleteLinkById}
              onReconvergeBgp={onTriggerBgpConverge}
              terminalActions={{
                allLinks: effectiveLinks,
                onSendPacket: async (o) =>
                  (
                    await sendPacketCore({
                      sourceId: o.sourceId,
                      targetId: o.targetId,
                      protocol: o.protocol,
                      payload: o.payload,
                      crypto: o.crypto,
                      preferredMedium: o.medium,
                    })
                  ).summary,
                onPortScan,
                onStartArpSpoof: (a, v, tgt) => onStartMitm(a, v, tgt, false, ''),
                onToggleSniff: (id, enabled) => {
                  topo.setNodes((p) => p.map((n) => (n.id === id ? { ...n, sniffing: enabled } : n)));
                  topo.markDirty();
                },
                onAddFirewallDeny: onAddAclDeny,
                onDnsLookup: onRunDnsQuery,
              }}
            />
          )}
          {ui.dockTab === 'subnets' && (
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
              onDeleteSubnet={(id) => {
                topo.pushHistory();
                topo.setSubnets((p) => p.filter((s) => s.id !== id));
                topo.markDirty();
              }}
              onAssignHostToSubnet={(hostId, sub) => {
                topo.pushHistory();
                const newIp = allocateNextIp(
                  sub.cidr,
                  topo.nodes.filter((n) => n.id !== hostId).map((n) => n.ip)
                );
                topo.setNodes((p) =>
                  p.map((n) =>
                    n.id === hostId
                      ? {
                          ...n,
                          ip: newIp,
                          cidr: sub.cidr,
                          gateway: sub.gateway,
                          vlanId: sub.vlanId,
                          asNumber: sub.asNumber,
                          routes: [
                            {
                              destinationCidr: sub.cidr,
                              nextHop: '0.0.0.0',
                              interfaceName: 'eth0',
                              metric: 0,
                              proto: 'C',
                            },
                            {
                              destinationCidr: '0.0.0.0/0',
                              nextHop: sub.gateway,
                              interfaceName: 'eth0',
                              metric: 10,
                              proto: 'S',
                            },
                          ],
                        }
                      : n
                  )
                );
                topo.markDirty();
                session.pushEvent(
                  'system',
                  'info',
                  bi('DHCP Subnet Reassignment', 'DHCP 重分配子网'),
                  bi(`Node assigned to ${sub.cidr} (${newIp})`, `节点已划入 ${sub.cidr} (${newIp})`),
                  hostId
                );
              }}
            />
          )}
          {ui.dockTab === 'crypto' && <CryptoLabPanel />}
          {ui.dockTab === 'missions' && (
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
        </PanelErrorBoundary>
      </div>
    </aside>
  );
};
