// Vozes, coros, gritos de banda, cordas, teclas, e as salas (reverberação por convolução) e o eco.
import { SR, Biquad, Bus, addSaw, envelope, filters, mix, normalize } from './dsp';
import { pluck, sat } from './amps';
import { convolve } from './fft';
import { mulberry32 } from '../core/rng';

type Rng = () => number;
const noise = (n: number, rng: Rng) => { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = rng() * 2 - 1; return b; };

// ───────────────────────── Vozes ─────────────────────────
export type Vowel = 'ah' | 'oh' | 'oo' | 'eh';
/** formantes: frequência, largura (Hz), nível (dB) */
type Formants = [number, number, number][];
const HIGH: Record<Vowel, Formants> = {
  ah: [[820, 90, 0], [1180, 100, -5], [2900, 140, -22], [3900, 160, -18], [4950, 220, -36]],
  eh: [[560, 80, 0], [2000, 110, -12], [2850, 140, -20], [3900, 160, -26], [4950, 220, -40]],
  oh: [[470, 80, 0], [840, 90, -8], [2830, 130, -24], [3800, 150, -28], [4950, 220, -42]],
  oo: [[360, 70, 0], [700, 80, -16], [2700, 150, -32], [3800, 160, -36], [4950, 220, -48]],
};
const LOW: Record<Vowel, Formants> = {
  ah: [[640, 80, 0], [1060, 90, -6], [2450, 130, -14], [2900, 150, -16], [3400, 200, -28]],
  eh: [[460, 70, 0], [1650, 100, -12], [2400, 120, -16], [2900, 150, -20], [3400, 200, -30]],
  oh: [[410, 60, 0], [780, 80, -9], [2400, 120, -18], [2800, 140, -20], [3200, 180, -32]],
  oo: [[330, 55, 0], [620, 70, -18], [2350, 120, -26], [2750, 140, -28], [3200, 180, -40]],
};

function throat(src: Float32Array, f: number, vowel: Vowel): Float32Array {
  const out = new Float32Array(src.length), table = f > 250 ? HIGH : LOW;
  for (const [fr, bw, db] of table[vowel]) {
    const centre = Math.max(fr, f * 1.04), bp = new Biquad('bp', centre, centre / Math.max(bw, f * 0.28)), g = Math.pow(10, db / 20);
    for (let i = 0; i < src.length; i++) out[i] += bp.tick(src[i]) * g;
  }
  const body = new Biquad('lp', Math.max(420, f * 1.6), 0.7);
  for (let i = 0; i < src.length; i++) out[i] += body.tick(src[i]) * 0.09;
  return out;
}

/** Voz sintética: várias «gargantas» desafinadas e atrasadas entre si, com sopro e vibrato irregular. */
export function voice(f: number, len: number, vowel: Vowel, o: { throats?: number; attack?: number; release?: number; vibrato?: number }, rng: Rng): Float32Array {
  const throats = o.throats ?? 3, tail = Math.round((o.release ?? 0.25) * SR), n = len + tail, src = new Float32Array(n);
  for (let k = 0; k < throats; k++) {
    const cents = (k - (throats - 1) / 2) * 6.5 + (rng() - 0.5) * 7, one = new Float32Array(n);
    addSaw(one, f * Math.pow(2, cents / 1200), 1 / throats, rng(), 4.9 + rng() * 1.1, (o.vibrato ?? 0.009) * (0.7 + rng() * 0.6), 0.14 + rng() * 0.16);
    mix(src, one, throats > 3 ? Math.round(rng() * 0.045 * SR) : 0);
  }
  // a garganta humana tira brilho à vibração das cordas vocais; o sopro dá-lhe ar
  const tilt = new Biquad('lp', Math.max(1100, f * 2.6), 0.55);
  const breath = filters(noise(n, rng), [['hp', 1500], ['lp', 6500]]);
  for (let i = 0; i < n; i++) src[i] = tilt.tick(src[i]) + breath[i] * 0.022;
  const out = normalize(throat(src, f, vowel), 0.75);
  return envelope(out, o.attack ?? 0.09, tail / SR);
}

/** Grito de banda («hey!»): um grupo de vozes curtas que caem de tom. */
export function shout(rng: Rng, vowel: Vowel = 'eh'): Float32Array {
  const n = Math.round(0.34 * SR), out = new Float32Array(n);
  for (let k = 0; k < 7; k++) {
    const f0 = 150 + rng() * 130, src = new Float32Array(n);
    let ph = rng();
    for (let i = 0; i < n; i++) { ph += (f0 * (1.12 - 0.2 * (i / n))) / SR; if (ph >= 1) ph -= 1; src[i] = sat((2 * ph - 1) * 1.8) + (rng() * 2 - 1) * (i < 1600 ? 0.9 : 0.14); }
    mix(out, throat(src, f0, k % 3 ? vowel : 'ah'), Math.round(rng() * 0.018 * SR), 0.3);
  }
  normalize(out, 1);
  for (let i = 0; i < n; i++) out[i] = sat(out[i] * 1.8) * Math.min(1, i / 300) * Math.pow(1 - i / n, 1.2);
  return filters(out, [['hp', 220], ['peak', 2600, 0.8, 4]]);
}

// ───────────────────────── Cordas, teclas e sinos ─────────────────────────
/** Naipe de cordas. */
export function strings(f: number, len: number, rng: Rng): Float32Array {
  const tail = Math.round(0.7 * SR), out = new Float32Array(len + tail);
  for (const c of [-14, -8, -2, 3, 9, 15]) addSaw(out, f * Math.pow(2, c / 1200), 0.17, rng(), 4.6 + rng() * 1.4, 0.0045, 0.2 + rng() * 0.2);
  filters(out, [['hp', 150], ['lp', 4200, 0.6], ['peak', 900, 0.8, -2], ['peak', 2700, 1, 2]]);
  return envelope(out, 0.3, tail / SR);
}

/** Piano: parciais ligeiramente inarmónicos, cada um um fasor que roda e encolhe, mais o toque do martelo. */
export function piano(f: number, len: number, vel: number, rng: Rng): Float32Array {
  const n = len + Math.round(1.1 * SR), out = new Float32Array(n);
  for (let k = 1; k <= 12; k++) {
    const fk = f * k * Math.sqrt(1 + 0.0004 * k * k);
    if (fk > SR * 0.45) break;
    const rate = 0.7 + k * 0.5 + f / 1000;
    for (const det of [0.9993, 1.0007]) {
      const w = (2 * Math.PI * fk * det) / SR, ph = rng() * 0.6, a = (0.5 * vel) / Math.pow(k, 1.35 + (1 - vel) * 0.5);
      let re = a * Math.cos(ph), im = a * Math.sin(ph);
      let shrink = Math.exp(-rate / SR), cr = shrink * Math.cos(w), ci = shrink * Math.sin(w);
      for (let i = 0; i < n; i++) {
        if (i === len) { shrink = Math.exp(-(rate + 5) / SR); cr = shrink * Math.cos(w); ci = shrink * Math.sin(w); } // abafador
        out[i] += im;
        const t = re * cr - im * ci; im = re * ci + im * cr; re = t;
      }
    }
  }
  const hammer = noise(Math.round(0.025 * SR), rng);
  filters(hammer, [['bp', Math.min(5500, f * 5), 0.8]]);
  for (let i = 0; i < hammer.length; i++) out[i] += hammer[i] * vel * 0.3 * (1 - i / hammer.length);
  return envelope(filters(out, [['peak', 220, 0.9, 2], ['peak', 2800, 0.8, 2]]), 0.0015, 0.05);
}

/** Sino (modulação de frequência). */
export function bell(f: number, len: number): Float32Array {
  const n = len + Math.round(1.4 * SR), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR, m = 2.6 * Math.exp(-t * 3.5) * Math.sin(2 * Math.PI * f * 3.51 * t);
    out[i] = (Math.sin(2 * Math.PI * f * t + m) + 0.35 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 4)) * Math.exp(-t * 2.2);
  }
  return envelope(out, 0.002, 0.2);
}

/** Sintetizador: três serras abertas e uma quadrada grave, com um filtro ressonante que fecha. */
export function synth(f: number, len: number, rng: Rng): Float32Array {
  const n = len + Math.round(0.14 * SR), out = new Float32Array(n);
  addSaw(out, f * 1.006, 0.3, rng()); addSaw(out, f, 0.3, rng()); addSaw(out, f * 0.994, 0.3, rng());
  let ph = 0, a = 0, b = 0, k = 0;
  for (let i = 0; i < n; i++) {
    ph += f / 2 / SR; if (ph >= 1) ph -= 1;
    if ((i & 31) === 0) k = 1 - Math.exp((-2 * Math.PI * (650 + 6200 * Math.exp((-i / SR) * 8))) / SR);
    const x = out[i] + (ph < 0.5 ? 0.2 : -0.2) - 0.85 * (b - a);
    a += k * (x - a); b += k * (a - b);
    out[i] = b;
  }
  return envelope(out, 0.004, 0.12);
}

/** Corda beliscada e brilhante (harpa, cravo). */
export function harp(f: number, len: number, rng: Rng): Float32Array {
  const out = new Float32Array(len + Math.round(0.9 * SR));
  pluck(out, 0, { f, len: out.length, vel: 1, t60: 1.8, damp: 0.07, pickup: 0.2 }, rng);
  normalize(out, 0.7);
  return envelope(filters(out, [['hp', 160], ['peak', 3200, 0.8, 3]]), 0.001, 0.14);
}

// ───────────────────────── Salas e eco ─────────────────────────
const halls = new Map<string, [Float32Array, Float32Array]>();

/** Resposta de uma sala: primeiras reflexões e uma cauda que vai perdendo os agudos; diferente em cada ouvido. */
export function roomIR(sec: number, predelay: number, bright: number, dark: number, seed: number, rate: number): [Float32Array, Float32Array] {
  const key = `${sec}:${seed}:${rate}`;
  let ir = halls.get(key);
  if (ir) return ir;
  const make = (side: number) => {
    const rng = mulberry32(seed + side * 7919), pre = Math.round(predelay * rate), n = pre + Math.round(sec * rate), h = new Float32Array(n);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / (n - pre), cut = bright * Math.pow(dark / bright, t), k = 1 - Math.exp((-2 * Math.PI * cut) / rate);
      lp += k * (rng() * 2 - 1 - lp);
      h[i] = lp * Math.exp(-6.5 * t) * Math.min(1, (i - pre) / (0.012 * rate));
    }
    for (let e = 0; e < 9; e++) h[Math.round((0.006 + rng() * 0.05) * rate)] += (rng() - 0.5) * 0.7 * (1 - e / 11);
    let q = 0;
    for (let i = 0; i < n; i++) q += h[i] * h[i];
    const g = 1 / Math.sqrt(q || 1);
    for (let i = 0; i < n; i++) h[i] *= g;
    return h;
  };
  ir = [make(0), make(1)];
  halls.set(key, ir);
  return ir;
}

/** Reverberação da sala grande sobre um barramento de envio. */
export function reverb(send: Bus): Bus {
  const [hl, hr] = roomIR(1.5, 0.024, 6500, 1300, 5, SR / 2);
  const n = send.l.length, half = new Float32Array(n >> 1);
  for (let i = 1; i < half.length; i++) { const k = i * 2; half[i] = (send.l[k - 1] + send.r[k - 1] + 2 * (send.l[k] + send.r[k]) + send.l[k + 1] + send.r[k + 1]) * 0.125; }
  filters(half, [['hp', 520, 0.7]]); // a metade da frequência, 520 aqui são 260 Hz
  const wet = convolve(half, hl, hr);
  const up = (x: Float32Array) => { const out = new Float32Array(n); for (let i = 0; i < x.length - 1; i++) { out[i * 2] = x[i]; out[i * 2 + 1] = (x[i] + x[i + 1]) * 0.5; } return out; };
  return { l: up(wet[0]), r: up(wet[1]) };
}

/** Eco que salta de um lado para o outro. */
export function pingPong(send: Float32Array, time: number, feedback = 0.36): Bus {
  const d = Math.round(time * SR), l = new Float32Array(send.length), r = new Float32Array(send.length);
  for (let i = d; i < send.length; i++) {
    l[i] = send[i - d] + r[i - d] * feedback;
    r[i] = l[i - d] * feedback;
  }
  filters(l, [['hp', 380], ['lp', 3600]]); filters(r, [['hp', 380], ['lp', 3600]]);
  return { l, r };
}
