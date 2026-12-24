import * as THREE from 'three';

// Fogo com matéria: calor mais claro no centro, línguas que sobem e bordas que se desfazem. Tudo na placa gráfica.

export const flameTime = { value: 0 };
/** altura do ecrã em pixels reais (tamanho das faúlhas) */
export const flamePx = { value: 1400 };

let _noise: THREE.DataTexture | undefined;
/** Ruído suave e repetível (32 células), calculado uma vez: ler uma textura é muito mais leve do que o calcular em cada ponto. */
function noiseTex(): THREE.DataTexture {
  if (_noise) return _noise;
  const N = 128, C = 32, d = new Uint8Array(N * N * 4), h = (x: number, y: number) => { const v = Math.sin((x % C) * 127.1 + (y % C) * 311.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = (x / N) * C, fy = (y / N) * C, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const n = (h(ix, iy) * (1 - a) + h(ix + 1, iy) * a) * (1 - b) + (h(ix, iy + 1) * (1 - a) + h(ix + 1, iy + 1) * a) * b;
    d[(y * N + x) * 4] = n * 255; d[(y * N + x) * 4 + 3] = 255;
  }
  _noise = new THREE.DataTexture(d, N, N); _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping; _noise.magFilter = _noise.minFilter = THREE.LinearFilter; _noise.needsUpdate = true;
  return _noise;
}

export interface FlameOpts {
  y0: number; y1: number;
  /** calor de base: negativo = brasa vermelha, positivo = ouro claro */
  heat?: number;
  /** quanto as bordas se desfazem (0 = sólido) */
  ragged?: number;
  alpha?: number;
  /** oscilação da ponta (para peças que o código não dobra) */
  sway?: number;
  /** tamanho do desenho do fogo */
  grain?: number;
  ph?: number;
}

export function flameMat(o: FlameOpts): THREE.ShaderMaterial {
  const soft = (o.ragged ?? 0) > 0 || (o.alpha ?? 1) < 1;
  return new THREE.ShaderMaterial({
    transparent: soft, depthWrite: !soft, toneMapped: false, fog: false,
    uniforms: { t: flameTime, nt: { value: noiseTex() }, y: { value: new THREE.Vector2(o.y0, o.y1) }, k: { value: new THREE.Vector4(o.heat ?? 0, o.ragged ?? 0, o.alpha ?? 1, o.sway ?? 0) }, g: { value: new THREE.Vector2(o.grain ?? 13, o.ph ?? 0) } },
    vertexShader: `uniform float t; uniform vec2 y; uniform vec4 k; uniform vec2 g; varying vec3 vN, vV, vP; varying float vU;
      void main(){ vec3 p = position; vU = clamp((p.y - y.x) / (y.y - y.x), 0.0, 1.0); vP = p;
        float w = vU * vU * k.w; p.x += w * (sin(t * 5.1 + g.y + vU * 3.0) + 0.5 * sin(t * 8.7 + g.y * 2.0 + vU * 5.0)); p.z += w * 0.6 * cos(t * 4.3 + g.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float t; uniform vec4 k; uniform vec2 g; varying vec3 vN, vV, vP; varying float vU; uniform sampler2D nt;
      float fn(vec3 p){ return texture2D(nt, (p.xy + p.z * vec2(0.71, 0.33)) / 32.0).r; }
      void main(){
        float f = abs(dot(normalize(vN), normalize(vV)));
        vec3 q = vec3(vP.x * g.x, vP.y * g.x * 0.55 - t * 2.1, vP.z * g.x) + g.y;
        float n = fn(q) * 0.62 + fn(q * 2.3 + vec3(0.0, -t * 1.3, 4.0)) * 0.38;
        float h = f * f * 0.85 + (0.42 - vU) * 0.5 + (n - 0.5) * 1.05 + k.x;
        vec3 c = mix(vec3(0.34, 0.012, 0.0), vec3(0.92, 0.12, 0.0), smoothstep(-0.05, 0.4, h));
        c = mix(c, vec3(1.45, 0.52, 0.03), smoothstep(0.35, 0.78, h));
        c = mix(c, vec3(1.9, 1.15, 0.3), smoothstep(0.75, 1.2, h));
        float a = mix(1.0, smoothstep(0.0, 0.4, f * 1.15 + (n - 0.5) * (0.35 + vU) + (0.55 - vU) * 0.35), k.y);
        gl_FragColor = vec4(c, a * k.z);
      }`,
  });
}

/** Faúlhas que se soltam e sobem (uma só chamada de desenho). */
export function embers(n: number, r: number, h: number, size = 0.03): THREE.Points {
  const p = new Float32Array(n * 3), s = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = i * 2.4; p.set([Math.cos(a) * r, 0, Math.sin(a) * r], i * 3); s[i] = (i * 0.618) % 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
    uniforms: { t: flameTime, px: flamePx, k: { value: new THREE.Vector2(h, size) } },
    vertexShader: `attribute float s; uniform float t, px; uniform vec2 k; varying float vL;
      void main(){ float l = fract(t * (0.35 + s * 0.4) + s * 7.0); vL = l; vec3 p = position * (1.0 - 0.45 * l);
        p.x += sin(t * 2.3 + s * 40.0) * 0.06 * l; p.z += cos(t * 1.9 + s * 30.0) * 0.06 * l; p.y += l * k.x;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = max(1.0, k.y * (1.0 - l * 0.7) * px * projectionMatrix[1][1] * 0.5 / max(0.1, -mv.z)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vL; void main(){ float r = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(mix(vec3(2.0, 1.1, 0.25), vec3(1.1, 0.12, 0.0), vL), r * r * smoothstep(0.0, 0.12, vL) * (1.0 - vL * vL)); }`,
  }));
  m.frustumCulled = false; return m;
}
