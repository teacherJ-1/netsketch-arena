import { describe, expect, it } from 'vitest';
import { computeEffectiveLinks } from '../../src/engine/routerEngine';
import { convergeOspfNetwork } from '../../src/engine/routingProtocolEngine';
import { convergeBgpInternet } from '../../src/engine/bgpEngine';
import { computeWorldLinkLoads } from '../../src/engine/pipeline/linkQueueStage';
import { evaluateScenarioTriggers } from '../../src/engine/scenario/triggerEngine';
import { evaluateTopologyAssertions } from '../../src/engine/scenario/assertionEngine';
import { cullTopologyToViewport } from '../../src/engine/viewportCulling';
import { DiscreteSimEngine } from '../../src/worker/discreteClock';
import { ReplayRecorder } from '../../src/worker/replayRecorder';
import { createBgpRouteLeakRtbhPreset, createDmzMultiNicPkiPreset } from '../../src/engine/presets';
import { HostNode, NetworkLink, TrafficFlowSpec } from '../../src/engine/types';
import { makeNode } from './testHelpers';

const ZERO_SCORES = {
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

describe('Worker Clock, Chaos Triggers, Assertions, DVR & Scale Performance Benchmarks', () => {
  it('fires declarative Chaos Triggers idempotently when once=true', () => {
    const triggers = [
      {
        id: 't1',
        name: 'Cut Link at T+10',
        once: true,
        enabled: true,
        when: { type: 'at_tick' as const, tick: 10 },
        actions: [{ type: 'set_link_active' as const, linkId: 'rl2', active: false }],
      },
      {
        id: 't2',
        name: 'High Util Alert',
        once: true,
        enabled: true,
        when: { type: 'on_link_util_above' as const, linkId: 'rl5', threshold: 0.85 },
        actions: [{ type: 'callout' as const, nodeId: 'cloud-gw', text: 'Hot!', tone: 'red' as const }],
      },
    ];
    const baseCtx = {
      tick: 5,
      packetCount: 0,
      nodes: [],
      links: [],
      linkLoads: {
        rl5: {
          linkId: 'rl5',
          loadMbps: 500,
          capacityMbps: 1000,
          utilization: 0.5,
          queueDropRate: 0,
          extraLatencyMs: 0,
        },
      },
    };
    expect(evaluateScenarioTriggers(triggers, baseCtx).firedTriggers.length).toBe(0);

    const eff1 = evaluateScenarioTriggers(triggers, {
      ...baseCtx,
      tick: 10,
      linkLoads: {
        rl5: {
          linkId: 'rl5',
          loadMbps: 920,
          capacityMbps: 1000,
          utilization: 0.92,
          queueDropRate: 0.02,
          extraLatencyMs: 8,
        },
      },
    });
    expect(eff1.firedTriggers.length).toBe(2);
    expect(eff1.linkStateChanges).toEqual([{ linkId: 'rl2', active: false }]);
    expect(eff1.callouts.length).toBe(1);
    expect(evaluateScenarioTriggers(triggers, { ...baseCtx, tick: 11 }).firedTriggers.length).toBe(0);
  });

  it('evaluates side-effect-free Dry-Run Topology Assertions accurately', () => {
    const preset = createDmzMultiNicPkiPreset();
    const eff = computeEffectiveLinks(preset.nodes, preset.links, []);
    const converged = convergeOspfNetwork(preset.nodes, eff.links).updatedNodes;
    const results = evaluateTopologyAssertions(preset.assertions || [], {
      tick: 1,
      nodes: converged,
      links: eff.links,
      walls: [],
      vpnTunnels: [],
      mitmSessions: [],
      linkLoads: {},
      scores: ZERO_SCORES,
      slaDeliveryRate: 1,
    });
    expect(results.length).toBe(3);
    expect(results.find((r) => r.assertionId === 'asrt-lan-dmz')?.passed).toBe(true);
    expect(results.find((r) => r.assertionId === 'asrt-wan-block-lan')?.passed).toBe(true);
    expect(results.find((r) => r.assertionId === 'asrt-zero-leak')?.passed).toBe(true);
  });

  it('runs DiscreteSimEngine ticks, preserves fired triggers & dynamic flows across SYNC_WORLD, and records DVR', () => {
    const preset = createBgpRouteLeakRtbhPreset();
    const eff = computeEffectiveLinks(preset.nodes, preset.links, []);
    const ospf = convergeOspfNetwork(preset.nodes, eff.links);
    const bgp = convergeBgpInternet(ospf.updatedNodes, eff.links, null, preset.subnets);
    expect(
      Object.keys(
        computeWorldLinkLoads({ nodes: bgp.updatedNodes, links: eff.links, flows: preset.flows || [] })
      ).length
    ).toBeGreaterThan(0);

    const payload = {
      nodes: bgp.updatedNodes,
      links: eff.links,
      walls: [],
      subnets: preset.subnets,
      vpnTunnels: [],
      mitmSessions: [],
      triggers: preset.triggers || [],
      assertions: preset.assertions || [],
      flows: preset.flows || [],
      scores: ZERO_SCORES,
      packetCount: 0,
    };

    const eng = new DiscreteSimEngine();
    eng.syncWorld(payload, true);
    let lastRes = eng.stepTick();
    for (let i = 0; i < 55; i++) lastRes = eng.stepTick();
    expect(lastRes.digest.tick).toBe(56);
    expect(lastRes.digest.firedTriggerIds).toContain('trg-ddos-surge');
    expect(eng.getDvrEvents().length).toBeGreaterThan(0);
    expect(eng.flows.length).toBeGreaterThanOrEqual(2);
    expect(eng.computeSlaDeliveryRate()).toBeLessThan(1);

    // Non-resetting SYNC_WORLD must retain fired once=true triggers and dynamically started flows.
    eng.syncWorld({ ...payload, packetCount: 5 }, false);
    expect(eng.flows.length).toBeGreaterThanOrEqual(2);
    expect(eng.triggers.find((t) => t.id === 'trg-ddos-surge')?.fired).toBe(true);
    expect(eng.stepTick().callouts.length).toBe(0);
    expect(eng.computeSlaDeliveryRate()).toBeLessThan(1);

    const rec = new ReplayRecorder();
    rec.record(5, 'link_state', 'down');
    rec.record(20, 'bgp_announce', 'rtbh');
    expect(rec.getEventsUpToTick(10).length).toBe(1);
    expect(rec.getEventsUpToTick(25).length).toBe(2);
  });

  it('executes chained Kill-Chain (on_packet_match -> on_trigger_fired) inside DiscreteSimEngine', () => {
    const eng = new DiscreteSimEngine();
    eng.syncWorld(
      {
        nodes: [
          makeNode({ id: 'n1', name: 'N1', type: 'pc', ip: '10.0.0.1' }),
          makeNode({ id: 'n2', name: 'N2', type: 'server', ip: '10.0.0.2' }),
        ],
        links: [],
        walls: [],
        subnets: [],
        vpnTunnels: [],
        mitmSessions: [],
        triggers: [
          {
            id: 'step-1-match',
            name: 'Detect /admin probe',
            once: true,
            enabled: true,
            when: { type: 'on_packet_match', payloadContains: '/admin' },
            actions: [{ type: 'callout', nodeId: 'n2', text: 'Phase 1', tone: 'amber' }],
          },
          {
            id: 'step-2-chain',
            name: 'Follow-up after +3 ticks',
            once: true,
            enabled: true,
            when: { type: 'on_trigger_fired', triggerId: 'step-1-match', delayTicks: 3 },
            actions: [{ type: 'callout', nodeId: 'n1', text: 'Phase 2', tone: 'red' }],
          },
        ],
        assertions: [],
        flows: [],
        scores: ZERO_SCORES,
        packetCount: 0,
      },
      true
    );

    expect(eng.stepTick().callouts.length).toBe(0);
    eng.observePacket({
      protocol: 'HTTPS',
      payload: 'GET /admin HTTP/1.1',
      srcNodeId: 'n1',
      dstNodeId: 'n2',
    });
    const r2 = eng.stepTick();
    expect(r2.digest.firedTriggerIds).toContain('step-1-match');
    expect(r2.digest.firedTriggerIds).not.toContain('step-2-chain');
    eng.stepTick();
    eng.stepTick();
    expect(eng.stepTick().digest.firedTriggerIds).toContain('step-2-chain');
  });

  it('[Benchmark] runs 80-node / 120-link / 20-flow DiscreteSimEngine ticks within interactive frame budget', () => {
    const nodes: HostNode[] = [];
    const links: NetworkLink[] = [];
    for (let i = 0; i < 80; i++) {
      const isCore = i < 20;
      nodes.push(
        makeNode({
          id: `bn-${i}`,
          name: isCore ? `Core-${i}` : `Host-${i}`,
          type: isCore ? 'router' : 'pc',
          ip: `10.10.${Math.floor(i / 20)}.${(i % 20) + 1}`,
          cidr: `10.10.${Math.floor(i / 20)}.0/24`,
          gateway: `10.10.${Math.floor(i / 20)}.1`,
          x: (i % 10) * 180,
          y: Math.floor(i / 10) * 160,
          ospfEnabled: isCore,
        })
      );
    }
    // 20-node core ring + cross-links (40 links) + 60 host access links + 20 redundant links = 120 links.
    let lid = 0;
    for (let i = 0; i < 20; i++) {
      links.push({
        id: `bl-${lid++}`,
        sourceId: `bn-${i}`,
        targetId: `bn-${(i + 1) % 20}`,
        medium: 'fiber_wan',
        bandwidthMbps: 1000,
        capacityMbps: 1000,
        latencyMs: 2,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      });
      links.push({
        id: `bl-${lid++}`,
        sourceId: `bn-${i}`,
        targetId: `bn-${(i + 4) % 20}`,
        medium: 'fiber_wan',
        bandwidthMbps: 1000,
        capacityMbps: 1000,
        latencyMs: 3,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      });
    }
    for (let i = 20; i < 80; i++) {
      links.push({
        id: `bl-${lid++}`,
        sourceId: `bn-${i}`,
        targetId: `bn-${i % 20}`,
        medium: 'ethernet',
        bandwidthMbps: 1000,
        capacityMbps: 1000,
        latencyMs: 1,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      });
    }
    for (let i = 0; i < 20; i++) {
      links.push({
        id: `bl-${lid++}`,
        sourceId: `bn-${20 + i}`,
        targetId: `bn-${(i + 1) % 20}`,
        medium: 'ethernet',
        bandwidthMbps: 1000,
        capacityMbps: 1000,
        latencyMs: 2,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      });
    }
    expect(links.length).toBe(120);

    const converged = convergeOspfNetwork(nodes, links).updatedNodes;
    const flows: TrafficFlowSpec[] = Array.from({ length: 20 }, (_, i) => ({
      id: `bf-${i}`,
      name: `Flow-${i}`,
      sourceIds: [`bn-${20 + i}`],
      targetId: `bn-${40 + i}`,
      protocol: 'HTTPS',
      dstPort: 443,
      rateMbps: 120,
      attackKind: 'none',
      active: true,
    }));

    const eng = new DiscreteSimEngine();
    eng.syncWorld(
      {
        nodes: converged,
        links,
        walls: [],
        subnets: [],
        vpnTunnels: [],
        mitmSessions: [],
        triggers: [],
        assertions: [],
        flows,
        scores: ZERO_SCORES,
        packetCount: 0,
      },
      true
    );

    // Warm-up tick
    eng.stepTick();

    const iterations = 10;
    const t0 = performance.now();
    let lastDigest = eng.stepTick().digest;
    for (let i = 1; i < iterations; i++) lastDigest = eng.stepTick().digest;
    const avgTickMs = (performance.now() - t0) / iterations;

    const s0 = performance.now();
    const serialized = JSON.stringify(lastDigest);
    const serializeMs = performance.now() - s0;

    expect(serialized.length).toBeGreaterThan(20);
    expect(avgTickMs).toBeLessThan(60);
    expect(serializeMs).toBeLessThan(5);
  });

  it('[Benchmark] culls 300-node / 1000-link topology accurately in <25ms and triggers LOD mode', () => {
    const bigNodes: HostNode[] = [];
    for (let i = 0; i < 300; i++) {
      const col = i % 20;
      const row = Math.floor(i / 20);
      bigNodes.push(
        makeNode({
          id: `n-${i}`,
          name: `Node-${i}`,
          type: i % 10 === 0 ? 'router' : 'pc',
          ip: `10.${row}.${col}.10`,
          x: col * 240,
          y: row * 200,
        })
      );
    }
    const bigLinks: NetworkLink[] = [];
    for (let i = 0; i < 1000; i++) {
      const a = i % 299;
      const b = (a + 1 + (i % 7)) % 300;
      bigLinks.push({
        id: `l-${i}`,
        sourceId: `n-${a}`,
        targetId: `n-${b}`,
        medium: 'ethernet',
        bandwidthMbps: 1000,
        latencyMs: 1,
        lossRate: 0,
        linkSecurity: 'none',
        active: true,
        jammed: false,
      });
    }

    const t0 = performance.now();
    const zoomedIn = cullTopologyToViewport({
      nodes: bigNodes,
      links: bigLinks,
      walls: [],
      view: { x: 0, y: 0, scale: 1 },
      viewportSize: { w: 960, h: 600 },
      pinnedNodeIds: new Set(['n-299']),
    });
    expect(performance.now() - t0).toBeLessThan(25);
    expect(zoomedIn.stats.culled).toBe(true);
    expect(zoomedIn.stats.renderedNodes).toBeLessThan(60);
    expect(zoomedIn.visibleNodes.some((n) => n.id === 'n-299')).toBe(true);

    const zoomedOut = cullTopologyToViewport({
      nodes: bigNodes,
      links: bigLinks,
      walls: [],
      view: { x: 0, y: 0, scale: 0.25 },
      viewportSize: { w: 960, h: 600 },
    });
    expect(zoomedOut.lodCompact).toBe(true);
  });
});
