import { AppProtocol, CryptoAlgorithm, SignatureMode } from '../types';
import { DesCipherMode } from '../crypto/desCore';

export interface NodeProgramSpec {
  name: string;
  code: string;
  enabled: boolean;
  tickMs: number;
  /** Optional public read-only environment config injected as host.env (e.g. Judge ciphertext). */
  env?: Record<string, unknown>;
}

export interface NodeInboundPacket {
  fromId: string;
  fromName: string;
  fromIp: string;
  toId: string;
  protocol: AppProtocol;
  dstPort: number;
  payload: string;
  crypto: CryptoAlgorithm;
  signatureMode: SignatureMode;
  interceptedByMitm: boolean;
}

export type NodeRuntimeAction =
  | {
      type: 'send';
      target: string;
      payload: string;
      protocol?: AppProtocol;
      dstPort?: number;
      crypto?: CryptoAlgorithm;
      signatureMode?: SignatureMode;
    }
  | { type: 'log'; level: 'info' | 'warn' | 'success' | 'error'; text: string }
  | { type: 'callout'; text: string; tone?: 'blue' | 'teal' | 'red' | 'amber' }
  | { type: 'metric'; key: string; value: number }
  | { type: 'artifact'; key: string; value: string }
  | {
      type: 'net_add_acl';
      action: 'DENY' | 'ALLOW' | 'RATE_LIMIT';
      direction: 'IN' | 'OUT';
      sourceIp: string;
      dstIp: string;
      protocol: AppProtocol | 'ANY';
      port: number | 'ANY';
      comment: string;
    }
  | { type: 'net_remove_acl'; match: string }
  | { type: 'net_add_route'; destinationCidr: string; nextHop: string; metric: number }
  | { type: 'net_remove_route'; destinationCidr: string }
  | { type: 'net_announce_bgp'; prefix: string; blackhole: boolean; localPref?: number }
  | { type: 'net_set_quarantine'; target: string; quarantined: boolean };

export interface NodeLogEntry {
  ts: number;
  level: 'info' | 'warn' | 'success' | 'error';
  text: string;
}

export interface NodeExecutionState {
  nodeId: string;
  kv: Record<string, unknown>;
  metrics: Record<string, number>;
  artifacts: Record<string, string>;
  logs: NodeLogEntry[];
  lastError: string | null;
  execCount: number;
}

export interface DesSearchBatchRequest {
  ciphertextHex: string;
  mode?: DesCipherMode;
  ivHex?: string;
  keyPrefix56Hex: string;
  startOffset: number;
  count: number;
  /** Optional custom minimum English score (default 60). Set 0 to return all printable block-0 hits. */
  minScore?: number;
}

export interface DesSearchCandidate {
  key56Hex: string;
  key64Hex: string;
  firstBlockHex: string;
  plaintext: string;
  score: number;
}

export interface DesSearchBatchResult {
  tested: number;
  durationMs: number;
  sampleHash: string;
  candidates: DesSearchCandidate[];
}

export interface NodeExecOutcome {
  ok: boolean;
  error: string | null;
  actions: NodeRuntimeAction[];
  kv: Record<string, unknown>;
  elapsedMs: number;
}
