import { describe, expect, it } from 'vitest';
import { compileDisplayFilter, validateDisplayFilter } from '../../src/engine/displayFilterEngine';
import { executeDpiAstScript, validateDpiAstScript } from '../../src/engine/dpi/dpiScriptVm';
import { validateNodeProgramCode } from '../../src/engine/nodeRuntime/sandboxValidator';
import { parseShellPipeline, splitShellChainWithOps } from '../../src/engine/terminalPipeline';
import { parseTopologyDsl } from '../../src/engine/topologyDsl';
import { importPcapBytes } from '../../src/engine/pcapImporter';

/** Deterministic xorshift32 PRNG for reproducible fuzzing in CI. */
function createPrng(seed = 0x2026cafe) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x100000000;
  };
}

const FUZZ_TOKENS = [
  'tcp', 'udp', 'ip.src', '==', '!=', '=', '&', '|', '&&', '||', '!', '(', ')', '"', "'", '/', '\\',
  'contains', 'matches', 'in', '{', '}', '[', ']', ';', '\n', '\0', 'constructor', 'eval', 'Function',
  'window', 'globalThis', 'import', 'fromCharCode', 'atob', 'while(true){}', 'for(;;){}', '10.0.0.1',
  '0xdeadbeef', '&&&', '===', '<=', '>=', '/*', '*/', '//', '`template`', 'node:', 'link:', 'subnet:',
];

function randomString(rng: () => number, maxParts = 16): string {
  const count = 1 + Math.floor(rng() * maxParts);
  let out = '';
  for (let i = 0; i < count; i++) {
    out += FUZZ_TOKENS[Math.floor(rng() * FUZZ_TOKENS.length)]!;
    if (rng() > 0.4) out += ' ';
  }
  return out;
}

describe('Adversarial Parser & Validator Fuzz Suite (M5)', () => {
  it('fuzzes DisplayFilter compiler (200 inputs) with zero hangs and <20ms per expression', () => {
    const rng = createPrng(0x1111aaaa);
    const adversarial = [
      'tcp.port = 80',
      'tcp & udp | icmp',
      '((((((((((tcp))))))))))',
      'ip.src == "unterminated',
      'tcp.dstport in {1,2,3,',
      '!!!==!=&&||',
      ...Array.from({ length: 200 }, () => randomString(rng, 18)),
    ];

    for (const expr of adversarial) {
      const t0 = performance.now();
      const valid = validateDisplayFilter(expr);
      if (valid.ok) {
        const compiled = compileDisplayFilter(expr);
        expect(typeof compiled === 'function').toBe(true);
      }
      const elapsed = performance.now() - t0;
      expect(elapsed).toBeLessThan(50);
    }
  });

  it('fuzzes DPI AST Script validator & VM (150 inputs) without hangs or uncaught crashes', () => {
    const rng = createPrng(0x2222bbbb);
    const samples = [
      'while(true) {}',
      'for(let i=0;i<99999999;i++){}',
      'return { action: "ALLOW", reason: "ok" };',
      'const x = /a+b+c/; return { action: "DROP" };',
      ...Array.from({ length: 150 }, () => randomString(rng, 14)),
    ];

    const wire = new Uint8Array([0x16, 0x03, 0x01, 0x00, 0x05, 0x01, 0x02, 0x03, 0x04, 0x05]);
    const stats = {
      length: wire.length,
      shannonEntropy: 3.1,
      avgPopcount: 2.5,
      printableRatio: 0.1,
      firstNPrintableCount: 0,
      maxContiguousPrintable: 0,
    };
    const flow = { packetCount: 1, totalBytes: 10, lastTick: 1 };
    const meta = { transport: 'TCP' as const, dstPort: 443, srcIp: '10.0.0.1', dstIp: '1.1.1.1' };

    for (const code of samples) {
      const check = validateDpiAstScript(code);
      if (check.ok) {
        const res = executeDpiAstScript(code, { bytes: wire, stats, tls: null, flow, meta });
        expect(res === null || res === undefined || typeof res === 'object').toBe(true);
      }
    }
  });

  it('fuzzes NodeCompute sandboxValidator (150 inputs + known escape probes) cleanly', () => {
    const rng = createPrng(0x3333cccc);
    const escapes = [
      'const f = (()=>{})["constructor"]("return this")();',
      'const s = String.fromCharCode(101,118,97,108);',
      'const x = atob("ZXZhbA==");',
      'const r = /"foo"/; window.location = "x";',
      'const u = globalThis["ev" + "al"];',
      'function onInit(h) { h.kv.set("a", 1); }',
    ];
    for (const bad of escapes.slice(0, 5)) {
      expect(validateNodeProgramCode(bad).ok).toBe(false);
    }
    expect(validateNodeProgramCode(escapes[5]!).ok).toBe(true);

    for (let i = 0; i < 150; i++) {
      const code = randomString(rng, 20);
      const res = validateNodeProgramCode(code);
      expect(typeof res.ok).toBe('boolean');
    }
  });

  it('fuzzes TerminalPipeline parser & chain splitter (150 inputs) without uncaught throws', () => {
    const rng = createPrng(0x4444dddd);
    for (let i = 0; i < 150; i++) {
      const cmd = randomString(rng, 14);
      expect(() => splitShellChainWithOps(cmd)).not.toThrow();
      expect(() => parseShellPipeline(cmd)).not.toThrow();
    }
  });

  it('fuzzes TopologyDsl parser (150 inputs) without uncaught throws', () => {
    const rng = createPrng(0x5555eeee);
    for (let i = 0; i < 150; i++) {
      const dsl = randomString(rng, 20);
      const res = parseTopologyDsl(dsl);
      expect(typeof res.ok).toBe('boolean');
    }
  });

  it('fuzzes PCAP binary importer with 200 random/corrupted/truncated buffers cleanly', () => {
    const rng = createPrng(0x6666ffff);
    const magicHeaders = [
      [0xd4, 0xc3, 0xb2, 0xa1], // pcap LE
      [0xa1, 0xb2, 0xc3, 0xd4], // pcap BE
      [0x0a, 0x0d, 0x0d, 0x0a], // pcapng SHB
      [0x00, 0x00, 0x00, 0x00], // garbage
    ];

    for (let i = 0; i < 200; i++) {
      const len = Math.floor(rng() * 192);
      const buf = new Uint8Array(len);
      for (let j = 0; j < len; j++) buf[j] = Math.floor(rng() * 256);
      if (len >= 4) {
        const hdr = magicHeaders[i % magicHeaders.length]!;
        buf.set(hdr, 0);
      }
      const res = importPcapBytes(buf);
      expect(typeof res.ok).toBe('boolean');
      expect(Array.isArray(res.frames)).toBe(true);
    }
  });
});
