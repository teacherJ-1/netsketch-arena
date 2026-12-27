import { useCallback, useEffect, useRef } from 'react';
import { ObservedPacketSummary } from '../engine/scenario/triggerEngine';
import {
  dispatchPacketCore,
  PacketDispatchOutcome,
  PacketDispatchRuntime,
  SendPacketRequest,
} from '../engine/dispatch/packetDispatchCore';
import {
  HandshakeSequenceRequest,
  ProtocolRunnerRuntime,
  runDhcpDoraSequence,
  runDnsQuerySequence,
  runHandshakeSequence,
} from '../engine/dispatch/handshakeRunner';
import { useTopologyStore } from '../store/topologyStore';
import { recordCapturedEnvelope, useSessionStore } from '../store/sessionStore';
import { useSimRuntimeStore } from '../store/simRuntimeStore';
import { useNodeRuntimeStore } from '../store/nodeRuntimeStore';

export type { PacketDispatchOutcome, SendPacketRequest };

interface UsePacketDispatcherOptions {
  onPacketObserved?: (summary: ObservedPacketSummary) => void;
}

/**
 * Thin React adapter bridging Zustand stores to pure dispatch/handshake engines.
 * Clears scheduled bidirectional auto-reply timers on scenario switch or unmount.
 */
export function usePacketDispatcher(opts: UsePacketDispatcherOptions = {}) {
  const scenarioLoadKey = useTopologyStore((s) => s.scenarioLoadKey);
  const onPacketObservedRef = useRef(opts.onPacketObserved);
  useEffect(() => {
    onPacketObservedRef.current = opts.onPacketObserved;
  }, [opts.onPacketObserved]);

  const pendingTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  useEffect(() => {
    const timers = pendingTimersRef.current;
    return () => {
      for (const tid of timers) clearTimeout(tid);
      timers.clear();
    };
  }, [scenarioLoadKey]);

  const sendPacketCore = useCallback(async (req: SendPacketRequest): Promise<PacketDispatchOutcome> => {
    const runtime: PacketDispatchRuntime = {
      getNodes: () => useTopologyStore.getState().nodes,
      getLinks: () => useSessionStore.getState().effectiveLinks,
      getWalls: () => useTopologyStore.getState().walls,
      getSubnets: () => useTopologyStore.getState().subnets,
      getVpnTunnels: () => useSessionStore.getState().vpnTunnels,
      getMitmSessions: () => useSessionStore.getState().mitmSessions,
      getLinkLoads: () => useSimRuntimeStore.getState().linkLoads,
      getTick: () => useSimRuntimeStore.getState().tick,
      getSpeed: () => useSimRuntimeStore.getState().speed,
      setNodes: (u) => useTopologyStore.getState().setNodes(u),
      setPackets: (u) => useSessionStore.getState().setPackets(u),
      setScores: (u) => useSessionStore.getState().setScores(u),
      recordEnvelope: recordCapturedEnvelope,
      scheduleAutoReply: (delayMs, replyReq) => {
        const timerId = setTimeout(() => {
          pendingTimersRef.current.delete(timerId);
          void sendPacketCore(replyReq);
        }, delayMs);
        pendingTimersRef.current.add(timerId);
      },
      onPacketObserved: (summary) => onPacketObservedRef.current?.(summary),
      pushCallout: (nodeId, text, tone) => useSessionStore.getState().pushCallout(nodeId, text, tone),
      pushEvent: (side, severity, title, detail, nodeId) =>
        useSessionStore.getState().pushEvent(side, severity, title, detail, nodeId),
    };
    const outcome = await dispatchPacketCore(req, runtime);
    if (outcome.ok && !outcome.blocked && !outcome.dropped) {
      const nodes = useTopologyStore.getState().nodes;
      const srcNode = nodes.find((n) => n.id === req.sourceId);
      const latestPkt = useSessionStore.getState().packets[0];
      const intercepted = Boolean(
        latestPkt &&
          latestPkt.sourceId === req.sourceId &&
          latestPkt.targetId === req.targetId &&
          latestPkt.interceptedBy.length > 0
      );
      useNodeRuntimeStore.getState().enqueueInboundPacket({
        fromId: req.sourceId,
        fromName: srcNode?.name ?? req.sourceId,
        fromIp: srcNode?.ip ?? '0.0.0.0',
        toId: req.targetId,
        protocol: req.protocol,
        dstPort: req.dstPort ?? (req.protocol === 'HTTPS' ? 443 : req.protocol === 'HTTP' ? 80 : 0),
        payload: req.payload,
        crypto: req.crypto,
        signatureMode: req.signatureMode ?? 'none',
        interceptedByMitm: intercepted,
      });
    }
    return outcome;
  }, []);

  const buildRunnerRuntime = useCallback((): ProtocolRunnerRuntime => {
    const startLoadKey = useTopologyStore.getState().scenarioLoadKey;
    return {
      isCancelled: () => useTopologyStore.getState().scenarioLoadKey !== startLoadKey,
      getNodes: () => useTopologyStore.getState().nodes,
      getLinks: () => useSessionStore.getState().effectiveLinks,
      getWalls: () => useTopologyStore.getState().walls,
      getVpnTunnels: () => useSessionStore.getState().vpnTunnels,
      getMitmSessions: () => useSessionStore.getState().mitmSessions,
      getDnsPoisonActive: () => useSessionStore.getState().dnsPoisonActive,
      getSpeed: () => useSimRuntimeStore.getState().speed,
      setNodes: (u) => useTopologyStore.getState().setNodes(u),
      setTcpSessions: (u) => useSessionStore.getState().setTcpSessions(u),
      setScores: (u) => useSessionStore.getState().setScores(u),
      markTopologyDirty: () => useTopologyStore.getState().markDirty(),
      sendPacket: sendPacketCore,
      pushCallout: (nodeId, text, tone) => useSessionStore.getState().pushCallout(nodeId, text, tone),
      pushEvent: (side, severity, title, detail, nodeId) =>
        useSessionStore.getState().pushEvent(side, severity, title, detail, nodeId),
    };
  }, [sendPacketCore]);

  const handleRunHandshakeSequence = useCallback(
    (req: HandshakeSequenceRequest) => runHandshakeSequence(req, buildRunnerRuntime()),
    [buildRunnerRuntime]
  );

  const handleRunDhcpDora = useCallback(
    (clientId: string) => runDhcpDoraSequence(clientId, buildRunnerRuntime()),
    [buildRunnerRuntime]
  );

  const handleRunDnsQuery = useCallback(
    (clientId: string, domain: string) => runDnsQuerySequence(clientId, domain, buildRunnerRuntime()),
    [buildRunnerRuntime]
  );

  return {
    sendPacketCore,
    handleRunHandshakeSequence,
    handleRunDhcpDora,
    handleRunDnsQuery,
  };
}
