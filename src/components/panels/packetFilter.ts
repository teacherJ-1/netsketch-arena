import { HostNode, SimPacket } from '../../engine/types';
import { compileDisplayFilter } from '../../engine/displayFilterEngine';

const WIRESHARK_EXPR_RE =
  /(==|!=|>=|<=|[()<>]|&&|\|\||!|\bcontains\b|\b(ip|tcp|udp|tls|frame|dpi)\.[a-z_]+\b)/i;

export function isWiresharkExpression(query: string): boolean {
  return WIRESHARK_EXPR_RE.test(query.trim());
}

/**
 * Wireshark-inspired display filter supporting both full boolean expressions
 * (`ip.src == 10.90.0.50 && tcp.port == 443 && !tls`, `dpi.action == rst`)
 * and fast token predicates (`proto:`, `ip:`, `port:`, `status:`, `cipher:`) plus free-text search.
 */
export function matchesPacketDisplayFilter(
  pkt: SimPacket,
  rawQuery: string,
  nodeMap: Map<string, HostNode>
): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;

  if (isWiresharkExpression(trimmed)) {
    const compiled = compileDisplayFilter(trimmed);
    if (compiled) return compiled(pkt);
    // Keep syntax errors visibly empty rather than misleadingly matching raw text tokens.
    return false;
  }

  const q = trimmed.toLowerCase();
  const srcName = (nodeMap.get(pkt.sourceId)?.name || '').toLowerCase();
  const dstName = (nodeMap.get(pkt.targetId)?.name || '').toLowerCase();
  const protoText = `${pkt.protocol} ${pkt.phaseLabel || ''}`.toLowerCase();
  const statusText = `${pkt.status} ${pkt.blockReason || ''}`.toLowerCase();
  const fullText = [
    pkt.srcIp,
    pkt.dstIp,
    pkt.natTranslatedIp || '',
    srcName,
    dstName,
    String(pkt.srcPort),
    String(pkt.dstPort),
    protoText,
    pkt.crypto.algorithm,
    statusText,
    pkt.plaintext,
  ]
    .join(' ')
    .toLowerCase();

  const tokens = q.split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    if (tok.startsWith('proto:')) {
      const val = tok.slice(6);
      if (val && !protoText.includes(val)) return false;
      continue;
    }
    if (tok.startsWith('ip:')) {
      const val = tok.slice(3);
      if (
        val &&
        !pkt.srcIp.toLowerCase().includes(val) &&
        !pkt.dstIp.toLowerCase().includes(val) &&
        !(pkt.natTranslatedIp || '').toLowerCase().includes(val)
      ) {
        return false;
      }
      continue;
    }
    if (tok.startsWith('port:')) {
      const val = tok.slice(5);
      if (val && String(pkt.srcPort) !== val && String(pkt.dstPort) !== val) return false;
      continue;
    }
    if (tok.startsWith('status:')) {
      const val = tok.slice(7);
      if (val && !statusText.includes(val)) return false;
      continue;
    }
    if (tok.startsWith('cipher:')) {
      const val = tok.slice(7);
      if (val && !pkt.crypto.algorithm.toLowerCase().includes(val)) return false;
      continue;
    }
    if (!fullText.includes(tok)) return false;
  }
  return true;
}
