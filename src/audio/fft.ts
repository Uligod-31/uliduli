// Transformada de Fourier rápida e convolução por blocos: servem para as colunas das guitarras e as salas.
interface Plan { cos: Float64Array; sin: Float64Array; rev: Uint32Array }
const plans = new Map<number, Plan>();

function plan(n: number): Plan {
  let p = plans.get(n);
  if (!p) {
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n), bits = Math.round(Math.log2(n));
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >>> b) & 1) << (bits - 1 - b); rev[i] = r; }
    plans.set(n, (p = { cos, sin, rev }));
  }
  return p;
}

/** FFT no próprio sítio (n potência de 2). A inversa já vem dividida por n. */
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length, { cos, sin, rev } = plan(n), dir = inverse ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, stride = n / len;
    for (let k = 0; k < half; k++) {
      const wr = cos[k * stride], wi = dir * sin[k * stride];
      for (let a = k; a < n; a += len) {
        const b = a + half, tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

/**
 * Convolução por blocos (soma sobreposta). Com `irRight`, um só cálculo devolve os dois canais de uma sala
 * estéreo (a resposta direita viaja na parte imaginária).
 */
export function convolve(x: Float32Array, ir: Float32Array, irRight?: Float32Array): [Float32Array, Float32Array] {
  let n = 1;
  while (n < ir.length * 3) n <<= 1;
  const block = n - ir.length + 1, hr = new Float64Array(n), hi = new Float64Array(n);
  hr.set(ir); if (irRight) hi.set(irRight);
  fft(hr, hi);
  const left = new Float32Array(x.length), right = irRight ? new Float32Array(x.length) : left;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let at = 0; at < x.length; at += block) {
    re.fill(0); im.fill(0);
    let any = false;
    const end = Math.min(block, x.length - at);
    for (let i = 0; i < end; i++) { const v = x[at + i]; re[i] = v; if (v > 1e-6 || v < -1e-6) any = true; }
    if (!any) continue; // bloco em silêncio
    fft(re, im);
    for (let k = 0; k < n; k++) { const a = re[k], b = im[k]; re[k] = a * hr[k] - b * hi[k]; im[k] = a * hi[k] + b * hr[k]; }
    fft(re, im, true);
    const out = Math.min(n, x.length - at);
    for (let i = 0; i < out; i++) { left[at + i] += re[i]; if (irRight) right[at + i] += im[i]; }
  }
  return [left, right];
}

/** Dois sinais pela mesma resposta num só cálculo: um viaja na parte real, o outro na imaginária. */
export function convolvePair(a: Float32Array, b: Float32Array, ir: Float32Array): [Float32Array, Float32Array] {
  let n = 1;
  while (n < ir.length * 3) n <<= 1;
  const block = n - ir.length + 1, hr = new Float64Array(n), hi = new Float64Array(n);
  hr.set(ir);
  fft(hr, hi);
  const left = new Float32Array(a.length), right = new Float32Array(a.length);
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let at = 0; at < a.length; at += block) {
    re.fill(0); im.fill(0);
    let any = false;
    const end = Math.min(block, a.length - at);
    for (let i = 0; i < end; i++) { const x = a[at + i], y = b[at + i]; re[i] = x; im[i] = y; if (x > 1e-6 || x < -1e-6 || y > 1e-6 || y < -1e-6) any = true; }
    if (!any) continue;
    fft(re, im);
    for (let k = 0; k < n; k++) { const x = re[k], y = im[k]; re[k] = x * hr[k] - y * hi[k]; im[k] = x * hi[k] + y * hr[k]; }
    fft(re, im, true);
    const out = Math.min(n, a.length - at);
    for (let i = 0; i < out; i++) { left[at + i] += re[i]; right[at + i] += im[i]; }
  }
  return [left, right];
}
