// Guitarra elétrica e baixo: corda modelada, captador, amplificador de três andares com porta de ruído
// e «coluna» (uma resposta ao impulso desenhada de uma coluna 4×12 captada de perto).
import { SR, Biquad, envelope, filters, normalize } from './dsp';
import { convolvePair, fft } from './fft';
import { mulberry32 } from '../core/rng';

type Rng = () => number;

export interface Pluck {
  f: number; len: number; vel: number;
  /** segundos até a corda perder 60 dB */
  t60: number;
  /** 0 = brilhante … 0,8 = abafada */
  damp: number;
  vibrato?: number;
  /** a nota entra a deslizar desde tantos meios-tons abaixo */
  slide?: number;
  /** força do captador (0 = som «acústico») */
  pickup?: number;
}

/** Corda dedilhada (Karplus-Strong com afinação fracionária). Soma em `out` a partir de `at`. */
export function pluck(out: Float32Array, at: number, p: Pluck, rng: Rng) {
  const period = SR / p.f, d = Math.max(2, period - p.damp / (1 - p.damp));
  const size = Math.ceil(d * 1.25) + 6, line = new Float32Array(size);
  const n = Math.min(size - 1, Math.ceil(d * (p.slide ? Math.pow(2, p.slide / 12) : 1)) + 2);
  // excitação: ruído (mais escuro quanto mais abafada), o «clique» da palheta e o buraco da posição onde se toca
  let lp = 0;
  const soft = 0.2 + p.damp * 0.6, ex = new Float32Array(n);
  for (let i = 0; i < n; i++) { lp = lp * soft + (rng() * 2 - 1) * (1 - soft); const x = i / period; ex[i] = lp * 0.85 + (x < 0.2 ? (x / 0.2) * 0.45 : x < 0.4 ? ((0.4 - x) / 0.2) * 0.45 : 0); }
  const pick = Math.max(1, Math.round(period * (0.11 + rng() * 0.05)));
  let mean = 0;
  for (let i = 0; i < n; i++) { const v = ex[i] - (i >= pick ? ex[i - pick] : 0); line[(size - n + i) % size] = v; mean += v; }
  for (let i = 0; i < n; i++) line[(size - n + i) % size] -= mean / n;
  const g = Math.pow(10, -3 / Math.max(1, p.t60 * p.f)), rel = Math.min(p.len, Math.round(0.01 * SR));
  const tap = Math.max(1, Math.round(d * 0.23)), pickup = p.pickup ?? 0.55;
  let w = 0, f = 0, dd = d;
  const end = Math.min(p.len, out.length - at), slideLen = 0.07 * SR;
  for (let i = 0; i < end; i++) {
    if ((p.vibrato || p.slide) && (i & 31) === 0) {
      dd = d;
      if (p.slide && i < slideLen) dd *= Math.pow(2, (p.slide * (1 - i / slideLen)) / 12);
      if (p.vibrato) dd *= 1 + p.vibrato * Math.min(1, Math.max(0, i / SR - 0.22) * 2.5) * Math.sin((2 * Math.PI * 5.4 * i) / SR);
    }
    let r = w - dd; if (r < 0) r += size;
    const i0 = r | 0, fr = r - i0, a = line[i0], b = line[i0 + 1 === size ? 0 : i0 + 1];
    f = (1 - p.damp) * (a + (b - a) * fr) + p.damp * f;
    const v = f * g;
    line[w] = v;
    let q = w - tap; if (q < 0) q += size;
    if (++w === size) w = 0;
    out[at + i] += (v - line[q] * pickup) * p.vel * (i > p.len - rel ? (p.len - i) / rel : 1);
  }
}

export type Tone = 'metal' | 'fuzz' | 'crunch' | 'lead' | 'clean';

interface Model {
  tight: number; boost: [number, number, number]; g: [number, number, number]; bias: [number, number]; hard: boolean;
  /** filtros entre andares (corte de graves e de agudos, Hz) */
  between: [number, number];
  /** limiar da porta de ruído (0 = sem porta) */
  gate: number;
  /** equalização final: graves, médios, agudos (dB) */
  stack: [number, number, number];
  cab: Cab; out: number;
}
export type Cab = 'tight' | 'dark' | 'open';

const MODELS: Record<Exclude<Tone, 'clean'>, Model> = {
  metal: { tight: 120, boost: [900, 0.7, 7], g: [7, 6, 1.7], bias: [0.15, -0.08], hard: false, between: [190, 6800], gate: 0.012, stack: [2, -2.5, 2], cab: 'tight', out: 0.5 },
  crunch: { tight: 100, boost: [800, 0.7, 4], g: [3.2, 3, 1.4], bias: [0.22, -0.1], hard: false, between: [120, 7500], gate: 0, stack: [1, 0, 1.5], cab: 'tight', out: 0.55 },
  fuzz: { tight: 65, boost: [600, 0.6, 2], g: [22, 4, 1.8], bias: [0.35, 0.05], hard: true, between: [90, 5200], gate: 0.006, stack: [3, -1, -1], cab: 'dark', out: 0.42 },
  lead: { tight: 200, boost: [1100, 0.8, 8], g: [9, 4, 1.5], bias: [0.18, -0.05], hard: false, between: [220, 6000], gate: 0, stack: [-1, 2, 0], cab: 'open', out: 0.5 },
};
export const cabOf = (tone: Exclude<Tone, 'clean'>): Cab => MODELS[tone].cab;

/** saturação suave (aproximação racional da tangente hiperbólica) */
export const sat = (x: number) => (x > 3 ? 1 : x < -3 ? -1 : (x * (27 + x * x)) / (27 + 9 * x * x));

/** Amplificador: aperta o grave, satura em três andares com sobreamostragem 3x. Falta depois a coluna (`cabinet`). */
export function amp(di: Float32Array, tone: Exclude<Tone, 'clean'>): Float32Array {
  const m = MODELS[tone];
  filters(di, [['hp', m.tight, 0.7], ['peak', m.boost[0], m.boost[1], m.boost[2]], ['lp', 4600, 1.15]]);
  const os = SR * 3;
  const [p0, p1, p2, pA, pB] = new Biquad('lp', 15000, 0.54, 0, os).k;
  const [q0, q1, q2, qA, qB] = new Biquad('lp', 15000, 1.3, 0, os).k;
  const kh = 1 - Math.exp((-2 * Math.PI * m.between[0]) / os), kl = 1 - Math.exp((-2 * Math.PI * m.between[1]) / os);
  const [g1, g2, g3] = m.g, [b1, b2] = m.bias, hard = m.hard, o1 = hard ? b1 : sat(b1), o2 = sat(b2);
  let low = 0, soft = 0, soft2 = 0, px1 = 0, px2 = 0, py1 = 0, py2 = 0, qx1 = 0, qx2 = 0, qy1 = 0, qy2 = 0;
  // porta de ruído: acompanha a força da corda e fecha nos silêncios (os «chugs» ficam secos)
  const att = 1 - Math.exp(-1 / (0.001 * SR)), rel = 1 - Math.exp(-1 / (0.028 * SR));
  let env = 0, gate = 1, prev = 0, quiet = 0;
  for (let i = 0; i < di.length; i++) {
    const x = di[i];
    if (x < 1e-5 && x > -1e-5) { if (++quiet > 6000) { di[i] = 0; prev = 0; env = 0; continue; } } else quiet = 0;
    let y = 0;
    for (let k = 1; k <= 3; k++) {
      let v = (prev + (x - prev) * (k / 3)) * g1 + b1;
      v = (hard ? (v > 1 ? 1 : v < -1 ? -1 : v) : sat(v)) - o1;
      low += kh * (v - low); soft += kl * (v - low - soft);
      v = sat(soft * g2 + b2) - o2;
      soft2 += kl * (v - soft2);
      v = sat(soft2 * g3);
      const p = p0 * v + p1 * px1 + p2 * px2 - pA * py1 - pB * py2; px2 = px1; px1 = v; py2 = py1; py1 = p;
      y = q0 * p + q1 * qx1 + q2 * qx2 - qA * qy1 - qB * qy2; qx2 = qx1; qx1 = p; qy2 = qy1; qy1 = y;
    }
    prev = x;
    if (m.gate) {
      const a = x < 0 ? -x : x;
      env += (a > env ? att : rel) * (a - env);
      const want = env > m.gate ? 1 : (env / m.gate) * (env / m.gate);
      gate += 0.02 * (want - gate);
    }
    di[i] = y * m.out * gate;
  }
  return filters(di, [['ls', 130, 0.7, m.stack[0]], ['peak', 680, 0.8, m.stack[1]], ['hs', 3200, 0.7, m.stack[2]]]);
}

// ───────────────────────── Coluna ─────────────────────────
type Curve = [number, number][];
const CURVES: Record<Cab, Curve> = {
  tight: [[30, -36], [60, -14], [85, -3], [115, 3], [170, 0.5], [280, -2], [420, -4], [650, -2.5], [900, 0], [1250, 1], [1700, 0], [2200, 4], [2700, 3], [3300, 4.5], [4100, 1], [5000, -3], [6000, -13], [7500, -24], [10000, -34], [22000, -60]],
  dark: [[30, -30], [55, -10], [80, 0], [120, 4], [220, 1], [450, -2.5], [800, 0], [1400, 1], [2100, 2.5], [2900, 1.5], [3600, -1], [4500, -7], [6000, -19], [8000, -30], [22000, -60]],
  open: [[30, -40], [80, -14], [140, -3], [300, 0], [600, 0], [1000, 2], [1600, 4], [2400, 3], [3200, 1], [4200, -2], [5500, -9], [7500, -20], [22000, -58]],
};
const cabs = new Map<string, Float32Array>();

/** Resposta ao impulso (fase mínima) de uma coluna: a curva pedida mais as pequenas ressonâncias de um altifalante. */
function cabIR(kind: Cab): Float32Array {
  const key = kind;
  let ir = cabs.get(key);
  if (ir) return ir;
  const N = 8192, LEN = 1024, rng = mulberry32(911 + kind.length * 101), curve = CURVES[kind];
  // ondulação: dezenas de ressonâncias estreitas, como as de um altifalante verdadeiro
  const bumps = Array.from({ length: 46 }, () => ({ f: 90 * Math.pow(80, rng()), w: 0.018 + rng() * 0.05, g: (rng() - 0.5) * 5.5 }));
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let k = 0; k <= N / 2; k++) {
    const f = Math.max(20, (k * SR) / N), lf = Math.log(f);
    let i = 0;
    while (i < curve.length - 2 && curve[i + 1][0] < f) i++;
    const [f0, d0] = curve[i], [f1, d1] = curve[i + 1], t = Math.max(0, Math.min(1, (lf - Math.log(f0)) / (Math.log(f1) - Math.log(f0))));
    let db = d0 + (d1 - d0) * (t * t * (3 - 2 * t));
    for (const b of bumps) { const x = (lf - Math.log(b.f)) / b.w; if (x > -4 && x < 4) db += b.g * Math.exp(-x * x); }
    const logMag = (db * Math.LN10) / 20;
    re[k] = logMag; if (k > 0 && k < N / 2) re[N - k] = logMag;
  }
  // fase mínima pelo cepstro
  fft(re, im, true);
  for (let i = 1; i < N / 2; i++) { re[i] *= 2; im[i] *= 2; }
  for (let i = N / 2 + 1; i < N; i++) { re[i] = 0; im[i] = 0; }
  fft(re, im);
  for (let k = 0; k < N; k++) { const m = Math.exp(re[k]), a = im[k]; re[k] = m * Math.cos(a); im[k] = m * Math.sin(a); }
  fft(re, im, true);
  ir = new Float32Array(LEN);
  for (let i = 0; i < LEN; i++) ir[i] = re[i] * (i > LEN - 220 ? (LEN - i) / 220 : 1);
  // uma reflexão curtinha no chão: dá a sensação de haver um microfone numa sala
  const echo = Math.round(SR * 0.0019);
  for (let i = LEN - 1; i >= echo; i--) ir[i] += ir[i - echo] * 0.16;
  cabs.set(key, ir);
  return ir;
}

/** Passa os dois lados pela coluna (um só cálculo para ambos). */
export const cabinet = (left: Float32Array, right: Float32Array, kind: Cab) => convolvePair(left, right, cabIR(kind));

/** Guitarra limpa: compressão leve, brilho e coro. `phase` separa os dois lados. */
export function cleanAmp(di: Float32Array, phase = 0): Float32Array {
  filters(di, [['hp', 120, 0.7], ['peak', 380, 0.9, -2], ['peak', 2600, 0.8, 4], ['lp', 6500, 0.9]]);
  let env = 0;
  const out = new Float32Array(di.length);
  for (let i = 0; i < di.length; i++) {
    const a = Math.abs(di[i]);
    env += (a > env ? 0.01 : 0.0004) * (a - env);
    di[i] = sat((di[i] * 1.5) / (1 + env * 2.2));
  }
  for (let i = 0; i < di.length; i++) {
    const d = (0.0125 + 0.0032 * Math.sin((2 * Math.PI * 0.8 * i) / SR + phase)) * SR, r = i - d;
    let wet = 0;
    if (r >= 0) { const i0 = r | 0; wet = di[i0] + (di[i0 + 1] - di[i0]) * (r - i0); }
    out[i] = di[i] * 0.72 + wet * 0.55;
  }
  di.set(out);
  return di;
}

/** Baixo: por baixo o fundamental limpo, por cima a corda saturada (é ela que se ouve num telemóvel). */
export function bassNote(f: number, len: number, vel: number, rng: Rng): Float32Array {
  const s = new Float32Array(len);
  pluck(s, 0, { f, len, vel: 1, t60: 3, damp: 0.34, pickup: 0.35 }, rng);
  normalize(s, 1);
  const grit = filters(s.slice(), [['hp', 260, 0.8], ['peak', 900, 0.9, 4]]);
  for (let i = 0; i < len; i++) grit[i] = sat(grit[i] * 7);
  filters(grit, [['lp', 3200, 0.9], ['hp', 180, 0.7]]);
  filters(s, [['lp', 240, 0.8]]);
  const rel = Math.round(0.014 * SR);
  for (let i = 0; i < len; i++) {
    const t = i / SR, env = Math.min(1, t / 0.003) * Math.min(1, (len - i) / rel) * (0.78 + 0.22 * Math.exp(-t * 5));
    const click = i < 260 ? (rng() * 2 - 1) * (1 - i / 260) * 0.16 : 0;
    s[i] = (sat(Math.sin(2 * Math.PI * f * t) * 0.85 + s[i] * 0.75) * 0.7 + grit[i] * 0.34 + click) * env * vel;
  }
  return envelope(filters(s, [['hp', 34, 0.7]]), 0.002, 0.008);
}
