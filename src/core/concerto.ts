// Concerto do Guardião (lógica pura): o último nível de cada mundo corre ao ritmo da bateria. Os guardas andam
// nos tempos, não nos teus passos, e há muralhas de som que abrem e fecham de dois em dois compassos.
import { Maze, DIRS, OPP, neighbor, distFrom } from './maze';
import { mulberry32, shuffle } from './rng';
import { ringPass } from './mech';

export const SWITCH_BARS = 2;     // compassos entre trocas de muralhas
export const GRACE_BARS = 2;      // compassos de contagem antes de os guardas e as muralhas entrarem
export const SOLO_BARS = 2;       // compassos em que o Solo do Uli cala as muralhas
export const SOLO_STEPS = 10;     // passos no tempo para encher os aplausos
export const MISS = 0.8;          // o que um passo fora de tempo tira (em passos): tocar à sorte não enche nada
export const STUN_PER_BEAT = 3;   // um guarda ofuscado «gasta» 3 por cada vez que os guardas andam
/** Segundos de folga à volta de cada tempo: nos temas rápidos aperta, para não contar qualquer toque. */
export const beatWindow = (bpm: number) => Math.min(0.14, (60 / bpm) * 0.23);

/** De quantos em quantos tempos andam os guardas: cerca de segundo e meio, seja qual for o andamento. */
export const guardBeats = (bpm: number) => Math.max(2, Math.min(5, Math.round(1.5 / (60 / bpm))));

export interface SoundWall { a: number; b: number; dir: number; group: 0 | 1 }

/**
 * Escolhe passagens para as muralhas de som. Mesmo com todas fechadas ao mesmo tempo continua a haver caminho
 * para os mesmos sítios: uma muralha obriga a dar a volta ou a esperar pela troca, nunca prende ninguém.
 */
export function soundWalls(m: Maze, seed: number, want = 6): SoundWall[] {
  const rng = mulberry32(seed * 853 + 31);
  const phase = m.mech === 'page' || m.mech === 'glitch' ? 0 : -1;
  // nos anéis, o caminho muda com cada rotação: a garantia tem de valer em todas
  const R = m.rings;
  const maps = R
    ? Array.from({ length: 4 ** R.n }, (_, code) => ringPass(m, [0, code & 3, (code >> 2) & 3]))
    : [m.pass.slice()];
  const probe: Maze = { ...m };
  const reachable = () => maps.map((pass) => { probe.pass = pass; return distFrom(probe, m.start, phase).reduce((a, v) => a + (v >= 0 ? 1 : 0), 0); }).join();
  const all = reachable();
  const busy = new Set<number>([m.start, m.exit]);
  for (const g of m.gates ?? []) { busy.add(g.a); busy.add(g.b); }
  const edges: [number, number][] = [];
  for (let i = 0; i < m.cols * m.rows; i++) for (const d of [1, 2]) if (m.pass[i] & DIRS[d].b) edges.push([i, d]);
  const out: SoundWall[] = [];
  const near = (x: number, y: number) => Math.abs((x % m.cols) - (y % m.cols)) + Math.abs(((x / m.cols) | 0) - ((y / m.cols) | 0)) < 3;
  for (const [a, dir] of shuffle(edges, rng)) {
    if (out.length >= want) break;
    if (m.warp?.has(a * 4 + dir)) continue;
    const b = neighbor(m, a, dir);
    if (R && (R.layer[a] || R.layer[b])) continue; // só na borda fixa: uma muralha num anel não teria sítio certo
    if (b < 0 || busy.has(a) || busy.has(b) || m.water?.includes(a) || m.water?.includes(b)) continue;
    if (out.some((w) => near(w.a, a))) continue;
    const before = maps.map((pass) => [pass[a], pass[b]]);
    for (const pass of maps) { pass[a] &= ~DIRS[dir].b; pass[b] &= ~DIRS[OPP[dir]].b; }
    if (reachable() === all) out.push({ a, b, dir, group: (out.length % 2) as 0 | 1 });
    else maps.forEach((pass, i) => { pass[a] = before[i][0]; pass[b] = before[i][1]; });
  }
  return out;
}
