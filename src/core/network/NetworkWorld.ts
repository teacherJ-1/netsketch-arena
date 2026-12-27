import { IDisposableRuntime, TypedEventBus } from '../lifecycle';
import { CryptoRuntime } from '../crypto/CryptoRuntime';
import { DpiEngine } from '../dpi/DpiEngine';
import { PipelineRegistry } from '../../engine/pipeline/registry';
import { computeEffectiveLinks } from '../../engine/routing/linkDiscovery';
import { computeStpTopology } from '../../engine/stpEngine';
import { discoverVpnTunnels } from '../../engine/cloudInfraEngine';
import { convergeOspfNetwork } from '../../engine/routingProtocolEngine';
import { convergeBgpInternet } from '../../engine/bgpEngine';
import { planPacketRoute, type RoutePlan } from '../../engine/routerEngine';
import { evaluateTopologyAssertions } from '../../engine/scenario/assertionEngine';
import { executeHostCommand, type TerminalContext } from '../../engine/terminalEngine';
import type {
  AppProtocol,
  AssertionEvalResult,
  CustomDeviceDefinition,
  HostNode,
  LinkLoadTelemetry,
  MitmSession,
  NetworkLink,
  RfWall,
  ScoreState,
  SubnetZone,
  TopologyAssertion,
  VpnTunnel,
} from '../../engine/types';

export interface NetworkWorldSnapshot {
  tick: number;
  subnets: SubnetZone[];
  nodes: HostNode[];
  manualLinks: NetworkLink[];
  effectiveLinks: NetworkLink[];
  walls: RfWall[];
  vpnTunnels: VpnTunnel[];
  mitmSessions: MitmSession[];
}

export interface NetworkWorldEvents {
  'topology:changed': { revision: number; nodeCount: number; linkCount: number };
  'routing:converged': { ospfNodes: number; bgpNodes: number; stpBlocked: number };
}

/**
 * Encapsulated OOP Aggregate Root for a Network Simulation World.
 * Owns isolated topology graph, PipelineRegistry, CryptoRuntime, DpiEngine, and TypedEventBus.
 */
export class NetworkWorld implements IDisposableRuntime {
  public readonly runtimeId: string;
  public readonly crypto: CryptoRuntime;
  public readonly dpi: DpiEngine;
  public readonly pipeline: PipelineRegistry;
  public readonly events = new TypedEventBus<NetworkWorldEvents>();

  private disposed = false;
  private tick = 0;
  private revision = 0;
  private subnets: SubnetZone[] = [];
  private nodes: HostNode[] = [];
  private manualLinks: NetworkLink[] = [];
  private walls: RfWall[] = [];
  private mitmSessions: MitmSession[] = [];

  constructor(runtimeId = `world-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`) {
    this.runtimeId = runtimeId;
    this.crypto = new CryptoRuntime(`${runtimeId}:crypto`);
    this.dpi = new DpiEngine(`${runtimeId}:dpi`);
    this.pipeline = new PipelineRegistry();
  }

  private ensureActive(): void {
    if (this.disposed) throw new Error(`NetworkWorld(${this.runtimeId}) has been disposed`);
  }

  loadTopology(params: {
    subnets: SubnetZone[];
    nodes: HostNode[];
    links: NetworkLink[];
    walls?: RfWall[];
    mitmSessions?: MitmSession[];
  }): void {
    this.ensureActive();
    this.subnets = structuredClone(params.subnets);
    this.nodes = structuredClone(params.nodes);
    this.manualLinks = structuredClone(params.links);
    this.walls = structuredClone(params.walls ?? []);
    this.mitmSessions = structuredClone(params.mitmSessions ?? []);
    this.revision += 1;
    this.events.emit('topology:changed', {
      revision: this.revision,
      nodeCount: this.nodes.length,
      linkCount: this.manualLinks.length,
    });
  }

  setNodes(updater: (prev: HostNode[]) => HostNode[]): void {
    this.ensureActive();
    this.nodes = updater(this.nodes);
    this.revision += 1;
  }

  setLinks(updater: (prev: NetworkLink[]) => NetworkLink[]): void {
    this.ensureActive();
    this.manualLinks = updater(this.manualLinks);
    this.revision += 1;
  }

  setWalls(updater: (prev: RfWall[]) => RfWall[]): void {
    this.ensureActive();
    this.walls = updater(this.walls);
    this.revision += 1;
  }

  advanceTick(delta = 1): number {
    this.ensureActive();
    this.tick += Math.max(0, delta);
    return this.tick;
  }

  getEffectiveLinks(): NetworkLink[] {
    this.ensureActive();
    return computeEffectiveLinks(this.nodes, this.manualLinks, this.walls).links;
  }

  getVpnTunnels(): VpnTunnel[] {
    this.ensureActive();
    return discoverVpnTunnels(this.nodes);
  }

  convergeRouting(): { ospfNodes: number; bgpNodes: number; stpBlocked: number } {
    this.ensureActive();
    const effLinks = this.getEffectiveLinks();
    const stp = computeStpTopology(this.nodes, effLinks);
    const ospf = convergeOspfNetwork(this.nodes, effLinks);
    const bgp = convergeBgpInternet(ospf.updatedNodes, effLinks, null, this.subnets);
    this.nodes = bgp.updatedNodes;
    this.revision += 1;
    const report = {
      ospfNodes: ospf.lsasFlooded,
      bgpNodes: bgp.updatedNodes.filter((n) => n.bgpEnabled).length,
      stpBlocked: stp.links.filter((l) => l.stpState === 'blocking').length,
    };
    this.events.emit('routing:converged', report);
    return report;
  }

  planRoute(params: {
    sourceId: string;
    targetId: string;
    protocol?: AppProtocol;
    dstPort?: number;
  }): RoutePlan | null {
    this.ensureActive();
    const source = this.nodes.find((n) => n.id === params.sourceId);
    const target = this.nodes.find((n) => n.id === params.targetId);
    if (!source || !target) return null;
    return planPacketRoute({
      source,
      target,
      nodes: this.nodes,
      links: this.getEffectiveLinks(),
      walls: this.walls,
      vpnTunnels: this.getVpnTunnels(),
      mitmSessions: this.mitmSessions,
      protocol: params.protocol ?? 'HTTPS',
      dstPort: params.dstPort ?? 443,
    });
  }

  evaluateAssertions(
    assertions: TopologyAssertion[],
    scores: ScoreState,
    linkLoads: Record<string, LinkLoadTelemetry> = {},
    slaDeliveryRate = 1
  ): AssertionEvalResult[] {
    this.ensureActive();
    return evaluateTopologyAssertions(assertions, {
      tick: this.tick,
      nodes: this.nodes,
      links: this.getEffectiveLinks(),
      walls: this.walls,
      vpnTunnels: this.getVpnTunnels(),
      mitmSessions: this.mitmSessions,
      linkLoads,
      scores,
      slaDeliveryRate,
    });
  }

  executeTerminal(nodeId: string, command: string, ctx: Omit<TerminalContext, 'host' | 'allNodes'>): Promise<string[]> {
    this.ensureActive();
    const host = this.nodes.find((n) => n.id === nodeId);
    if (!host) return Promise.resolve([`Host not found: ${nodeId}`]);
    return executeHostCommand(command, { ...ctx, host, allNodes: this.nodes });
  }

  registerCustomDevice(def: CustomDeviceDefinition): void {
    this.ensureActive();
    this.pipeline.registerCustomDevice(def);
  }

  getSnapshot(): NetworkWorldSnapshot {
    this.ensureActive();
    return {
      tick: this.tick,
      subnets: structuredClone(this.subnets),
      nodes: structuredClone(this.nodes),
      manualLinks: structuredClone(this.manualLinks),
      effectiveLinks: this.getEffectiveLinks(),
      walls: structuredClone(this.walls),
      vpnTunnels: this.getVpnTunnels(),
      mitmSessions: structuredClone(this.mitmSessions),
    };
  }

  reset(): void {
    this.tick = 0;
    this.revision = 0;
    this.subnets = [];
    this.nodes = [];
    this.manualLinks = [];
    this.walls = [];
    this.mitmSessions = [];
    this.crypto.reset();
    this.dpi.reset();
  }

  dispose(): void {
    this.reset();
    this.crypto.dispose();
    this.dpi.dispose();
    this.events.clear();
    this.disposed = true;
  }
}
