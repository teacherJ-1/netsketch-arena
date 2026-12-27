/**
 * Tokenizer and recursive-descent parser for NetSketch Arena's zero-eval DPI script VM.
 */

export const MAX_SCRIPT_CHARS = 4000;
const MAX_REGEX_LEN = 200;
const NESTED_QUANTIFIER_RE = /\([^)]*[+*][^)]*\)[+*{]|(\.\*){2,}|\(\.\*\)[+*]/;

export const FORBIDDEN_DPI_IDS = new Set([
  'window', 'document', 'globalThis', 'self', 'top', 'parent', 'frames', 'netSketchBridge',
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'BroadcastChannel', 'importScripts',
  'eval', 'Function', 'Reflect', 'Proxy', 'constructor', '__proto__', 'prototype',
  'process', 'require', 'import', 'localStorage', 'sessionStorage', 'indexedDB', 'postMessage',
  'navigator', 'location', 'Worker', 'SharedWorker',
]);

const SAFE_METHODS = new Set([
  'startsWith', 'endsWith', 'includes', 'indexOf', 'slice', 'toLowerCase', 'toUpperCase', 'trim',
  'min', 'max', 'abs', 'floor', 'ceil', 'round',
]);

export function isSafeRegexPattern(pattern: string): boolean {
  if (typeof pattern !== 'string' || pattern.length === 0 || pattern.length > MAX_REGEX_LEN) return false;
  if (NESTED_QUANTIFIER_RE.test(pattern)) return false;
  try {
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
}

export function safeRegexTest(pattern: string, text: string, fallbackSubstring = false): boolean {
  if (!pattern || pattern.length > MAX_REGEX_LEN) return false;
  const bounded = text.length > 2048 ? text.slice(0, 2048) : text;
  if (NESTED_QUANTIFIER_RE.test(pattern)) {
    return fallbackSubstring ? bounded.toLowerCase().includes(pattern.toLowerCase()) : false;
  }
  try {
    return new RegExp(pattern, 'i').test(bounded);
  } catch {
    return fallbackSubstring ? bounded.toLowerCase().includes(pattern.toLowerCase()) : false;
  }
}

type TokKind = 'num' | 'str' | 'id' | 'op' | 'punc' | 'eof';
interface Tok { kind: TokKind; val: string; pos: number }

export type DpiExpr =
  | { t: 'lit'; v: unknown }
  | { t: 'var'; name: string }
  | { t: 'obj'; entries: Array<[string, DpiExpr]> }
  | { t: 'arr'; items: DpiExpr[] }
  | { t: 'mem'; obj: DpiExpr; prop: string }
  | { t: 'idx'; obj: DpiExpr; index: DpiExpr }
  | { t: 'call'; obj: DpiExpr; method: string; args: DpiExpr[] }
  | { t: 'un'; op: string; arg: DpiExpr }
  | { t: 'bin'; op: string; l: DpiExpr; r: DpiExpr }
  | { t: 'tern'; c: DpiExpr; a: DpiExpr; b: DpiExpr };

export type DpiStmt =
  | { t: 'block'; body: DpiStmt[] }
  | { t: 'if'; test: DpiExpr; cons: DpiStmt; alt?: DpiStmt }
  | { t: 'decl'; name: string; init: DpiExpr }
  | { t: 'ret'; arg: DpiExpr }
  | { t: 'expr'; expr: DpiExpr };

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (ch === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
    if (ch === '"' || ch === "'") {
      const q = ch;
      let s = '';
      i++;
      while (i < n && src[i] !== q) {
        if (src[i] === '\\' && i + 1 < n) {
          const esc = src[++i]!;
          s += esc === 'n' ? '\n' : esc === 't' ? '\t' : esc === 'r' ? '\r' : esc;
        } else {
          s += src[i]!;
        }
        i++;
      }
      if (src[i] !== q) throw new Error(`Unterminated string literal at ${i}`);
      i++;
      toks.push({ kind: 'str', val: s, pos: i });
      continue;
    }
    if (ch === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
      const start = i;
      i += 2;
      while (i < n && /[0-9a-fA-F]/.test(src[i]!)) i++;
      toks.push({ kind: 'num', val: src.slice(start, i), pos: start });
      continue;
    }
    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < n && /[0-9.]/.test(src[i]!)) i++;
      toks.push({ kind: 'num', val: src.slice(start, i), pos: start });
      continue;
    }
    if (/[a-zA-Z_$]/.test(ch)) {
      const start = i;
      while (i < n && /[a-zA-Z0-9_$]/.test(src[i]!)) i++;
      const word = src.slice(start, i);
      if (FORBIDDEN_DPI_IDS.has(word)) throw new Error(`Forbidden identifier in sandboxed DPI script: "${word}"`);
      toks.push({ kind: 'id', val: word, pos: start });
      continue;
    }
    if (ch === '\\') throw new Error(`Disallowed escape sequence outside string at ${i}`);
    const three = src.slice(i, i + 3);
    if (three === '===' || three === '!==' || three === '>>>') { toks.push({ kind: 'op', val: three, pos: i }); i += 3; continue; }
    const two = src.slice(i, i + 2);
    if (['&&', '||', '==', '!=', '<=', '>=', '<<', '>>'].includes(two)) { toks.push({ kind: 'op', val: two, pos: i }); i += 2; continue; }
    if ('+-*/%&|^!<>?:='.includes(ch)) { toks.push({ kind: 'op', val: ch, pos: i }); i++; continue; }
    if ('(){}[],.;'.includes(ch)) { toks.push({ kind: 'punc', val: ch, pos: i }); i++; continue; }
    throw new Error(`Unexpected token "${ch}" at position ${i}`);
  }
  toks.push({ kind: 'eof', val: '', pos: n });
  return toks;
}

class DpiParser {
  private idx = 0;
  constructor(private toks: Tok[]) {}
  private cur(): Tok { return this.toks[this.idx]!; }
  private eat(val?: string): Tok {
    const t = this.cur();
    if (val !== undefined && t.val !== val) throw new Error(`Expected "${val}" but found "${t.val || 'EOF'}"`);
    this.idx++;
    return t;
  }
  private match(val: string): boolean {
    if (this.cur().val === val) { this.idx++; return true; }
    return false;
  }
  parseProgram(): DpiStmt[] {
    const stmts: DpiStmt[] = [];
    while (this.cur().kind !== 'eof') {
      if (this.match(';')) continue;
      stmts.push(this.parseStmt());
    }
    return stmts;
  }
  private parseStmt(): DpiStmt {
    const c = this.cur();
    if (c.val === '{') {
      this.eat('{');
      const body: DpiStmt[] = [];
      while (this.cur().val !== '}' && this.cur().kind !== 'eof') {
        if (this.match(';')) continue;
        body.push(this.parseStmt());
      }
      this.eat('}');
      return { t: 'block', body };
    }
    if (c.kind === 'id' && c.val === 'if') {
      this.eat('if');
      this.eat('(');
      const test = this.parseExpr();
      this.eat(')');
      const cons = this.parseStmt();
      let alt: DpiStmt | undefined;
      if (this.cur().kind === 'id' && this.cur().val === 'else') { this.eat('else'); alt = this.parseStmt(); }
      return { t: 'if', test, cons, alt };
    }
    if (c.kind === 'id' && (c.val === 'const' || c.val === 'let' || c.val === 'var')) {
      this.eat();
      const id = this.eat();
      if (id.kind !== 'id') throw new Error('Expected variable name');
      this.eat('=');
      const init = this.parseExpr();
      this.match(';');
      return { t: 'decl', name: id.val, init };
    }
    if (c.kind === 'id' && c.val === 'return') {
      this.eat('return');
      const arg = this.cur().val === ';' || this.cur().val === '}' || this.cur().kind === 'eof'
        ? ({ t: 'lit', v: null } as DpiExpr)
        : this.parseExpr();
      this.match(';');
      return { t: 'ret', arg };
    }
    if (c.kind === 'id' && ['while', 'for', 'do', 'function', 'class'].includes(c.val)) {
      throw new Error(`Unsupported construct "${c.val}" in bounded DPI script`);
    }
    const expr = this.parseExpr();
    this.match(';');
    return { t: 'expr', expr };
  }
  private parseExpr(): DpiExpr {
    const c = this.parseBin(0);
    if (this.match('?')) { const a = this.parseExpr(); this.eat(':'); return { t: 'tern', c, a, b: this.parseExpr() }; }
    return c;
  }
  private static readonly PREC: string[][] = [
    ['||'], ['&&'], ['|'], ['^'], ['&'], ['===', '!==', '==', '!='],
    ['<', '<=', '>', '>='], ['<<', '>>', '>>>'], ['+', '-'], ['*', '/', '%'],
  ];
  private parseBin(level: number): DpiExpr {
    if (level >= DpiParser.PREC.length) return this.parseUnary();
    let l = this.parseBin(level + 1);
    const ops = DpiParser.PREC[level]!;
    while (ops.includes(this.cur().val)) {
      const op = this.eat().val;
      l = { t: 'bin', op, l, r: this.parseBin(level + 1) };
    }
    return l;
  }
  private parseUnary(): DpiExpr {
    if (this.cur().val === '!' || this.cur().val === '-' || this.cur().val === '+') {
      return { t: 'un', op: this.eat().val, arg: this.parseUnary() };
    }
    return this.parsePostfix();
  }
  private parsePostfix(): DpiExpr {
    let node = this.parsePrimary();
    while (true) {
      if (this.match('.')) {
        const prop = this.eat();
        if (prop.kind !== 'id') throw new Error('Expected property identifier');
        if (this.match('(')) {
          if (!SAFE_METHODS.has(prop.val)) throw new Error(`Disallowed method call: "${prop.val}"`);
          const args: DpiExpr[] = [];
          while (this.cur().val !== ')' && this.cur().kind !== 'eof') { args.push(this.parseExpr()); if (!this.match(',')) break; }
          this.eat(')');
          node = { t: 'call', obj: node, method: prop.val, args };
        } else {
          node = { t: 'mem', obj: node, prop: prop.val };
        }
      } else if (this.match('[')) {
        const index = this.parseExpr();
        this.eat(']');
        node = { t: 'idx', obj: node, index };
      } else if (this.cur().val === '(') {
        throw new Error('Direct function invocation is forbidden in sandboxed DPI script');
      } else {
        break;
      }
    }
    return node;
  }
  private parsePrimary(): DpiExpr {
    const c = this.cur();
    if (c.kind === 'num') { this.eat(); return { t: 'lit', v: Number(c.val) }; }
    if (c.kind === 'str') { this.eat(); return { t: 'lit', v: c.val }; }
    if (c.kind === 'id') {
      this.eat();
      if (c.val === 'true') return { t: 'lit', v: true };
      if (c.val === 'false') return { t: 'lit', v: false };
      if (c.val === 'null') return { t: 'lit', v: null };
      if (c.val === 'undefined') return { t: 'lit', v: undefined };
      return { t: 'var', name: c.val };
    }
    if (this.match('(')) { const e = this.parseExpr(); this.eat(')'); return e; }
    if (this.match('{')) {
      const entries: Array<[string, DpiExpr]> = [];
      while (this.cur().val !== '}' && this.cur().kind !== 'eof') {
        const k = this.eat();
        if (k.kind !== 'id' && k.kind !== 'str') throw new Error('Expected object key');
        this.eat(':');
        entries.push([k.val, this.parseExpr()]);
        if (!this.match(',')) break;
      }
      this.eat('}');
      return { t: 'obj', entries };
    }
    if (this.match('[')) {
      const items: DpiExpr[] = [];
      while (this.cur().val !== ']' && this.cur().kind !== 'eof') { items.push(this.parseExpr()); if (!this.match(',')) break; }
      this.eat(']');
      return { t: 'arr', items };
    }
    throw new Error(`Unexpected token "${c.val || 'EOF'}"`);
  }
}

export function validateDpiAstScript(code: string): { ok: boolean; error?: string; ast?: DpiStmt[] } {
  const trimmed = String(code ?? '').trim();
  if (!trimmed) return { ok: true, ast: [] };
  if (trimmed.length > MAX_SCRIPT_CHARS) {
    return { ok: false, error: `Custom DPI script exceeds ${MAX_SCRIPT_CHARS} characters` };
  }
  try {
    return { ok: true, ast: new DpiParser(tokenize(trimmed)).parseProgram() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid DPI script syntax' };
  }
}
