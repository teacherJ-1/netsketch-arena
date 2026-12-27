import { PacketContext } from './pipeline/types';

export interface MicroScriptRunResult {
  ok: boolean;
  error?: string;
  outcome: 'continue' | 'drop' | 'redirect';
  dropReason?: string;
  redirectTargetId?: string;
  addedLatencyMs: number;
  traces: string[];
  customReplyPayload?: string;
  stateMutated: boolean;
  stepsExecuted: number;
}

const MAX_STEPS = 128;
const MAX_TOTAL_ADDED_LATENCY_MS = 2000;
const RESERVED_STATE_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);
const FORBIDDEN_IDENTIFIERS =
  /\b(window|document|globalThis|process|require|import|eval|Function|constructor|__proto__|prototype|fetch|XMLHttpRequest|WebSocket|localStorage|indexedDB)\b/;

export const MICRO_SCRIPT_TEMPLATES = [
  {
    id: 'modbus-scada',
    name: '🏭 Industrial Modbus-TCP Protocol Validator',
    description:
      'Blocks unauthorized Modbus write commands (FC=0x05/0x06) and returns simulated PLC telemetry for valid register reads (FC=0x03).',
    script: `# Modbus-TCP SCADA Security Validator (Zero-Privilege Sandbox)
inc state.modbus_seen 1
if pkt.payload contains "FC=0x06" then drop "MODBUS_ILLEGAL_WRITE: External PLC register write denied!"
if pkt.payload contains "FC=0x05" then drop "MODBUS_ILLEGAL_COIL: Unauthorized coil write blocked!"
if pkt.payload contains "FC=0x03" then reply "MODBUS_RESP FC=0x03 TEMP=42.6C VALVE=OPEN"
trace "MODBUS_OK"`,
  },
  {
    id: 'mini-bbr-pacer',
    name: '⚡ Mini-BBR Pacing & Burst Rate Limiter',
    description: 'Tracks packet counter state.burst; applies 18ms pacing delay above 3 packets and drops bursts above 6 to prevent bufferbloat.',
    script: `# Mini-BBR Pacing & Burst Guard
inc state.burst 1
if state.burst > 6 then drop "BBR_PACER_DROP: Burst limit exceeded; dropped to protect queue"
if state.burst > 3 then add_latency 18
if state.burst > 3 then trace "BBR_PACING_18MS"`,
  },
];

function stripQuotes(s: string): string {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  return t;
}

function readOperand(
  token: string,
  ctx: PacketContext,
  state: Record<string, string | number | boolean>
): string | number | boolean {
  const t = token.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1);
  }
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);

  if (t.startsWith('pkt.')) {
    const field = t.slice(4);
    switch (field) {
      case 'protocol':
        return ctx.protocol;
      case 'srcIp':
        return ctx.srcIp;
      case 'dstIp':
        return ctx.dstIp;
      case 'srcPort':
        return ctx.srcPort;
      case 'dstPort':
        return ctx.dstPort;
      case 'ttl':
        return ctx.ttl;
      case 'vlanId':
        return ctx.vlanId;
      case 'sizeBytes':
        return ctx.sizeBytes;
      case 'crypto':
        return ctx.crypto;
      case 'attackKind':
        return ctx.attackKind;
      case 'payload':
        return ctx.payload;
      case 'extraLatencyMs':
        return ctx.extraLatencyMs;
      default:
        return '';
    }
  }
  if (t.startsWith('state.')) {
    const key = t.slice(6);
    if (!/^[a-zA-Z0-9_]+$/.test(key) || RESERVED_STATE_KEYS.has(key)) return 0;
    return Object.prototype.hasOwnProperty.call(state, key) ? state[key] ?? 0 : 0;
  }
  return t;
}

function splitLogicalOutsideQuotes(expr: string, sep: '||' | '&&'): string[] {
  const result: string[] = [];
  let buf = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      buf += ch;
      if (ch === '\\' && i + 1 < expr.length) {
        buf += expr[++i];
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (expr.slice(i, i + 2) === sep) {
      result.push(buf.trim());
      buf = '';
      i += 1;
      continue;
    }
    buf += ch;
  }
  if (buf.trim().length > 0) result.push(buf.trim());
  return result.filter(Boolean);
}

const MAX_STATE_KEYS = 64;
const MAX_STATE_STRING_LEN = 512;

function evalAtomicComparison(
  part: string,
  ctx: PacketContext,
  state: Record<string, string | number | boolean>
): boolean {
  const m = part.match(/^([a-zA-Z0-9_.]+)\s+(===|!==|==|!=|>=|<=|>|<|contains|not_contains)\s+(.+)$/);
  if (!m?.[1] || !m[2] || !m[3]) return false;
  const lhs = readOperand(m[1], ctx, state);
  const op = m[2];
  const rhs = readOperand(m[3], ctx, state);

  if (op === '===') return String(lhs) === String(rhs);
  if (op === '!==') return String(lhs) !== String(rhs);
  if (op === '==') return String(lhs).toLowerCase() === String(rhs).toLowerCase();
  if (op === '!=') return String(lhs).toLowerCase() !== String(rhs).toLowerCase();
  if (op === 'contains') return String(lhs).toLowerCase().includes(String(rhs).toLowerCase());
  if (op === 'not_contains') return !String(lhs).toLowerCase().includes(String(rhs).toLowerCase());

  const a = Number(lhs);
  const b = Number(rhs);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (op === '>') return a > b;
  if (op === '>=') return a >= b;
  if (op === '<') return a < b;
  if (op === '<=') return a <= b;
  return false;
}

function evalSimpleCondition(
  expr: string,
  ctx: PacketContext,
  state: Record<string, string | number | boolean>
): boolean {
  // Standard precedence: `||` (logical OR) binds looser than `&&` (logical AND), quote-aware.
  const orBranches = splitLogicalOutsideQuotes(expr, '||');
  if (orBranches.length === 0) return false;
  return orBranches.some((branch) => {
    const andParts = splitLogicalOutsideQuotes(branch, '&&');
    return andParts.length > 0 && andParts.every((atom) => evalAtomicComparison(atom, ctx, state));
  });
}

const VALID_ACTION_PATTERNS: RegExp[] = [
  /^inc\s+state\.[a-zA-Z0-9_]+(?:\s+-?\d+(?:\.\d+)?)?$/i,
  /^set\s+state\.[a-zA-Z0-9_]+\s*=\s*.+$/i,
  /^add_latency\s+\d+(?:\.\d+)?$/i,
  /^trace\s+.+$/i,
  /^reply\s+.+$/i,
  /^redirect\s+[a-zA-Z0-9_-]+$/i,
  /^drop(?:\s+.+)?$/i,
];

function isValidConditionSyntax(expr: string): boolean {
  const orBranches = splitLogicalOutsideQuotes(expr, '||');
  if (orBranches.length === 0) return false;
  return orBranches.every((branch) => {
    const andParts = splitLogicalOutsideQuotes(branch, '&&');
    return (
      andParts.length > 0 &&
      andParts.every((atom) =>
        /^([a-zA-Z0-9_.]+)\s+(===|!==|==|!=|>=|<=|>|<|contains|not_contains)\s+(.+)$/.test(atom)
      )
    );
  });
}

function stripQuotedLiterals(input: string): string {
  return input.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
}

export function validateMicroScript(source: string): { ok: true } | { ok: false; error: string } {
  if (source.length > 4096) return { ok: false, error: 'Micro-script length cannot exceed 4096 characters' };
  const lines = source.split(/\r?\n/);
  if (lines.length > MAX_STEPS) return { ok: false, error: `Micro-script cannot exceed ${MAX_STEPS} lines` };

  const executableLines: Array<{ lineNo: number; text: string }> = [];
  lines.forEach((raw, idx) => {
    const text = raw.trim();
    if (text.length > 0 && !text.startsWith('#') && !text.startsWith('//')) {
      executableLines.push({ lineNo: idx + 1, text });
    }
  });

  const executableOnly = stripQuotedLiterals(executableLines.map((l) => l.text).join('\n'));
  if (FORBIDDEN_IDENTIFIERS.test(executableOnly)) {
    return {
      ok: false,
      error: 'Sandbox security block: host environment or global objects (window/process/eval/Function/__proto__) are forbidden',
    };
  }

  for (const { lineNo, text } of executableLines) {
    let actionStr = text;
    if (/^if\b/i.test(text)) {
      const ifMatch = text.match(/^if\s+((?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^"'])+?)\s+then\s+(.+)$/i);
      if (!ifMatch?.[1] || !ifMatch[2]) {
        return { ok: false, error: `Line ${lineNo}: invalid conditional syntax; expected: if <condition> then <action>` };
      }
      if (!isValidConditionSyntax(ifMatch[1])) {
        return { ok: false, error: `Line ${lineNo}: invalid conditional expression: ${ifMatch[1]}` };
      }
      actionStr = ifMatch[2].trim();
    }
    const actionValid = VALID_ACTION_PATTERNS.some((re) => re.test(actionStr));
    if (!actionValid) {
      return {
        ok: false,
        error: `Line ${lineNo}: unknown instruction or syntax error: "${actionStr}" (supported: inc/set/add_latency/trace/reply/redirect/drop)`,
      };
    }
  }

  return { ok: true };
}

/**
 * Strictly Sandboxed Micro-Script Interpreter (ZERO eval, ZERO Function, ZERO DOM/Node/Network access.).
 * Only allows reading safe PacketContext fields, mutating node-local `state.*` primitives,
 * adding latency, recording trace labels, emitting custom L7 replies, redirecting, or dropping.
 */
export function runSandboxedMicroScript(
  source: string,
  ctx: PacketContext,
  nodeState: Record<string, string | number | boolean>
): MicroScriptRunResult {
  const base: MicroScriptRunResult = {
    ok: true,
    outcome: 'continue',
    addedLatencyMs: 0,
    traces: [],
    stateMutated: false,
    stepsExecuted: 0,
  };

  const check = validateMicroScript(source);
  if (!check.ok) {
    return { ...base, ok: false, error: check.error };
  }

  const lines = source.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    base.stepsExecuted += 1;
    if (base.stepsExecuted > MAX_STEPS) {
      return { ...base, ok: false, error: `Exceeded maximum execution step limit (${MAX_STEPS})` };
    }

    let actionStr = line;
    const ifMatch = line.match(/^if\s+((?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^"'])+?)\s+then\s+(.+)$/i);
    if (ifMatch?.[1] && ifMatch[2]) {
      if (!evalSimpleCondition(ifMatch[1], ctx, nodeState)) continue;
      actionStr = ifMatch[2].trim();
    }

    // Parse safe action
    const incMatch = actionStr.match(/^inc\s+state\.([a-zA-Z0-9_]+)(?:\s+(-?\d+(?:\.\d+)?))?$/i);
    if (incMatch?.[1]) {
      const key = incMatch[1];
      const hasKey = Object.prototype.hasOwnProperty.call(nodeState, key);
      if (!RESERVED_STATE_KEYS.has(key) && (hasKey || Object.keys(nodeState).length < MAX_STATE_KEYS)) {
        const delta = incMatch[2] !== undefined ? Number(incMatch[2]) : 1;
        if (Number.isFinite(delta)) {
          const prev = hasKey ? Number(nodeState[key]) || 0 : 0;
          const nextVal = prev + delta;
          if (Number.isFinite(nextVal)) {
            nodeState[key] = nextVal;
            base.stateMutated = true;
          }
        }
      }
      continue;
    }

    const setMatch = actionStr.match(/^set\s+state\.([a-zA-Z0-9_]+)\s*=\s*(.+)$/i);
    if (setMatch?.[1] && setMatch[2]) {
      const key = setMatch[1];
      const hasKey = Object.prototype.hasOwnProperty.call(nodeState, key);
      if (!RESERVED_STATE_KEYS.has(key) && (hasKey || Object.keys(nodeState).length < MAX_STATE_KEYS)) {
        const rawVal = readOperand(setMatch[2], ctx, nodeState);
        const val = typeof rawVal === 'string' ? rawVal.slice(0, MAX_STATE_STRING_LEN) : rawVal;
        if (typeof val !== 'number' || Number.isFinite(val)) {
          nodeState[key] = val;
          base.stateMutated = true;
        }
      }
      continue;
    }

    const latMatch = actionStr.match(/^add_latency\s+(\d+(?:\.\d+)?)$/i);
    if (latMatch?.[1]) {
      const add = Math.min(500, Math.max(0, Number(latMatch[1]) || 0));
      base.addedLatencyMs = Math.min(MAX_TOTAL_ADDED_LATENCY_MS, base.addedLatencyMs + add);
      continue;
    }

    const traceMatch = actionStr.match(/^trace\s+(.+)$/i);
    if (traceMatch?.[1]) {
      base.traces.push(stripQuotes(traceMatch[1]));
      continue;
    }

    const replyMatch = actionStr.match(/^reply\s+(.+)$/i);
    if (replyMatch?.[1]) {
      base.customReplyPayload = stripQuotes(replyMatch[1]);
      continue;
    }

    const redirMatch = actionStr.match(/^redirect\s+([a-zA-Z0-9_-]+)$/i);
    if (redirMatch) {
      base.outcome = 'redirect';
      base.redirectTargetId = redirMatch[1];
      return base;
    }

    const dropMatch = actionStr.match(/^drop(?:\s+(.+))?$/i);
    if (dropMatch) {
      base.outcome = 'drop';
      base.dropReason = dropMatch[1] ? stripQuotes(dropMatch[1]) : 'MICRO_SCRIPT_DROP';
      return base;
    }
  }

  return base;
}
