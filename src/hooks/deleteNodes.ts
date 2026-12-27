import { useTopologyStore } from '../store/topologyStore';
import { useSessionStore } from '../store/sessionStore';
import { useNodeRuntimeStore } from '../store/nodeRuntimeStore';
import { useUiStore } from '../store/uiStore';

export function deleteNodes(ids: ReadonlySet<string>) {
  const topo = useTopologyStore.getState();
  const session = useSessionStore.getState();
  const keep = (id: string) => !ids.has(id);
  const removedLinks = new Set(
    [...topo.manualLinks, ...session.effectiveLinks]
      .filter((l) => !keep(l.sourceId) || !keep(l.targetId))
      .map((l) => l.id)
  );
  const triggers = topo.triggers.flatMap((t) => {
    const w = t.when;
    if (
      ('nodeId' in w && !keep(w.nodeId)) ||
      ('linkId' in w && removedLinks.has(w.linkId)) ||
      (w.type === 'on_packet_match' &&
        ((w.srcNodeId && !keep(w.srcNodeId)) || (w.dstNodeId && !keep(w.dstNodeId))))
    )
      return [];
    const actions = t.actions
      .map((a) => (a.type === 'start_flow' ? { ...a, sourceIds: a.sourceIds.filter(keep) } : a))
      .filter((a) =>
        a.type === 'start_flow'
          ? keep(a.targetId) && a.sourceIds.length > 0
          : 'nodeId' in a
            ? keep(a.nodeId)
            : !removedLinks.has(a.linkId)
      );
    return actions.length || !t.actions.length ? [{ ...t, actions }] : [];
  });
  const live = new Set(triggers.map((t) => t.id));
  // Removing a prerequisite also invalidates its dependent trigger chain.
  let size;
  do {
    size = live.size;
    for (const { id, when } of triggers) {
      if (when.type === 'on_trigger_fired' && !live.has(when.triggerId)) live.delete(id);
    }
  } while (live.size !== size);
  useTopologyStore.setState({
    nodes: topo.nodes
      .filter((n) => keep(n.id))
      .map((n) => ({
        ...n,
        vpnPeerNodeId: n.vpnPeerNodeId && keep(n.vpnPeerNodeId) ? n.vpnPeerNodeId : undefined,
        lbPoolNodeIds: n.lbPoolNodeIds?.filter(keep),
      })),
    manualLinks: topo.manualLinks.filter((l) => !removedLinks.has(l.id)),
    flows: topo.flows
      .map((f) => ({ ...f, sourceIds: f.sourceIds.filter(keep) }))
      .filter((f) => keep(f.targetId) && f.sourceIds.length),
    triggers: triggers.filter((t) => live.has(t.id)),
    assertions: topo.assertions
      .filter((a) => !('fromId' in a) || (keep(a.fromId) && keep(a.toId)))
      .filter((a) => a.kind !== 'link_util_below' || !removedLinks.has(a.linkId))
      .map((a) =>
        a.kind === 'reachable'
          ? { ...a, mustTraverse: a.mustTraverse?.filter(keep), mustAvoid: a.mustAvoid?.filter(keep) }
          : a
      ),
  });
  useSessionStore.setState({
    mitmSessions: session.mitmSessions.filter(
      (m) => keep(m.attackerId) && keep(m.victimId) && keep(m.targetId)
    ),
    vpnTunnels: session.vpnTunnels.filter((t) => keep(t.peerAId) && keep(t.peerBId)),
  });
  const runtime = useNodeRuntimeStore.getState();
  for (const id of ids) {
    if (runtime.programs[id] || runtime.states[id]) runtime.removeProgram(id);
    if (runtime.lanDevices[id]) runtime.removeLanDevice(id);
  }
  const ui = useUiStore.getState();
  const nextSelectedIds = ui.selectedNodeIds.filter(keep);
  const nextSelectedId = ui.selectedNodeId && keep(ui.selectedNodeId) ? ui.selectedNodeId : (nextSelectedIds[0] ?? null);
  useUiStore.setState({
    selectedNodeId: nextSelectedId,
    selectedNodeIds: nextSelectedIds,
    selectedLinkId: ui.selectedLinkId && removedLinks.has(ui.selectedLinkId) ? null : ui.selectedLinkId,
  });
}
