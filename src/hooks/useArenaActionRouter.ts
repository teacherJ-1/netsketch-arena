import { useEffect, useMemo, useRef } from 'react';
import { DeviceType, HostNode, MitmRule, RfWall, ScenarioPreset } from '../engine/types';
import { WALL_CATALOG } from '../engine/catalog';
import { PacketDispatchOutcome, SendPacketRequest } from '../engine/dispatch/packetDispatchCore';
import { useArenaStore } from '../store/arenaStore';
import { useSessionStore } from '../store/sessionStore';
import { useUiStore } from '../store/uiStore';
import { getLocalizedWallOption } from '../i18n/detectLocale';
import { buildDeviceNode } from './addDeviceNode';
import { useLanArena } from './useLanArena';

export interface ArenaActionRouterDeps {
  sendPacketCore: (req: SendPacketRequest) => Promise<PacketDispatchOutcome>;
  loadPreset: (preset: ScenarioPreset) => void;
  onRunDnsQuery: (clientId: string, domain: string) => Promise<string>;
  handleStartMitm: (
    attackerId: string,
    victimId: string,
    targetId: string,
    tamperEnabled: boolean,
    tamperText: string,
    rule?: MitmRule
  ) => string;
  handlePortScan: (attackerId: string, targetId: string) => Promise<string>;
  handleSynFlood: (attackerId: string, targetId: string) => Promise<void>;
  handleRfJam: (attackerId: string) => void;
  handleBlueHardenAll: () => void;
  handleBlueEnableDaiAll: () => void;
  handleBlueToggleIpsAll: (enabled: boolean) => void;
  handleAddAclDeny: (hostId: string, ip: string) => void;
  handleTriggerOspfConverge: () => Promise<void>;
  handleTriggerBgpConverge: () => void;
  handleToggleBgpHijack: () => void;
  handleEnableRpkiAll: () => void;
  handleDeleteNodeById: (nodeId: string) => void;
  handleConnectNodes: (sourceId: string, targetId: string) => void;
  handleAddWall: (x1: number, y1: number, x2: number, y2: number) => void;
  handlePlaceNodeAt: (x: number, y: number) => void;
  handleQuickAddDevice: (dtype: DeviceType) => void;
  addDeviceNode: (dtype: DeviceType, x: number, y: number) => void;
}

/**
 * Combines `useLanArena` with authoritative action interception so `App.tsx` stays concise.
 */
export function useArenaActionRouter(deps: ArenaActionRouterDeps) {
  const depsRef = useRef(deps);
  useEffect(() => {
    depsRef.current = deps;
  }, [deps]);

  const arena = useLanArena({
    sendPacketCore: deps.sendPacketCore,
    loadPreset: deps.loadPreset,
    onStartMitm: deps.handleStartMitm,
    onPortScan: deps.handlePortScan,
    onSynFlood: deps.handleSynFlood,
    onRfJam: deps.handleRfJam,
    onBlueHardenAll: deps.handleBlueHardenAll,
    onBlueEnableDaiAll: deps.handleBlueEnableDaiAll,
    onBlueToggleIpsAll: deps.handleBlueToggleIpsAll,
    onAddAclDeny: deps.handleAddAclDeny,
    onTriggerOspfConverge: deps.handleTriggerOspfConverge,
    onTriggerBgpConverge: deps.handleTriggerBgpConverge,
    onToggleBgpHijack: deps.handleToggleBgpHijack,
    onEnableRpkiAll: deps.handleEnableRpkiAll,
    onRunDnsQuery: deps.onRunDnsQuery,
  });

  const routed = useMemo(() => {
    const isArena = () => useArenaStore.getState().sessionMode !== 'off';
    const localTeamOverride = (): HostNode['team'] | undefined => {
      const role = useArenaStore.getState().localRole;
      return role === 'red' ? 'red' : role === 'blue' ? 'blue' : undefined;
    };

    return {
      sendPacketCore: async (req: SendPacketRequest): Promise<PacketDispatchOutcome> => {
        if (!isArena()) return depsRef.current.sendPacketCore(req);
        const res = await arena.sendIntent({
          type: 'send_packet',
          sourceId: req.sourceId,
          targetId: req.targetId,
          protocol: req.protocol,
          dstPort: req.dstPort,
          payload: req.payload,
          crypto: req.crypto,
          signatureMode: req.signatureMode,
          hashAlgo: req.hashAlgo,
          preferredMedium: req.preferredMedium,
          attackKind: req.attackKind,
          phaseLabel: req.phaseLabel,
          replayedFromId: req.replayedFromId,
          customProtocol: req.customProtocol,
          wirePacket: req.wirePacket,
          sniHost: req.sniHost,
        });
        return {
          ok: res.ok,
          blocked: !res.ok,
          dropped: false,
          summary: res.ok ? 'Arena packet dispatched' : res.error || 'Action denied by Arena referee',
        };
      },
      onStartMitm: (a: string, v: string, t: string, tamper: boolean, txt: string, rule?: MitmRule): string => {
        if (!isArena()) return depsRef.current.handleStartMitm(a, v, t, tamper, txt, rule);
        void arena.sendIntent({
          type: 'start_mitm',
          attackerId: a,
          victimId: v,
          targetId: t,
          tamperEnabled: tamper,
          tamperText: txt,
          rule,
        });
        return 'Arena MITM intent sent';
      },
      onStopAllMitm: () => {
        if (!isArena()) {
          useSessionStore.getState().setMitmSessions([]);
          return;
        }
        void arena.sendIntent({ type: 'stop_all_mitm' });
      },
      onPortScan: async (a: string, t: string): Promise<string> => {
        if (!isArena()) return depsRef.current.handlePortScan(a, t);
        const res = await arena.sendIntent({ type: 'port_scan', attackerId: a, targetId: t });
        return res.ok ? 'Arena port scan executed' : res.error || 'Port scan denied';
      },
      onSynFlood: async (a: string, t: string): Promise<void> => {
        if (!isArena()) return depsRef.current.handleSynFlood(a, t);
        await arena.sendIntent({ type: 'syn_flood', attackerId: a, targetId: t });
      },
      onRfJam: (a: string) => {
        if (!isArena()) return depsRef.current.handleRfJam(a);
        void arena.sendIntent({ type: 'rf_jam', attackerId: a });
      },
      onBlueHardenAll: () => {
        if (!isArena()) return depsRef.current.handleBlueHardenAll();
        void arena.sendIntent({ type: 'blue_harden_all' });
      },
      onBlueEnableDaiAll: () => {
        if (!isArena()) return depsRef.current.handleBlueEnableDaiAll();
        void arena.sendIntent({ type: 'blue_enable_dai' });
      },
      onBlueToggleIpsAll: (enabled: boolean) => {
        if (!isArena()) return depsRef.current.handleBlueToggleIpsAll(enabled);
        void arena.sendIntent({ type: 'blue_toggle_ips', enabled });
      },
      onAddAclDeny: (hostId: string, ip: string) => {
        if (!isArena()) return depsRef.current.handleAddAclDeny(hostId, ip);
        void arena.sendIntent({ type: 'blue_add_acl', hostId, sourceIp: ip });
      },
      onTriggerOspfConverge: async () => {
        if (!isArena()) return depsRef.current.handleTriggerOspfConverge();
        await arena.sendIntent({ type: 'trigger_ospf' });
      },
      onTriggerBgpConverge: () => {
        if (!isArena()) return depsRef.current.handleTriggerBgpConverge();
        void arena.sendIntent({ type: 'trigger_bgp' });
      },
      onToggleBgpHijack: () => {
        if (!isArena()) return depsRef.current.handleToggleBgpHijack();
        void arena.sendIntent({ type: 'bgp_hijack' });
      },
      onEnableRpkiAll: () => {
        if (!isArena()) return depsRef.current.handleEnableRpkiAll();
        void arena.sendIntent({ type: 'blue_enable_rpki' });
      },
      onDeleteNodeById: (nodeId: string) => {
        if (!isArena()) return depsRef.current.handleDeleteNodeById(nodeId);
        void arena.sendIntent({ type: 'delete_node', nodeId });
      },
      onConnectNodes: (sourceId: string, targetId: string) => {
        if (!isArena()) return depsRef.current.handleConnectNodes(sourceId, targetId);
        const medium = useUiStore.getState().connectMedium;
        void arena.sendIntent({ type: 'connect_nodes', sourceId, targetId, medium });
      },
      onAddWall: (x1: number, y1: number, x2: number, y2: number) => {
        if (!isArena()) return depsRef.current.handleAddWall(x1, y1, x2, y2);
        const ui = useUiStore.getState();
        const meta = WALL_CATALOG[ui.wallMaterial];
        const wall: RfWall = {
          id: `wall-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name:
            getLocalizedWallOption(ui.wallMaterial, { label: meta.label, desc: meta.desc }, ui.locale).label.split(' (')[0] ??
            meta.label,
          material: ui.wallMaterial,
          x1,
          y1,
          x2,
          y2,
          attenuationDb: meta.attenuationDb,
        };
        void arena.sendIntent({ type: 'add_wall', wall });
      },
      onPlaceNodeAt: (x: number, y: number) => {
        if (!isArena()) return depsRef.current.handlePlaceNodeAt(x, y);
        const ui = useUiStore.getState();
        const node = buildDeviceNode(ui.placeDeviceType, x, y, localTeamOverride());
        void arena.sendIntent({ type: 'add_node', node });
        ui.setTool('select');
      },
      onQuickAddDevice: (dtype: DeviceType) => {
        if (!isArena()) return depsRef.current.handleQuickAddDevice(dtype);
        const team = localTeamOverride();
        const x = team === 'red' ? 160 + Math.round(Math.random() * 140) : 560 + Math.round(Math.random() * 200);
        const y = 180 + Math.round(Math.random() * 220);
        const node = buildDeviceNode(dtype, x, y, team);
        void arena.sendIntent({ type: 'add_node', node });
      },
      onDropDeviceAt: (dtype: DeviceType, x: number, y: number) => {
        if (!isArena()) return depsRef.current.addDeviceNode(dtype, x, y);
        const node = buildDeviceNode(dtype, x, y, localTeamOverride());
        void arena.sendIntent({ type: 'add_node', node });
      },
      onArenaUpdateNode: (nodeId: string, patch: Partial<HostNode>): boolean => {
        if (!isArena()) return false;
        void arena.sendIntent({ type: 'update_node', nodeId, patch });
        return true;
      },
      onArenaDeleteWall: (wallId: string): boolean => {
        if (!isArena()) return false;
        void arena.sendIntent({ type: 'delete_wall', wallId });
        return true;
      },
      onArenaTerminalCommand: async (nodeId: string, command: string): Promise<string[] | null> => {
        if (!isArena()) return null;
        const res = await arena.sendIntent({ type: 'terminal_cmd', nodeId, command });
        if (!res.ok) return [`[ARENA DENIED] ${res.error || 'Operation not permitted for your role/phase.'}`];
        return res.outputLines ?? ['(executed on Arena host)'];
      },
    };
  }, [arena]);

  return useMemo(() => ({ arena, routed }), [arena, routed]);
}
