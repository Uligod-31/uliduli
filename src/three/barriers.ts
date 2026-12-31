// Barreiras de sopro (Chama Viva): heras, gelo, runa e gás. Cada uma tem o seu desenho, um sinal por cima
// (para se ver de longe que dá para soprar), um aro quando o Uli está encostado e a sua forma de desaparecer.
import * as THREE from 'three';
import { Maze } from '../core/maze';
import { mulberry32 } from '../core/rng';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { glowSprite, hdr } from './common';
import { litByFire, matter } from './firelight';
import { wallPBR } from './pbr2';
import { stuff } from './sculpt';

/** Uma cor por peça, para tudo caber num só desenho. */
const tinted = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => [number, number, number]) => {
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
};
/** Folha: lâmina dobrada pela nervura, ponta afiada e curvada. */
function leafGeo(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 4, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5, w = 0.5 * Math.pow(Math.sin(Math.PI * Math.min(0.999, 0.06 + v * 0.94)), 0.75) * (1 - 0.35 * v);
    p.setXYZ(i, u * w, v - 0.1 * u * u * w, Math.abs(u) * w * 0.42 - v * v * 0.32);
  }
  g.computeVertexNormals(); return g;
}

type CellPos = (i: number, out?: THREE.Vector3) => THREE.Vector3;

export interface BarrierFx {
  group: THREE.Group;
  update(dt: number, t: number): void;
  burn(k: number): void;
  near(k: number): void;              // destaca a barreira a que o Uli está encostado (-1 = nenhuma)
  puddle(cell: number): void;         // gelo derretido
}

const H = 0.56; // um nada mais alta que as paredes, para se distinguir
const SIGN: Record<string, number> = { heras: 0x6ee87a, gelo: 0x8fdcff, runa: 0xa98bff, gas: 0xc8ff3a };

interface Item {
  root: THREE.Group; body: THREE.Group; sign: THREE.Group; frame: THREE.Mesh; kind: string;
  mats: THREE.Material[]; burn: number; ph: number; anim?: (t: number) => void;
}

function vines(it: Item, rng: () => number) {
  const wood = stuff('bark', 0x6a5a38, { transparent: true, emissive: 0x1c2a0c, emissiveIntensity: 0.4 });
  const leaf = litByFire(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0x2a8a1c, emissiveIntensity: 0.26, transparent: true, side: THREE.DoubleSide }), undefined, undefined, { gloss: 0.3, glow: 0.35 });
  const berry = new THREE.MeshBasicMaterial({ color: hdr(0xff4fd8, 1.7), toneMapped: false, transparent: true });
  const stems: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [], fruit: THREE.BufferGeometry[] = [], L = leafGeo(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  for (let v = 0; v < 7; v++) {
    const pts: THREE.Vector3[] = [], y0 = 0.05 + (v / 7) * (H - 0.08), ph = rng() * 6;
    for (let k = 0; k <= 6; k++) pts.push(new THREE.Vector3(-0.5 + k / 6, Math.max(0.02, y0 + Math.sin(k * 1.7 + ph) * 0.12), Math.cos(k * 2.1 + ph) * 0.1));
    const curve = new THREE.CatmullRomCurve3(pts); stems.push(tinted(new THREE.TubeGeometry(curve, 26, 0.02 + rng() * 0.014, 7), () => [1, 1, 1]));
    for (let k = 0; k < 15; k++) {   // as folhas nascem do caule e viram-se para fora e para cima
      const p = curve.getPoint((k + rng()) / 15), side = p.z + (rng() - 0.5) * 0.14 > 0 ? 1 : -1, size = 0.13 + rng() * 0.09, tone = 0.55 + rng() * 0.6, warm = rng() < 0.12;
      const g = L.clone().applyMatrix4(M.compose(P.set(p.x, p.y, p.z + side * 0.02), Q.setFromEuler(E.set(side * (0.7 + rng() * 0.9), (side > 0 ? 0 : Math.PI) + (rng() - 0.5) * 1.4, (rng() - 0.5) * 2.2, 'YXZ')), S.setScalar(size)));
      const base = p.clone(); tinted(g, (x, y, z) => { const t = Math.min(1, Math.hypot(x - base.x, y - base.y, z - base.z) / size); return warm ? [0.5 * tone, (0.28 + 0.2 * t) * tone, 0.04] : [(0.05 + 0.17 * t) * tone, (0.2 + 0.36 * t) * tone, (0.03 + 0.05 * t) * tone]; });
      leaves.push(g);
    }
  }
  for (let k = 0; k < 8; k++) {      // bagas aos pares
    const x = -0.42 + rng() * 0.84, y = 0.14 + rng() * (H - 0.14), z = (rng() < 0.5 ? -1 : 1) * 0.18;
    for (const d of [0, 0.045]) fruit.push(new THREE.SphereGeometry(0.028 - d * 0.12, 10, 8).translate(x + d, y - d * 0.6, z));
  }
  it.body.add(new THREE.Mesh(mergeGeometries(stems, false)!, wood), new THREE.Mesh(mergeGeometries(leaves, false)!, leaf), new THREE.Mesh(mergeGeometries(fruit, false)!, berry));
  it.mats.push(wood, leaf, berry);
}

function iceWall(it: Item, rng: () => number) {
  const ice = matter(stuff('ice', 0xbfeeff, { roughness: 0.08, metalness: 0.1, envMapIntensity: 2, emissive: 0x1e7fd0, emissiveIntensity: 0.42, transparent: true, opacity: 0.84 }), 'ice', { cover: undefined });
  // cristais em leque: prismas facetados, claros na ponta e azuis no coração
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 15; k++) {
    const x = -0.45 + (k / 14) * 0.9, tall = H * (0.72 + rng() * 0.5), w = 0.055 + rng() * 0.045, g = new THREE.CylinderGeometry(w * 0.8, w, tall * 0.8, 6, 1).translate(0, tall * 0.4, 0), tip = new THREE.ConeGeometry(w * 0.8, tall * 0.26, 6, 1).translate(0, tall * 0.93, 0);
    for (const q of [g, tip]) { q.rotateY(rng() * 3).rotateZ((rng() - 0.5) * 0.3 - x * 0.25).translate(x, 0, (rng() - 0.5) * 0.13); const f = q.toNonIndexed(); f.computeVertexNormals(); parts.push(tinted(f, (_x, y) => { const t = Math.max(0, Math.min(1, y / (H * 1.1))); return [0.35 + 0.75 * t, 0.62 + 0.45 * t, 0.9 + 0.2 * t]; })); }
  }
  it.body.add(new THREE.Mesh(mergeGeometries(parts, false)!, ice)); it.mats.push(ice);
}

let _glyph: THREE.CanvasTexture | undefined;
function glyphTexture() {
  if (_glyph) return _glyph;
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 256, 160);
  gr.addColorStop(0, '#5b92ff'); gr.addColorStop(0.55, '#b48cff'); gr.addColorStop(1, '#ff4fd8');
  g.strokeStyle = gr; g.lineWidth = 11; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = '#a46bff'; g.shadowBlur = 18;
  g.beginPath(); g.arc(128, 80, 50, 0, 6.283); g.stroke();
  g.beginPath(); g.moveTo(128, 18); g.lineTo(128, 142); g.moveTo(94, 52); g.lineTo(128, 82); g.lineTo(162, 52); g.moveTo(104, 112); g.lineTo(152, 112); g.stroke();
  for (const x of [36, 220]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x - 16, 70); g.lineTo(x + 14, 92); g.lineTo(x - 6, 128); g.stroke(); }
  _glyph = new THREE.CanvasTexture(c); _glyph.colorSpace = THREE.SRGBColorSpace;
  return _glyph;
}

function runeWall(it: Item) {
  const T = wallPBR('stone');
  const stone = litByFire(new THREE.MeshStandardMaterial({ color: 0x4a4a78, map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.62, emissive: 0x241a52, emissiveIntensity: 0.55, transparent: true }), undefined, undefined, { gloss: 0.4 });
  const glyph = new THREE.MeshBasicMaterial({ map: glyphTexture(), color: new THREE.Color(1.7, 1.7, 1.7), toneMapped: false, transparent: true, depthWrite: false });
  it.body.add(new THREE.Mesh(new RoundedBoxGeometry(0.94, H, 0.2, 3, 0.035).translate(0, H / 2, 0), stone));
  const face = new THREE.PlaneGeometry(0.84, H * 0.94).translate(0, H / 2, 0);
  const f = new THREE.Mesh(face, glyph); f.position.z = 0.106;
  const b = new THREE.Mesh(face, glyph); b.position.z = -0.106; b.rotation.y = Math.PI;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.14).rotateX(-Math.PI / 2), glyph); top.position.y = H + 0.004;
  it.body.add(f, b, top);
  it.mats.push(stone, glyph);
  it.anim = (t) => { const k = 1.35 + 0.55 * Math.sin(t * 2.6 + it.ph); if (!it.burn) glyph.color.setRGB(k, k, k); };
}

function gasWall(it: Item, rng: () => number) {
  const tank = stuff('metal', 0x5a5e38, { roughness: 0.5, metalness: 0.55, emissive: 0x2a3a00, emissiveIntensity: 0.4, transparent: true });
  const band = new THREE.MeshBasicMaterial({ color: hdr(0xd8ff3a, 1.5), toneMapped: false, transparent: true });
  // bidão com aros prensados, tampa e válvula; uma fuga brilhante na junta
  const h = H * 0.8, prof = [[0, 0], [0.13, 0], [0.142, 0.012], [0.142, 0.13], [0.152, 0.145], [0.142, 0.16], [0.142, 0.28], [0.152, 0.295], [0.142, 0.31], [0.142, h - 0.012], [0.13, h], [0.12, h - 0.014], [0, h - 0.014]].map(([x, y]) => new THREE.Vector2(x, y));
  const steel: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [], white = () => [1, 1, 1] as [number, number, number];
  for (const x of [-0.31, 0, 0.31]) {
    const z = (rng() - 0.5) * 0.05, a = rng() * 6, tone = 0.75 + rng() * 0.45;
    steel.push(tinted(new THREE.LatheGeometry(prof, 22).rotateY(a).translate(x, 0, z), (_x, y) => { const k = tone * (0.55 + 0.55 * Math.min(1, y / 0.25)); return [k, k, k]; }), tinted(new THREE.CylinderGeometry(0.03, 0.036, 0.05, 10).translate(x + 0.05, h + 0.01, z), white));
    for (const y of [0.075, 0.225]) glow.push(new THREE.TorusGeometry(0.144, 0.009, 6, 22).rotateX(Math.PI / 2).translate(x, y, z));
  }
  it.body.add(new THREE.Mesh(mergeGeometries(steel, false)!, tank), new THREE.Mesh(mergeGeometries(glow, false)!, band));
  const puffs: THREE.Sprite[] = [];
  for (let k = 0; k < 6; k++) { const s = glowSprite(0x9ad81a, 0.4, 0.5); s.position.set(-0.4 + rng() * 0.8, H * 0.8, (rng() - 0.5) * 0.2); puffs.push(s); it.body.add(s); it.mats.push(s.material); }
  it.mats.push(tank, band);
  it.anim = (t) => puffs.forEach((s, k) => { const u = (t * 0.45 + k / 6 + it.ph) % 1; s.position.y = H * 0.7 + u * 0.45; s.scale.setScalar(0.24 + u * 0.32); if (!it.burn) s.material.opacity = 0.55 * (1 - u); });
}

export function buildBarrierFx(m: Maze, cellPos: CellPos): BarrierFx {
  const group = new THREE.Group();
  const rng = mulberry32(m.start * 53 + m.exit * 17 + 11);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const items: Item[] = m.barriers!.map((bar, k) => {
    cellPos(bar.a, a); cellPos(bar.b, b);
    const root = new THREE.Group(), body = new THREE.Group(), sign = new THREE.Group();
    root.position.addVectors(a, b).multiplyScalar(0.5);
    if (bar.dir === 1) root.rotation.y = Math.PI / 2;
    const color = SIGN[bar.kind];
    // sinal: um losango que paira, com halo
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.135).scale(1, 1.4, 1), new THREE.MeshBasicMaterial({ color: hdr(color, 2), toneMapped: false }));
    sign.add(gem, glowSprite(color, 0.95, 0.8)); sign.position.y = H + 0.52;
    // aro no chão dos dois lados, quando se pode soprar
    const frame = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.64, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdr(color, 1.6), transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }));
    frame.position.y = 0.06; frame.renderOrder = 3; frame.scale.set(1, 1, 0.8);
    root.add(body, sign, frame); group.add(root);
    const it: Item = { root, body, sign, frame, kind: bar.kind, mats: [], burn: bar.open ? 9 : 0, ph: k * 1.7 + rng(), };
    if (bar.kind === 'heras') vines(it, rng); else if (bar.kind === 'gelo') iceWall(it, rng); else if (bar.kind === 'runa') runeWall(it); else gasWall(it, rng);
    return it;
  });
  let nearK = -1;
  const puddles: THREE.Mesh[] = [];
  return {
    group,
    near(k) { nearK = k; },
    burn(k) { const it = items[k]; if (it && !it.burn) { it.burn = 0.0001; it.sign.visible = false; it.frame.visible = false; } },
    puddle(cell) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(0.4, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1f7fd8, roughness: 0.05, metalness: 0.3, emissive: 0x0b3f8a, emissiveIntensity: 0.9, transparent: true, opacity: 0.85, depthWrite: false }));
      cellPos(cell, p.position); p.position.y = 0.035; p.scale.setScalar(0.05); puddles.push(p); group.add(p);
    },
    update(dt, t) {
      for (const p of puddles) { const s = p.scale.x + (1 - p.scale.x) * Math.min(1, dt * 4); p.scale.set(s, 1, s * 0.86); }
      items.forEach((it, k) => {
        if (it.burn > 1.2) { it.root.visible = false; return; }
        it.anim?.(t);
        if (!it.burn) {
          it.sign.position.y = H + 0.52 + Math.sin(t * 2.4 + it.ph) * 0.05; it.sign.rotation.y = t * 1.6 + it.ph;
          const on = k === nearK;
          it.sign.scale.setScalar(on ? 1.15 + 0.12 * Math.sin(t * 8) : 1);
          (it.frame.material as THREE.MeshBasicMaterial).opacity = on ? 0.55 + 0.35 * Math.sin(t * 7) : 0;
          return;
        }
        it.burn += dt;
        const u = Math.min(1, it.burn / (it.kind === 'gas' ? 0.35 : 0.9));
        const fade = Math.max(0, 1 - u);
        if (it.kind === 'gas') it.body.scale.setScalar(1 + u * 0.9);                      // explode
        else if (it.kind === 'runa') it.body.position.y = -u * u * (H + 0.1);             // afunda-se, acesa
        else if (it.kind === 'gelo') it.body.scale.set(1 + u * 0.12, Math.max(0.02, fade), 1 + u * 0.5); // derrete
        else it.body.scale.set(1 - u * 0.25, Math.max(0.02, 1 - u * u), 1 - u * 0.4);     // arde e murcha
        for (const mat of it.mats) {
          (mat as THREE.Material & { opacity: number }).opacity = it.kind === 'runa' ? 1 - u * 0.6 : fade;
          const s = mat as THREE.MeshStandardMaterial;
          if (it.kind === 'heras' && s.emissive) { s.emissive.setRGB(1.6 * (1 - u), 0.45 * (1 - u), 0.03); s.color.multiplyScalar(1 - dt * 2.5); }
          if (it.kind === 'runa' && (mat as THREE.MeshBasicMaterial).map) (mat as THREE.MeshBasicMaterial).color.setScalar(1.5 + 3 * Math.sin(u * Math.PI));
        }
        if (u >= 1) it.burn = 2;
      });
    },
  };
}
