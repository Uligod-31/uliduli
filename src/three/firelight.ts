import * as THREE from 'three';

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

/** Junta a luz viva a um material normal; no chão, também a sombra de contacto junto às paredes; nos guardas, um contorno de luz. */
export function litByFire(mat: THREE.MeshStandardMaterial, contact?: Contact, rim?: THREE.Color) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    if (contact) { s.uniforms.uAo = { value: contact.map }; s.uniforms.uAoS = { value: new THREE.Vector2(1 / contact.cols, 1 / contact.rows) }; }
    if (rim) s.uniforms.uRim = { value: rim };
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
        ${contact ? 'uniform sampler2D uAo; uniform vec2 uAoS;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${contact ? 'diffuseColor.rgb *= vFl.y > -0.04 ? texture2D(uAo, vec2(vFl.x * uAoS.x + 0.5, 0.5 - vFl.z * uAoS.y)).r : mix(0.28, 0.8, smoothstep(-0.45, -0.04, vFl.y));' : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {
          vec3 fn = inverseTransformDirection(normal, viewMatrix), fire = vec3(0.0);
          for (int i = 0; i < ${FIRES}; i++) {
            vec3 L = uFire[i].xyz - vFw; float d2 = dot(L, L);
            float at = uFire[i].w * max(0.0, 1.0 - d2 * 0.075); 
            fire += uFireC[i] * (at * at / (0.55 + d2 * 1.5)) * max(0.0, dot(fn, L) * inversesqrt(d2 + 0.001) * 0.8 + 0.2);
          }
          reflectedLight.directDiffuse += fire * material.diffuseColor;
          ${rim ? 'reflectedLight.directSpecular += uRim * (0.12 + diffuseColor.rgb) * pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0) * 1.5;' : ''}
        }`);
  };
  mat.customProgramCacheKey = () => (contact ? 'fogo-chao' : rim ? 'fogo-contorno' : 'fogo');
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
