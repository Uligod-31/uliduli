// Oficina de labirintos (lógica pura): o desenho de quem joga, as regras para ser jogável, e o código curto que
// o leva a outro telemóvel. O código é texto vindo de fora: lê-se com desconfiança e nunca rebenta o jogo.
import { Maze, MaskKind, DIRS, OPP, generate, neighbor, distFrom, inMask } from './maze';
import { solve } from './mech';
import { living } from './viva';
import { mulberry32, shuffle } from './rng';
import { t } from './i18n';

/** A ordem destas listas faz parte do código: só se acrescenta no fim. */
export const CODE_WORLDS = ['egipto', 'b612', 'jardim', 'demoniaco', 'glaciar', 'relogio', 'biblioteca', 'elfico', 'viking', 'mandala', 'tinta', 'neon', 'galactico', 'estelar', 'angelico', 'animal', 'rockstar'];
export const SHAPES: MaskKind[] = ['rect', 'circle', 'diamond', 'heart', 'cross', 'ring'];
export const SIZES: [number, number][] = [[7, 9], [9, 11], [9, 13], [11, 13], [11, 15], [13, 17]];

export const MAX_FLAMES = 3, MAX_GUARDS = 3, NAME_MAX = 24, GUARD_SPACE = 5;
export const PREFIX = 'ULI1-';

export interface Design {
  name: string;
  world: string;
  /** que tema da banda do mundo toca (0 a 7) */
  theme: number;
  shape: MaskKind;
  cols: number; rows: number;
  /** passagens de cada casa (bits como em Maze.pass) */
  pass: number[];
  start: number; exit: number;
  flames: number[];
  guards: number[];
  concert: boolean;
  dark: boolean;
}

export const solidOf = (d: Pick<Design, 'shape' | 'cols' | 'rows'>): boolean[] =>
  Array.from({ length: d.cols * d.rows }, (_, i) => !inMask(d.shape, i % d.cols, (i / d.cols) | 0, d.cols, d.rows));

const frame = (d: Design): Maze => ({ cols: d.cols, rows: d.rows, solid: solidOf(d), pass: Uint8Array.from(d.pass), start: d.start, exit: d.exit, rosas: d.flames.slice(), dyn: [], dynMap: new Map(), shortest: 0, par: 0 });

/** Abre ou fecha a passagem entre duas casas vizinhas. */
export function setWall(d: Design, a: number, dir: number, open: boolean): boolean {
  const solid = solidOf(d), b = neighbor(frame(d), a, dir);
  if (b < 0 || solid[a] || solid[b]) return false;
  const before = d.pass[a];
  if (open) { d.pass[a] |= DIRS[dir].b; d.pass[b] |= DIRS[OPP[dir]].b; }
  else { d.pass[a] &= ~DIRS[dir].b; d.pass[b] &= ~DIRS[OPP[dir]].b; }
  return d.pass[a] !== before;
}

/** Um labirinto novo ao acaso com a mesma forma, tamanho, mundo e número de guardas. */
export function randomize(d: Design, seed: number): void {
  const m = generate({ cols: d.cols, rows: d.rows, mask: d.shape, seed, loops: 0.14, rosas: MAX_FLAMES });
  d.pass = Array.from(m.pass); d.start = m.start; d.exit = m.exit; d.flames = m.rosas.slice();
  const want = d.guards.length;
  d.guards = [];
  const rng = mulberry32(seed * 31 + 5), dist = distFrom(m, m.start);
  const free = shuffle(Array.from({ length: m.cols * m.rows }, (_, i) => i).filter((i) => dist[i] >= GUARD_SPACE + 2 && i !== m.exit && !m.rosas.includes(i)), rng);
  d.guards = free.slice(0, want);
}

export function blank(world = 'egipto'): Design {
  const d: Design = { name: t('O meu labirinto'), world, theme: 0, shape: 'rect', cols: 9, rows: 11, pass: [], start: 0, exit: 0, flames: [], guards: [], concert: false, dark: false };
  randomize(d, 1 + ((Math.random() * 1e9) | 0));
  return d;
}

/** Muda a forma ou o tamanho, aproveitando o que couber do desenho. */
export function reshape(d: Design, shape: MaskKind, cols: number, rows: number): void {
  const old = { cols: d.cols, rows: d.rows, pass: d.pass, start: d.start, exit: d.exit, flames: d.flames, guards: d.guards };
  const solid = solidOf({ shape, cols, rows }), pass = new Array<number>(cols * rows).fill(0);
  const move = (i: number) => { const x = i % old.cols, y = (i / old.cols) | 0; const j = y * cols + x; return x < cols && y < rows && !solid[j] ? j : -1; };
  for (let i = 0; i < old.pass.length; i++) {
    const j = move(i);
    if (j < 0) continue;
    for (const dir of [1, 2]) {
      if (!(old.pass[i] & DIRS[dir].b)) continue;
      const n = dir === 1 ? i + 1 : i + old.cols, k = move(n);
      if (k >= 0) { pass[j] |= DIRS[dir].b; pass[k] |= DIRS[OPP[dir]].b; }
    }
  }
  d.shape = shape; d.cols = cols; d.rows = rows; d.pass = pass;
  const taken = new Set<number>();
  const keep = (i: number) => { const j = move(i); if (j < 0 || taken.has(j)) return -1; taken.add(j); return j; };
  d.start = keep(old.start); d.exit = keep(old.exit);
  d.flames = old.flames.map(keep).filter((i) => i >= 0);
  d.guards = old.guards.map(keep).filter((i) => i >= 0);
  // o início e a saída têm de existir sempre
  const free = solid.map((s, i) => (s || taken.has(i) ? -1 : i)).filter((i) => i >= 0);
  if (d.start < 0) { d.start = free.shift()!; }
  if (d.exit < 0) { d.exit = free.pop()!; }
}

export type Problem = 'noflame' | 'exit' | 'flame' | 'guard';
export const PROBLEM_TEXT: Record<Problem, string> = {
  noflame: 'Falta pelo menos uma chama',
  exit: 'Não há caminho até à saída',
  flame: 'Há uma chama a que não se chega',
  guard: 'Um guarda está demasiado perto do início',
};

export function check(d: Design): { ok: true; par: number } | { ok: false; why: Problem; cell?: number } {
  const m = frame(d);
  if (!d.flames.length) return { ok: false, why: 'noflame' };
  const dist = distFrom(m, d.start);
  if (dist[d.exit] < 0) return { ok: false, why: 'exit', cell: d.exit };
  const lost = d.flames.find((f) => dist[f] < 0);
  if (lost !== undefined) return { ok: false, why: 'flame', cell: lost };
  const near = d.guards.find((g) => dist[g] >= 0 && dist[g] < GUARD_SPACE);
  if (near !== undefined) return { ok: false, why: 'guard', cell: near };
  const sol = solve(m, { cell: m.start, flames: m.rosas, t: 0 });
  if (!sol) return { ok: false, why: 'flame' }; // uma chama só se alcança passando pela saída
  return { ok: true, par: parFor(sol.length, d.guards.length) };
}
const parFor = (best: number, guards: number) => best + Math.max(4, Math.round(best * 0.2)) + guards * 4;

/** O labirinto pronto a jogar (só de um desenho que passou no `check`). */
export function build(d: Design): Maze {
  const m = frame(d);
  const sol = solve(m, { cell: m.start, flames: m.rosas, t: 0 })!;
  m.par = parFor(sol.length, d.guards.length);
  m.shortest = solve(m, { cell: m.start, flames: m.rosas, t: 0 }, { needAll: false })!.length;
  return living(m, { seed: 1, lightK: 1.95, guards: d.guards.length });
}

// ───────────────────────── o código ─────────────────────────
const sum = (bytes: ArrayLike<number>, n: number) => { let a = 7; for (let i = 0; i < n; i++) a = (Math.imul(a, 31) + bytes[i]) >>> 0; return a & 0xffff; };

export function encode(d: Design): string {
  const name = new TextEncoder().encode([...d.name].slice(0, NAME_MAX).join(''));
  const solid = solidOf(d), edges: number[] = [];
  let bit = 0, acc = 0;
  for (let i = 0; i < d.cols * d.rows; i++) {
    if (solid[i]) continue;
    for (const dir of [1, 2]) {
      if (d.pass[i] & DIRS[dir].b) acc |= 1 << bit;
      if (++bit === 8) { edges.push(acc); bit = 0; acc = 0; }
    }
  }
  if (bit) edges.push(acc);
  const bytes = [
    Math.max(0, CODE_WORLDS.indexOf(d.world)), d.theme & 7, Math.max(0, SHAPES.indexOf(d.shape)), d.cols, d.rows,
    (d.concert ? 1 : 0) | (d.dark ? 2 : 0), d.start, d.exit,
    d.flames.length, ...d.flames, d.guards.length, ...d.guards,
    name.length, ...name, ...edges,
  ];
  const s = sum(bytes, bytes.length);
  bytes.push(s >> 8, s & 255);
  return PREFIX + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Lê um código, uma ligação que o traga ou a mensagem inteira onde vieram os dois. Devolve null se não servir.
 * Primeiro procura-se no texto tal como veio; só depois sem espaços, para um código partido em várias linhas.
 */
export function decode(text: string): Design | null {
  const raw = String(text).slice(0, 5000);
  for (const s of [raw, raw.replace(/\s+/g, '')]) for (const [, code] of s.matchAll(/ULI1-([A-Za-z0-9_-]{12,400})/g)) {
    const d = decodeOne(code);
    if (d) return d;
  }
  return null;
}

function decodeOne(code: string): Design | null {
  try {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const n = bytes.length - 2;
    if (n < 10 || sum(bytes, n) !== ((bytes[n] << 8) | bytes[n + 1])) return null;
    let p = 0;
    const next = () => { if (p >= n) throw new Error('curto'); return bytes[p++]; };
    const world = CODE_WORLDS[next()], theme = next(), shape = SHAPES[next()], cols = next(), rows = next(), flags = next(), start = next(), exit = next();
    if (!world || !shape || theme > 7 || cols < 5 || cols > 13 || rows < 5 || rows > 17 || flags > 3) return null;
    const list = (max: number) => { const k = next(); if (k > max) throw new Error('demais'); return Array.from({ length: k }, next); };
    const flames = list(MAX_FLAMES), guards = list(MAX_GUARDS);
    const len = next();
    if (len > NAME_MAX * 4 || p + len > n) return null;
    const name = [...new TextDecoder().decode(bytes.subarray(p, p + len)).replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, '')].slice(0, NAME_MAX).join('');
    p += len;
    const solid = solidOf({ shape, cols, rows });
    const used = [start, exit, ...flames, ...guards];
    if (used.some((c) => c >= cols * rows || solid[c]) || new Set(used).size !== used.length) return null;
    const d: Design = { name: name || t('Sem nome'), world, theme, shape, cols, rows, pass: new Array<number>(cols * rows).fill(0), start, exit, flames, guards, concert: !!(flags & 1), dark: !!(flags & 2) };
    let bit = 8, acc = 0;
    for (let i = 0; i < cols * rows; i++) {
      if (solid[i]) continue;
      for (const dir of [1, 2]) {
        if (bit === 8) { acc = next(); bit = 0; }
        if (acc & (1 << bit++)) setWall(d, i, dir, true);
      }
    }
    return p === n ? d : null;
  } catch { return null; }
}
