import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightToNormal } from './pbr';
import { litByFire } from './firelight';

// Ferramentas de escultura para os guardas: caras com relevo, panos com pregas, matérias com textura e peças soldadas.

export type Surf = 'fur' | 'cloth' | 'metal' | 'bark' | 'leather' | 'ice' | 'skin';
const cache = new Map<Surf, { map: THREE.Texture; normal: THREE.Texture }>();

/** Matéria repetível (tons claros: a cor vem do material). */
function surf(kind: Surf) {
  const hit = cache.get(kind); if (hit) return hit;
  const N = 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const cc = mk(), hc = mk(), c = cc.getContext('2d')!, h = hc.getContext('2d', { willReadFrequently: true })!;
  let s = 91 + kind.length * 577; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), r = (a: number, b: number) => a + (b - a) * R();
  c.fillStyle = '#e2e2e2'; c.fillRect(0, 0, N, N); h.fillStyle = '#808080'; h.fillRect(0, 0, N, N);
  const speck = (n: number, a: number, w = 2) => { for (let i = 0; i < n; i++) { const v = R() < 0.5 ? 0 : 255, x = r(0, N), y = r(0, N); c.fillStyle = `rgba(${v},${v},${v},${a})`; c.fillRect(x, y, r(1, w), r(1, w)); h.fillStyle = `rgba(${v},${v},${v},${a * 2})`; h.fillRect(x, y, r(1, w), r(1, w)); } };
  const wear = (n: number, a: number) => { for (let i = 0; i < n; i++) { const x = r(30, N - 30), y = r(30, N - 30), q = r(12, 30), g = c.createRadialGradient(x, y, 0, x, y, q), v = R() < 0.6 ? 20 : 255; g.addColorStop(0, `rgba(${v},${v},${v},${a})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); } };
  if (kind === 'cloth') {          // sarja: trama cruzada fina
    for (let y = 0; y < N; y += 4) for (let x = 0; x < N; x += 4) { const up = ((x + y) >> 2) % 4 < 2; h.fillStyle = up ? '#b4b4b4' : '#585858'; h.fillRect(x, y, 4, 4); c.fillStyle = up ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.14)'; c.fillRect(x, y, 4, 4); }
    wear(12, 0.14);
  } else if (kind === 'metal') {   // chapa: riscos, mossas, rebites
    for (let i = 0; i < 190; i++) { const v = R() < 0.55 ? 255 : 0, x = r(0, N), y = r(0, N), l = r(6, 46), a = r(-0.5, 0.5); for (const g of [c, h]) { g.strokeStyle = `rgba(${v},${v},${v},${r(0.1, 0.32)})`; g.lineWidth = r(0.6, 1.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
    wear(22, 0.32); for (const g of [c, h]) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, N, 5); g.fillRect(0, 0, 5, N); }
    for (let k = 16; k < N; k += 48) for (const [x, y] of [[k, 18], [18, k]] as const) { h.fillStyle = '#fff'; h.beginPath(); h.arc(x, y, 6, 0, 7); h.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(x - 1, y - 1, 5, 0, 7); c.fill(); }
  } else if (kind === 'bark') {    // casca: sulcos compridos
    for (let i = 0; i < 90; i++) { let x = r(0, N); const v = R() < 0.6 ? 0 : 255, a = r(0.18, 0.5), w = r(1.5, 6); for (const g of [c, h]) { g.strokeStyle = `rgba(${v},${v},${v},${g === h ? a * 1.6 : a})`; g.lineWidth = w; g.beginPath(); let q = x; g.moveTo(q, 0); for (let y = 16; y <= N; y += 16) { q = x + Math.sin(y * 0.05 + i) * 7; g.lineTo(q, y); } g.stroke(); } x += 1; }
    wear(14, 0.3);
  } else if (kind === 'fur') {     // pelo: madeixas curtas a cair, com raízes escuras
    c.fillStyle = '#b8b8b8'; c.fillRect(0, 0, N, N);
    for (let i = 0; i < 5200; i++) { const x = r(0, N), y = r(-8, N), v = 70 + r(0, 185) | 0, l = r(7, 17), a = r(-0.35, 0.35); for (const g of [c, h]) { g.strokeStyle = `rgba(${v},${v},${v},${g === h ? 0.75 : 0.42})`; g.lineWidth = r(0.7, 1.8); for (const oy of [0, -N]) { g.beginPath(); g.moveTo(x, y + oy); g.quadraticCurveTo(x + a * l * 0.4, y + oy + l * 0.6, x + a * l, y + oy + l); g.stroke(); } } }
  } else if (kind === 'leather') { // couro: rugas e brilho gasto
    for (let i = 0; i < 260; i++) { const x = r(0, N), y = r(0, N); for (const g of [c, h]) { g.strokeStyle = `rgba(0,0,0,${g === h ? 0.5 : 0.2})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r(-12, 12), y + r(-12, 12), x + r(-18, 18), y + r(-18, 18)); g.stroke(); } }
    wear(20, 0.26);
  } else if (kind === 'ice') { for (let i = 0; i < 34; i++) { const x = r(0, N), y = r(0, N); for (const g of [c, h]) { g.strokeStyle = g === c ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.6)'; g.lineWidth = r(0.7, 2); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r(-50, 50), y + r(-50, 50)); g.lineTo(x + r(-60, 60), y + r(-60, 60)); g.stroke(); } } wear(20, 0.16); }
  else { speck(1500, 0.06, 3); wear(14, 0.07); }
  speck(900, 0.06);
  const tx = (cv: HTMLCanvasElement, srgb: boolean) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...(kind === 'cloth' ? [6, 5] : [2, 2]) as [number, number]); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const out = { map: tx(cc, true), normal: tx(heightToNormal(hc, kind === 'cloth' ? 0.55 : 1.5), false) };
  cache.set(kind, out); return out;
}

export function stuff(kind: Surf, color: number, o: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  const t = surf(kind), base = { fur: [0.95, 0], cloth: [0.92, 0], metal: [0.36, 0.82], bark: [0.95, 0], leather: [0.42, 0.05], ice: [0.16, 0.1], skin: [0.72, 0] }[kind];
  return new THREE.MeshStandardMaterial({ color, map: t.map, normalMap: t.normal, normalScale: new THREE.Vector2(0.75, 0.75), roughness: base[0], metalness: base[1], vertexColors: true, ...o });
}

/** Dá matéria a um material que já existe, sem lhe mudar a cor. */
export function grade(m: THREE.MeshStandardMaterial, kind: Surf) {
  const t = surf(kind); m.map = t.map; m.normalMap = t.normal; m.normalScale.set(0.75, 0.75); m.vertexColors = true; m.needsUpdate = true;
}

const gauss = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
const shade = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => number) => {
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = f(p.getX(i), p.getY(i), p.getZ(i));
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
};

/** Cara chupada: arcadas, olheiras, maçãs do rosto, nariz, lábios e queixo. Raio 0.1. */
export function faceGeo(depth = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.1, 56, 44), p = g.attributes.position;
  const hollow = (x: number, y: number) => depth * (gauss(x, y, 0.042, 0.012, 0.021, 0.016) + 0.55 * gauss(x, y, 0.052, -0.042, 0.02, 0.024) + 0.6 * gauss(x, y, 0, -0.05, 0.034, 0.005));
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const ax = Math.abs(x);
    if (z > 0) {
      const m = Math.min(1, z / 0.04);
      z += m * (-0.024 * hollow(ax, y) + 0.013 * gauss(ax, y, 0.04, 0.042, 0.035, 0.012) + 0.011 * gauss(ax, y, 0.062, -0.012, 0.016, 0.013) + 0.032 * gauss(x, y, 0, -0.014, 0.012, 0.02) + 0.013 * gauss(x, y, 0, 0.012, 0.009, 0.022) + 0.014 * gauss(x, y, 0, -0.088, 0.03, 0.017));
    }
    if (y < -0.02) x *= 1 - 0.28 * Math.min(1, (-0.02 - y) / 0.07);   // queixo afilado
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return shade(g, (x, y, z) => (z > 0 ? 1 - 0.72 * Math.min(1, hollow(Math.abs(x), y)) : 0.85) * (y < -0.07 ? 0.8 : 1));
}

/** Pano com pregas, mais fundo e mais escuro para baixo; `ragged` = bainha rasgada. O topo fica em y = 0. */
export function drape(r0: number, r1: number, h: number, folds: number, ragged = 0, a0 = 0, a1 = Math.PI * 2, deep = 0.11): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, h, 72, 10, true, a0, a1).translate(0, -h / 2, 0), p = g.attributes.position;
  const fold = (a: number) => 0.6 * Math.sin(a * folds) + 0.4 * Math.sin(a * (folds + 3) + 1.3);
  const u = (y: number) => Math.min(1, Math.max(0, -y / h));
  const src = Float32Array.from(p.array as ArrayLike<number>);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(src[i * 3 + 2], src[i * 3]), k = u(src[i * 3 + 1]), r = (r0 + (r1 - r0) * Math.pow(k, 0.8)) * (1 + deep * k * fold(a));
    p.setXYZ(i, Math.cos(a) * r, src[i * 3 + 1] - ragged * k * k * k * (0.5 + 0.5 * Math.sin(a * 13 + 0.7) * Math.sin(a * 7)), Math.sin(a) * r);
  }
  g.computeVertexNormals();
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(src[i * 3 + 2], src[i * 3]), k = u(src[i * 3 + 1]); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = (0.8 + 0.28 * k * fold(a)) * (1 - 0.35 * k * k); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}

/** Peça torneada (perfil raio/altura) com sombra por baixo das saliências. */
export function turned(pts: [number, number][], seg = 28): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))), g = new THREE.LatheGeometry(curve.getPoints(pts.length * 5).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), seg);
  const n = g.attributes.normal; let i = 0;
  return shade(g, () => 0.8 + 0.25 * n.getY(i++));
}

/** Solda as peças de cada parte móvel por material (menos chamadas de desenho) e liga a luz viva e o contorno. */
export function weld(pivots: THREE.Object3D[], rim: THREE.Color) {
  const set = new Set(pivots), mats = new Set<THREE.Material>();
  for (const P of pivots) {
    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>(), gone: THREE.Mesh[] = [];
    P.updateMatrixWorld(true); const inv = P.matrixWorld.clone().invert();
    const visit = (o: THREE.Object3D) => {
      for (const c of o.children) {
        if (set.has(c)) continue;
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          gone.push(m);
          if (m.visible) {
            const mat = m.material as THREE.Material, g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)), n = g.attributes.position.count;
            for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
            if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
            if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
            if (m.matrixWorld.determinant() < 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } }   // peças espelhadas
            (groups.get(mat) ?? groups.set(mat, []).get(mat)!).push(g);
          }
        }
        visit(c);
      }
    };
    visit(P);
    for (const m of gone) { m.removeFromParent(); m.geometry.dispose(); }
    for (const [mat, gs] of groups) {
      const mesh = new THREE.Mesh(mergeGeometries(gs, false)!, mat); gs.forEach((g) => g.dispose());
      const std = (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial;
      mesh.castShadow = std && !mat.transparent; mesh.userData = { ...gs[0].userData }; P.add(mesh); mats.add(mat);
    }
  }
  for (const m of mats) if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial && !m.transparent) litByFire(m as THREE.MeshStandardMaterial, undefined, rim);
}
