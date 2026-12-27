import {
  DpiExpr,
  DpiStmt,
  FORBIDDEN_DPI_IDS,
  isSafeRegexPattern,
  safeRegexTest,
  validateDpiAstScript,
} from './dpiScriptParser';

export { isSafeRegexPattern, safeRegexTest, validateDpiAstScript };

const MAX_AST_STEPS = 1024;

const SAFE_MATH = Object.freeze({
  min: Math.min,
  max: Math.max,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
});

function readSafeProp(obj: unknown, key: string | number): unknown {
  if (obj === null || obj === undefined) return undefined;
  if (typeof key === 'string' && FORBIDDEN_DPI_IDS.has(key)) return undefined;
  if (obj instanceof Uint8Array || Array.isArray(obj)) {
    if (key === 'length') return obj.length;
    if (typeof key === 'number' && Number.isInteger(key) && key >= 0 && key < obj.length) return obj[key];
    return undefined;
  }
  if (typeof obj === 'string') return key === 'length' ? obj.length : undefined;
  if (typeof obj === 'object') {
    const k = String(key);
    return Object.prototype.hasOwnProperty.call(obj, k) ? (obj as Record<string, unknown>)[k] : undefined;
  }
  return undefined;
}

export interface DpiAstExecutionResult {
  ok: boolean;
  value: unknown;
  error?: string;
}

export function executeDpiAstScriptDetailed(code: string, bindings: Record<string, unknown>): DpiAstExecutionResult {
  const parsed = validateDpiAstScript(code);
  if (!parsed.ok || !parsed.ast) return { ok: false, value: null, error: parsed.error || 'Invalid DPI script' };

  const env: Record<string, unknown> = Object.assign(Object.create(null), { Math: SAFE_MATH }, bindings);
  let steps = 0;
  const tickStep = () => {
    if (++steps > MAX_AST_STEPS) throw new Error('DPI script exceeded step budget');
  };

  const evalExpr = (e: DpiExpr): unknown => {
    tickStep();
    switch (e.t) {
      case 'lit': return e.v;
      case 'var': return Object.prototype.hasOwnProperty.call(env, e.name) ? env[e.name] : undefined;
      case 'obj': {
        const out: Record<string, unknown> = Object.create(null);
        for (const [k, v] of e.entries) {
          if (!FORBIDDEN_DPI_IDS.has(k)) out[k] = evalExpr(v);
        }
        return out;
      }
      case 'arr': return e.items.map(evalExpr);
      case 'mem': return readSafeProp(evalExpr(e.obj), e.prop);
      case 'idx': {
        const target = evalExpr(e.obj);
        const key = evalExpr(e.index);
        return typeof key === 'number' || typeof key === 'string' ? readSafeProp(target, key) : undefined;
      }
      case 'call': {
        const target = evalExpr(e.obj);
        const args = e.args.map(evalExpr);
        if (typeof target === 'string') {
          if (e.method === 'startsWith') return target.startsWith(String(args[0] ?? ''));
          if (e.method === 'endsWith') return target.endsWith(String(args[0] ?? ''));
          if (e.method === 'includes') return target.includes(String(args[0] ?? ''));
          if (e.method === 'indexOf') return target.indexOf(String(args[0] ?? ''));
          if (e.method === 'slice') return target.slice(Number(args[0] ?? 0), args[1] !== undefined ? Number(args[1]) : undefined);
          if (e.method === 'toLowerCase') return target.toLowerCase();
          if (e.method === 'toUpperCase') return target.toUpperCase();
          if (e.method === 'trim') return target.trim();
        }
        if (Array.isArray(target)) {
          if (e.method === 'includes') return target.includes(args[0]);
          if (e.method === 'indexOf') return target.indexOf(args[0]);
          if (e.method === 'slice') return target.slice(Number(args[0] ?? 0), args[1] !== undefined ? Number(args[1]) : undefined);
        }
        if (target instanceof Uint8Array) {
          if (e.method === 'slice') return target.slice(Number(args[0] ?? 0), args[1] !== undefined ? Number(args[1]) : undefined);
        }
        if (target === SAFE_MATH) {
          const nums = args.map((a) => Number(a));
          if (e.method === 'min') return Math.min(...nums);
          if (e.method === 'max') return Math.max(...nums);
          if (e.method === 'abs') return Math.abs(nums[0] ?? 0);
          if (e.method === 'floor') return Math.floor(nums[0] ?? 0);
          if (e.method === 'ceil') return Math.ceil(nums[0] ?? 0);
          if (e.method === 'round') return Math.round(nums[0] ?? 0);
        }
        return undefined;
      }
      case 'un': {
        const v = evalExpr(e.arg);
        if (e.op === '!') return !v;
        return e.op === '-' ? -Number(v) : +Number(v);
      }
      case 'tern': return evalExpr(e.c) ? evalExpr(e.a) : evalExpr(e.b);
      case 'bin': {
        if (e.op === '&&') return evalExpr(e.l) && evalExpr(e.r);
        if (e.op === '||') return evalExpr(e.l) || evalExpr(e.r);
        const l = evalExpr(e.l);
        const r = evalExpr(e.r);
        switch (e.op) {
          case '===': return l === r;
          case '!==': return l !== r;
          case '==': return l == r;
          case '!=': return l != r;
          case '<': return Number(l) < Number(r);
          case '<=': return Number(l) <= Number(r);
          case '>': return Number(l) > Number(r);
          case '>=': return Number(l) >= Number(r);
          case '+': return typeof l === 'string' || typeof r === 'string' ? String(l) + String(r) : Number(l) + Number(r);
          case '-': return Number(l) - Number(r);
          case '*': return Number(l) * Number(r);
          case '/': return Number(r) === 0 ? 0 : Number(l) / Number(r);
          case '%': return Number(r) === 0 ? 0 : Number(l) % Number(r);
          case '&': return Number(l) & Number(r);
          case '|': return Number(l) | Number(r);
          case '^': return Number(l) ^ Number(r);
          case '<<': return Number(l) << Number(r);
          case '>>': return Number(l) >> Number(r);
          case '>>>': return Number(l) >>> Number(r);
          default: return undefined;
        }
      }
    }
  };

  let returned = false;
  let returnVal: unknown = null;
  const execStmt = (s: DpiStmt): void => {
    if (returned) return;
    tickStep();
    if (s.t === 'block') {
      for (const st of s.body) { execStmt(st); if (returned) return; }
    } else if (s.t === 'if') {
      if (evalExpr(s.test)) execStmt(s.cons);
      else if (s.alt) execStmt(s.alt);
    } else if (s.t === 'decl') {
      if (!FORBIDDEN_DPI_IDS.has(s.name)) env[s.name] = evalExpr(s.init);
    } else if (s.t === 'ret') {
      returnVal = evalExpr(s.arg);
      returned = true;
    } else {
      evalExpr(s.expr);
    }
  };

  try {
    for (const s of parsed.ast) {
      execStmt(s);
      if (returned) break;
    }
    return { ok: true, value: returnVal };
  } catch (err) {
    return { ok: false, value: null, error: err instanceof Error ? err.message : String(err) };
  }
}

export function executeDpiAstScript(code: string, bindings: Record<string, unknown>): unknown {
  const res = executeDpiAstScriptDetailed(code, bindings);
  return res.ok ? res.value : null;
}
