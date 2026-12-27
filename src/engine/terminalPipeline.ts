export interface GrepFilterSpec {
  pattern: string;
  ignoreCase: boolean;
  invert: boolean;
  countOnly?: boolean;
  lineNumbers?: boolean;
}

export type PipeStage =
  | { kind: 'grep'; spec: GrepFilterSpec }
  | { kind: 'head'; count: number }
  | { kind: 'tail'; count: number }
  | { kind: 'wc_l' }
  | { kind: 'sort'; reverse: boolean }
  | { kind: 'uniq' }
  | { kind: 'unsupported'; cmd: string };

export interface ShellChainSegment {
  cmd: string;
  prevOp: ';' | '&&' | null;
}

export function tokenizeShellArgs(input: string): string[] {
  const tokens: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  let escaping = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (escaping) {
      cur += ch;
      escaping = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escaping = true;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (cur.length > 0) {
        tokens.push(cur);
        cur = '';
      }
      continue;
    }
    cur += ch;
  }
  if (cur.length > 0) tokens.push(cur);
  return tokens;
}

/** Splits a shell command line by unquoted `;` or `&&` preserving operator semantics (capped at 8). */
export function splitShellChainWithOps(input: string): ShellChainSegment[] {
  const segments: ShellChainSegment[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  let pendingOp: ';' | '&&' | null = null;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i]!;
    if (quote) {
      cur += ch;
      if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        cur += input[++i]!;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === ';') {
      if (cur.trim()) segments.push({ cmd: cur.trim(), prevOp: pendingOp });
      cur = '';
      pendingOp = ';';
      continue;
    }
    if (ch === '&' && input[i + 1] === '&') {
      if (cur.trim()) segments.push({ cmd: cur.trim(), prevOp: pendingOp });
      cur = '';
      pendingOp = '&&';
      i += 1;
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) segments.push({ cmd: cur.trim(), prevOp: pendingOp });
  return segments.slice(0, 8);
}

/** Splits a shell command line by unquoted `;` or `&&` into sequential segment strings (capped at 8). */
export function splitShellChain(input: string): string[] {
  return splitShellChainWithOps(input).map((s) => s.cmd);
}

/** Detects shell-level command failure from output lines so `&&` can short-circuit accurately. */
export function isShellOutputError(lines: string[]): boolean {
  if (lines.length === 0) return false;
  const joined = lines.join('\n');
  return /(^Error:|command not found|not found|unknown command|unknown host|unsupported pipe|connection timed out|unreachable|usage:|未找到命令|命令未找到|未找到主机|不存在|无效|失败)/im.test(
    joined
  );
}

function splitUnquotedPipes(segment: string): string[] {
  const parts: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < segment.length; i += 1) {
    const ch = segment[i]!;
    if (quote) {
      cur += ch;
      if (ch === '\\' && quote === '"' && i + 1 < segment.length) {
        cur += segment[++i]!;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '|' && segment[i + 1] !== '|') {
      parts.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function parsePipeStage(raw: string): PipeStage | null {
  const tokens = tokenizeShellArgs(raw);
  const cmd = (tokens[0] ?? '').toLowerCase();
  if (!cmd) return null;
  const args = tokens.slice(1);
  if (cmd === 'grep') {
    let ignoreCase = false;
    let invert = false;
    let countOnly = false;
    let lineNumbers = false;
    const patParts: string[] = [];
    for (const t of args) {
      if (/^-[ivcn]+$/i.test(t)) {
        const flags = t.slice(1).toLowerCase();
        if (flags.includes('i')) ignoreCase = true;
        if (flags.includes('v')) invert = true;
        if (flags.includes('c')) countOnly = true;
        if (flags.includes('n')) lineNumbers = true;
      } else {
        patParts.push(t);
      }
    }
    const pattern = patParts.join(' ');
    if (!pattern) return null;
    return { kind: 'grep', spec: { pattern, ignoreCase, invert, countOnly, lineNumbers } };
  }
  if (cmd === 'head' || cmd === 'tail') {
    let count = 10;
    const nIdx = args.indexOf('-n');
    if (nIdx >= 0 && args[nIdx + 1]) {
      const parsed = Number(args[nIdx + 1]);
      if (Number.isFinite(parsed) && parsed > 0) count = Math.floor(parsed);
    } else if (args[0] && /^-\d+$/.test(args[0])) {
      count = Math.max(1, Number(args[0].slice(1)));
    }
    return { kind: cmd, count };
  }
  if (cmd === 'wc') return { kind: 'wc_l' };
  if (cmd === 'sort') return { kind: 'sort', reverse: args.includes('-r') };
  if (cmd === 'uniq') return { kind: 'uniq' };
  return { kind: 'unsupported', cmd };
}

/** Parses a command with zero or more `|` stages (grep, head, tail, wc -l, sort, uniq). */
export function parseShellPipeline(segment: string): { baseCmd: string; stages: PipeStage[] } {
  const parts = splitUnquotedPipes(segment);
  const baseCmd = parts[0] ?? '';
  const stages: PipeStage[] = [];
  for (let i = 1; i < parts.length; i += 1) {
    const parsed = parsePipeStage(parts[i] ?? '');
    if (parsed) stages.push(parsed);
  }
  return { baseCmd, stages };
}

export function applyShellPipeline(lines: string[], stages: PipeStage[]): string[] {
  let cur = lines;
  for (const stage of stages) {
    if (stage.kind === 'unsupported') {
      return [
        `Error: unsupported pipe command "${stage.cmd}" (supported: grep [-ivcn], head [-n N], tail [-n N], wc -l, sort [-r], uniq)`,
      ];
    }
    if (stage.kind === 'grep') {
      cur = applyGrepFilter(cur, stage.spec);
    } else if (stage.kind === 'head') {
      cur = cur.slice(0, stage.count);
    } else if (stage.kind === 'tail') {
      cur = cur.slice(-stage.count);
    } else if (stage.kind === 'wc_l') {
      cur = [String(cur.length)];
    } else if (stage.kind === 'sort') {
      cur = [...cur].sort((a, b) => (stage.reverse ? b.localeCompare(a) : a.localeCompare(b)));
    } else if (stage.kind === 'uniq') {
      cur = cur.filter((line, idx) => idx === 0 || line !== cur[idx - 1]);
    }
  }
  return cur;
}

/** Splits a single command by unquoted `|` into `{ baseCmd, grep }` when piped to `grep [-i] [-v] <pattern>`. */
export function extractGrepPipe(segment: string): { baseCmd: string; grep: GrepFilterSpec | null } {
  const { baseCmd, stages } = parseShellPipeline(segment);
  const firstGrep = stages.find((s): s is { kind: 'grep'; spec: GrepFilterSpec } => s.kind === 'grep');
  return { baseCmd, grep: firstGrep ? firstGrep.spec : null };
}

export function applyGrepFilter(lines: string[], grep: GrepFilterSpec): string[] {
  const needle = grep.ignoreCase ? grep.pattern.toLowerCase() : grep.pattern;
  const matched: Array<{ idx: number; line: string }> = [];
  lines.forEach((line, idx) => {
    const hay = grep.ignoreCase ? line.toLowerCase() : line;
    const hit = hay.includes(needle);
    if (grep.invert ? !hit : hit) matched.push({ idx: idx + 1, line });
  });
  if (grep.countOnly) return [String(matched.length)];
  if (grep.lineNumbers) return matched.map((m) => `${m.idx}:${m.line}`);
  return matched.map((m) => m.line);
}
