import * as THREE from 'three';
import { Cover, WALL_COVER, coverColor, coverGlow, coverNormal, coverRough, grain, turnUv } from './cover';

// Luz viva: cada chama, a saída e o próprio Uli iluminam o chão e as paredes à volta.
// São luzes leves, somadas dentro do material (sem luzes do Three.js, que encareciam todos os objetos da cena).

export const FIRES = 8;
const pos = Array.from({ length: FIRES }, () => new THREE.Vector4(0, 0.7, 0, 0));   // xyz + força
const col = Array.from({ length: FIRES }, () => new THREE.Color(0, 0, 0));
const U = { uFire: { value: pos }, uFireC: { value: col } };

export function setFire(i: number, x: number, y: number, z: number, power: number, color: THREE.Color) {
  if (i >= FIRES) return;
  pos[i].set(x, y, z, power); col[i].copy(color);
}
export function clearFires(from = 0) { for (let i = from; i < FIRES; i++) pos[i].w = 0; }

export interface Contact { map: THREE.Texture; cols: number; rows: number }

/** Como cada matéria responde às chamas: `gloss` reflexo, `tight` afiado, `glow` luz que atravessa (gelo, nuvem), `wet` água nas fendas,
 * `iris` cores que mudam com o olhar (tinta, madrepérola), `crown` luz própria a escorrer do topo, `cover` matéria que assenta por cima, `turn` lajes viradas. */
export interface Matter { gloss?: number; tight?: boolean; glow?: number; wet?: number; iris?: number; crown?: boolean; cover?: Cover; turn?: 'eight' | 'half' | number }
export const MATTER: Record<string, Matter> = {
  // paredes
  ice: { gloss: 0.55, tight: true, glow: 0.5 }, cloud: { glow: 0.45, gloss: 0.12, iris: 0.05 }, brass: { gloss: 0.9 }, mandala: { gloss: 0.5 }, hull: { gloss: 0.55 }, circuit: { gloss: 0.6, tight: true },
  amp: { gloss: 0.25 }, obsidian: { gloss: 0.7, tight: true }, ink: { gloss: 0.6, tight: true, wet: 0.4, iris: 0.16 }, runes: { gloss: 0.35, wet: 0.45 }, astral: { gloss: 0.4 }, shelves: { gloss: 0.15 },
  // chãos
  metal: { gloss: 0.6 }, wet: { gloss: 0.7, tight: true, iris: 0.1 }, planks: { gloss: 0.35, wet: 0.4 }, deck: { gloss: 0.5 }, pearl: { gloss: 0.45, tight: true, iris: 0.1 }, stage: { gloss: 0.35 }, wood: { gloss: 0.2 }, grid: { gloss: 0.5, tight: true }, chart: { gloss: 0.3 }, mosaic: { gloss: 0.4 },
};
export const matter = (mat: THREE.MeshStandardMaterial, kind: string, more: Matter = {}) => litByFire(mat, undefined, undefined, { ...MATTER[kind], cover: WALL_COVER[kind], ...more });

/** Junta a luz viva a um material normal; no chão, também a sombra de contacto junto às paredes; nos guardas, um contorno de luz. */
export function litByFire(mat: THREE.MeshStandardMaterial, contact?: Contact, rim?: THREE.Color, K?: Matter) {
  const gl = K?.gloss ?? 0, wrap = K?.glow ?? 0, f = (v: number) => v.toFixed(3), C = K?.cover, T = K?.turn && turnUv(K.turn);
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    if (contact) { s.uniforms.uAo = { value: contact.map }; s.uniforms.uAoS = { value: new THREE.Vector2(1 / contact.cols, 1 / contact.rows) }; }
    if (rim) s.uniforms.uRim = { value: rim };
    if (C) s.uniforms.uGrain = { value: grain() };
    if (T) s.vertexShader = s.vertexShader.replace('void main() {', `${T.fn}\nvoid main() {`).replace('#include <uv_vertex>', `#include <uv_vertex>\n${T.run}`);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFw; varying vec3 vFl;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 fw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fw = instanceMatrix * fw;
        #endif
        vFl = fw.xyz; vFw = (modelMatrix * fw).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vFw; varying vec3 vFl; uniform vec4 uFire[${FIRES}]; uniform vec3 uFireC[${FIRES}]; ${rim ? 'uniform vec3 uRim;' : ''}
        ${contact ? 'uniform sampler2D uAo; uniform vec2 uAoS;' : ''} ${C ? 'uniform sampler2D uGrain;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${contact ? 'float cao = texture2D(uAo, vec2(vFl.x * uAoS.x + 0.5, 0.5 - vFl.z * uAoS.y)).r;' : ''}
        ${C ? coverColor(C, !!contact) : ''}
        ${contact ? 'diffuseColor.rgb *= vFl.y > -0.04 ? cao : mix(0.28, 0.8, smoothstep(-0.45, -0.04, vFl.y));' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${C ? coverNormal(C) : ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${C ? 'metalnessFactor *= 1.0 - cw;' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${C ? coverGlow(C) : ''}
        ${K?.crown ? 'totalEmissiveRadiance *= 0.18 + 0.95 * pow(vColor.r, 4.0);' : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${K?.wet ? `roughnessFactor = mix(roughnessFactor * ${f(1 - K.wet)}, roughnessFactor, smoothstep(0.02, 0.2, dot(diffuseColor.rgb, vec3(0.333))));` : ''}
        ${C ? coverRough(C) : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 fn = inverseTransformDirection(normal, viewMatrix), fire = vec3(0.0);${gl ? ' vec3 shine = vec3(0.0), fr = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);' : ''}
          for (int i = 0; i < ${FIRES}; i++) {
            vec3 L = uFire[i].xyz - vFw; float d2 = dot(L, L);
            float at = uFire[i].w * (1.0 - d2 * 0.075);
            if (at <= 0.0) continue;   // longe demais: não ilumina, não se calcula
            float il = inversesqrt(d2 + 0.001); vec3 fc = uFireC[i] * (at * at / (0.55 + d2 * 1.5));
            fire += fc * max(0.0, dot(fn, L) * il * ${f(0.8 - wrap * 0.6)} + ${f(0.2 + wrap * 0.6)});
            ${gl ? `float sp = max(0.0, dot(fr, L) * il); sp *= sp; sp *= sp; sp *= sp; ${K?.tight ? 'sp *= sp; sp *= sp;' : 'sp *= sp;'} shine += fc * sp;` : ''}
          }
          reflectedLight.directDiffuse += fire * material.diffuseColor;
          ${gl ? `reflectedLight.directSpecular += shine * (${f(gl * 0.35)} + diffuseColor.rgb * ${f(gl * 1.6)});` : ''}
          ${K?.iris ? `{ float nv = saturate(dot(normal, geometryViewDir)); reflectedLight.directSpecular += (0.5 + 0.5 * cos(6.283 * (nv * 1.7 + vFl.x * 0.13 + vec3(0.0, 0.33, 0.67)))) * (1.0 - nv) * (1.0 - nv) * ${f(K.iris)}; }` : ''}
          ${wrap ? `{ float th = 1.0 - saturate(dot(normal, geometryViewDir)); reflectedLight.directDiffuse += diffuseColor.rgb * (0.12 + 0.6 * th * th) * ${f(wrap)}; }` : ''}
          ${rim ? 'reflectedLight.directSpecular += uRim * (0.12 + diffuseColor.rgb) * pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0) * 1.5;' : ''}
        }`);
  };
  const key = (contact ? 'fogo-chao' : rim ? 'fogo-contorno' : 'fogo') + JSON.stringify(K ?? 0);
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Desenha a sombra de contacto: o chão escurece suavemente junto às paredes e ganha manchas de uso. */
export function contactMap(cols: number, rows: number, segs: { x1: number; y1: number; x2: number; y2: number }[], rng: () => number, strength = 1): Contact {
  const k = Math.min(48, Math.floor(1024 / Math.max(cols, rows))), c = document.createElement('canvas');
  c.width = cols * k; c.height = rows * k;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < cols * rows * 0.7; i++) {
    const x = rng() * c.width, y = rng() * c.height, r = k * (0.4 + rng() * 1.1), gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${0.05 + rng() * 0.09})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // traços cada vez mais largos e ténues somam-se num degradê (sem `filter`, que o Safari não tem)
  g.lineCap = 'round';
  const N = 12;
  for (let i = 0; i < N; i++) {
    g.lineWidth = k * (0.26 + 0.62 * Math.pow(i / (N - 1), 1.35)); g.strokeStyle = `rgba(0,0,0,${0.095 * strength})`;
    g.beginPath();
    for (const s of segs) { g.moveTo(s.x1 * k, s.y1 * k); g.lineTo(s.x2 * k, s.y2 * k); }
    g.stroke();
  }
  const map = new THREE.CanvasTexture(c); map.anisotropy = 8;
  return { map, cols, rows };
}
