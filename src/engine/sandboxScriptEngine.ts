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
const FORBIDDEN_IDENTIFIERS =
  /\b(window|document|globalThis|process|require|import|eval|Function|constructor|__proto__|prototype|fetch|XMLHttpRequest|WebSocket|localStorage|indexedDB)\b/;

export const MICRO_SCRIPT_TEMPLATES = [
  {
    id: 'modbus-scada',
    name: '🏭 工控 Modbus-TCP 私有协议校验器',
    description:
      '拦截未授权 Modbus 写线圈指令 (FC=0x05/0x06)，合法读寄存器 (FC=0x03) 返回模拟 PLC 遥测数据。',
    script: `# Modbus-TCP SCADA 安全校验微脚本 (零宿主权限沙盒)
inc state.modbus_seen 1
if pkt.payload contains "FC=0x06" then drop "MODBUS_ILLEGAL_WRITE: 禁止外部修改 PLC 寄存器!"
if pkt.payload contains "FC=0x05" then drop "MODBUS_ILLEGAL_COIL: 拦截非法继电器写操作!"
if pkt.payload contains "FC=0x03" then reply "MODBUS_RESP FC=0x03 TEMP=42.6C VALVE=OPEN"
trace "MODBUS_OK"`,
  },
  {
    id: 'mini-bbr-pacer',
    name: '⚡ 简化版 BBR 拥塞控速与突发限流器',
    description: '统计节点过包计数 state.burst，超过 3 包施加 18ms Pacing 延迟，超过 6 包丢弃防队列膨胀。',
    script: `# Mini-BBR Pacing & Burst Guard
inc state.burst 1
if state.burst > 6 then drop "BBR_PACER_DROP: 突发流超限已丢弃保护队列"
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
    if (!/^[a-zA-Z0-9_]+$/.test(key)) return 0;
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

function evalAtomicComparison(
  part: string,
  ctx: PacketContext,
  state: Record<string, string | number | boolean>
): boolean {
  const m = part.match(/^([a-zA-Z0-9_.]+)\s+(==|!=|>=|<=|>|<|contains|not_contains)\s+(.+)$/);
  if (!m?.[1] || !m[2] || !m[3]) return false;
  const lhs = readOperand(m[1], ctx, state);
  const op = m[2];
  const rhs = readOperand(m[3], ctx, state);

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
        /^([a-zA-Z0-9_.]+)\s+(==|!=|>=|<=|>|<|contains|not_contains)\s+(.+)$/.test(atom)
      )
    );
  });
}

export function validateMicroScript(source: string): { ok: true } | { ok: false; error: string } {
  if (source.length > 4096) return { ok: false, error: '微脚本长度不能超过 4096 字符' };
  const lines = source.split(/\r?\n/);
  if (lines.length > MAX_STEPS) return { ok: false, error: `微脚本行数不能超过 ${MAX_STEPS} 行` };

  const executableLines: Array<{ lineNo: number; text: string }> = [];
  lines.forEach((raw, idx) => {
    const text = raw.trim();
    if (text.length > 0 && !text.startsWith('#') && !text.startsWith('//')) {
      executableLines.push({ lineNo: idx + 1, text });
    }
  });

  const executableOnly = executableLines.map((l) => l.text).join('\n');
  if (FORBIDDEN_IDENTIFIERS.test(executableOnly)) {
    return {
      ok: false,
      error: '沙盒安全拦截：禁止访问宿主环境或全局对象（window/process/eval/Function/__proto__）',
    };
  }

  for (const { lineNo, text } of executableLines) {
    let actionStr = text;
    if (/^if\b/i.test(text)) {
      const ifMatch = text.match(/^if\s+((?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^"'])+?)\s+then\s+(.+)$/i);
      if (!ifMatch?.[1] || !ifMatch[2]) {
        return { ok: false, error: `第 ${lineNo} 行条件语句格式错误，应为: if <条件> then <动作>` };
      }
      if (!isValidConditionSyntax(ifMatch[1])) {
        return { ok: false, error: `第 ${lineNo} 行条件表达式语法无效: ${ifMatch[1]}` };
      }
      actionStr = ifMatch[2].trim();
    }
    const actionValid = VALID_ACTION_PATTERNS.some((re) => re.test(actionStr));
    if (!actionValid) {
      return {
        ok: false,
        error: `第 ${lineNo} 行存在未知指令或语法错误: "${actionStr}"（支持 inc/set/add_latency/trace/reply/redirect/drop）`,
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
      return { ...base, ok: false, error: `超过最大执行步数限制 (${MAX_STEPS})` };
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
      const delta = incMatch[2] !== undefined ? Number(incMatch[2]) : 1;
      nodeState[key] = (Number(nodeState[key]) || 0) + delta;
      base.stateMutated = true;
      continue;
    }

    const setMatch = actionStr.match(/^set\s+state\.([a-zA-Z0-9_]+)\s*=\s*(.+)$/i);
    if (setMatch?.[1] && setMatch[2]) {
      const key = setMatch[1];
      nodeState[key] = readOperand(setMatch[2], ctx, nodeState);
      base.stateMutated = true;
      continue;
    }

    const latMatch = actionStr.match(/^add_latency\s+(\d+(?:\.\d+)?)$/i);
    if (latMatch?.[1]) {
      base.addedLatencyMs += Math.min(500, Math.max(0, Number(latMatch[1]) || 0));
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
