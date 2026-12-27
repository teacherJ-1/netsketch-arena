import type { BattleEvent, HostNode, LinkLoadTelemetry, NetworkLink, SimPacket } from './types';

export type MitreTactic =
  | 'Reconnaissance'
  | 'Initial Access'
  | 'Credential Access'
  | 'Lateral Movement'
  | 'Command and Control'
  | 'Exfiltration'
  | 'Impact';

export interface MitreHitSummary {
  tactic: MitreTactic;
  count: number;
  blockedCount: number;
}

export interface PostMortemReport {
  totalPackets: number;
  encryptedRatio: number;
  blockedCount: number;
  tamperCaughtCount: number;
  mttdMs: number | null;
  mttrMs: number | null;
  mitreMatrix: MitreHitSummary[];
  mostTargetedNode: { id: string; name: string; hits: number } | null;
  weakestLink: { id: string; label: string; loadRatio: number } | null;
  grade: 'S' | 'A' | 'B' | 'C' | 'D' | 'N/A';
}

function classifyMitreTactic(ev: BattleEvent): MitreTactic | null {
  // Never classify neutral system boot/scenario status events as MITRE ATT&CK security incidents.
  if (ev.side === 'system') return null;
  const txt = `${ev.title} ${ev.detail} ${ev.side}`.toLowerCase();
  if (/(scan|recon|nmap|扫描|探测|侦察)/.test(txt)) return 'Reconnaissance';
  if (/(sqli|traversal|ssrf|exploit|waf|注入|穿越|漏洞)/.test(txt)) return 'Initial Access';
  if (/(cred|spray|brute|password|凭据|爆破|口令)/.test(txt)) return 'Credential Access';
  if (/(pivot|lateral|横向|跳板)/.test(txt)) return 'Lateral Movement';
  if (/(mitm|arp|hijack|bgp|dns.*poison|中间人|欺骗|劫持|投毒)/.test(txt)) return 'Command and Control';
  if (/(exfil|flag|leak|plaintext|外传|泄露|夺旗)/.test(txt)) return 'Exfiltration';
  if (/(flood|jam|dos|ddos|storm|泛洪|干扰|风暴|拥塞)/.test(txt)) return 'Impact';
  return null;
}

function isBlockingDefenseEvent(ev: BattleEvent): boolean {
  const txt = `${ev.title} ${ev.detail}`.toLowerCase();
  return /(block|drop|deny|quarantine|isolate|rst|rpki|dai|ips|拦截|阻断|丢弃|隔离|封禁|防劫持|防投毒|清毒)/.test(
    txt
  );
}

/**
 * Generates an executive Post-Mortem Scorecard with bilingual MITRE ATT&CK tactic mapping,
 * chronological MTTD/MTTR defense responsiveness metrics, top targeted asset, live link telemetry,
 * and overall resilience grade.
 */
export function buildPostMortemReport(params: {
  events: BattleEvent[];
  packets: SimPacket[];
  nodes: HostNode[];
  links: NetworkLink[];
  linkLoads?: Record<string, LinkLoadTelemetry>;
}): PostMortemReport {
  const { events, packets, nodes, links, linkLoads } = params;
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const totalPackets = packets.length;
  const encryptedCount = packets.filter((p) => p.crypto.algorithm !== 'none').length;
  const encryptedRatio = totalPackets > 0 ? Number((encryptedCount / totalPackets).toFixed(3)) : 0;
  const blockedCount = packets.filter((p) => p.status === 'blocked' || p.status === 'dropped').length;
  const tamperCaughtCount = packets.filter((p) => p.status === 'tamper_rejected').length;

  const tacticMap = new Map<MitreTactic, MitreHitSummary>();
  const attackTimestamps: number[] = [];
  const detectTimestamps: number[] = [];
  const responseTimestamps: number[] = [];

  for (const ev of events) {
    const tactic = classifyMitreTactic(ev);
    const isDefense = ev.side === 'blue';
    const isBlock = isBlockingDefenseEvent(ev);
    if (tactic) {
      const rec = tacticMap.get(tactic) ?? { tactic, count: 0, blockedCount: 0 };
      rec.count += 1;
      if (isDefense || isBlock) rec.blockedCount += 1;
      tacticMap.set(tactic, rec);
    }
    if (ev.side === 'red') attackTimestamps.push(ev.timestamp);
    if (ev.side === 'blue') {
      detectTimestamps.push(ev.timestamp);
      if (isBlock) responseTimestamps.push(ev.timestamp);
    }
  }

  // Events in sessionStore are newest-first; sort ascending so MTTD/MTTR measure the earliest detection.
  attackTimestamps.sort((a, b) => a - b);
  detectTimestamps.sort((a, b) => a - b);
  responseTimestamps.sort((a, b) => a - b);

  let mttdMs: number | null = null;
  let mttrMs: number | null = null;
  if (attackTimestamps.length > 0 && detectTimestamps.length > 0) {
    const firstAtk = attackTimestamps[0]!;
    const firstDet = detectTimestamps.find((t) => t >= firstAtk);
    if (firstDet !== undefined) mttdMs = Math.max(0, firstDet - firstAtk);
    const firstResp = responseTimestamps.find((t) => t >= firstAtk);
    if (firstResp !== undefined) mttrMs = Math.max(0, firstResp - firstAtk);
  }

  const targetHits = new Map<string, number>();
  for (const p of packets) {
    if (p.attackKind !== 'none' || p.status === 'blocked' || p.status === 'tamper_rejected') {
      targetHits.set(p.targetId, (targetHits.get(p.targetId) ?? 0) + 1);
    }
  }
  let mostTargetedNode: PostMortemReport['mostTargetedNode'] = null;
  for (const [id, hits] of targetHits.entries()) {
    if (!mostTargetedNode || hits > mostTargetedNode.hits) {
      const node = nodeMap.get(id);
      mostTargetedNode = { id, name: node?.name ?? id, hits };
    }
  }

  let weakestLink: PostMortemReport['weakestLink'] = null;
  for (const l of links) {
    const cap = Math.max(1, l.capacityMbps ?? l.bandwidthMbps ?? 100);
    const liveTel = linkLoads?.[l.id];
    const ratio =
      liveTel !== undefined
        ? Number(Math.max(0, liveTel.utilization).toFixed(3))
        : Number(((l.currentLoadMbps ?? 0) / cap).toFixed(3));
    if (!weakestLink || ratio > weakestLink.loadRatio) {
      const srcName = nodeMap.get(l.sourceId)?.name ?? l.sourceId;
      const dstName = nodeMap.get(l.targetId)?.name ?? l.targetId;
      weakestLink = { id: l.id, label: `${srcName} ↔ ${dstName}`, loadRatio: ratio };
    }
  }

  const mitreMatrix = [...tacticMap.values()];
  const totalTacticHits = mitreMatrix.reduce((acc, m) => acc + m.count, 0);
  const totalTacticBlocked = mitreMatrix.reduce((acc, m) => acc + m.blockedCount, 0);

  if (totalPackets === 0 && totalTacticHits === 0) {
    return {
      totalPackets: 0,
      encryptedRatio: 0,
      blockedCount: 0,
      tamperCaughtCount: 0,
      mttdMs: null,
      mttrMs: null,
      mitreMatrix: [],
      mostTargetedNode: null,
      weakestLink,
      grade: 'N/A',
    };
  }

  const blockRate = totalTacticHits > 0 ? totalTacticBlocked / totalTacticHits : 1;
  const encScore = totalPackets > 0 ? encryptedRatio : 1;
  const score = encScore * 40 + blockRate * 60;
  const grade: PostMortemReport['grade'] =
    score >= 90 ? 'S' : score >= 80 ? 'A' : score >= 68 ? 'B' : score >= 52 ? 'C' : 'D';

  return {
    totalPackets,
    encryptedRatio,
    blockedCount,
    tamperCaughtCount,
    mttdMs,
    mttrMs,
    mitreMatrix,
    mostTargetedNode,
    weakestLink,
    grade,
  };
}
