import { AppProtocol, CryptoAlgorithm, HostNode, TcpSession } from './types';

export interface ProtocolStepFrame {
  stepIndex: number;
  direction: 'forward' | 'reverse';
  protocol: AppProtocol;
  phaseLabel: string;
  tcpFlags?: string;
  seqNum?: number;
  ackNum?: number;
  windowSize?: number;
  payload: string;
  useCrypto: CryptoAlgorithm;
  simulatedDrop?: boolean;
  isRetransmit?: boolean;
  windowBatchId?: number; // Segments sharing the same batchId are sent concurrently in one sliding window!
  sessionSnapshot?: Partial<TcpSession>;
}

/**
 * Generates an authentic Sliding-Window TCP + TLS 1.3 + ARP sequence:
 * - True concurrent sliding-window batches (up to cwnd MSS segments in-flight before cumulative ACK.)
 * - Real byte-length SEQ increments for TLS ClientHello / ServerHello / Finished (never hardcoded +64/+128)
 * - AIMD congestion control (cwnd halves on loss & triggers real retransmission.)
 */
export function buildTcpTlsSequence(params: {
  source: HostNode;
  target: HostNode;
  protocol: AppProtocol;
  srcPort: number;
  dstPort: number;
  payload: string;
  crypto: CryptoAlgorithm;
  includeArp: boolean;
  includeTls: boolean;
  includeTeardown: boolean;
  linkLossRate: number;
  forceDropOnce?: boolean;
}): { frames: ProtocolStepFrame[]; initialSession: TcpSession } {
  const {
    source,
    target,
    protocol,
    srcPort,
    dstPort,
    payload,
    crypto,
    includeArp,
    includeTls,
    includeTeardown,
    linkLossRate,
    forceDropOnce,
  } = params;

  const frames: ProtocolStepFrame[] = [];
  let seqC = 1000 + Math.floor(Math.random() * 4000);
  let seqS = 5000 + Math.floor(Math.random() * 4000);
  let cwnd = 2; // Initial congestion window = 2 MSS (sends 2 segments concurrently!)
  const rwnd = 65535;
  const mss = 24;

  const segments: string[] = [];
  if (payload.length <= mss) {
    segments.push(payload);
  } else {
    for (let i = 0; i < payload.length; i += mss) {
      segments.push(payload.slice(i, i + mss));
    }
  }

  const sessionId = `tcp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const initialSession: TcpSession = {
    id: sessionId,
    srcId: source.id,
    dstId: target.id,
    srcName: source.name,
    dstName: target.name,
    srcPort,
    dstPort,
    state: 'SYN_SENT',
    seq: seqC,
    ack: 0,
    cwnd,
    rwnd,
    mss,
    segmentsTotal: segments.length,
    segmentsAcked: 0,
    retransmits: 0,
    tlsState: includeTls ? 'HANDSHAKING' : 'NONE',
    updatedAt: Date.now(),
  };

  // Each frame records its zero-based index via frames.length.

  if (includeArp) {
    frames.push({
      stepIndex: frames.length,
      direction: 'forward',
      protocol: 'ARP',
      phaseLabel: 'ARP Who-has',
      payload: `ARP Request: Who has ${target.ip}? Tell ${source.ip}`,
      useCrypto: 'none',
    });
    frames.push({
      stepIndex: frames.length,
      direction: 'reverse',
      protocol: 'ARP',
      phaseLabel: 'ARP Is-at',
      payload: `ARP Reply: ${target.ip} is at ${target.mac}`,
      useCrypto: 'none',
    });
  }

  // TCP 3-Way Handshake
  frames.push({
    stepIndex: frames.length,
    direction: 'forward',
    protocol: 'TCP',
    phaseLabel: 'TCP SYN (1/3)',
    tcpFlags: 'SYN',
    seqNum: seqC,
    ackNum: 0,
    windowSize: rwnd,
    payload: `TCP SYN seq=${seqC} win=${rwnd} mss=${mss}`,
    useCrypto: 'none',
    sessionSnapshot: { state: 'SYN_SENT', seq: seqC, ack: 0, cwnd },
  });

  frames.push({
    stepIndex: frames.length,
    direction: 'reverse',
    protocol: 'TCP',
    phaseLabel: 'TCP SYN-ACK (2/3)',
    tcpFlags: 'SYN,ACK',
    seqNum: seqS,
    ackNum: seqC + 1,
    windowSize: rwnd,
    payload: `TCP SYN-ACK seq=${seqS} ack=${seqC + 1} win=${rwnd}`,
    useCrypto: 'none',
    sessionSnapshot: { state: 'SYN_RECEIVED', seq: seqS, ack: seqC + 1, cwnd },
  });

  seqC += 1;
  seqS += 1;
  frames.push({
    stepIndex: frames.length,
    direction: 'forward',
    protocol: 'TCP',
    phaseLabel: 'TCP ACK (3/3)',
    tcpFlags: 'ACK',
    seqNum: seqC,
    ackNum: seqS,
    windowSize: rwnd,
    payload: `TCP ACK seq=${seqC} ack=${seqS} [ESTABLISHED]`,
    useCrypto: 'none',
    sessionSnapshot: { state: 'ESTABLISHED', seq: seqC, ack: seqS, cwnd },
  });

  // TLS 1.3 Handshake with authentic payload-length SEQ increments
  if (includeTls && crypto !== 'none') {
    const chPayload = `TLSv1.3 ClientHello (KeyShare: X25519, Cipher: ${crypto})`;
    frames.push({
      stepIndex: frames.length,
      direction: 'forward',
      protocol: 'HTTPS',
      phaseLabel: 'TLS 1.3 ClientHello',
      tcpFlags: 'PSH,ACK',
      seqNum: seqC,
      ackNum: seqS,
      windowSize: rwnd,
      payload: chPayload,
      useCrypto: 'none',
      sessionSnapshot: { tlsState: 'HANDSHAKING', seq: seqC },
    });
    seqC += chPayload.length;

    const shPayload = `TLSv1.3 ServerHello + EncryptedExtensions + Certificate + Finished (FP:${target.keyFingerprint})`;
    frames.push({
      stepIndex: frames.length,
      direction: 'reverse',
      protocol: 'HTTPS',
      phaseLabel: 'TLS 1.3 ServerHello+Cert',
      tcpFlags: 'PSH,ACK',
      seqNum: seqS,
      ackNum: seqC,
      windowSize: rwnd,
      payload: shPayload,
      useCrypto: crypto,
      sessionSnapshot: { tlsState: 'HANDSHAKING', ack: seqC },
    });
    seqS += shPayload.length;

    const finPayload = `TLSv1.3 Client Finished [Session Keys Derived via HKDF]`;
    frames.push({
      stepIndex: frames.length,
      direction: 'forward',
      protocol: 'HTTPS',
      phaseLabel: 'TLS 1.3 Finished',
      tcpFlags: 'PSH,ACK',
      seqNum: seqC,
      ackNum: seqS,
      windowSize: rwnd,
      payload: finPayload,
      useCrypto: crypto,
      sessionSnapshot: { tlsState: 'ESTABLISHED', seq: seqC },
    });
    seqC += finPayload.length;
  }

  // TRUE SLIDING-WINDOW BATCH TRANSMISSION (sends up to cwnd segments in flight per window.)
  let sentIdx = 0;
  let retransmits = 0;
  let droppedOnce = false;
  let batchId = 1;

  while (sentIdx < segments.length) {
    const windowCount = Math.min(cwnd, segments.length - sentIdx);
    const batchSegments: { segIdx: number; text: string; seq: number; dropped: boolean }[] = [];

    for (let k = 0; k < windowCount; k++) {
      const segIdx = sentIdx + k;
      const text = segments[segIdx] ?? '';
      const segSeq = seqC;
      const shouldDrop =
        (forceDropOnce && !droppedOnce && segIdx === Math.min(1, segments.length - 1)) ||
        (!forceDropOnce && linkLossRate > 0.04 && Math.random() < linkLossRate);

      if (shouldDrop) droppedOnce = true;
      batchSegments.push({ segIdx, text, seq: segSeq, dropped: shouldDrop });
      seqC += Math.max(1, text.length);

      frames.push({
        stepIndex: frames.length,
        direction: 'forward',
        protocol,
        phaseLabel: shouldDrop
          ? `WIN#${batchId} [${segIdx + 1}/${segments.length}] DROP!`
          : `WIN#${batchId} [${segIdx + 1}/${segments.length}]`,
        tcpFlags: 'PSH,ACK',
        seqNum: segSeq,
        ackNum: seqS,
        windowSize: Math.max(1024, rwnd - (k + 1) * mss),
        payload: text,
        useCrypto: crypto,
        simulatedDrop: shouldDrop,
        windowBatchId: batchId,
        sessionSnapshot: { seq: segSeq, cwnd },
      });
    }

    // Handle any dropped segment in this sliding window -> AIMD halve cwnd + Fast Retransmit.
    const lostItems = batchSegments.filter((b) => b.dropped);
    if (lostItems.length > 0) {
      retransmits += lostItems.length;
      cwnd = Math.max(1, Math.floor(cwnd / 2));
      for (const lost of lostItems) {
        frames.push({
          stepIndex: frames.length,
          direction: 'forward',
          protocol,
          phaseLabel: `TCP Retrans [${lost.segIdx + 1}/${segments.length}]`,
          tcpFlags: 'PSH,ACK,RTX',
          seqNum: lost.seq,
          ackNum: seqS,
          windowSize: rwnd,
          payload: lost.text,
          useCrypto: crypto,
          isRetransmit: true,
          sessionSnapshot: { cwnd, retransmits },
        });
      }
    } else {
      // Congestion Avoidance / Slow Start growth after full window acknowledged.
      cwnd = Math.min(8, cwnd + 1);
    }

    sentIdx += windowCount;
    // Cumulative ACK for the entire sliding window batch.
    frames.push({
      stepIndex: frames.length,
      direction: 'reverse',
      protocol: 'TCP',
      phaseLabel: `CUM-ACK (${sentIdx}/${segments.length})`,
      tcpFlags: 'ACK',
      seqNum: seqS,
      ackNum: seqC,
      windowSize: rwnd,
      payload: `TCP Cumulative ACK ack=${seqC} win=${rwnd} cwnd=${cwnd} MSS`,
      useCrypto: 'none',
      sessionSnapshot: { ack: seqC, cwnd, segmentsAcked: sentIdx },
    });
    batchId += 1;
  }

  // TCP 4-Way Teardown
  if (includeTeardown) {
    frames.push({
      stepIndex: frames.length,
      direction: 'forward',
      protocol: 'TCP',
      phaseLabel: 'TCP FIN (1/4)',
      tcpFlags: 'FIN,ACK',
      seqNum: seqC,
      ackNum: seqS,
      windowSize: rwnd,
      payload: `TCP FIN-ACK seq=${seqC} [FIN_WAIT_1]`,
      useCrypto: 'none',
      sessionSnapshot: { state: 'FIN_WAIT_1' },
    });
    frames.push({
      stepIndex: frames.length,
      direction: 'reverse',
      protocol: 'TCP',
      phaseLabel: 'TCP ACK (2/4)',
      tcpFlags: 'ACK',
      seqNum: seqS,
      ackNum: seqC + 1,
      windowSize: rwnd,
      payload: `TCP ACK ack=${seqC + 1} [CLOSE_WAIT]`,
      useCrypto: 'none',
      sessionSnapshot: { state: 'CLOSE_WAIT' },
    });
    frames.push({
      stepIndex: frames.length,
      direction: 'reverse',
      protocol: 'TCP',
      phaseLabel: 'TCP FIN (3/4)',
      tcpFlags: 'FIN,ACK',
      seqNum: seqS,
      ackNum: seqC + 1,
      windowSize: rwnd,
      payload: `TCP FIN-ACK seq=${seqS} [LAST_ACK]`,
      useCrypto: 'none',
      sessionSnapshot: { state: 'TIME_WAIT' },
    });
    frames.push({
      stepIndex: frames.length,
      direction: 'forward',
      protocol: 'TCP',
      phaseLabel: 'TCP ACK (4/4)',
      tcpFlags: 'ACK',
      seqNum: seqC + 1,
      ackNum: seqS + 1,
      windowSize: rwnd,
      payload: `TCP Final ACK [CLOSED]`,
      useCrypto: 'none',
      sessionSnapshot: { state: 'CLOSED' },
    });
  }

  return { frames, initialSession };
}

export function buildDhcpDoraSequence(
  client: HostNode,
  server: HostNode,
  offeredIp: string
): ProtocolStepFrame[] {
  return [
    {
      stepIndex: 0,
      direction: 'forward',
      protocol: 'DHCP',
      phaseLabel: 'DHCP DISCOVER (1/4)',
      payload: `DHCPDISCOVER from ${client.mac} (xid=0x7f3a)`,
      useCrypto: 'none',
    },
    {
      stepIndex: 1,
      direction: 'reverse',
      protocol: 'DHCP',
      phaseLabel: 'DHCP OFFER (2/4)',
      payload: `DHCPOFFER yiaddr=${offeredIp} mask=${client.cidr} gw=${server.ip} lease=86400s`,
      useCrypto: 'none',
    },
    {
      stepIndex: 2,
      direction: 'forward',
      protocol: 'DHCP',
      phaseLabel: 'DHCP REQUEST (3/4)',
      payload: `DHCPREQUEST requesting IP ${offeredIp} from ${server.ip}`,
      useCrypto: 'none',
    },
    {
      stepIndex: 3,
      direction: 'reverse',
      protocol: 'DHCP',
      phaseLabel: 'DHCP ACK (4/4)',
      payload: `DHCPACK lease confirmed: ${offeredIp} assigned to ${client.name}`,
      useCrypto: 'none',
    },
  ];
}

export function buildDnsSequence(domain: string, resolvedIp: string): ProtocolStepFrame[] {
  return [
    {
      stepIndex: 0,
      direction: 'forward',
      protocol: 'DNS',
      phaseLabel: 'DNS Query A',
      payload: `DNS Standard Query 0x5c1a A ${domain}`,
      useCrypto: 'none',
    },
    {
      stepIndex: 1,
      direction: 'reverse',
      protocol: 'DNS',
      phaseLabel: 'DNS Response',
      payload: `DNS Response A ${domain} -> ${resolvedIp} (TTL 300s)`,
      useCrypto: 'none',
    },
  ];
}
