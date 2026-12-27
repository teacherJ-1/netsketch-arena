import { IDisposableRuntime, LruMap } from '../lifecycle';
import type {
  AppProtocol,
  CustomProtocolSpec,
  DpiFirewallConfig,
  HostNode,
  ProtocolBenchmarkReport,
} from '../../engine/types';
import { evaluateDpiFirewall, type DpiEvalResult } from '../../engine/dpiEngine';
import { benchmarkCustomProtocol } from '../../engine/protocols/customProtocolEngine';
import { validateDpiAstScript } from '../../engine/dpi/dpiScriptVm';

export interface DpiInspectInput {
  firewallNodeId: string;
  dpi: DpiFirewallConfig;
  protocol: AppProtocol;
  dstPort: number;
  payload: string;
  srcIp?: string;
  dstIp?: string;
  targetNode?: HostNode;
  tick?: number;
  sniHost?: string;
  customProtocol?: CustomProtocolSpec;
  wireBytes?: Uint8Array;
}

interface InstanceFlowRecord {
  packetCount: number;
  byteCount: number;
  lastTick: number;
}

export interface DpiEngineStats {
  inspectedPackets: number;
  blockedPackets: number;
  activeFlows: number;
  activeBlackholes: number;
}

/**
 * Encapsulated per-workspace DPI & Protocol Forge Engine.
 * Owns its own LRU flow table and transport-scoped blackhole table so dry-run assertions,
 * PCAP replays, and sibling workspaces NEVER pollute one another's global state.
 */
export class DpiEngine implements IDisposableRuntime {
  public readonly runtimeId: string;
  private disposed = false;
  private readonly flows: LruMap<string, InstanceFlowRecord>;
  private readonly blackholes = new Map<string, number>();
  private inspectedPackets = 0;
  private blockedPackets = 0;

  constructor(runtimeId = `dpi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, maxFlows = 1024) {
    this.runtimeId = runtimeId;
    this.flows = new LruMap<string, InstanceFlowRecord>(maxFlows);
  }

  private ensureActive(): void {
    if (this.disposed) throw new Error(`DpiEngine(${this.runtimeId}) has been disposed`);
  }

  private transportFor(protocol: AppProtocol, custom?: CustomProtocolSpec): 'TCP' | 'UDP' | 'RAW' {
    if (protocol === 'CUSTOM' && custom) {
      if (custom.transport === 'UDP' || custom.transport === 'DNS_TUNNEL') return 'UDP';
      if (custom.transport === 'ICMP_TUNNEL') return 'RAW';
      return 'TCP';
    }
    if (['UDP', 'DNS', 'QUIC', 'HTTP3', 'TUIC', 'HYSTERIA2', 'WIREGUARD', 'AMNEZIAWG', 'IPSEC'].includes(protocol)) {
      return 'UDP';
    }
    if (['ICMP', 'GRE', 'OSPF', 'ARP'].includes(protocol)) return 'RAW';
    return 'TCP';
  }

  /** Side-effect-free inspection (for dry-run assertions, PCAP replay, and live script preview). */
  inspectStateless(input: DpiInspectInput): DpiEvalResult {
    this.ensureActive();
    return evaluateDpiFirewall({ ...input, stateless: true });
  }

  /** Stateful inspection backed strictly by this instance's private LRU flow & blackhole maps. */
  inspect(input: DpiInspectInput): DpiEvalResult {
    this.ensureActive();
    const tick = input.tick ?? 1;
    const transport = this.transportFor(input.protocol, input.customProtocol);
    const dstIp = input.dstIp || input.targetNode?.ip || '0.0.0.0';
    const bhKey = `${input.firewallNodeId}|${transport}|${dstIp}:${input.dstPort}`;
    const flowKey = `${input.firewallNodeId}|${input.srcIp || '0.0.0.0'}->${dstIp}:${input.dstPort}/${transport}`;

    this.inspectedPackets += 1;
    const prevFlow = this.flows.get(flowKey);
    const nextFlow: InstanceFlowRecord = {
      packetCount: (prevFlow?.packetCount ?? 0) + 1,
      byteCount: (prevFlow?.byteCount ?? 0) + (input.wireBytes?.length ?? input.payload.length),
      lastTick: tick,
    };
    this.flows.set(flowKey, nextFlow);

    if (input.dpi.enabled) {
      const exp = this.blackholes.get(bhKey);
      if (exp !== undefined) {
        if (exp > tick) {
          this.blockedPackets += 1;
          const base = evaluateDpiFirewall({ ...input, stateless: true });
          return {
            ...base,
            action: 'DROP',
            ruleTriggered: 'DPI_DYNAMIC_BLACKHOLE',
            detail: `Endpoint ${transport}/${dstIp}:${input.dstPort} blackholed until T+${exp}`,
            flowPacketCount: nextFlow.packetCount,
          };
        }
        this.blackholes.delete(bhKey);
      }
    }

    const res = evaluateDpiFirewall({ ...input, stateless: true });
    if (res.action !== 'ALLOW') {
      this.blockedPackets += 1;
      if (res.ruleTriggered === 'DPI_ACTIVE_PROBE_FAIL') {
        const dur = input.dpi.blackholeDurationTicks ?? 180;
        this.blackholes.set(bhKey, tick + dur);
      }
    }
    return { ...res, flowPacketCount: nextFlow.packetCount };
  }

  benchmarkProtocol(spec: CustomProtocolSpec, profile?: DpiFirewallConfig): ProtocolBenchmarkReport {
    this.ensureActive();
    return benchmarkCustomProtocol(spec, profile);
  }

  validateScript(code: string): { ok: boolean; error?: string } {
    this.ensureActive();
    return validateDpiAstScript(code);
  }

  getStats(): DpiEngineStats {
    return {
      inspectedPackets: this.inspectedPackets,
      blockedPackets: this.blockedPackets,
      activeFlows: this.flows.size,
      activeBlackholes: this.blackholes.size,
    };
  }

  reset(): void {
    this.flows.clear();
    this.blackholes.clear();
    this.inspectedPackets = 0;
    this.blockedPackets = 0;
  }

  dispose(): void {
    this.reset();
    this.disposed = true;
  }
}
