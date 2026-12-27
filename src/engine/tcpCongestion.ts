export type CongestionAlgo = 'reno' | 'cubic' | 'bbr';

export interface CongestionStep {
  rtt: number;
  cwndMss: number;
  ssthreshMss: number;
  phase: 'slow_start' | 'congestion_avoidance' | 'fast_recovery' | 'bbr_probe_bw' | 'bbr_probe_rtt';
  event?: 'loss_3dupack' | 'timeout_rto';
  throughputMbps: number;
}

export interface PmtuCheckResult {
  allowed: boolean;
  needsFragmentation: boolean;
  icmpType?: 3;
  icmpCode?: 4;
  nextHopMtu: number;
  reason?: string;
}

/**
 * Evaluates Path MTU Discovery (RFC 1191): when DF=1 and packet exceeds link MTU,
 * returns ICMP Type 3 Code 4 (Fragmentation Needed and DF Set) with the bottleneck MTU.
 */
export function evaluatePmtuDiscovery(packetBytes: number, pathMtus: number[], dfBit = true): PmtuCheckResult {
  const minMtu = pathMtus.length > 0 ? Math.min(...pathMtus.map((m) => Math.max(68, m))) : 1500;
  if (packetBytes <= minMtu) {
    return { allowed: true, needsFragmentation: false, nextHopMtu: minMtu };
  }
  if (dfBit) {
    return {
      allowed: false,
      needsFragmentation: true,
      icmpType: 3,
      icmpCode: 4,
      nextHopMtu: minMtu,
      reason: `ICMP Type 3 Code 4 (Fragmentation Needed, DF=1): packet ${packetBytes}B exceeds PMTU ${minMtu}B`,
    };
  }
  return {
    allowed: true,
    needsFragmentation: true,
    nextHopMtu: minMtu,
    reason: `IPv4 fragmented across ${Math.ceil(packetBytes / Math.max(68, minMtu - 20))} fragments (MTU ${minMtu}B)`,
  };
}

/**
 * Simulates TCP congestion window evolution across RTTs for Reno (RFC 5681 AIMD),
 * CUBIC (RFC 8312), and BBR (Startup -> Drain -> ProbeBW -> ProbeRTT)
 * with optional 3-DupACK loss events and RTO timeouts.
 */
export function simulateCongestionCurve(params: {
  algo: CongestionAlgo;
  rtts: number;
  mssBytes?: number;
  baseRttMs?: number;
  bottleneckMbps?: number;
  lossRtts?: number[];
  timeoutRtts?: number[];
}): CongestionStep[] {
  const mss = params.mssBytes ?? 1460;
  const rttSec = Math.max(0.001, (params.baseRttMs ?? 20) / 1000);
  const bottleneckMbps = Math.max(1, params.bottleneckMbps ?? 100);
  const bdpMss = Math.max(4, Math.round((bottleneckMbps * 1e6 * rttSec) / (mss * 8)));
  const maxCwndCap = Math.max(32, Math.round(bdpMss * 2.5));
  const lossSet = new Set(params.lossRtts ?? []);
  const rtoSet = new Set(params.timeoutRtts ?? []);

  let cwnd = Math.min(10, maxCwndCap);
  let ssthresh = Math.max(16, bdpMss);
  let wMax = ssthresh;
  let kTicks = 0;
  let bbrStarted = false;
  const out: CongestionStep[] = [];

  for (let rtt = 1; rtt <= Math.max(1, Math.min(200, params.rtts)); rtt++) {
    let event: CongestionStep['event'];
    let phase: CongestionStep['phase'];

    if (params.algo === 'bbr') {
      if (!bbrStarted && cwnd < bdpMss) {
        phase = 'slow_start';
        cwnd = Math.min(bdpMss * 2, Math.round(cwnd * 2));
        if (cwnd >= bdpMss) bbrStarted = true;
      } else if (rtt % 20 === 0) {
        phase = 'bbr_probe_rtt';
        cwnd = Math.max(4, Math.round(bdpMss * 0.5));
      } else {
        phase = 'bbr_probe_bw';
        const pacingGain = rtt % 8 === 1 ? 1.25 : rtt % 8 === 2 ? 0.75 : 1.0;
        cwnd = Math.max(4, Math.min(maxCwndCap, Math.round(bdpMss * pacingGain)));
      }
      if (rtoSet.has(rtt)) {
        event = 'timeout_rto';
        cwnd = Math.max(4, Math.round(cwnd * 0.5));
      } else if (lossSet.has(rtt)) {
        // BBR is rate-based and resists isolated packet loss without halving cwnd.
        event = 'loss_3dupack';
      }
    } else if (rtoSet.has(rtt)) {
      event = 'timeout_rto';
      ssthresh = Math.max(2, Math.floor(cwnd / 2));
      wMax = cwnd;
      cwnd = 1;
      kTicks = 0;
      phase = 'slow_start';
    } else if (lossSet.has(rtt)) {
      event = 'loss_3dupack';
      wMax = cwnd;
      ssthresh = Math.max(2, Math.floor(cwnd * (params.algo === 'cubic' ? 0.7 : 0.5)));
      cwnd = ssthresh;
      kTicks = 0;
      phase = 'fast_recovery';
    } else if (cwnd < ssthresh) {
      phase = 'slow_start';
      cwnd = Math.min(ssthresh, cwnd * 2);
    } else {
      phase = 'congestion_avoidance';
      if (params.algo === 'cubic') {
        kTicks++;
        const k = Math.cbrt((wMax * 0.3) / 0.4);
        const cubicTarget = Math.round(0.4 * Math.pow(kTicks - k, 3) + wMax);
        cwnd = Math.min(maxCwndCap, Math.max(cwnd + 1, cubicTarget));
      } else {
        cwnd = Math.min(maxCwndCap, cwnd + 1);
      }
    }

    const throughputMbps = Number(Math.min(bottleneckMbps, (cwnd * mss * 8) / (rttSec * 1e6)).toFixed(2));
    out.push({ rtt, cwndMss: cwnd, ssthreshMss: ssthresh, phase, event, throughputMbps });
  }

  return out;
}
