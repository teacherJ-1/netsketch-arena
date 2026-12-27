import type { AppProtocol, SimPacket } from './types';

export interface DisplayFilterValidation {
  ok: boolean;
  error?: string;
}

type CmpOp = '==' | '!=' | '>' | '<' | '>=' | '<=' | 'contains';

type FilterNode =
  | { kind: 'and'; left: FilterNode; right: FilterNode }
  | { kind: 'or'; left: FilterNode; right: FilterNode }
  | { kind: 'not'; expr: FilterNode }
  | { kind: 'cmp'; field: string; op: CmpOp; value: string }
  | { kind: 'flag'; field: string };

interface Token {
  type: 'op' | 'cmp' | 'lparen' | 'rparen' | 'word' | 'string';
  value: string;
}

const MAX_FILTER_DEPTH = 32;

const KNOWN_FIELDS = new Set<string>([
  'ip.src', 'src', 'ip.dst', 'dst', 'ip.addr',
  'tcp.srcport', 'udp.srcport', 'srcport',
  'tcp.dstport', 'udp.dstport', 'dstport',
  'tcp.port', 'udp.port', 'port', 'tcp.flags',
  'proto', 'protocol', 'status', 'len', 'frame.len',
  'ttl', 'ip.ttl', 'vlan', 'medium', 'nat',
  'crypto', 'sni', 'tls.sni', 'payload', 'reason', 'block_reason', 'dpi.action',
  'tampered', 'intercepted', 'tls', 'encrypted', 'replayed',
  'http', 'dns', 'icmp', 'bgp', 'ospf', 'arp', 'ssh', 'quic', 'wireguard', 'vless', 'tcp', 'udp',
  'blocked',
]);

const UDP_PROTOS = new Set<AppProtocol>([
  'UDP', 'DNS', 'DHCP', 'QUIC', 'HTTP3', 'WIREGUARD', 'AMNEZIAWG', 'TUIC', 'HYSTERIA2', 'CoAP', 'VXLAN',
]);
const NON_TRANSPORT_PROTOS = new Set<AppProtocol>(['ICMP', 'ARP', 'OSPF', 'GRE', 'IPSEC']);

function isUdpPacket(pkt: SimPacket): boolean {
  return UDP_PROTOS.has(pkt.protocol);
}

function isTcpPacket(pkt: SimPacket): boolean {
  return !isUdpPacket(pkt) && !NON_TRANSPORT_PROTOS.has(pkt.protocol);
}

function tokenizeFilter(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(') { tokens.push({ type: 'lparen', value: '(' }); i++; continue; }
    if (ch === ')') { tokens.push({ type: 'rparen', value: ')' }); i++; continue; }
    if (ch === '!' && input[i + 1] !== '=') { tokens.push({ type: 'op', value: '!' }); i++; continue; }
    const two = input.slice(i, i + 2);
    if (two === '&&' || two === '||') { tokens.push({ type: 'op', value: two }); i += 2; continue; }
    if (two === '==' || two === '!=' || two === '>=' || two === '<=') {
      tokens.push({ type: 'cmp', value: two }); i += 2; continue;
    }
    if (ch === '>' || ch === '<') { tokens.push({ type: 'cmp', value: ch }); i++; continue; }
    if (ch === '"' || ch === "'") {
      const q = ch;
      let j = i + 1;
      let str = '';
      while (j < input.length && input[j] !== q) {
        if (input[j] === '\\' && j + 1 < input.length) { str += input[j + 1]!; j += 2; continue; }
        str += input[j]!;
        j++;
      }
      if (j >= input.length) throw new Error('Unterminated string literal');
      tokens.push({ type: 'string', value: str });
      i = j + 1;
      continue;
    }
    let j = i;
    while (j < input.length && !/[\s()!&|=<>]/.test(input[j]!)) j++;
    if (j === i) {
      throw new Error(`Unexpected token "${ch}" (use ==, !=, &&, ||)`);
    }
    const word = input.slice(i, j);
    const lower = word.toLowerCase();
    if (lower === 'and') tokens.push({ type: 'op', value: '&&' });
    else if (lower === 'or') tokens.push({ type: 'op', value: '||' });
    else if (lower === 'not') tokens.push({ type: 'op', value: '!' });
    else if (lower === 'contains') tokens.push({ type: 'cmp', value: 'contains' });
    else tokens.push({ type: 'word', value: word });
    i = j;
  }
  return tokens;
}

function parseFilterTokens(tokens: Token[]): FilterNode {
  let pos = 0;
  let depth = 0;
  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => {
    const t = tokens[pos++];
    if (!t) throw new Error('Unexpected end of filter expression');
    return t;
  };
  const enter = () => {
    if (++depth > MAX_FILTER_DEPTH) throw new Error('Filter nesting depth exceeded');
  };
  const leave = () => {
    depth = Math.max(0, depth - 1);
  };

  const parseOr = (): FilterNode => {
    let left = parseAnd();
    while (peek()?.type === 'op' && peek()?.value === '||') {
      consume();
      left = { kind: 'or', left, right: parseAnd() };
    }
    return left;
  };

  const parseAnd = (): FilterNode => {
    let left = parseUnary();
    while (peek()?.type === 'op' && peek()?.value === '&&') {
      consume();
      left = { kind: 'and', left, right: parseUnary() };
    }
    return left;
  };

  const parseUnary = (): FilterNode => {
    if (peek()?.type === 'op' && peek()?.value === '!') {
      consume();
      enter();
      const expr = parseUnary();
      leave();
      return { kind: 'not', expr };
    }
    return parsePrimary();
  };

  const parsePrimary = (): FilterNode => {
    const t = peek();
    if (!t) throw new Error('Expected expression');
    if (t.type === 'lparen') {
      consume();
      enter();
      const expr = parseOr();
      leave();
      if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
      consume();
      return expr;
    }
    if (t.type !== 'word' && t.type !== 'string') throw new Error(`Unexpected token "${t.value}"`);
    const field = consume().value.toLowerCase();
    if (!KNOWN_FIELDS.has(field)) {
      throw new Error(`Unknown filter field "${field}"`);
    }
    const next = peek();
    if (next?.type === 'cmp') {
      const op = consume().value as CmpOp;
      const rhs = consume();
      if (rhs.type !== 'word' && rhs.type !== 'string') throw new Error(`Expected value after "${op}"`);
      return { kind: 'cmp', field, op, value: rhs.value };
    }
    return { kind: 'flag', field };
  };

  const ast = parseOr();
  if (pos < tokens.length) throw new Error(`Unexpected trailing token "${tokens[pos]!.value}"`);
  return ast;
}

function classifyDpiAction(pkt: SimPacket): string {
  const reason = (pkt.blockReason ?? '').toLowerCase();
  if (reason.includes('rst')) return 'rst';
  if (reason.includes('blackhole')) return 'blackhole';
  if (reason.includes('throttle') || reason.includes('qos')) return 'throttle';
  if (reason.includes('probe')) return 'probe';
  if (pkt.status === 'blocked' || pkt.status === 'dropped' || pkt.status === 'tamper_rejected') return 'drop';
  return 'allow';
}

function readPacketField(pkt: SimPacket, field: string): string | number | boolean | null {
  switch (field) {
    case 'ip.src': case 'src': return pkt.srcIp;
    case 'ip.dst': case 'dst': return pkt.dstIp;
    case 'ip.addr': return `${pkt.srcIp} ${pkt.dstIp}`;
    case 'tcp.srcport': return isTcpPacket(pkt) ? pkt.srcPort : null;
    case 'udp.srcport': return isUdpPacket(pkt) ? pkt.srcPort : null;
    case 'srcport': return pkt.srcPort;
    case 'tcp.dstport': return isTcpPacket(pkt) ? pkt.dstPort : null;
    case 'udp.dstport': return isUdpPacket(pkt) ? pkt.dstPort : null;
    case 'dstport': return pkt.dstPort;
    case 'tcp.port': case 'udp.port': case 'port': return `${pkt.srcPort},${pkt.dstPort}`;
    case 'tcp.flags': return pkt.tcpFlags ?? '';
    case 'proto': case 'protocol': return pkt.protocol;
    case 'status': return pkt.status;
    case 'len': case 'frame.len': return pkt.sizeBytes;
    case 'ttl': case 'ip.ttl': return pkt.ttl;
    case 'vlan': return pkt.vlanTag ?? 0;
    case 'medium': return pkt.medium;
    case 'nat': return pkt.natTranslatedIp ?? '';
    case 'crypto': return pkt.crypto.algorithm;
    case 'sni': case 'tls.sni': return pkt.sniHost ?? '';
    case 'payload': return `${pkt.plaintext} ${pkt.deliveredText}`;
    case 'reason': case 'block_reason': return pkt.blockReason ?? '';
    case 'dpi.action': return classifyDpiAction(pkt);
    case 'tampered': return Boolean(pkt.tamperedBy);
    case 'intercepted': return pkt.interceptedBy.length > 0;
    case 'replayed': return Boolean(pkt.replayedFromId);
    case 'tls': case 'encrypted': return pkt.crypto.algorithm !== 'none';
    case 'http': return pkt.protocol === 'HTTP' || pkt.protocol === 'HTTPS';
    case 'dns': return pkt.protocol === 'DNS';
    case 'icmp': return pkt.protocol === 'ICMP';
    case 'bgp': return pkt.protocol === 'BGP';
    case 'ospf': return pkt.protocol === 'OSPF';
    case 'arp': return pkt.protocol === 'ARP';
    case 'ssh': return pkt.protocol === 'SSH';
    case 'quic': return pkt.protocol === 'QUIC' || pkt.protocol === 'HTTP3';
    case 'wireguard': return pkt.protocol === 'WIREGUARD' || pkt.protocol === 'AMNEZIAWG';
    case 'vless': return pkt.protocol === 'VLESS';
    case 'tcp': return isTcpPacket(pkt);
    case 'udp': return isUdpPacket(pkt);
    case 'blocked': return pkt.status === 'blocked' || pkt.status === 'dropped' || pkt.status === 'tamper_rejected';
    default: return '';
  }
}

function compareNumeric(a: number, op: CmpOp, b: number): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (op === '==') return a === b;
  if (op === '!=') return a !== b;
  if (op === '>') return a > b;
  if (op === '<') return a < b;
  if (op === '>=') return a >= b;
  if (op === '<=') return a <= b;
  return false;
}

function evalNode(node: FilterNode, pkt: SimPacket): boolean {
  if (node.kind === 'and') return evalNode(node.left, pkt) && evalNode(node.right, pkt);
  if (node.kind === 'or') return evalNode(node.left, pkt) || evalNode(node.right, pkt);
  if (node.kind === 'not') return !evalNode(node.expr, pkt);
  if (node.kind === 'flag') {
    if (node.field === 'tcp.port') return isTcpPacket(pkt) && (pkt.srcPort > 0 || pkt.dstPort > 0);
    if (node.field === 'udp.port') return isUdpPacket(pkt) && (pkt.srcPort > 0 || pkt.dstPort > 0);
    const val = readPacketField(pkt, node.field);
    if (val === null) return false;
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val > 0;
    return val.length > 0;
  }

  const rhs = node.value;

  if (node.field === 'ip.addr') {
    if (node.op === 'contains') {
      const needle = rhs.toLowerCase();
      return pkt.srcIp.toLowerCase().includes(needle) || pkt.dstIp.toLowerCase().includes(needle);
    }
    if (node.op === '==' || node.op === '!=') {
      const hit = pkt.srcIp === rhs || pkt.dstIp === rhs;
      return node.op === '==' ? hit : !hit;
    }
  }

  if (node.field === 'tcp.port' || node.field === 'udp.port' || node.field === 'port') {
    if (node.field === 'tcp.port' && !isTcpPacket(pkt)) return node.op === '!=';
    if (node.field === 'udp.port' && !isUdpPacket(pkt)) return node.op === '!=';
    const targetPort = Number(rhs);
    if (!Number.isFinite(targetPort)) return false;
    if (node.op === '!=') return pkt.srcPort !== targetPort && pkt.dstPort !== targetPort;
    return compareNumeric(pkt.srcPort, node.op, targetPort) || compareNumeric(pkt.dstPort, node.op, targetPort);
  }

  const lhs = readPacketField(pkt, node.field);
  if (lhs === null) return false;
  if (node.op === 'contains') {
    return String(lhs).toLowerCase().includes(rhs.toLowerCase());
  }
  if (node.op === '==' || node.op === '!=') {
    if (typeof lhs === 'number') {
      const numRhs = Number(rhs);
      if (Number.isFinite(numRhs)) {
        return node.op === '==' ? lhs === numRhs : lhs !== numRhs;
      }
    }
    const eq = String(lhs).toLowerCase() === rhs.toLowerCase();
    return node.op === '==' ? eq : !eq;
  }
  return compareNumeric(Number(lhs), node.op, Number(rhs));
}

export function validateDisplayFilter(expr: string): DisplayFilterValidation {
  const trimmed = expr.trim();
  if (!trimmed) return { ok: true };
  try {
    const toks = tokenizeFilter(trimmed);
    if (toks.length === 0) return { ok: true };
    parseFilterTokens(toks);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function compileDisplayFilter(expr: string): ((pkt: SimPacket) => boolean) | null {
  const trimmed = expr.trim();
  if (!trimmed) return () => true;
  try {
    const ast = parseFilterTokens(tokenizeFilter(trimmed));
    return (pkt: SimPacket) => evalNode(ast, pkt);
  } catch {
    return null;
  }
}

export function filterPacketsByDisplayExpr(packets: SimPacket[], expr: string): SimPacket[] {
  const fn = compileDisplayFilter(expr);
  if (!fn) return packets;
  return packets.filter(fn);
}

/** Builds an exact bidirectional 4-tuple Follow Stream filter matching both forward and reply frames. */
export function buildFollowStreamFilter(pkt: SimPacket): string {
  if (pkt.srcPort > 0 && pkt.dstPort > 0) {
    return `((ip.src == ${pkt.srcIp} && ip.dst == ${pkt.dstIp} && srcport == ${pkt.srcPort} && dstport == ${pkt.dstPort}) || (ip.src == ${pkt.dstIp} && ip.dst == ${pkt.srcIp} && srcport == ${pkt.dstPort} && dstport == ${pkt.srcPort}))`;
  }
  return `(ip.addr == ${pkt.srcIp} && ip.addr == ${pkt.dstIp} && proto == ${pkt.protocol})`;
}
