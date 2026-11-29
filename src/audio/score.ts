// A partitura em segundos: onde calha cada compasso, cada tempo e cada nota. O leitor de áudio (render.ts)
// toca-a; o palco e o Concerto do Guardião movem-se por ela.
import type { DrumKey, Section, Song } from './render';

export interface Note { at: number; len: number; semi: number; mark: string }

export function tokens(bar: string, steps: number, where: string): string[] {
  const t = bar.trim().split(/\s+/);
  if (t.length !== steps) throw new Error(`${where}: compasso com ${t.length} passos em vez de ${steps}: "${bar}"`);
  return t;
}

/** Os compassos da música, um a um: onde começam e quantos passos têm. */
export function barsOf(song: Song) {
  const list: { s: Section; si: number; b: number; start: number; steps: number }[] = [];
  let start = 0;
  for (const [si, s] of song.form.entries()) {
    for (let b = 0; b < s.n; b++) { const steps = s.steps ?? 16; list.push({ s, si, b, start, steps }); start += steps; }
  }
  return { list, steps: start };
}

/** Lê uma pista inteira (todas as secções) e junta as notas prolongadas, mesmo entre compassos. */
export function track(song: Song, key: 'g' | 'l' | 'p' | 'bass', keep: (s: Section) => boolean = () => true): Note[] {
  const out: Note[] = [];
  let cur: Note | null = null;
  for (const { s, si, b, start, steps } of barsOf(song).list) {
    const bars = s[key];
    if (!bars || !bars.length || !keep(s)) { cur = null; continue; }
    tokens(bars[b % bars.length], steps, `${song.id} secção ${si + 1} ${key}`).forEach((tk, i) => {
      if (tk === '-') { if (cur) cur.len++; return; }
      cur = null;
      if (tk === '.') return;
      const m = /^(-?\d+)([a-z]?)$/.exec(tk);
      if (!m) throw new Error(`${song.id}: passo desconhecido "${tk}"`);
      cur = { at: start + i, len: 1, semi: Number(m[1]), mark: m[2] };
      out.push(cur);
    });
  }
  return out;
}

/** Um tempo (batida) da música: quando calha, em que compasso e que tempo é desse compasso (0 = o primeiro). */
export interface Beat { t: number; bar: number; n: number; of: number }
export interface Timed { t: number; len: number; semi: number }
export interface Score {
  bpm: number;
  /** duração de uma volta, em segundos */
  length: number;
  beats: Beat[];
  hits: Partial<Record<DrumKey, number[]>>;
  riff: Timed[];
  lead: Timed[];
  shouts: number[];
  sections: { part: string; start: number; end: number }[];
}

export function scoreOf(song: Song): Score {
  const step = 60 / song.bpm / 4, grid = barsOf(song);
  const beats: Beat[] = [], hits: Score['hits'] = {}, shouts: number[] = [], sections: Score['sections'] = [];
  grid.list.forEach(({ s, si, b, start, steps }, bar) => {
    const of = Math.ceil(steps / 4);
    for (let n = 0; n < of; n++) beats.push({ t: (start + n * 4) * step, bar, n, of });
    for (const [key, patterns] of Object.entries(s.d ?? {}) as [DrumKey, string[]][]) {
      const line = patterns[b % patterns.length].replace(/\s+/g, '');
      for (let i = 0; i < steps; i++) if (line[i] && line[i] !== '.') (hits[key] ??= []).push((start + i) * step);
    }
    if (s.sh) { const line = s.sh[b % s.sh.length]; for (let i = 0; i < steps; i++) if (line[i] === 'x') shouts.push((start + i) * step); }
    if (!sections[si]) sections[si] = { part: s.part ?? '', start: start * step, end: 0 };
    sections[si].end = (start + steps) * step;
  });
  for (const list of Object.values(hits)) list.sort((a, b) => a - b);
  const timed = (n: Note): Timed => ({ t: n.at * step, len: n.len * step, semi: n.semi });
  return { bpm: song.bpm, length: grid.steps * step, beats, hits, riff: track(song, 'g').map(timed), lead: track(song, 'l').map(timed), shouts, sections };
}

/** Onde começa o refrão (ou, à falta dele, o princípio). */
export const chorusStart = (s: Score) => (s.sections.find((x) => x.part === 'C') ?? s.sections.find((x) => x.part === 'S') ?? s.sections[0])?.start ?? 0;
