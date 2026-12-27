// RFC 5681 Reactive TCP Reno/NewReno Congestion Control & Retransmission State Machine.

export type TcpCongestionPhase = 'SLOW_START' | 'CONGESTION_AVOIDANCE' | 'FAST_RECOVERY';

export interface TcpReactiveState {
  cwnd: number;
  ssthresh: number;
  phase: TcpCongestionPhase;
  rtoMs: number;
  dupAcks: number;
  nextSeq: number;
  lastAckedSeq: number;
  retransmits: number;
  fastRetransmits: number;
  timeoutRetransmits: number;
  ackedSegments: number;
}

export interface TcpEventDecision {
  state: TcpReactiveState;
  retransmitSeq: number | null;
  reason: string;
}

export function createTcpReactiveState(initialSeq = 1001, initialSsthresh = 16, baseRtoMs = 200): TcpReactiveState {
  return {
    cwnd: 1,
    ssthresh: Math.max(2, initialSsthresh),
    phase: 'SLOW_START',
    rtoMs: Math.max(50, baseRtoMs),
    dupAcks: 0,
    nextSeq: initialSeq,
    lastAckedSeq: initialSeq,
    retransmits: 0,
    fastRetransmits: 0,
    timeoutRetransmits: 0,
    ackedSegments: 0,
  };
}

/** Process a new ACK advancing lastAckedSeq (exponential Slow Start, linear Congestion Avoidance). */
export function onTcpNewAck(state: TcpReactiveState, ackSeq: number, baseRtoMs = 200): TcpEventDecision {
  const next: TcpReactiveState = {
    ...state,
    dupAcks: 0,
    rtoMs: Math.max(50, baseRtoMs),
    lastAckedSeq: Math.max(state.lastAckedSeq, ackSeq),
    ackedSegments: state.ackedSegments + 1,
  };

  if (state.phase === 'FAST_RECOVERY') {
    // Exit Fast Recovery: deflate cwnd back to ssthresh.
    next.cwnd = next.ssthresh;
    next.phase = 'CONGESTION_AVOIDANCE';
    return { state: next, retransmitSeq: null, reason: `Exit Fast Recovery -> cwnd=${next.cwnd.toFixed(1)}` };
  }

  if (next.cwnd < next.ssthresh) {
    // Exponential Slow Start (+1 MSS per ACK -> doubles per RTT).
    next.cwnd = Math.min(64, next.cwnd + 1);
    next.phase = next.cwnd >= next.ssthresh ? 'CONGESTION_AVOIDANCE' : 'SLOW_START';
  } else {
    // Congestion Avoidance (+1/cwnd MSS per ACK -> +1 MSS per RTT).
    next.cwnd = Math.min(64, next.cwnd + 1 / Math.max(1, next.cwnd));
    next.phase = 'CONGESTION_AVOIDANCE';
  }

  return { state: next, retransmitSeq: null, reason: `${next.phase} cwnd=${next.cwnd.toFixed(2)}` };
}

/** Process a Duplicate ACK: triggers RFC 5681 Fast Retransmit & Fast Recovery on 3rd DupACK. */
export function onTcpDupAck(state: TcpReactiveState, dupAckSeq: number): TcpEventDecision {
  const dupAcks = state.dupAcks + 1;
  if (dupAcks === 3) {
    const ssthresh = Math.max(2, Math.floor(state.cwnd / 2));
    const next: TcpReactiveState = {
      ...state,
      dupAcks,
      ssthresh,
      cwnd: ssthresh + 3,
      phase: 'FAST_RECOVERY',
      retransmits: state.retransmits + 1,
      fastRetransmits: state.fastRetransmits + 1,
    };
    return {
      state: next,
      retransmitSeq: dupAckSeq,
      reason: `3x DupACK -> Fast Retransmit seq=${dupAckSeq}, ssthresh=${ssthresh}, cwnd=${next.cwnd}`,
    };
  }
  const cwnd = state.phase === 'FAST_RECOVERY' ? Math.min(64, state.cwnd + 1) : state.cwnd;
  return {
    state: { ...state, dupAcks, cwnd },
    retransmitSeq: null,
    reason: `DupACK #${dupAcks} for seq=${dupAckSeq}`,
  };
}

/** Process a real mid-flight drop / RTO Timeout: halve ssthresh, reset cwnd=1, double RTO backoff. */
export function onTcpTimeoutDrop(state: TcpReactiveState, lostSeq: number): TcpEventDecision {
  const ssthresh = Math.max(2, Math.floor(state.cwnd / 2));
  const rtoMs = Math.min(16000, state.rtoMs * 2);
  const next: TcpReactiveState = {
    ...state,
    ssthresh,
    cwnd: 1,
    phase: 'SLOW_START',
    rtoMs,
    dupAcks: 0,
    retransmits: state.retransmits + 1,
    timeoutRetransmits: state.timeoutRetransmits + 1,
  };
  return {
    state: next,
    retransmitSeq: lostSeq,
    reason: `RTO Timeout -> Retransmit seq=${lostSeq}, ssthresh=${ssthresh}, cwnd=1, rto=${rtoMs}ms`,
  };
}
