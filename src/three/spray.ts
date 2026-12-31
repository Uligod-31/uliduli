import * as THREE from 'three';
import { Maze, DIRS } from '../core/maze';

// Salpicos: gotas, borrifo e pó de neve calculados na placa gráfica (o processador só diz que casas estão ativas).
// Baixos e pequenos de propósito: nunca passam muito acima das paredes nem tapam o caminho.

/** Partilhado por todos: altura do ecrã em píxeis, e se o telemóvel aguenta (a Stage desliga-os quando o jogo abranda). */
export const sprayPx = { value: 1400 };
export const sprayOn = { value: true };

export interface SpraySpot { x: number; y: number; z: number; dx?: number; dz?: number; cell?: number }
interface Kind { a: number; b: number; hdr: number; size: number; up: number; out: number; g: number; life: number; idle: number; alpha: number; soft: number; add: boolean }
const KINDS: Record<string, Kind> = {
  sea: { a: 0xf2fbff, b: 0x8fd4ee, hdr: 1, size: 0.06, up: 1.95, out: 0.4, g: 4.8, life: 1.3, idle: 0.3, alpha: 0.95, soft: 0.3, add: false },
  ink: { a: 0xc8f6ff, b: 0x4ab4ff, hdr: 1.15, size: 0.046, up: 1.6, out: 0.3, g: 4.6, life: 1.6, idle: 0.42, alpha: 0.85, soft: 0.2, add: false },
  lava: { a: 0xffc860, b: 0xff5a14, hdr: 2.1, size: 0.05, up: 2.5, out: 0.42, g: 4.6, life: 1.6, idle: 0.5, alpha: 1, soft: 0.1, add: false },
  powder: { a: 0xffffff, b: 0xcfe6f8, hdr: 1, size: 0.24, up: 0.12, out: 0.6, g: -0.05, life: 3.2, idle: 0.35, alpha: 0.34, soft: 1, add: false },
};

export class Spray {
  mesh: THREE.Points;
  private on: THREE.BufferAttribute;
  private cell: Int32Array;
  private mat: THREE.ShaderMaterial;

  /** `per` gotas em cada sítio; `live` diz se começam ativas. */
  constructor(kind: keyof typeof KINDS, spots: SpraySpot[], per: number, live = 0) {
    const K = KINDS[kind], n = spots.length * per;
    const base = new Float32Array(n * 3), dir = new Float32Array(n * 2), seed = new Float32Array(n * 3), on = new Float32Array(n).fill(live);
    this.cell = new Int32Array(n);
    spots.forEach((s, i) => {
      for (let k = 0; k < per; k++) { const j = i * per + k; base.set([s.x, s.y, s.z], j * 3); dir.set([s.dx ?? 0, s.dz ?? 0], j * 2); seed.set([Math.random(), Math.random(), Math.random()], j * 3); this.cell[j] = s.cell ?? -1; }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 2)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
    this.on = new THREE.BufferAttribute(on, 1); this.on.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aOn', this.on);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: K.add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        time: { value: 0 }, px: sprayPx, cA: { value: new THREE.Color(K.a).multiplyScalar(K.hdr) }, cB: { value: new THREE.Color(K.b).multiplyScalar(K.hdr) },
        P: { value: new THREE.Vector4(K.up, K.out, K.g, K.life) }, Q: { value: new THREE.Vector4(K.size, K.idle, K.alpha, K.soft) },
      },
      vertexShader: `attribute vec2 aDir; attribute vec3 aSeed; attribute float aOn; uniform float time, px; uniform vec4 P, Q; varying float vA; varying float vT;
        float h(float n){ return fract(sin(n) * 43758.5453); }
        void main(){
          float T = P.w * (0.7 + 0.6 * aSeed.x), c = time / T + aSeed.y * 7.0, k = floor(c), f = fract(c);
          float r1 = h(k * 12.9 + aSeed.x * 78.2), r2 = h(k * 39.3 + aSeed.y * 11.1), r3 = h(k * 7.7 + aSeed.z * 57.3);   // cada ciclo cai noutro sítio
          float live = step(Q.y / max(0.05, aOn), r3) * step(0.01, aOn);
          float s = f * min(T, 1.6), power = (0.45 + 0.55 * r1) * (0.75 + 0.25 * min(aOn, 1.6));
          vec2 side = vec2(-aDir.y, aDir.x);
          vec3 p = position;
          float still = step(dot(aDir, aDir), 0.001);
          p.xz += side * (r2 - 0.5) * 0.84 + still * (vec2(r1, r2) - 0.5) * 0.72;
          p.xz += (aDir * (0.35 + r1) + side * (aSeed.z - 0.5) * 0.7 + still * (vec2(r2, r3) - 0.5)) * P.y * s;
          p.y += P.x * power * s - 0.5 * P.z * s * s;
          ${kind === 'powder' ? 'p.x += 0.07 * sin(time * 1.7 + aSeed.y * 20.0); p.y += 0.04 * sin(time * 2.3 + aSeed.x * 17.0);' : ''}
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = Q.x * mix(0.28 + 1.1 * r2 * r2 * r2, 0.55 + 0.75 * r2, Q.w) * mix(1.0, 0.6 + f * 1.4, Q.w);
          vA = live * Q.z * smoothstep(0.0, 0.06 + Q.w * 0.2, f) * (1.0 - smoothstep(0.55, 1.0, f)) * step(position.y - 0.05, p.y) * smoothstep(1.0, 3.0, -mv.z);
          vT = f * 0.7 + 0.3 * r1;
          gl_Position = vA > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = clamp(px * 0.5 * projectionMatrix[1][1] * size / max(0.1, -mv.z), 1.0, 90.0);
        }`,
      fragmentShader: `uniform vec3 cA, cB; uniform vec4 Q; varying float vA; varying float vT;
        void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float a = mix(1.0 - smoothstep(0.45, 1.0, r), (1.0 - r) * (1.0 - r), Q.w); gl_FragColor = vec4(mix(cA, cB, vT), a * vA); }`,
    });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  /** Força em cada casa: 0 parado, 1 normal, até 1.6 quando a água acaba de chegar. */
  power(of: (cell: number) => number) { for (let i = 0; i < this.cell.length; i++) this.on.setX(i, of(this.cell[i])); this.on.needsUpdate = true; }
  update(t: number) { this.mesh.visible = sprayOn.value; this.mat.uniforms.time.value = t % 900; }
}

/** Margens de um conjunto de casas de água: onde há parede ou terra, a água bate e faz espuma. */
export function shores(m: Maze, wet: (cell: number) => boolean, cells: number[], pos: (c: number) => THREE.Vector3, y: number) {
  const spots: SpraySpot[] = [], mask = new Map<number, [number, number, number, number]>();
  for (const c of cells) {
    const k: [number, number, number, number] = [0, 0, 0, 0], p = pos(c).clone();
    for (let d = 0; d < 4; d++) {
      const x = (c % m.cols) + DIRS[d].dx, z = ((c / m.cols) | 0) + DIRS[d].dy, n = z * m.cols + x, inside = x >= 0 && z >= 0 && x < m.cols && z < m.rows;
      const wall = !inside || !!m.solid[n] || !(m.pass[c] & DIRS[d].b);
      if (!wall && wet(n)) continue;
      k[d] = wall ? 1 : 0.55;
      if (wall) spots.push({ x: p.x + DIRS[d].dx * 0.34, y, z: p.z + DIRS[d].dy * 0.34, dx: -DIRS[d].dx, dz: -DIRS[d].dy, cell: c });
    }
    mask.set(c, k);
  }
  return { spots, mask };
}

/** GLSL: espuma rendilhada que avança e recua junto às margens (vS = norte, este, sul, oeste). Precisa de `fbm`. */
export const FOAM = `
float shore(vec2 u, vec2 w, vec4 s, float t){
  vec4 d = vec4(1.0 - u.y, 1.0 - u.x, u.y, u.x);                           // distância a cada margem
  float n = fbm(w * 7.0 + vec2(t * 0.25, -t * 0.2)), reach = 0.17 + 0.05 * sin(t * 1.6 + w.x * 2.3 + w.y * 1.7) + (n - 0.5) * 0.26;
  vec4 f = s * (1.0 - smoothstep(vec4(reach * 0.35), vec4(max(reach, 0.02)), d));
  float e = max(max(f.x, f.y), max(f.z, f.w));
  return e * smoothstep(0.32, 0.56, fbm(w * 13.0 - vec2(t * 0.4, t * 0.3)) + e * 0.42);
}`;

/** Centelhas e fumo do jogo inteiro num só desenho: riscos de luz que se alongam com a velocidade e arrefecem ao cair. */
export class Sparks {
  mesh: THREE.Points;
  private readonly max = 420;
  private p = new Float32Array(this.max * 3); private v = new Float32Array(this.max * 3); private c = new Float32Array(this.max * 3); private a = new Float32Array(this.max * 3);
  private life = new Float32Array(this.max); private g = new Float32Array(this.max); private fade = new Float32Array(this.max);
  private next = 0; private busy = 0;
  private tint = new THREE.Color();

  constructor() {
    const geo = new THREE.BufferGeometry(), at = (n: string, d: Float32Array) => { const b = new THREE.BufferAttribute(d, 3); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, b); };
    at('position', this.p); at('aVel', this.v); at('aCol', this.c); at('aInfo', this.a);   // aInfo: vida, tamanho, fumo
    this.mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { px: sprayPx },
      vertexShader: `attribute vec3 aVel, aCol, aInfo; uniform float px; varying vec3 vC; varying vec3 vI; varying vec3 vD;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 vel = (modelViewMatrix * vec4(aVel, 0.0)).xyz; float sp = length(vel.xy);
          float streak = aInfo.z > 0.5 ? 1.0 : 1.0 + min(sp * 0.42, 2.4);
          vC = aCol; vI = aInfo; vD = vec3(sp > 0.01 ? vel.xy / sp : vec2(1.0, 0.0), streak);
          float size = aInfo.y * (aInfo.z > 0.5 ? 1.0 + (1.0 - aInfo.x) * 2.2 : 0.35 + 0.65 * aInfo.x) * streak;
          gl_Position = aInfo.x > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = clamp(px * 0.5 * projectionMatrix[1][1] * size / max(0.1, -mv.z), 1.0, 160.0);
        }`,
      fragmentShader: `varying vec3 vC; varying vec3 vI; varying vec3 vD;
        void main(){
          vec2 q = (gl_PointCoord - 0.5) * 2.0; q.y = -q.y;
          if (vI.z > 0.5) { float r = length(q); float a = (1.0 - smoothstep(0.1, 1.0, r)) * vI.x * 0.6; gl_FragColor = vec4(vC * a, a); return; }
          vec2 e = vec2(dot(q, vD.xy), dot(q, vec2(-vD.y, vD.x)) * vD.z); float r = length(e); if (r > 1.0) discard;
          float halo = (1.0 - r) * (1.0 - r), core = 1.0 - smoothstep(0.0, 0.34, r), on = smoothstep(0.0, 0.25, vI.x);
          vec3 hot = mix(vC, vec3(max(vC.r, max(vC.g, vC.b))), core * 0.65 * vI.x);     // coração branco enquanto está quente
          gl_FragColor = vec4(hot * (halo * 0.55 + core * 1.1) * on, core * on * 0.8);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
  }
  /** `k` força da luz; `g` gravidade; `fade` rapidez com que se apaga; `smoke` desenha fumo em vez de centelha. */
  emit(x: number, y: number, z: number, v: THREE.Vector3, color: number, k: number, size: number, g = 9, fade = 1.1, smoke = false) {
    const i = this.next; this.next = (i + 1) % this.max; this.busy = this.max;
    this.p.set([x, y, z], i * 3); this.v.set([v.x, v.y, v.z], i * 3);
    const c = this.tint.set(color); this.c.set([c.r * k, c.g * k, c.b * k], i * 3);
    this.a.set([1, size, smoke ? 1 : 0], i * 3); this.life[i] = 1; this.g[i] = g; this.fade[i] = fade;
  }
  update(dt: number) {
    if (!this.busy) return;
    let alive = 0; const { p, v, a, life } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) continue;
      life[i] = Math.max(0, life[i] - dt * this.fade[i]); const j = i * 3;
      v[j + 1] -= this.g[i] * dt; p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt; a[j] = life[i];
      if (life[i] > 0) alive++;
    }
    this.busy = alive; this.mesh.visible = alive > 0;
    for (const n of ['position', 'aVel', 'aCol', 'aInfo']) (this.mesh.geometry.attributes[n] as THREE.BufferAttribute).needsUpdate = true;
  }
  clear() { this.life.fill(0); for (let i = 0; i < this.max; i++) this.a[i * 3] = 0; this.busy = 0; this.mesh.visible = false; }
}
