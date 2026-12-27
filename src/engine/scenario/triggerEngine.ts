import {
  AppProtocol,
  HostNode,
  LinkLoadTelemetry,
  NetworkLink,
  ScenarioTrigger,
  ScenarioTriggerAction,
  TrafficFlowSpec,
} from '../types';

export interface ObservedPacketSummary {
  protocol: AppProtocol;
  payload: string;
  srcNodeId: string;
  dstNodeId: string;
}

export interface TriggerEvalContext {
  tick: number;
  packetCount: number;
  nodes: HostNode[];
  links: NetworkLink[];
  linkLoads: Record<string, LinkLoadTelemetry>;
  firedTriggerTicks?: ReadonlyMap<string, number>;
  recentPackets?: ObservedPacketSummary[];
}

export interface TriggerEffectOutput {
  firedTriggers: ScenarioTrigger[];
  linkStateChanges: Array<{ linkId: string; active: boolean }>;
  bgpInjections: Array<{ nodeId: string; prefix: string; asPath: number[]; community?: string }>;
  startedFlows: TrafficFlowSpec[];
  revokedCertNodeIds: string[];
  callouts: Array<{ nodeId: string; text: string; tone: 'red' | 'blue' | 'amber' | 'teal' }>;
}

function conditionMatches(trigger: ScenarioTrigger, ctx: TriggerEvalContext): boolean {
  const w = trigger.when;
  if (w.type === 'at_tick') {
    return ctx.tick >= w.tick;
  }
  if (w.type === 'on_link_util_above') {
    const load = ctx.linkLoads[w.linkId];
    return Boolean(load && load.utilization >= w.threshold);
  }
  if (w.type === 'on_packet_count') {
    return ctx.packetCount >= w.count;
  }
  if (w.type === 'on_node_status') {
    const node = ctx.nodes.find((n) => n.id === w.nodeId);
    return Boolean(node && node.status === w.status);
  }
  if (w.type === 'on_trigger_fired') {
    const depTick = ctx.firedTriggerTicks?.get(w.triggerId);
    if (depTick === undefined) return false;
    return ctx.tick >= depTick + (w.delayTicks ?? 0);
  }
  if (w.type === 'on_packet_match') {
    const pkts = ctx.recentPackets || [];
    return pkts.some((p) => {
      if (w.protocol && p.protocol !== w.protocol) return false;
      if (w.srcNodeId && p.srcNodeId !== w.srcNodeId) return false;
      if (w.dstNodeId && p.dstNodeId !== w.dstNodeId) return false;
      if (w.payloadContains && !p.payload.toLowerCase().includes(w.payloadContains.toLowerCase()))
        return false;
      return true;
    });
  }
  return false;
}

/**
 * Evaluates declarative Chaos Engineering & Kill-Chain/SOAR triggers (`ScenarioTrigger[]`)
 * at the current simulation tick. Supports `at_tick`, `on_link_util_above`, `on_packet_count`,
 * `on_node_status`, `on_trigger_fired` (chained Kill Chain), and `on_packet_match`.
 */
export function evaluateScenarioTriggers(
  triggers: ScenarioTrigger[],
  ctx: TriggerEvalContext
): TriggerEffectOutput {
  const out: TriggerEffectOutput = {
    firedTriggers: [],
    linkStateChanges: [],
    bgpInjections: [],
    startedFlows: [],
    revokedCertNodeIds: [],
    callouts: [],
  };

  for (const trig of triggers) {
    if (trig.enabled === false) continue;
    if (trig.once && trig.fired) continue;
    if (!conditionMatches(trig, ctx)) continue;

    trig.fired = true;
    out.firedTriggers.push(trig);

    for (let actIdx = 0; actIdx < trig.actions.length; actIdx++) {
      const act = trig.actions[actIdx] as ScenarioTriggerAction;
      if (act.type === 'set_link_active') {
        out.linkStateChanges.push({ linkId: act.linkId, active: act.active });
      } else if (act.type === 'inject_bgp_announce') {
        out.bgpInjections.push({
          nodeId: act.nodeId,
          prefix: act.prefix,
          asPath: [...act.asPath],
          community: act.community,
        });
      } else if (act.type === 'start_flow') {
        out.startedFlows.push({
          id: `flow-trig-${trig.id}-${actIdx}`,
          name: `⚡ ${trig.name}`,
          sourceIds: [...act.sourceIds],
          targetId: act.targetId,
          protocol: act.protocol,
          dstPort: act.dstPort ?? (act.protocol === 'HTTPS' ? 443 : 80),
          rateMbps: act.rateMbps,
          attackKind: act.attackKind,
          active: true,
        });
      } else if (act.type === 'revoke_cert') {
        out.revokedCertNodeIds.push(act.nodeId);
      } else if (act.type === 'callout') {
        out.callouts.push({ nodeId: act.nodeId, text: act.text, tone: act.tone });
      }
    }
  }

  return out;
}
