import {
  AssertionEvalResult,
  DvrEvent,
  HostNode,
  LinkLoadTelemetry,
  MitmSession,
  NetworkLink,
  RfWall,
  ScenarioTrigger,
  ScoreState,
  SubnetZone,
  TopologyAssertion,
  TrafficFlowSpec,
  VpnTunnel,
  WorkerTelemetryDigest,
} from '../engine/types';
import { computeWorldLinkLoads } from '../engine/pipeline/linkQueueStage';
import { evaluateScenarioTriggers, ObservedPacketSummary } from '../engine/scenario/triggerEngine';
import { evaluateTopologyAssertions } from '../engine/scenario/assertionEngine';
import { convergeBgpInternet } from '../engine/bgpEngine';
import { ReplayRecorder } from './replayRecorder';

export interface SimWorldSyncPayload {
  nodes: HostNode[];
  links: NetworkLink[];
  walls: RfWall[];
  subnets: SubnetZone[];
  vpnTunnels: VpnTunnel[];
  mitmSessions: MitmSession[];
  triggers: ScenarioTrigger[];
  assertions: TopologyAssertion[];
  flows: TrafficFlowSpec[];
  scores: ScoreState;
  packetCount: number;
}

export interface TickStepResult {
  digest: WorkerTelemetryDigest;
  linkStateChanges: Array<{ linkId: string; active: boolean }>;
  revokedCertNodeIds: string[];
  bgpUpdatedNodes?: HostNode[];
  callouts: Array<{ nodeId: string; text: string; tone: 'red' | 'blue' | 'amber' | 'teal' }>;
}

const DEFAULT_SCORES: ScoreState = {
  redScore: 0,
  blueScore: 0,
  packetsSent: 0,
  packetsEncrypted: 0,
  packetsIntercepted: 0,
  plaintextLeaked: 0,
  attacksBlocked: 0,
  tamperCaught: 0,
  tcpRetransmits: 0,
  ospfConvergences: 0,
  bgpUpdates: 0,
  cdnHits: 0,
  wallBlocks: 0,
  rpkiBlocks: 0,
};

/**
 * Pure Discrete-Event Simulation Kernel (runs inside Web Worker at 10Hz AND directly unit-tested in Vitest).
 * Handles continuous traffic flow bandwidth congestion, chaos/Kill-Chain/SOAR triggers
 * (preserving firedTriggerIds & dynamicFlows across SYNC_WORLD.), Dry-Run assertions, and DVR recording.
 */
export class DiscreteSimEngine {
  tick = 0;
  running = true;
  nodes: HostNode[] = [];
  links: NetworkLink[] = [];
  walls: RfWall[] = [];
  subnets: SubnetZone[] = [];
  vpnTunnels: VpnTunnel[] = [];
  mitmSessions: MitmSession[] = [];
  triggers: ScenarioTrigger[] = [];
  assertions: TopologyAssertion[] = [];
  flows: TrafficFlowSpec[] = [];
  scores: ScoreState = { ...DEFAULT_SCORES };
  packetCount = 0;
  linkLoads: Record<string, LinkLoadTelemetry> = {};
  assertionResults: AssertionEvalResult[] = [];
  readonly recorder = new ReplayRecorder();
  private prevAssertionPass = new Map<string, boolean>();
  private congestedLinks = new Set<string>();
  // Persistent Worker-internal state preserved across SYNC_WORLD
  private firedTriggerIds = new Set<string>();
  private firedTriggerTicks = new Map<string, number>();
  private dynamicFlows = new Map<string, TrafficFlowSpec>();
  private recentPackets: ObservedPacketSummary[] = [];

  syncWorld(payload: SimWorldSyncPayload, resetClock = false): void {
    this.nodes = payload.nodes;
    this.links = payload.links;
    this.walls = payload.walls;
    this.subnets = payload.subnets;
    this.vpnTunnels = payload.vpnTunnels;
    this.mitmSessions = payload.mitmSessions;
    this.assertions = payload.assertions;
    this.scores = payload.scores;
    this.packetCount = payload.packetCount;

    if (resetClock) {
      this.tick = 0;
      this.recorder.clear();
      this.prevAssertionPass.clear();
      this.congestedLinks.clear();
      this.firedTriggerIds.clear();
      this.firedTriggerTicks.clear();
      this.dynamicFlows.clear();
      this.recentPackets = [];
    }

    // Merge trigger fired state cleanly so SYNC_WORLD NEVER resets once=true triggers.
    this.triggers = payload.triggers.map((t) => ({
      ...t,
      fired: resetClock ? Boolean(t.fired) : Boolean(t.fired) || this.firedTriggerIds.has(t.id),
    }));

    // Merge static user flows + Worker-started dynamic chaos flows without wiping them.
    const mergedFlowMap = new Map<string, TrafficFlowSpec>();
    for (const f of payload.flows) {
      mergedFlowMap.set(f.id, { ...f });
    }
    if (!resetClock) {
      for (const [fid, df] of this.dynamicFlows.entries()) {
        if (!mergedFlowMap.has(fid)) {
          mergedFlowMap.set(fid, { ...df });
        }
      }
    }
    this.flows = Array.from(mergedFlowMap.values());

    this.linkLoads = computeWorldLinkLoads({
      nodes: this.nodes,
      links: this.links,
      flows: this.flows,
    });
    this.assertionResults = evaluateTopologyAssertions(this.assertions, {
      tick: this.tick,
      nodes: this.nodes,
      links: this.links,
      walls: this.walls,
      vpnTunnels: this.vpnTunnels,
      mitmSessions: this.mitmSessions,
      linkLoads: this.linkLoads,
      scores: this.scores,
      slaDeliveryRate: this.computeSlaDeliveryRate(),
    });
  }

  upsertFlow(flow: TrafficFlowSpec): void {
    const idx = this.flows.findIndex((f) => f.id === flow.id);
    if (idx >= 0) this.flows[idx] = { ...flow };
    else this.flows.push({ ...flow });
    if (this.dynamicFlows.has(flow.id)) {
      this.dynamicFlows.set(flow.id, { ...flow });
    }
  }

  removeFlow(flowId: string): void {
    this.flows = this.flows.filter((f) => f.id !== flowId);
    this.dynamicFlows.delete(flowId);
  }

  observePacket(pkt: ObservedPacketSummary): void {
    this.recentPackets.push(pkt);
    if (this.recentPackets.length > 32) this.recentPackets.shift();
  }

  public computeSlaDeliveryRate(): number {
    const loads = Object.values(this.linkLoads);
    if (loads.length === 0) return 1;
    const maxDrop = loads.reduce((m, l) => Math.max(m, l.queueDropRate), 0);
    return Number(Math.max(0, 1 - maxDrop).toFixed(3));
  }

  stepTick(): TickStepResult {
    this.tick += 1;
    let bgpUpdatedNodes: HostNode[] | undefined;

    // 1. Compute live link bandwidth utilization & tail-drop congestion from active flows
    this.linkLoads = computeWorldLinkLoads({
      nodes: this.nodes,
      links: this.links,
      flows: this.flows,
    });

    // Record congestion transitions into DVR timeline
    for (const tel of Object.values(this.linkLoads)) {
      if (tel.utilization >= 0.85 && !this.congestedLinks.has(tel.linkId)) {
        this.congestedLinks.add(tel.linkId);
        this.recorder.record(
          this.tick,
          'flow_congestion',
          `Link ${tel.linkId} congestion alert (${Math.round(tel.utilization * 100)}%, tail drop ${Math.round(tel.queueDropRate * 100)}%)`,
          { linkId: tel.linkId, utilization: tel.utilization, queueDropRate: tel.queueDropRate }
        );
      } else if (tel.utilization < 0.7 && this.congestedLinks.has(tel.linkId)) {
        this.congestedLinks.delete(tel.linkId);
      }
    }

    // 2. Evaluate Chaos / Kill-Chain / Blue SOAR Triggers
    const effects = evaluateScenarioTriggers(this.triggers, {
      tick: this.tick,
      packetCount: this.packetCount,
      nodes: this.nodes,
      links: this.links,
      linkLoads: this.linkLoads,
      firedTriggerTicks: this.firedTriggerTicks,
      recentPackets: this.recentPackets,
    });
    // Consume observed packets after trigger evaluation so packet-match triggers don't replay stale packets
    this.recentPackets = [];

    for (const fired of effects.firedTriggers) {
      if (fired.once) {
        this.firedTriggerIds.add(fired.id);
      }
      if (!this.firedTriggerTicks.has(fired.id)) {
        this.firedTriggerTicks.set(fired.id, this.tick);
      }
      this.recorder.record(this.tick, 'trigger_fired', `⚡ Chaos trigger fired: ${fired.name}`, {
        triggerId: fired.id,
      });
    }

    // Apply link state changes inside Worker world
    if (effects.linkStateChanges.length > 0) {
      const changeMap = new Map(effects.linkStateChanges.map((c) => [c.linkId, c.active]));
      this.links = this.links.map((l) => (changeMap.has(l.id) ? { ...l, active: changeMap.get(l.id)! } : l));
      for (const ch of effects.linkStateChanges) {
        this.recorder.record(
          this.tick,
          'link_state',
          `Link ${ch.linkId} ${ch.active ? 'restored UP' : 'cut DOWN'}`,
          ch
        );
      }
    }

    // Apply started continuous flows AND persist into dynamicFlows so SYNC_WORLD won't wipe them.
    if (effects.startedFlows.length > 0) {
      for (const sf of effects.startedFlows) {
        this.dynamicFlows.set(sf.id, sf);
        if (!this.flows.some((f) => f.id === sf.id)) {
          this.flows.push(sf);
        }
      }
      this.linkLoads = computeWorldLinkLoads({ nodes: this.nodes, links: this.links, flows: this.flows });
    }

    // Apply BGP announcements (including RTBH 65535:666.) and reconverge BGP immediately
    if (effects.bgpInjections.length > 0) {
      for (const inj of effects.bgpInjections) {
        this.nodes = this.nodes.map((n) => {
          if (n.id !== inj.nodeId) return n;
          const prevTab = n.bgpTable ? [...n.bgpTable] : [];
          prevTab.push({
            prefix: inj.prefix,
            originAs: inj.asPath[inj.asPath.length - 1] ?? n.asNumber ?? 65001,
            asPath: inj.asPath,
            nextHopIp: '0.0.0.0',
            nextHopNodeId: n.id,
            localPref: 100,
            rpkiStatus: 'VALID',
            communities: inj.community ? [inj.community] : undefined,
            blackholed: inj.community === '65535:666',
          });
          return { ...n, bgpEnabled: true, bgpTable: prevTab };
        });
        this.recorder.record(
          this.tick,
          'bgp_announce',
          `🌐 BGP announce ${inj.prefix}${inj.community ? ` (${inj.community})` : ''}`,
          inj
        );
      }
      const bgpRes = convergeBgpInternet(this.nodes, this.links, null, this.subnets);
      this.nodes = bgpRes.updatedNodes;
      bgpUpdatedNodes = bgpRes.updatedNodes;
      this.linkLoads = computeWorldLinkLoads({ nodes: this.nodes, links: this.links, flows: this.flows });
    }

    // Apply certificate revocations
    if (effects.revokedCertNodeIds.length > 0) {
      const revSet = new Set(effects.revokedCertNodeIds);
      this.nodes = this.nodes.map((n) =>
        revSet.has(n.id) && n.tlsCert ? { ...n, tlsCert: { ...n.tlsCert, revoked: true } } : n
      );
      for (const nid of effects.revokedCertNodeIds) {
        this.recorder.record(this.tick, 'cert_revoked', `🔓 TLS certificate revoked on node ${nid}`, { nodeId: nid });
      }
    }

    // 3. Evaluate Universal Dry-Run Topology Assertions (every 5 ticks or when triggers fire)
    const slaDeliveryRate = this.computeSlaDeliveryRate();
    if (this.tick % 5 === 0 || effects.firedTriggers.length > 0) {
      this.assertionResults = evaluateTopologyAssertions(this.assertions, {
        tick: this.tick,
        nodes: this.nodes,
        links: this.links,
        walls: this.walls,
        vpnTunnels: this.vpnTunnels,
        mitmSessions: this.mitmSessions,
        linkLoads: this.linkLoads,
        scores: this.scores,
        slaDeliveryRate,
      });
      for (const r of this.assertionResults) {
        const prev = this.prevAssertionPass.get(r.assertionId);
        if (prev !== undefined && prev !== r.passed) {
          this.recorder.record(
            this.tick,
            'assertion_flipped',
            `Assertion "${r.label}" changed: ${r.passed ? '✅ PASS' : '❌ FAIL'} (${r.detail})`,
            { assertionId: r.assertionId, passed: r.passed }
          );
        }
        this.prevAssertionPass.set(r.assertionId, r.passed);
      }
    }

    // 4. Compute live CPU pressure on targets receiving active traffic flows
    const nodeCpuOverrides: Record<string, number> = {};
    for (const f of this.flows) {
      if (!f.active) continue;
      const bump = Math.min(82, Math.round(f.rateMbps * 0.12));
      nodeCpuOverrides[f.targetId] = Math.min(99, (nodeCpuOverrides[f.targetId] || 15) + bump);
    }

    const digest: WorkerTelemetryDigest = {
      tick: this.tick,
      running: this.running,
      linkLoads: this.linkLoads,
      nodeCpuOverrides,
      assertionResults: this.assertionResults,
      activeFlows: this.flows,
      firedTriggerIds: Array.from(this.firedTriggerIds),
      recentDvrEvents: this.recorder.getRecent(80),
      dvrTotalEvents: this.recorder.getAll().length,
      slaDeliveryRate,
    };

    return {
      digest,
      linkStateChanges: effects.linkStateChanges,
      revokedCertNodeIds: effects.revokedCertNodeIds,
      bgpUpdatedNodes,
      callouts: effects.callouts,
    };
  }

  getDvrEvents(): DvrEvent[] {
    return this.recorder.getAll();
  }
}
