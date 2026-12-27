import React, { useMemo } from 'react';

// Zero-dependency ISO/IEC 18004 Byte-mode QR Code SVG renderer (Versions 1..6, EC Level L).
interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  align: number[];
}

const SPECS: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, align: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecCodewords: 26, align: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecCodewords: 18, align: [6, 34] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]!;
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  let gen = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const next = new Uint8Array(gen.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < gen.length; j++) {
      next[j] = (next[j]! ^ gen[j]!) & 0xff;
      next[j + 1] = (next[j + 1]! ^ gfMul(gen[j]!, factor)) & 0xff;
    }
    gen = next;
  }
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const lead = (data[i]! ^ rem[0]!) & 0xff;
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (lead !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] = (rem[j]! ^ gfMul(gen[j + 1]!, lead)) & 0xff;
      }
    }
  }
  return rem;
}

function buildQrMatrix(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  // Version 6 uses 2 EC blocks; cap at Versions 1..5 (single block, up to 106 UTF-8 bytes) for compact accuracy.
  const spec = SPECS.slice(0, 5).find((s) => bytes.length + 2 <= s.dataCodewords);
  if (!spec) return null;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i]!, 8);
  const maxBits = spec.dataCodewords * 8;
  pushBits(0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const data = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j]!;
    data[i] = b;
  }
  for (let i = bits.length / 8, pad = 0; i < spec.dataCodewords; i++, pad++) {
    data[i] = pad % 2 === 0 ? 0xec : 0x11;
  }

  const ec = rsComputeEc(data, spec.ecCodewords);
  const full = new Uint8Array(data.length + ec.length);
  full.set(data, 0);
  full.set(ec, data.length);

  const n = spec.size;
  const grid: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(-1));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setFn = (r: number, c: number, val: boolean) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    grid[r]![c] = val ? 1 : 0;
    reserved[r]![c] = true;
  };

  const drawFinder = (tr: number, tc: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inside &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFn(tr + r, tc + c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  for (let i = 8; i < n - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  if (spec.align.length >= 2) {
    const center = spec.align[1]!;
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        setFn(center + r, center + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
      }
    }
  }
  // Reserve format info cells and dark module.
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8]![i] = true;
      reserved[i]![8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8]![n - 1 - i] = true;
    reserved[n - 1 - i]![8] = true;
  }
  setFn(n - 8, 8, true);

  // Place data bits in upward/downward 2-column zigzag with mask pattern 0 ((r + c) % 2 === 0).
  let bitIdx = 0;
  const totalBits = full.length * 8;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    const upward = ((n - 1 - col) >> 1) % 2 === 0;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (reserved[r]![c]) continue;
        const bit = bitIdx < totalBits ? (full[bitIdx >> 3]! >>> (7 - (bitIdx & 7))) & 1 : 0;
        bitIdx++;
        const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit;
        grid[r]![c] = masked;
      }
    }
  }

  // Format bits for EC Level L (01) + Mask 0 (000) -> 0b01000 BCH+XOR mask = 0x77C4.
  const fmt = 0x77c4;
  const coords1: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const coords2: [number, number][] = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (let i = 0; i < 15; i++) {
    const dark = ((fmt >>> (14 - i)) & 1) === 1 ? 1 : 0;
    const [r1, c1] = coords1[i]!;
    const [r2, c2] = coords2[i]!;
    grid[r1]![c1] = dark;
    grid[r2]![c2] = dark;
  }

  return grid.map((row) => row.map((v) => v === 1));
}

export const QrCodeSvg: React.FC<{ value: string; size?: number }> = ({ value, size = 132 }) => {
  const matrix = useMemo(() => buildQrMatrix(value), [value]);
  if (!matrix) {
    return (
      <div
        style={{
          width: size,
          height: size,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: 8,
          fontSize: 10,
          color: 'var(--ink-muted)',
          background: 'var(--paper-warm)',
          border: '1.5px dashed var(--border-ink)',
          borderRadius: 6,
        }}
      >
        URL too long for compact QR — copy link
      </div>
    );
  }
  const modules = matrix.length;
  // ISO/IEC 18004 mandates a 4-module quiet zone around QR codes for reliable camera scanning.
  const quiet = 4;
  const viewSize = modules + quiet * 2;
  const rects: React.ReactElement[] = [];
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (matrix[r]![c]) {
        rects.push(<rect key={`${r}-${c}`} x={c + quiet} y={r + quiet} width={1} height={1} fill="#18181B" />);
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      shapeRendering="crispEdges"
      style={{ background: '#FFFFFF', border: '1.5px solid var(--border-ink)', borderRadius: 6 }}
      aria-label="LAN volunteer QR code"
    >
      <rect width={viewSize} height={viewSize} fill="#FFFFFF" />
      {rects}
    </svg>
  );
};
