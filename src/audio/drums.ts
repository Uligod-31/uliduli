// A bateria: cada peça é construída pelos seus modos de vibração (peles e pratos) mais o ruído do ataque.
// Há três versões de bombo, tarola, pratos pequenos e timbalões, para nunca soar «a metralhadora».
import { SR, envelope, filters, normalize } from './dsp';
import { sat } from './amps';
import { convolve } from './fft';
import { roomIR } from './instruments';
import { mulberry32 } from '../core/rng';

export type Drum = 'kick' | 'snare' | 'hat' | 'open' | 'crash' | 'ride' | 'china' | 'tom1' | 'tom2' | 'tom3' | 'war' | 'clank' | 'tick' | 'rise' | 'boom';
type Rng = () => number;

const size = (sec: number) => Math.round(sec * SR);
const noise = (n: number, rng: Rng) => { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = rng() * 2 - 1; return b; };
const decay = (b: Float32Array, rate: number, attack = 0) => { const k = Math.exp(-rate / SR); let e = 1; const a = size(attack); for (let i = 0; i < b.length; i++) { b[i] *= e * (i < a ? i / a : 1); e *= k; } return b; };
const add = (a: Float32Array, b: Float32Array, g = 1) => { for (let i = 0; i < Math.min(a.length, b.length); i++) a[i] += b[i] * g; return a; };
const drive = (b: Float32Array, k: number) => { normalize(b, 1); for (let i = 0; i < b.length; i++) b[i] = sat(b[i] * k); return b; };

/** Um modo de vibração: uma sinusoide que decai e que pode entrar mais aguda e assentar. */
function mode(out: Float32Array, f: number, amp: number, rate: number, from = 1, settle = 40, phase = 0) {
  let ph = phase, bend = from - 1, env = amp;
  const k = Math.exp(-rate / SR), kb = Math.exp(-settle / SR);
  for (let i = 0; i < out.length; i++) {
    ph += (f * (1 + bend)) / SR;
    out[i] += Math.sin(2 * Math.PI * ph) * env;
    env *= k; bend *= kb;
    if (env < 1e-5) break;
  }
  return out;
}

/** Prato: dezenas de parciais sem harmonia entre si, os agudos a morrer mais depressa, mais um sopro de ruído. */
function cymbal(sec: number, count: number, lo: number, hi: number, rate: number, tilt: number, wash: number, washHp: number, rng: Rng) {
  const n = size(sec), out = new Float32Array(n);
  for (let m = 0; m < count; m++) {
    const f = lo * Math.pow(hi / lo, Math.pow(rng(), 0.75)), a = (0.35 + rng()) * Math.pow(f / hi, tilt), w = (2 * Math.PI * f) / SR;
    const k = Math.exp((-rate * (0.55 + (f / hi) * 1.3) * (0.7 + rng() * 0.6)) / SR), ph = rng() * 6.283;
    let re = a * Math.cos(ph), im = a * Math.sin(ph);
    const cr = k * Math.cos(w), ci = k * Math.sin(w);
    for (let i = 0; i < n; i++) { out[i] += im; const t = re * cr - im * ci; im = re * ci + im * cr; re = t; }
  }
  normalize(out, 1);
  add(out, decay(filters(noise(n, rng), [['hp', washHp, 0.7]]), rate * 1.35), wash);
  add(out, decay(filters(noise(Math.min(n, size(0.02)), rng), [['hp', 4000]]), 260), wash * 0.9); // a baqueta
  return filters(out, [['hp', Math.max(220, lo * 0.8), 0.7], ['lp', 13500, 0.7], ['lp', 16000, 0.6]]);
}

function kick(rng: Rng) {
  const b = new Float32Array(size(0.45));
  mode(b, 49 + rng() * 2, 1, 7.5, 3.3, 34);
  mode(b, 52, 0.14, 7, 1, 1, 0.25);
  mode(b, 94 + rng() * 5, 0.35, 28);
  add(b, decay(filters(noise(size(0.02), rng), [['bp', 3400 + rng() * 500, 0.9]]), 320), 0.9);
  add(b, decay(filters(noise(size(0.008), rng), [['hp', 1600], ['lp', 7000]]), 500), 0.35);
  drive(b, 2.1);
  return filters(b, [['hp', 42, 0.8], ['peak', 110, 1, 2], ['peak', 340, 0.9, -6], ['peak', 3800, 0.9, 4], ['lp', 9000, 0.7]]);
}

function snare(rng: Rng) {
  const n = size(0.5), b = new Float32Array(n);
  mode(b, 188 + rng() * 6, 1, 21, 1.35, 70);
  mode(b, 284 + rng() * 9, 0.5, 27, 1.2, 80, 0.3);
  mode(b, 405 + rng() * 14, 0.28, 36, 1, 1, 0.6);
  add(b, decay(filters(noise(n, rng), [['hp', 1300, 0.7], ['peak', 4400, 0.7, 7], ['lp', 10500, 0.7]]), 14.5, 0.0015), 0.8);
  add(b, decay(filters(noise(size(0.06), rng), [['hp', 5200], ['lp', 11000]]), 75), 0.42);
  add(b, decay(filters(noise(n, rng), [['bp', 2100, 0.8]]), 9), 0.22); // o chiar das esteiras
  drive(b, 2.2);
  return filters(b, [['hp', 110, 0.7], ['peak', 200, 1, 3], ['peak', 700, 1, -3], ['lp', 12000, 0.7]]);
}

function tom(f: number, rng: Rng) {
  const b = new Float32Array(size(0.8));
  for (const [r, a] of [[1, 1], [1.59, 0.45], [2.14, 0.26], [2.3, 0.2], [2.65, 0.12]]) mode(b, f * r * (1 + (rng() - 0.5) * 0.01), a, 5.5 * (0.5 + r * 0.75), 1.22, 38, rng());
  add(b, decay(filters(noise(size(0.05), rng), [['bp', f * 11, 0.7]]), 90), 0.8);
  drive(b, 1.5);
  return filters(b, [['hp', 50, 0.7], ['peak', 400, 1, -3], ['peak', 3500, 1, 3]]);
}

let cache: Record<Drum, Float32Array[]> | undefined;

/** A bateria completa (calculada uma só vez por sessão). */
export function drumKit(): Record<Drum, Float32Array[]> {
  if (cache) return cache;
  const rng = mulberry32(20260);
  const done = (b: Float32Array) => envelope(normalize(b, 1), 0.0003, 0.012);
  const [booth] = roomIR(0.24, 0.006, 9000, 2600, 11, SR);
  /** a peça «na sala»: soma-lhe a reverberação curta, na dose pedida */
  const inRoom = (b: Float32Array, amount: number) => {
    const long = new Float32Array(b.length + booth.length);
    long.set(done(b));
    const wet = convolve(long, booth)[0];
    for (let i = 0; i < long.length; i++) long[i] += wet[i] * amount;
    return long;
  };
  const three = (make: () => Float32Array, amount: number) => [inRoom(make(), amount), inRoom(make(), amount), inRoom(make(), amount)];

  const crash = () => add(cymbal(2.6, 130, 330, 13500, 1.5, 0.1, 0.55, 3200, rng), cymbal(1.4, 50, 2500, 14000, 3.2, 0, 0.5, 6000, rng), 0.5);
  const ride = () => {
    const b = cymbal(1.8, 60, 450, 9000, 2.1, 0.2, 0.08, 5000, rng);
    for (const [f, a] of [[2960, 0.3], [4110, 0.22], [5380, 0.16], [880, 0.12]]) mode(b, f, a, 3.4);
    return b;
  };
  const war = () => {
    const b = new Float32Array(size(1.4));
    mode(b, 52, 1, 3.2, 2.2, 26); mode(b, 83, 0.55, 5, 1.3, 30, 0.2); mode(b, 118, 0.3, 8, 1, 1, 0.4);
    add(b, decay(filters(noise(b.length, rng), [['lp', 560, 0.8]]), 15), 1.1);
    add(b, decay(filters(noise(size(0.03), rng), [['bp', 1800, 0.8]]), 160), 0.5);
    return drive(b, 1.6);
  };
  const clank = () => {
    const b = new Float32Array(size(0.7));
    for (const [k, f] of [523, 771, 1093, 1347, 1939, 2711, 3517, 4231].entries()) mode(b, f * (1 + rng() * 0.004), 1 / (1 + k * 0.3), 8 + k * 2.4, 1, 1, rng());
    add(b, decay(filters(noise(b.length, rng), [['hp', 2600]]), 85), 1.4);
    return drive(b, 1.8);
  };
  const rise = () => { const c = crash().slice(0, size(1.5)); c.reverse(); for (let i = 0; i < c.length; i++) c[i] *= Math.pow(i / c.length, 1.8); return c; };
  const boom = () => { const b = new Float32Array(size(1.8)); mode(b, 34, 1, 2.1, 2.6, 9); mode(b, 68, 0.3, 4, 1.8, 14); add(b, decay(filters(noise(b.length, rng), [['lp', 240]]), 6), 0.7); return drive(b, 1.5); };

  cache = {
    kick: three(() => kick(rng), 0.07),
    snare: three(() => snare(rng), 0.42),
    hat: three(() => cymbal(0.14, 40, 3200, 14500, 42, 0.2, 0.75, 7200, rng), 0.1),
    open: [inRoom(cymbal(0.7, 60, 2400, 14000, 6.5, 0.15, 0.6, 6500, rng), 0.12)],
    crash: [done(crash()), done(crash())],
    ride: [done(ride()), done(ride())],
    china: [inRoom(drive(cymbal(1.2, 80, 260, 8500, 4.2, -0.15, 0.6, 1800, rng), 2.8), 0.15)],
    tom1: three(() => tom(158, rng), 0.3), tom2: three(() => tom(112, rng), 0.3), tom3: three(() => tom(78, rng), 0.3),
    war: three(war, 0.28),
    clank: [inRoom(clank(), 0.25), inRoom(clank(), 0.25)],
    tick: three(() => decay(filters(noise(size(0.035), rng), [['bp', 3800 + rng() * 900, 3]]), 190), 0.12),
    rise: [done(rise())],
    boom: [done(boom())],
  };
  return cache;
}
