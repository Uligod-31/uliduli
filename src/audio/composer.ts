// O compositor: escreve um tema ORIGINAL para cada nível com a forma e os truques dos grandes êxitos de cada género
// (gancho logo na introdução, estrofe, subida, paragem, refrão que se canta, solo, quebra), a partir do vocabulário
// de cada banda. Nunca usa riffs nem melodias de músicas que existam. É determinista: o mesmo nível soa sempre igual.
import { mulberry32 } from '../core/rng';
import { BANDS, Band, Kit, Part } from './bands';
import type { LeadKind, Section, Song } from './render';
import { MENU_SONG } from './songs';

type Rng = () => number;
const KEYS = [0, 2, -1, 3, 1, 5, -2, 4];
const TEMPO = [0, 7, -5, 11, -9, 4, 14, -3];
/** duração máxima de um loop (o cálculo no telemóvel cresce com ela) */
const LONGEST = 62;

interface Chord { root: number; third: number; name: string }
const chordOf = (name: string): Chord => {
  const m = /^(-?\d+)([mMs5])$/.exec(name)!;
  return { root: Number(m[1]), third: m[2] === 'M' ? 4 : m[2] === 'm' ? 3 : m[2] === 's' ? 5 : 7, name };
};
const hashId = (s: string) => [...s].reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381);
const pick = <T,>(list: T[], k: number) => list[((k % list.length) + list.length) % list.length];

/** Escreve um compasso de guitarra a partir de uma célula, nas notas escolhidas para este tema. */
function guitarBar(cell: string, voices: Record<string, number>, chord: Chord | null): string {
  const base = chord ? chord.root : 0;
  const degrees = [0, 7, 12, 12 + (chord?.third ?? 7), 19];
  return cell.split(' ').map((t) => {
    if (t === '-' || t === '.') return t;
    if (/^[0-4]$/.test(t)) return `${base + degrees[Number(t)]}n`;
    if (t === 'p') return `${base}m`;
    if (t === 'P') return `${base}o`;
    const m = /^([abcp])([mn]?)$/.exec(t);
    if (!m) throw new Error(`célula desconhecida: ${t}`);
    const semi = m[1] === 'p' ? base : voices[m[1]];
    return `${semi}${m[2] || 'o'}`;
  }).join(' ');
}

// ───────────────────────── Melodias ─────────────────────────
/** a escala como uma escada de notas, para andar por graus */
const ladderOf = (scale: number[]) => { const l: number[] = []; for (let oct = -1; oct <= 2; oct++) for (const s of scale) l.push(oct * 12 + s); return l; };
const nearest = (ladder: number[], v: number) => ladder.reduce((best, x, i) => (Math.abs(x - v) < Math.abs(ladder[best] - v) ? i : best), 0);

/** ritmos de refrão: poucas notas, bem marcadas, com espaço para respirar */
const HOOKS = [
  'x - - x - - x - x - - - - - . .', 'x - x - . x - x - - x - - - . .', 'x - - - x - x - x - - x - - - -', '. . x - x - x - - - x - x - - -',
  'x - - - - - x x x - - - x - - -', 'x - x - x - - - x - - x - - - .', 'x - - x - - - - x - x - x - - -', '. . . . x - x - x - - - - - x -',
];
/** desenhos de melodia, em graus da escala a partir da nota do acorde */
const CONTOURS = [[0, 0, 2, 1, 0], [4, 3, 2, 0, 2], [0, 2, 4, 2, 1], [2, 2, 1, 0, -1], [0, 4, 3, 4, 2], [4, 4, 5, 4, 2], [0, 1, 2, 4, 3], [7, 6, 4, 2, 4], [2, 4, 2, 0, 0]];

/**
 * O gancho do refrão: um motivo repetido que sobe e desce com os acordes (pergunta, eco, pergunta, resposta)
 * e que acaba pousado na nota principal.
 */
function hook(band: Band, chords: Chord[], bars: number, steps: number, up: number, rhythms: string[], rng: Rng): string[] {
  const ladder = ladderOf(band.scale);
  const fit = (r: string) => { const t = r.split(' '); return Array.from({ length: steps }, (_, i) => t[i % t.length]); };
  const main = fit(rng() < 0.6 ? HOOKS[(rng() * HOOKS.length) | 0] : rhythms[(rng() * rhythms.length) | 0]);
  const answer = fit(HOOKS[(rng() * HOOKS.length) | 0]);
  const shape = CONTOURS[(rng() * CONTOURS.length) | 0], turn = CONTOURS[(rng() * CONTOURS.length) | 0];
  const lift = rng() < 0.5 ? 0 : 7;
  return Array.from({ length: bars }, (_, b) => {
    const c = chords[b % chords.length], last = b % 4 === 3, rhythm = last ? answer : main, line = last ? turn : shape;
    const anchor = nearest(ladder, (c.root > 7 ? c.root - 12 : c.root) + lift);
    const onsets = rhythm.filter((t) => t === 'x').length;
    let k = 0;
    return rhythm.map((t, i) => {
      if (t !== 'x') return t === '-' && (i > 0 || b > 0) ? '-' : '.';
      let at = Math.max(0, Math.min(ladder.length - 1, anchor + line[k % line.length]));
      // nos tempos fortes a melodia assenta numa nota do acorde
      if (i % 8 === 0) { const tones = [c.root, c.root + c.third, c.root + 7].flatMap((x) => [x - 12, x, x + 12]); at = nearest(ladder, tones.reduce((a, x) => (Math.abs(x - ladder[at]) < Math.abs(a - ladder[at]) ? x : a), tones[0])); }
      if (last && ++k === onsets) at = nearest(ladder, b === bars - 1 ? (c.root > 7 ? c.root - 12 : c.root) + lift : lift);
      else if (!last) k++;
      return `${up + Math.max(-3, Math.min(17, ladder[at]))}`;
    }).join(' ');
  });
}

/** Melodia de estrofe: mais calma, a passear pelas notas vizinhas. */
function melody(band: Band, chords: Chord[], bars: number, steps: number, rhythms: string[], up: number, rng: Rng): string[] {
  const ladder = ladderOf(band.scale);
  const pickRhythm = () => rhythms[(rng() * rhythms.length) | 0].split(' ');
  const motif = [pickRhythm(), pickRhythm()];
  const moves = Array.from({ length: 32 }, () => [-2, -1, -1, 1, 1, 2][(rng() * 6) | 0]);
  let at = nearest(ladder, 7), note = 0;
  return Array.from({ length: bars }, (_, b) => {
    const c = chords[b % chords.length], rhythm = motif[b % 2], last = b % 4 === 3;
    if (b % 2 === 0) note = 0;
    return Array.from({ length: steps }, (_, i) => {
      const t = rhythm[i % rhythm.length];
      if (t !== 'x') return t === '-' && (i > 0 || b > 0) ? '-' : '.';
      if (i % 8 === 0) at = nearest(ladder, c.root + [0, c.third, 7][(rng() * 3) | 0]);
      else at = Math.max(5, Math.min(18, at + moves[note % moves.length]));
      note++;
      if (last && rhythm.slice(i + 1).every((x) => x !== 'x')) at = nearest(ladder, c.root > 8 ? c.root - 12 : c.root);
      return `${up + ladder[at]}`;
    }).join(' ');
  });
}

/** Solo: «fast» corre a escala em desenhos que sobem; «slow» chora em notas compridas. Acaba numa nota longa. */
function solo(band: Band, chords: Chord[], bars: number, steps: number, up: number, fast: boolean, rng: Rng): string[] {
  const ladder = ladderOf(band.scale), top = ladder.length - 1;
  const cell = [[0, 1, 2, 3], [0, 2, 1, 3], [3, 2, 1, 0], [0, 1, 2, 0], [0, 2, 4, 2]][(rng() * 5) | 0];
  const second = [[4, 3, 1, 0], [0, 4, 2, 4], [0, 1, 0, 2], [2, 3, 4, 5]][(rng() * 4) | 0];
  const slow = ['x - - - - - x - x - - - - - x -', 'x - - x - - - - - - x - x - - -', 'x - - - - - - - x - x - x - - -'];
  const clamp = (v: number) => up + ladder[Math.max(0, Math.min(top, v))] - (ladder[Math.max(0, Math.min(top, v))] > 19 ? 12 : 0);
  return Array.from({ length: bars }, (_, b) => {
    const c = chords[b % chords.length], base = nearest(ladder, c.root);
    if (b === bars - 1) return [`${clamp(nearest(ladder, c.root + 12))}`, ...Array(steps - 5).fill('-'), '.', '.', '.', '.'].join(' ');
    if (!fast) {
      const r = slow[(rng() * slow.length) | 0].split(' ');
      let at = base + 7 + ((rng() * 3) | 0);
      return Array.from({ length: steps }, (_, i) => { if (r[i % 16] !== 'x') return r[i % 16]; const v = clamp(at); at += [-2, -1, 1, 2, 3][(rng() * 5) | 0]; return `${v}`; }).join(' ');
    }
    const shape = b % 2 ? second : cell;
    return Array.from({ length: steps }, (_, i) => {
      const group = (i / 4) | 0;
      // o último quarto de cada segundo compasso trava em duas notas, para o ouvido respirar
      if (b % 2 && i >= steps - 4) return i === steps - 4 ? `${clamp(base + 9)}` : '-';
      return `${clamp(base + 3 + group * (b % 3 === 2 ? -1 : 1) + shape[i % 4])}`;
    }).join(' ');
  });
}

/** Arpejos: percorre as notas do acorde segundo a figura da banda (-1 = pausa). */
function arpeggio(figure: number[], chords: Chord[], bars: number, steps: number, up: number): string[] {
  return Array.from({ length: bars }, (_, b) => {
    const c = chords[b % chords.length], base = c.root > 7 ? c.root - 12 : c.root;
    const tones = [0, c.third, 7, 12, 12 + c.third, 19];
    const every = figure.length > 8 ? 1 : 2;
    return Array.from({ length: steps }, (_, i) => {
      if (i % every) return '-';
      const d = figure[(i / every) % figure.length];
      return d < 0 ? '.' : `${up + base + tones[d]}`;
    }).join(' ');
  });
}

// ───────────────────────── Arranjo ─────────────────────────
const repeat = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
const blank = '................';

/** entradas de bateria para o último compasso de uma secção */
const FILLS: Kit[] = [
  { k: ['x...x...x...x...'], s: ['....x...x.x.xxxx'] },
  { k: ['x.......x.......'], s: ['....x...xx......'], t: ['..........112233'] },
  { k: ['x..x..x..x..x.x.'], t: ['....1.1.2.2.3333'], s: ['....x...........'] },
];

/** Bateria de uma secção: o padrão da banda, um prato à entrada e uma entrada de tarola ou timbalões no fim. */
function drumsFor(kit: Kit, bars: number, steps: number, opts: { crash: boolean; fill: Kit | null }): Section['d'] {
  if (!Object.keys(kit).length) return undefined;
  const d: Record<string, string[]> = {};
  const keys = new Set([...Object.keys(kit), ...(opts.fill && steps === 16 ? Object.keys(opts.fill) : []), ...(opts.crash ? ['c'] : [])]);
  for (const key of keys) {
    const own = (kit as Record<string, string[] | undefined>)[key];
    d[key] = repeat(bars, (b) => {
      if (opts.fill && steps === 16 && b === bars - 1) {
        // no compasso da entrada, os pratos calam-se; bombo e tarola seguem a entrada
        if (key === 'h' || key === 'o' || key === 'r' || key === 'z') return blank;
        const f = (opts.fill as Record<string, string[] | undefined>)[key];
        if (f) return f[0];
        if (key === 't' || key === 's' || key === 'k') return blank;
      }
      let line = own ? pick(own, b) : '.'.repeat(steps);
      if (key === 'c' && opts.crash && b === 0) line = 'X' + line.slice(1);
      return line;
    });
  }
  return d as Section['d'];
}

/** Subida para o refrão: a tarola aperta de semínimas até semicolcheias e a banda cala-se no último meio compasso. */
function preChorus(band: Band, prog: Chord[], bars: number, stop: boolean): Section {
  const tone = band.gtr.C?.tone && band.gtr.C.tone !== 'clean' ? band.gtr.C.tone : 'crunch';
  const climb = repeat(bars, (b) => prog[(b + 2) % prog.length]);
  const g = climb.map((c, b) => {
    const t = b < bars / 2 ? 'P - - - - - - - P - - - - - - -' : 'p p p p p p p p p p p p p p p p';
    const bar = guitarBar(t, { a: 0, b: 0, c: 0 }, c).split(' ');
    return (b === bars - 1 && stop ? [...bar.slice(0, 8), ...Array(8).fill('.')] : bar).join(' ');
  });
  const snare = repeat(bars, (b) => (b === bars - 1 ? (stop ? 'x.x.xxxx....x.xX' : 'x.x.xxxxxxxxXXXX') : b >= bars / 2 ? 'x.x.x.x.x.x.x.x.' : '....x.......x...'));
  const kick = repeat(bars, (b) => (b === bars - 1 && stop ? 'x...x...........' : 'x...x...x...x...'));
  return { n: bars, tone, g, d: { k: kick, s: snare, c: repeat(bars, (b) => (b === 0 ? 'x...............' : blank)) }, pad: band.pad?.C, ch: climb.map((c) => c.name) };
}

export function compose(worldId: string, level: number, title: string): Song {
  const band = BANDS[worldId] ?? BANDS.menu;
  if (worldId === 'menu') return { ...MENU_SONG, id: `${worldId}:${level}`, title };

  const id = `${worldId}:${level}`, rng = mulberry32(hashId(id)), n = level % 8;
  const root = Math.max(33, band.root + KEYS[n]);
  const bpm = Math.round(Math.max(66, band.bpm + TEMPO[n] * (band.bpm > 120 ? 1 : 0.7)));
  const progV = pick(band.progs, n).split(' ').map(chordOf);
  const progC = pick(band.progs, n + 1 + Math.floor(n / band.progs.length)).split(' ').map(chordOf);
  // três notas diferentes para as vozes «a b c» dos riffs deste tema
  const pool = [...band.pitches];
  const voice = () => pool.splice((rng() * pool.length) | 0, 1)[0] ?? 7;
  const voices = { a: voice(), b: voice(), c: voice() };

  const slow = bpm < 96;
  const barsOf = (p: Part) => (p === 'V' || p === 'C' ? (slow ? 4 : 8) : 4);
  const seconds = (parts: Part[]) => parts.reduce((a, p) => a + barsOf(p) * ((band.meter?.[p] ?? 16) / 4) * (60 / bpm), 0);
  const form = [...pick(band.forms, n + (hashId(worldId) % 3))] as Part[];
  while (form.length > 4 && seconds(form) > LONGEST) form.pop();

  // o gancho: o mesmo na introdução e em todos os refrões deste tema
  const lead = band.lead?.C;
  const hookKind: LeadKind = lead?.kind ?? band.hit.hookKind;
  const hookUp = lead?.up ?? 24;
  const chorusBars = barsOf('C');
  const theHook = hook(band, progC, chorusBars, band.meter?.C ?? 16, hookUp, lead?.rhythms ?? HOOKS, rng);
  const fill = pick(FILLS, n + (hashId(worldId) % 5));

  const sections: Section[] = [];
  let verses = 0, choruses = 0;
  form.forEach((part, si) => {
    const bars = barsOf(part), steps = band.meter?.[part] ?? 16, next = form[si + 1];
    if (part === 'P') { const s = preChorus(band, progC, bars, band.hit.stop); s.fx = ['rise']; s.part = part; sections.push(s); return; }
    const prog = part === 'C' || part === 'I' ? progC : progV;
    const s: Section = { n: bars, part };
    if (steps !== 16) s.steps = steps;

    const g = band.gtr[part] ?? (part === 'S' ? band.gtr.V : part === 'B' ? band.gtr.V : undefined);
    if (g) {
      const shift = part === 'V' ? verses : 0;
      const first = pick(g.cells, n + shift), second = pick(g.cells, n + 1 + shift + Math.floor(n / g.cells.length));
      s.tone = g.tone;
      // quatro compassos: pergunta, pergunta, pergunta, resposta
      s.g = repeat(bars, (b) => {
        const cell = b % 4 === 3 || (n % 2 && b % 2) ? second : first;
        const fits = cell.split(' ').length === steps ? cell : (steps === 16 ? 'P - - - . . p p P - - - . . p p' : cell);
        return guitarBar(fits, voices, g.follow || part === 'S' ? prog[b % prog.length] : null);
      });
    }
    const kits = band.drums[part] ?? (part === 'S' ? band.drums.C : band.drums.V);
    const kit = pick(kits, n + si);
    s.d = drumsFor(kit, bars, steps, { crash: part === 'C' || part === 'S' || (part === 'V' && si > 0), fill: next && bars >= 4 && band.hit.fills && !(part === 'B') ? fill : null });

    const arp = band.arp?.[part];
    if (arp) {
      s.arp = arp.kind;
      s.p = arpeggio(n % 2 ? [...arp.figure.slice(2), ...arp.figure.slice(0, 2)] : arp.figure, prog, bars, steps, arp.up);
      // sem guitarra, o baixo segura a raiz de cada acorde
      if (!g) s.bass = repeat(bars, (b) => [`${prog[b % prog.length].root}`, ...Array(steps - 1).fill('-')].join(' '));
    }

    if (part === 'C') {
      choruses++;
      s.l = theHook.slice(0, bars);
      // no último refrão, a segunda guitarra junta-se em harmonia
      s.lead = choruses > 1 && (hookKind === 'gtr' || hookKind === 'twin') ? 'twin' : hookKind;
      s.fx = ['boom'];
      if (band.hit.shout) s.sh = repeat(bars, (b) => pick(band.hit.shout!, b));
    } else if (part === 'I') {
      // a introdução apresenta o gancho (os mundos mais misteriosos guardam-no para o refrão)
      if (band.hit.intro && steps === (band.meter?.C ?? 16)) { s.l = theHook.slice(0, bars); s.lead = hookKind === 'soprano' || hookKind === 'hum' ? band.hit.hookKind : hookKind; }
      else if (band.lead?.I) { s.lead = band.lead.I.kind; s.l = melody(band, prog, bars, steps, band.lead.I.rhythms, band.lead.I.up, rng); }
      if (next) s.fx = ['rise'];
    } else if (part === 'S') {
      s.lead = band.hit.solo === 'twin' ? 'twin' : band.hit.solo === 'synth' ? 'synth' : 'gtr';
      s.l = solo(band, prog, bars, steps, 24, band.hit.solo !== 'slow', rng);
      s.fx = ['boom'];
    } else {
      const own = band.lead?.[part];
      if (own) { s.lead = own.kind; s.l = melody(band, prog, bars, steps, own.rhythms, own.up, rng); }
      if (part === 'B' && band.hit.breakShout) s.sh = repeat(bars, (b) => pick(band.hit.breakShout!, b));
    }
    const pad = band.pad?.[part];
    if (pad) { s.pad = pad; s.ch = repeat(bars, (b) => prog[b % prog.length].name); }
    if (part === 'V') verses++;
    sections.push(s);
  });

  return { id, world: worldId, band: band.band, title, style: band.style, story: band.story, bpm, root, scale: band.scale, form: sections };
}
