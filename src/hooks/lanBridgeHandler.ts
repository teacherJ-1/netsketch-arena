import { makeLink, makeNode } from '../engine/presets/helpers';
import { allocateNextIp } from '../engine/subnet';
import { NodeInboundPacket, NodeRuntimeAction } from '../engine/nodeRuntime';
import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useNodeRuntimeStore } from '../store/nodeRuntimeStore';
import type { LanNodeBridgeRequest } from '../types/electronApi';

export interface LanBridgeHandlerDeps {
  lanInboxRef: { current: Map<string, NodeInboundPacket[]> };
  handleActions: (sourceNodeId: string, actions: NodeRuntimeAction[]) => void;
  reply: (reqId: string, body: Record<string, unknown>) => void;
}

/**
 * Handles authenticated LAN Programmable Node Bridge IPC requests.
 * Enforces strict nodeId <-> clientIp ownership so a LAN device can never spoof
 * actions or poll state for canvas nodes (e.g. contest-judge or edge-fw) it does not own.
 */
export function handleLanBridgeRequest(req: LanNodeBridgeRequest, deps: LanBridgeHandlerDeps): void {
  const { lanInboxRef, handleActions, reply } = deps;
  const rt = useNodeRuntimeStore.getState();
  const topo = useTopologyStore.getState();
  const p = req.payload ?? {};
  const rawNodeId = typeof p.nodeId === 'string' ? p.nodeId.trim() : '';
  const nodeId = rawNodeId || `lan-${req.clientIp}`;

  if (req.action === 'register') {
    const existingLan = rt.lanDevices[nodeId];
    const existingNode = topo.nodes.find((n) => n.id === nodeId);
    if (existingNode && (!existingLan || existingLan.ip !== req.clientIp)) {
      reply(req.reqId, { ok: false, error: 'Forbidden: nodeId belongs to an existing non-LAN or other client node' });
      return;
    }

    const name = String(p.name || `LAN-${req.clientIp}`).slice(0, 32);
    let assignedIp = existingNode?.ip ?? '';
    if (!existingNode) {
      const anchor =
        topo.nodes.find((n) => n.id === 'campus-nat' || n.id === 'home-nat' || n.type === 'router') ??
        topo.nodes[0];
      const lanCount = Object.keys(rt.lanDevices).length;
      const targetCidr = anchor?.cidr ?? '172.16.20.0/24';
      assignedIp = allocateNextIp(targetCidr, topo.nodes.map((n) => n.ip));
      const newNode = makeNode({
        id: nodeId,
        name,
        type: 'pc',
        x: (anchor?.x ?? 650) + 110 + (lanCount % 3) * 85,
        y: (anchor?.y ?? 420) + 125,
        ip: assignedIp,
        cidr: targetCidr,
        gateway: anchor?.ip ?? '172.16.20.1',
        vlanId: anchor?.vlanId ?? 40,
        os: `LAN Browser (${req.clientIp})`,
      });
      topo.setNodes((prev) => [...prev, newNode]);
      if (anchor) {
        topo.setManualLinks((prev) => [
          ...prev,
          makeLink(`lnk-${nodeId}`, anchor.id, nodeId, 'wifi_6', 'wpa3-sae'),
        ]);
      }
    }
    rt.upsertLanDevice({
      nodeId,
      name,
      ip: req.clientIp,
      connectedAt: existingLan?.connectedAt ?? Date.now(),
      lastSeenAt: Date.now(),
      deployedProgramName: rt.programs[nodeId]?.name ?? null,
    });
    useSessionStore.getState().pushCallout(nodeId, `LAN Joined (${req.clientIp})`, 'teal');
    reply(req.reqId, { ok: true, nodeId, ip: assignedIp || req.clientIp });
    return;
  }

  const ownedDev = rt.lanDevices[nodeId];
  if (!ownedDev || ownedDev.ip !== req.clientIp) {
    reply(req.reqId, { ok: false, error: 'Forbidden: unregistered or mismatched LAN nodeId' });
    return;
  }

  if (req.action === 'poll') {
    rt.upsertLanDevice({
      ...ownedDev,
      lastSeenAt: Date.now(),
      deployedProgramName: rt.programs[nodeId]?.name ?? null,
    });
    const packets = lanInboxRef.current.get(nodeId) ?? [];
    lanInboxRef.current.set(nodeId, []);
    const prog = rt.programs[nodeId];
    reply(req.reqId, {
      computeRunning: rt.computeRunning,
      program: prog?.enabled ? prog : null,
      packets,
    });
    return;
  }

  if (req.action === 'actions') {
    const out = (p.outcome ?? {}) as {
      kv?: Record<string, unknown>;
      actions?: NodeRuntimeAction[];
      error?: string | null;
    };
    const actions = Array.isArray(out.actions) ? out.actions : [];
    rt.applyExecOutcome(nodeId, out.kv ?? {}, actions, out.error ?? null);
    if (actions.length > 0) handleActions(nodeId, actions);
    reply(req.reqId, { ok: true });
    return;
  }

  reply(req.reqId, { error: 'Unknown action' });
}
