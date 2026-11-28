// A mesa de mistura: lê uma música (padrões por compasso), toca-a e devolve um loop estéreo sem costuras.
import { mulberry32 } from '../core/rng';
import { SR, Bus, bus, filters, midiHz, mix, place } from './dsp';
import { Cab, Tone, amp, bassNote, cabOf, cabinet, cleanAmp, pluck, sat } from './amps';
import { Drum, drumKit } from './drums';
import { Vowel, bell, harp, piano, pingPong, reverb, shout, strings, synth, voice } from './instruments';

export type LeadKind = 'gtr' | 'twin' | 'clean' | 'soprano' | 'hum' | 'bell' | 'synth' | 'harp';
export type ArpKind = 'piano' | 'harp' | 'synth';
export type PadKind = 'choir' | 'men' | 'strings' | 'both';
/** k bombo, s tarola, h prato fechado, o aberto, c ataque, r condução, z china, t timbalões (1-3), w tambor de guerra, x bigorna, i tique */
export type DrumKey = 'k' | 's' | 'h' | 'o' | 'c' | 'r' | 'z' | 't' | 'w' | 'x' | 'i';

export interface Section {
  /** número de compassos */
  n: number;
  /** passos por compasso (16 = 4/4; 14 = 7/8; 12 = 6/8) */
  steps?: number;
  /** guitarra de ritmo: «0m» abafada, «0o» acorde aberto, «0n» nota; «-» prolonga; «.» pausa */
  g?: string[];
  tone?: Tone;
  /** baixo próprio; sem isto segue a guitarra; false cala-o */
  bass?: string[] | false;
  /** melodia */
  l?: string[];
  lead?: LeadKind;
  /** arpejos */
  p?: string[];
  /** instrumento dos arpejos (piano, se não se disser) */
  arp?: ArpKind;
  /** acordes do acompanhamento: um ou dois por compasso («0m», «8M», «5s») */
  ch?: string[];
  pad?: PadKind;
  d?: Partial<Record<DrumKey, string[]>>;
  /** gritos de banda: um padrão por compasso, «x» = grito */
  sh?: string[];
  /** «rise»: prato ao contrário a anunciar a secção; «boom»: pancada grave quando entra */
  fx?: ('rise' | 'boom')[];
}

export interface Song {
  id: string; world: string; band: string; title: string; style: string; story: string;
  bpm: number;
  /** nota MIDI da corda mais grave: os números das partituras são meios-tons acima dela */
  root: number;
  form: Section[];
  /** escala (meios-tons) para a segunda guitarra das duplas */
  scale?: number[];
}

export interface Rendered { l: Float32Array; r: Float32Array; sampleRate: number; seconds: number; kicks: number[] }

interface Note { at: number; len: number; semi: number; mark: string }

const MINOR = [0, 2, 3, 5, 7, 8, 10];
/** a segunda voz da dupla de guitarras: uma terceira abaixo, dentro da escala da música */
const third = (semi: number, scale: number[]) => {
  const oct = Math.floor(semi / 12), pc = semi - oct * 12;
  let deg = 0;
  for (let i = 0; i < scale.length; i++) if (scale[i] <= pc) deg = i;
  const d = deg - 2;
  return (oct + Math.floor(d / scale.length)) * 12 + scale[(d + scale.length) % scale.length];
};

function tokens(bar: string, steps: number, where: string): string[] {
  const t = bar.trim().split(/\s+/);
  if (t.length !== steps) throw new Error(`${where}: compasso com ${t.length} passos em vez de ${steps}: "${bar}"`);
  return t;
}

/** Os compassos da música, um a um: onde começam e quantos passos têm. */
function barsOf(song: Song) {
  const list: { s: Section; si: number; b: number; start: number; steps: number }[] = [];
  let start = 0;
  for (const [si, s] of song.form.entries()) {
    for (let b = 0; b < s.n; b++) { const steps = s.steps ?? 16; list.push({ s, si, b, start, steps }); start += steps; }
  }
  return { list, steps: start };
}

/** Lê uma pista inteira (todas as secções) e junta as notas prolongadas, mesmo entre compassos. */
function track(song: Song, key: 'g' | 'l' | 'p' | 'bass', keep: (s: Section) => boolean = () => true): Note[] {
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

/** a que secção pertence cada passo */
const sectionAt = (song: Song) => { const map: Section[] = []; for (const { s, start, steps } of barsOf(song).list) for (let i = 0; i < steps; i++) map[start + i] = s; return map; };

/** volume, posição e envio para a sala grande (a sala curta já vem em cada peça) */
const DRUMS: Record<DrumKey, { s: Drum; gain: number; pan: number; hall: number }> = {
  k: { s: 'kick', gain: 0.62, pan: 0, hall: 0 }, s: { s: 'snare', gain: 0.52, pan: 0.03, hall: 0.16 },
  h: { s: 'hat', gain: 0.12, pan: 0.4, hall: 0 }, o: { s: 'open', gain: 0.12, pan: 0.4, hall: 0.03 },
  c: { s: 'crash', gain: 0.17, pan: -0.5, hall: 0.1 }, r: { s: 'ride', gain: 0.13, pan: 0.52, hall: 0.04 },
  z: { s: 'china', gain: 0.17, pan: 0.48, hall: 0.06 }, t: { s: 'tom2', gain: 0.46, pan: 0, hall: 0.12 },
  w: { s: 'war', gain: 0.34, pan: -0.08, hall: 0.3 }, x: { s: 'clank', gain: 0.18, pan: -0.38, hall: 0.22 },
  i: { s: 'tick', gain: 0.16, pan: 0.62, hall: 0.06 },
};

/** Compressão em paralelo: uma cópia muito esmagada por baixo da bateria dá-lhe corpo sem lhe tirar o ataque. */
function glueDrums(b: Bus) {
  const att = 1 - Math.exp(-1 / (0.004 * SR)), rel = 1 - Math.exp(-1 / (0.09 * SR)), thr = 0.09;
  let env = 0;
  for (let i = 0; i < b.l.length; i++) {
    const x = Math.max(Math.abs(b.l[i]), Math.abs(b.r[i]));
    env += (x > env ? att : rel) * (x - env);
    const wet = env > thr ? (thr / env) ** 0.75 : 1, g = 1 + wet * 0.75;
    b.l[i] = sat(b.l[i] * g * 0.8) / 0.8; b.r[i] = sat(b.r[i] * g * 0.8) / 0.8;
  }
}

/** Toca a música por etapas (o gerador deixa o ecrã respirar entre elas). `soft` baixa um pouco a introdução avulsa. */
export function* renderSteps(song: Song, soft = false): Generator<string, Rendered> {
  const rng = mulberry32([...song.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0);
  const step = 60 / song.bpm / 4, map = sectionAt(song), grid = barsOf(song), steps = grid.steps;
  const loop = Math.round(steps * step * SR), total = loop + Math.round(2.4 * SR);
  const pos = (st: number) => Math.round(st * step * SR), span = (n: Note) => pos(n.at + n.len) - pos(n.at);
  const dry = bus(total), drums = bus(total), send = bus(total), echo = new Float32Array(total);
  const made = new Map<string, Float32Array>();
  const once = (key: string, make: () => Float32Array) => { let v = made.get(key); if (!v) made.set(key, (v = make())); return v; };
  const kicks: number[] = [];

  // ── guitarras de ritmo: duas gravações independentes; cada lado passa pela sua coluna ──
  yield 'guitarras';
  const riff = track(song, 'g');
  const tones = [...new Set(song.form.filter((s) => s.g).map((s) => s.tone ?? 'metal'))];
  const stacks = new Map<Cab, Bus>();
  for (const tone of tones) {
    for (const take of [0, 1]) {
      const di = new Float32Array(total);
      for (const n of riff) {
        if ((map[n.at].tone ?? 'metal') !== tone) continue;
        const palm = n.mark === 'm', chord = n.mark === 'o' ? [0, 7, 12] : palm ? [0, 7] : [0];
        const accent = n.at % 4 === 0 ? 1 : 0.86;
        chord.forEach((iv, k) => {
          const cents = (take ? 3 : -3) + (rng() - 0.5) * 4;
          const at = pos(n.at) + Math.round((rng() * 0.007 + k * 0.0022) * SR);
          const len = tone === 'clean' ? span(n) + pos(4) : palm ? Math.min(span(n), Math.round((0.13 + step * 0.4) * SR)) : span(n);
          pluck(di, at, { f: midiHz(song.root + n.semi + iv) * Math.pow(2, cents / 1200), len, vel: (0.85 + rng() * 0.15) * accent * (k ? 0.8 : 1), t60: palm ? 0.24 : tone === 'clean' ? 3 : 5, damp: palm ? 0.52 : tone === 'clean' ? 0.14 : 0.22, vibrato: !palm && n.len >= 12 ? 0.003 : undefined }, rng);
        });
      }
      if (tone === 'clean') {
        const sound = cleanAmp(di, take * 2.2);
        place(dry, sound, 0, 0.34, take ? 0.75 : -0.75);
        place(send, sound, 0, 0.2, take ? 0.5 : -0.5);
        continue;
      }
      const sound = amp(di, tone), cab = cabOf(tone);
      let stack = stacks.get(cab);
      if (!stack) stacks.set(cab, (stack = bus(total)));
      mix(take ? stack.r : stack.l, sound, 0, 1);
    }
  }
  yield 'colunas';
  for (const [cab, stack] of stacks) {
    const [l, r] = cabinet(stack.l, stack.r, cab);
    mix(dry.l, l, 0, 0.5); mix(dry.r, r, 0, 0.5);
    mix(send.l, l, 0, 0.035); mix(send.r, r, 0, 0.035);
  }

  // ── baixo ──
  yield 'baixo';
  const own = track(song, 'bass', (s) => Array.isArray(s.bass));
  const followed = riff.filter((n) => map[n.at].bass === undefined);
  const low = new Float32Array(total);
  for (const n of [...followed, ...own]) {
    const midi = song.root + n.semi - (song.root > 37 ? 12 : 0);
    const len = n.mark === 'm' ? Math.min(span(n), Math.round(0.24 * SR)) : span(n);
    mix(low, once(`b${midi}:${len}`, () => bassNote(midiHz(midi), len, 0.9, rng)), pos(n.at), n.at % 4 === 0 ? 1 : 0.9);
  }
  place(dry, low, 0, 0.17);

  // ── bateria ──
  yield 'bateria';
  const kit = drumKit();
  let crashSide = 1;
  const turn: Partial<Record<Drum, number>> = {};
  for (const { s, b, start, steps: size } of grid.list) {
    for (const [key, patterns] of Object.entries(s.d ?? {}) as [DrumKey, string[]][]) {
      const line = patterns[b % patterns.length].replace(/\s+/g, '');
      if (line.length !== size) throw new Error(`${song.id}: bateria ${key} com ${line.length} passos em vez de ${size}: "${line}"`);
      const cfg = DRUMS[key];
      for (let i = 0; i < size; i++) {
        const c = line[i];
        if (c === '.') continue;
        const drum: Drum = key === 't' ? (`tom${c}` as Drum) : cfg.s;
        const takes = kit[drum];
        if (!takes) throw new Error(`${song.id}: batida desconhecida ${key} "${c}"`);
        // acentos e mão fraca: o prato fechado alterna, como um baterista
        const hand = key === 'h' || key === 'r' ? (i % 4 === 0 ? 1.1 : i % 2 === 0 ? 0.85 : 0.7) : 1;
        const vel = (c === 'X' ? 1.18 : c === 'o' ? 0.38 : 0.92) * hand;
        const sample = takes[(turn[drum] = ((turn[drum] ?? 0) + 1) % takes.length)];
        const at = Math.max(0, pos(start + i) + Math.round((rng() - 0.5) * 0.004 * SR));
        const pan = key === 'c' ? 0.5 * (crashSide = -crashSide) : key === 't' ? (2 - Number(c)) * -0.45 : cfg.pan;
        const g = cfg.gain * vel * (0.92 + rng() * 0.1);
        place(drums, sample, at, g, pan);
        if (cfg.hall) place(send, sample, at, g * cfg.hall, pan);
        if (key === 'k' || key === 'w') kicks.push((start + i) * step);
      }
    }
  }

  // ── gritos de banda, pratos ao contrário e pancadas graves ──
  const shouts = [shout(mulberry32(31), 'eh'), shout(mulberry32(57), 'eh')];
  let shouted = 0, previous = -1;
  for (const { s, si, b, start, steps: size } of grid.list) {
    if (s.sh) {
      const line = s.sh[b % s.sh.length];
      for (let i = 0; i < size; i++) if (line[i] === 'x') { const v = shouts[shouted++ % 2]; place(dry, v, pos(start + i), 0.2, 0); place(send, v, pos(start + i), 0.14, 0); }
    }
    if (si !== previous) {
      previous = si;
      if (s.fx?.includes('boom')) place(drums, kit.boom[0], pos(start), 0.17, 0);
      if (s.fx?.includes('rise')) { const v = kit.rise[0], at = pos(start) - v.length, from = at < 0 ? at + loop : at; place(dry, v, from, 0.15, 0); }
    }
  }

  // ── acompanhamento: coro e cordas ──
  yield 'coros';
  for (const { s, b, start, steps: size } of grid.list) {
    if (!s.ch || !s.pad) continue;
    const parts = s.ch[b % s.ch.length].trim().split(/\s+/);
    parts.forEach((name, k) => {
      const m = /^(-?\d+)([mMs5])$/.exec(name);
      if (!m) throw new Error(`${song.id}: acorde desconhecido "${name}"`);
      const notes = ({ m: [0, 3, 7], M: [0, 4, 7], s: [0, 5, 7], '5': [0, 7, 12] } as Record<string, number[]>)[m[2]].map((iv) => Number(m[1]) + iv);
      const at = pos(start + Math.round((k * size) / parts.length)), len = pos(Math.round(size / parts.length));
      notes.forEach((semi, j) => {
        const pan = [-0.6, 0, 0.6][j];
        const sing = (vowel: Vowel, up: number, g: number) => { const v = once(`c${vowel}${semi + up}:${len}`, () => voice(midiHz(song.root + semi + up), len, vowel, { throats: 5, attack: 0.18, release: 0.45 }, rng)); place(dry, v, at, g, pan); place(send, v, at, g * 1.1, -pan); };
        if (s.pad === 'choir' || s.pad === 'both') sing('ah', 24, 0.05);
        if (s.pad === 'men') sing('oh', 12, 0.07);
        if (s.pad === 'strings' || s.pad === 'both') { const up = j === 0 ? 12 : 24, v = once(`s${semi + up}:${len}`, () => strings(midiHz(song.root + semi + up), len, rng)); place(dry, v, at, 0.07, pan); place(send, v, at, 0.07, pan); }
      });
    });
  }

  // ── arpejos: piano, harpa ou sintetizador ──
  yield 'melodias';
  for (const n of track(song, 'p')) {
    const inst = map[n.at].arp ?? 'piano', vel = n.at % 8 === 0 ? 0.9 : 0.7, f = midiHz(song.root + n.semi), pan = Math.max(-0.55, Math.min(0.55, (n.semi - 30) / 28));
    const v = once(`${inst}${n.semi}:${span(n)}:${vel}`, () => (inst === 'harp' ? harp(f, span(n), rng) : inst === 'synth' ? synth(f, span(n), rng) : piano(f, span(n), vel, rng)));
    const g = inst === 'harp' ? 0.19 : inst === 'synth' ? 0.12 : 0.28;
    place(dry, v, pos(n.at), g * (inst === 'piano' ? 1 : vel), pan); place(send, v, pos(n.at), g * 0.4, pan);
    if (inst !== 'piano') mix(echo, v, pos(n.at), g * 0.18);
  }

  // ── melodia principal ──
  const lead = track(song, 'l');
  const kind = (n: Note) => map[n.at].lead ?? 'gtr';
  const solo = bus(total);
  let soloed = false;
  for (const take of [0, 1]) {
    const di = new Float32Array(total);
    let any = false, end = -9;
    for (const n of lead) {
      const k = kind(n);
      if (!(k === 'twin' || (k === 'gtr' && take === 0))) continue;
      any = true;
      const semi = take ? third(n.semi, song.scale ?? MINOR) : n.semi;
      // depois de uma pausa, a nota entra a deslizar; as longas ganham vibrato
      pluck(di, pos(n.at) + Math.round(rng() * 0.005 * SR), { f: midiHz(song.root + semi), len: span(n), vel: 0.9, t60: 9, damp: 0.16, vibrato: n.len >= 4 ? 0.009 : 0.002, slide: n.at > end + 1 && n.len >= 3 ? 2 : undefined, pickup: 0.4 }, rng);
      end = n.at + n.len;
    }
    if (!any) continue;
    soloed = true;
    const sound = amp(di, 'lead'), twin = lead.some((n) => kind(n) === 'twin');
    place(solo, sound, 0, 0.7, twin ? (take ? 0.45 : -0.45) : 0.05);
  }
  if (soloed) {
    const [l, r] = cabinet(solo.l, solo.r, 'open');
    mix(dry.l, l, 0, 0.27); mix(dry.r, r, 0, 0.27);
    mix(send.l, l, 0, 0.05); mix(send.r, r, 0, 0.05);
    for (let i = 0; i < total; i++) echo[i] += (l[i] + r[i]) * 0.04;
  }
  const clear = lead.filter((n) => kind(n) === 'clean');
  if (clear.length) {
    const di = new Float32Array(total);
    for (const n of clear) pluck(di, pos(n.at), { f: midiHz(song.root + n.semi), len: span(n) + pos(2), vel: 0.9, t60: 4, damp: 0.1, vibrato: n.len >= 6 ? 0.005 : 0 }, rng);
    const sound = cleanAmp(di, 1);
    place(dry, sound, 0, 0.5, 0.1); place(send, sound, 0, 0.3, -0.1); mix(echo, sound, 0, 0.14);
  }
  for (const n of lead) {
    const k = kind(n), at = pos(n.at);
    if (k === 'soprano' || k === 'hum') {
      const soprano = k === 'soprano';
      const v = voice(midiHz(song.root + n.semi), span(n), soprano ? 'ah' : 'oh', { throats: soprano ? 2 : 4, attack: soprano ? 0.08 : 0.06, release: 0.26, vibrato: soprano ? 0.015 : 0.007 }, rng);
      place(dry, v, at, soprano ? 0.15 : 0.17, 0); place(send, v, at, soprano ? 0.24 : 0.14, 0); mix(echo, v, at, 0.035);
    } else if (k === 'synth' || k === 'harp') {
      const v = (k === 'synth' ? synth : harp)(midiHz(song.root + n.semi), span(n), rng);
      place(dry, v, at, 0.16, -0.12); place(send, v, at, 0.08, 0.2); mix(echo, v, at, 0.055);
    } else if (k === 'bell') {
      const v = bell(midiHz(song.root + n.semi), span(n));
      place(dry, v, at, 0.095, 0.25); place(send, v, at, 0.1, -0.25); mix(echo, v, at, 0.03);
    }
  }

  // ── efeitos e mistura final ──
  yield 'sala';
  const hall = reverb(send), rep = pingPong(echo, step * 3);
  glueDrums(drums);
  for (const [out, kitBus, h, e] of [[dry.l, drums.l, hall.l, rep.l], [dry.r, drums.r, hall.r, rep.r]]) for (let i = 0; i < total; i++) out[i] += kitBus[i] + h[i] * 0.75 + e[i];
  // a cauda (reverberação, pratos) volta ao princípio: o loop não tem costura
  for (const c of [dry.l, dry.r]) for (let i = loop; i < total; i++) c[i - loop] += c[i];

  yield 'masterização';
  const out = master({ l: dry.l.slice(0, loop), r: dry.r.slice(0, loop) }, soft ? 0.17 : 0.205);
  return { l: out.l, r: out.r, sampleRate: SR, seconds: loop / SR, kicks: kicks.sort((a, b) => a - b) };
}

/** Cola a mistura: equilíbrio, compressor de barramento, volume igual entre músicas e limitador que olha em frente. */
function master(b: Bus, loud: number): Bus {
  const n = b.l.length, lead = Math.min(n, 16384);
  for (const c of [b.l, b.r]) {
    const around = new Float32Array(n + lead);
    around.set(c.subarray(n - lead)); around.set(c, lead);
    filters(around, [['hp', 44, 0.7], ['hp', 36, 0.7], ['ls', 110, 0.7, -3.5], ['peak', 300, 0.9, -1.5], ['peak', 1900, 0.8, 0.5], ['peak', 5200, 0.7, 1], ['hs', 8000, 0.7, 3]]);
    c.set(around.subarray(lead));
  }
  const level = () => { let q = 0; for (let i = 0; i < n; i++) q += (b.l[i] ** 2 + b.r[i] ** 2) / 2; return Math.sqrt(q / n) || 1; };
  const gain = (g: number) => { for (let i = 0; i < n; i++) { b.l[i] *= g; b.r[i] *= g; } };
  gain(0.19 / level());
  // compressor suave que cola os instrumentos; já vem embalado do fim do loop
  const att = 1 - Math.exp(-1 / (0.018 * SR)), rel = 1 - Math.exp(-1 / (0.16 * SR)), thr = 0.3;
  let env = 0;
  const follow = (i: number) => { const x = Math.max(Math.abs(b.l[i]), Math.abs(b.r[i])); env += (x > env ? att : rel) * (x - env); };
  for (let i = Math.max(0, n - SR); i < n; i++) follow(i);
  for (let i = 0; i < n; i++) { follow(i); if (env > thr) { const g = (env / thr) ** -0.35; b.l[i] *= g; b.r[i] *= g; } }
  gain(loud / level());
  // limitador: vê o pico 3 ms antes de ele chegar e baixa o volume sem o cortar
  const ceil = 0.92, ahead = Math.round(0.003 * SR), need = new Float32Array(n), low = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = Math.max(Math.abs(b.l[i]), Math.abs(b.r[i])); need[i] = x > ceil ? ceil / x : 1; }
  const queue = new Int32Array(n + ahead + 1);
  let head = 0, tail = 0;
  const at = (i: number) => need[i % n];
  for (let i = 0; i < n + ahead; i++) {
    while (tail > head && at(queue[tail - 1]) >= at(i)) tail--;
    queue[tail++] = i;
    const j = i - ahead;
    if (j >= 0) { while (queue[head] < j) head++; low[j] = at(queue[head]); }
  }
  const back = 1 - Math.exp(-1 / (0.08 * SR));
  let sum = 0, g = 1;
  for (let i = -ahead; i < 0; i++) sum += low[(i + n) % n];
  for (let i = 0; i < n; i++) {
    sum += low[i] - low[(i - ahead + n) % n];
    const want = sum / ahead;
    g = want < g ? want : g + (want - g) * back;
    b.l[i] = Math.max(-0.97, Math.min(0.97, b.l[i] * g)); b.r[i] = Math.max(-0.97, Math.min(0.97, b.r[i] * g));
  }
  return b;
}

export function renderSong(song: Song, soft = false): Rendered {
  const g = renderSteps(song, soft);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
