// qr.ts: a small QR Code Model 2 encoder, written from scratch, no dependencies.
// Byte mode (UTF-8), error correction level M, smallest fitting version 1-10 (up to 213 bytes).
// Pipeline: bytes -> bit stream -> Reed-Solomon EC per block -> interleave -> zigzag placement
// around the function patterns -> evaluate all 8 masks (ISO 18004 penalty rules) -> keep the best.

const EC_PER_BLOCK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // level M, versions 1..10
const NUM_BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

// GF(256) arithmetic, primitive polynomial x^8 + x^4 + x^3 + x^2 + 1.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++, x = (x << 1) ^ (x & 0x80 ? 0x11d : 0)) { EXP[i] = x; LOG[x] = i; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a: number, b: number): number => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Generator polynomial prod(x - a^i), i < n; coefficients highest degree first (monic). */
function rsGenerator(n: number): number[] {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array<number>(g.length + 1).fill(0);
    g.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]); });
    g = next;
  }
  return g;
}

/** Remainder of data(x) * x^n divided by the generator: the n EC codewords. */
function rsRemainder(data: number[], gen: number[]): number[] {
  const rem = new Array<number>(gen.length - 1).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift()!;
    rem.push(0);
    for (let i = 0; i < rem.length; i++) rem[i] ^= mul(gen[i + 1], f);
  }
  return rem;
}

function utf8(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

/** BCH remainder of `value` (already shifted left by the generator's degree) modulo `gen`. */
function bch(value: number, gen: number): number {
  const deg = 31 - Math.clz32(gen);
  for (let b = 31 - Math.clz32(value); b >= deg; b--) if (value & (1 << b)) value ^= gen << (b - deg);
  return value;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

interface Grid { size: number; dark: boolean[][]; fixed: boolean[][] }

function set(g: Grid, x: number, y: number, dark: boolean): void {
  g.dark[y][x] = dark;
  g.fixed[y][x] = true;
}

/** Format info (level M = 0b00) with its 10 BCH bits, both copies, plus the dark module. */
function drawFormat(g: Grid, mask: number): void {
  const bits = ((mask << 10) | bch(mask << 10, 0x537)) ^ 0x5412;
  const bit = (i: number): boolean => ((bits >> i) & 1) === 1;
  const n = g.size;
  for (let i = 0; i < 6; i++) set(g, 8, i, bit(i));
  set(g, 8, 7, bit(6)); set(g, 8, 8, bit(7)); set(g, 7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(g, 14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(g, n - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(g, 8, n - 15 + i, bit(i));
  set(g, 8, n - 8, true);
}

/** All function patterns for a version; data modules are left unfixed. */
function skeleton(v: number): Grid {
  const size = 17 + 4 * v;
  const grid = (): boolean[][] => Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const g: Grid = { size, dark: grid(), fixed: grid() };
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) { // finders + separators
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(g, x, y, d !== 2 && d !== 4);
    }
  }
  if (v > 1) { // alignment patterns
    const n = Math.floor(v / 7) + 2, step = Math.ceil((4 * v + 4) / (2 * n - 2)) * 2;
    const pos = [6];
    for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    for (const ay of pos) for (const ax of pos) {
      if (g.fixed[ay][ax]) continue; // overlaps a finder
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        set(g, ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  for (let i = 8; i < size - 8; i++) { set(g, 6, i, i % 2 === 0); set(g, i, 6, i % 2 === 0); } // timing
  if (v >= 7) { // version info, two 6x3 copies
    const bits = (v << 12) | bch(v << 12, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const d = ((bits >> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3);
      set(g, a, b, d); set(g, b, a, d);
    }
  }
  drawFormat(g, 0); // reserve the format areas
  return g;
}

/** Visit data modules in the standard two-column zigzag order. */
function eachDataModule(g: Grid, fn: (x: number, y: number) => void): void {
  for (let right = g.size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let k = 0; k < g.size; k++) {
      const y = upward ? g.size - 1 - k : k;
      for (const x of [right, right - 1]) if (!g.fixed[y][x]) fn(x, y);
    }
  }
}

function penalty(m: boolean[][]): number {
  const n = m.length;
  let score = 0, dark = 0;
  for (let i = 0; i < n; i++) {
    for (const line of [m[i], m.map((row) => row[i])]) {
      for (let j = 1, run = 1; j <= n; j++) { // N1: runs of 5+ same-colour modules
        if (j < n && line[j] === line[j - 1]) run++;
        else { if (run >= 5) score += run - 2; run = 1; }
      }
      const s = "0000" + line.map((d) => (d ? "1" : "0")).join("") + "0000"; // N3: finder-like
      for (let j = 0; j + 11 <= s.length; j++)
        if (s.startsWith("00001011101", j) || s.startsWith("10111010000", j)) score += 40;
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (m[y][x]) dark++;
    if (x < n - 1 && y < n - 1) { // N2: 2x2 blocks
      const c = m[y][x];
      if (m[y][x + 1] === c && m[y + 1][x] === c && m[y + 1][x + 1] === c) score += 3;
    }
  }
  return score + 10 * Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5); // N4: balance
}

/** The module matrix (true = dark), for anyone who wants to draw it differently. */
export function qrMatrix(text: string): boolean[][] {
  const bytes = utf8(text);
  for (let v = 1; v <= 10; v++) {
    const g = skeleton(v);
    let free = 0;
    eachDataModule(g, () => free++);
    const total = free >> 3, ec = EC_PER_BLOCK[v - 1], nb = NUM_BLOCKS[v - 1];
    const capBits = (total - ec * nb) * 8, countBits = v < 10 ? 8 : 16;
    if (4 + countBits + 8 * bytes.length > capBits) continue;

    const bits: number[] = [];
    const put = (val: number, len: number): void => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    put(0b0100, 4); put(bytes.length, countBits); bytes.forEach((b) => put(b, 8));
    put(0, Math.min(4, capBits - bits.length)); // terminator
    while (bits.length % 8) bits.push(0);
    for (let pad = 0xec; bits.length < capBits; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data: number[] = [];
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

    // Split into blocks (short ones first), add EC, interleave.
    const gen = rsGenerator(ec), shortLen = Math.floor(total / nb), numShort = nb - (total % nb);
    const blocks: number[][] = [], ecs: number[][] = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const len = shortLen - ec + (i < numShort ? 0 : 1);
      blocks.push(data.slice(k, (k += len)));
      ecs.push(rsRemainder(blocks[i], gen));
    }
    const codewords: number[] = [];
    for (let i = 0; i <= shortLen - ec; i++) for (const b of blocks) if (i < b.length) codewords.push(b[i]);
    for (let i = 0; i < ec; i++) for (const e of ecs) codewords.push(e[i]);

    let idx = 0; // remainder bits past the last codeword stay light
    eachDataModule(g, (x, y) => { g.dark[y][x] = ((codewords[idx >> 3] ?? 0) >> (7 - (idx++ & 7)) & 1) === 1; });

    let best: boolean[][] = [], bestScore = Infinity;
    MASKS.forEach((fn, mask) => {
      const t: Grid = { size: g.size, dark: g.dark.map((r) => r.slice()), fixed: g.fixed.map((r) => r.slice()) };
      for (let y = 0; y < g.size; y++) for (let x = 0; x < g.size; x++) if (!g.fixed[y][x] && fn(x, y)) t.dark[y][x] = !t.dark[y][x];
      drawFormat(t, mask);
      const s = penalty(t.dark);
      if (s < bestScore) { bestScore = s; best = t.dark; }
    });
    return best;
  }
  throw new RangeError(`qr: ${bytes.length} bytes is too long (max 213 at version 10-M)`);
}

/** A real, scannable QR code for `text` (byte mode, ASCII/UTF-8 URLs up to ~120 chars), as an SVG string. */
export function qrSvg(text: string, opts: { dark?: string; light?: string; quiet?: number } = {}): string {
  const { dark = "#16120e", light = "#f6ecd2", quiet = 2 } = opts;
  const m = qrMatrix(text), s = m.length + 2 * quiet;
  let d = "";
  m.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      if (!row[x]) { x++; continue; }
      let e = x;
      while (e < row.length && row[e]) e++;
      d += `M${x + quiet} ${y + quiet}h${e - x}v1h${x - e}z`;
      x = e;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges">` +
    `<rect width="${s}" height="${s}" fill="${light}"/><path fill="${dark}" d="${d}"/></svg>`;
}
