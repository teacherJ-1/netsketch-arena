import { create } from 'zustand';
import {
  BattleEvent,
  BgpHijackEvent,
  MitmSession,
  NetworkLink,
  NodeCallout,
  ScoreState,
  SimPacket,
  StpSummary,
  TcpSession,
  VpnTunnel,
} from '../engine/types';
import { SealedWireEnvelope } from '../engine/cryptoEngine';
import {
  CALLOUT_TTL_MS,
  MAX_BATTLE_EVENTS,
  MAX_CAPTURED_ENVELOPES,
  MAX_CAPTURED_PACKETS,
} from '../config/constants';
import { bi } from '../i18n';

export type { NodeCallout };

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

export const INITIAL_SCORES: ScoreState = {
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

// Bounded LRU cache of sealed envelopes used for wire-level packet replay.
const capturedEnvelopes = new Map<string, SealedWireEnvelope>();

export function recordCapturedEnvelope(packetId: string, env: SealedWireEnvelope): void {
  if (capturedEnvelopes.has(packetId)) capturedEnvelopes.delete(packetId);
  capturedEnvelopes.set(packetId, env);
  while (capturedEnvelopes.size > MAX_CAPTURED_ENVELOPES) {
    const oldest = capturedEnvelopes.keys().next().value;
    if (oldest !== undefined) capturedEnvelopes.delete(oldest);
    else break;
  }
}

export function getCapturedEnvelope(packetId: string): SealedWireEnvelope | undefined {
  return capturedEnvelopes.get(packetId);
}

export function clearCapturedEnvelopes(): void {
  capturedEnvelopes.clear();
}

export interface SessionStoreState {
  packets: SimPacket[];
  tcpSessions: TcpSession[];
  mitmSessions: MitmSession[];
  bgpHijack: BgpHijackEvent | null;
  dnsPoisonActive: boolean;
  scores: ScoreState;
  callouts: NodeCallout[];
  events: BattleEvent[];
  toast: ToastNotice | null;
  // Derived topology projections synced once per topology edit for hook consumers.
  effectiveLinks: NetworkLink[];
  stp: StpSummary;
  vpnTunnels: VpnTunnel[];

  setPackets: (updater: SimPacket[] | ((prev: SimPacket[]) => SimPacket[])) => void;
  setTcpSessions: (updater: TcpSession[] | ((prev: TcpSession[]) => TcpSession[])) => void;
  setMitmSessions: (updater: MitmSession[] | ((prev: MitmSession[]) => MitmSession[])) => void;
  setBgpHijack: (val: BgpHijackEvent | null) => void;
  setDnsPoisonActive: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setScores: (updater: ScoreState | ((prev: ScoreState) => ScoreState)) => void;
  setCallouts: (updater: NodeCallout[] | ((prev: NodeCallout[]) => NodeCallout[])) => void;
  setEvents: (updater: BattleEvent[] | ((prev: BattleEvent[]) => BattleEvent[])) => void;
  setDerivedLinks: (links: NetworkLink[], stp: StpSummary, vpnTunnels: VpnTunnel[]) => void;

  pushEvent: (
    side: BattleEvent['side'],
    severity: BattleEvent['severity'],
    title: string,
    detail: string,
    nodeId?: string
  ) => void;
  pushCallout: (nodeId: string, text: string, tone: NodeCallout['tone']) => void;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  clearToast: () => void;
  clearPackets: () => void;
  resetSession: () => void;
}

export const useSessionStore = create<SessionStoreState>((set) => ({
  packets: [],
  tcpSessions: [],
  mitmSessions: [],
  bgpHijack: null,
  dnsPoisonActive: false,
  scores: { ...INITIAL_SCORES },
  callouts: [],
  events: [
    {
      id: 'ev-boot',
      timestamp: Date.now(),
      side: 'system',
      severity: 'info',
      title: bi(`NetSketch Arena v${__APP_VERSION__} Ready`, `NetSketch Arena v${__APP_VERSION__} 已就绪`),
      detail: bi(
        'Web Worker discrete-event engine, 9-stage pipeline, BGP policy engine & DVR replay initialized.',
        'Web Worker 离散事件引擎、9 阶段管线、BGP 策略引擎与 DVR 回放已就绪。'
      ),
    },
  ],
  toast: null,
  effectiveLinks: [],
  stp: {
    rootBridgeId: null,
    rootBridgeName: '',
    blockedLinkIds: [],
    loopDetected: false,
    broadcastStorm: false,
    stormNodeIds: [],
  },
  vpnTunnels: [],

  setPackets: (updater) =>
    set((s) => {
      const next = typeof updater === 'function' ? updater(s.packets) : updater;
      return { packets: next.slice(0, MAX_CAPTURED_PACKETS) };
    }),
  setTcpSessions: (updater) =>
    set((s) => ({
      tcpSessions: typeof updater === 'function' ? updater(s.tcpSessions) : updater,
    })),
  setMitmSessions: (updater) =>
    set((s) => ({
      mitmSessions: typeof updater === 'function' ? updater(s.mitmSessions) : updater,
    })),
  setBgpHijack: (bgpHijack) => set({ bgpHijack }),
  setDnsPoisonActive: (updater) =>
    set((s) => ({
      dnsPoisonActive: typeof updater === 'function' ? updater(s.dnsPoisonActive) : updater,
    })),
  setScores: (updater) =>
    set((s) => ({
      scores: typeof updater === 'function' ? updater(s.scores) : updater,
    })),
  setCallouts: (updater) =>
    set((s) => ({
      callouts: typeof updater === 'function' ? updater(s.callouts) : updater,
    })),
  setEvents: (updater) =>
    set((s) => ({
      events: typeof updater === 'function' ? updater(s.events) : updater,
    })),
  setDerivedLinks: (effectiveLinks, stp, vpnTunnels) => set({ effectiveLinks, stp, vpnTunnels }),

  pushEvent: (side, severity, title, detail, nodeId) =>
    set((s) => ({
      events: [
        {
          id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          side,
          severity,
          title,
          detail,
          nodeId,
        },
        ...s.events.slice(0, MAX_BATTLE_EVENTS),
      ],
    })),

  pushCallout: (nodeId, text, tone) =>
    set((s) => ({
      callouts: [
        ...s.callouts.filter((c) => c.nodeId !== nodeId),
        {
          id: `co-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          nodeId,
          text,
          tone,
          expiresAt: Date.now() + CALLOUT_TTL_MS,
        },
      ],
    })),

  showToast: (message, tone = 'info') => set({ toast: { id: Date.now(), message, tone } }),
  clearToast: () => set({ toast: null }),

  clearPackets: () => {
    clearCapturedEnvelopes();
    set({ packets: [], events: [], tcpSessions: [] });
  },

  resetSession: () => {
    clearCapturedEnvelopes();
    set({
      packets: [],
      tcpSessions: [],
      mitmSessions: [],
      bgpHijack: null,
      dnsPoisonActive: false,
      scores: { ...INITIAL_SCORES },
      callouts: [],
    });
  },
}));
