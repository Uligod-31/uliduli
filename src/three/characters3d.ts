import * as THREE from 'three';
import { mestra as mestraD, polvo as polvoD, glitch as glitchD, comandante as comandanteD, cartografa as cartografaD, serafim as serafimD, leao as leaoD, lenda as lendaD } from './chars_world2';
import { CharKind } from '../art/characters';
import { glowSprite, hdr, makeClockTexture } from './common';
import { makeUli } from './nightmare';
import { finish } from './finish';
import { drape } from './sculpt';
import { pimpa as pimpaD, lagarta as lagartaD, sorriso as sorrisoD, rainha as rainhaD, carcereiro as carcereiroD, geada as geadaD, relojoeiro as relojoeiroD, bibliotecario as bibliotecarioD, dama as damaD, jarl as jarlD, esfinge as esfingeD } from './chars_dark';

const gloss = (color: number, rough = 0.22, extra: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.1, ...extra });
const emit = (color: number, k = 2) => new THREE.MeshBasicMaterial({ color: hdr(color, k), toneMapped: false });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o;
};
const sph = (r: number, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 40, 28); g.scale(sx, sy, sz); return g; };

function eyes(g: THREE.Group, y: number, gap: number, r: number, pupil = 0x0a0c18, z = 0) {
  for (const s of [-1, 1]) {
    g.add(mesh(sph(r, 1, 1.15, 0.6), emit(0xffffff, 1.3), s * gap, y, z));
    g.add(mesh(sph(r * 0.48), new THREE.MeshBasicMaterial({ color: pupil }), s * gap + s * -r * 0.08, y - r * 0.05, z + r * 0.45));
  }
}

function pimpa(): THREE.Group {
  const g = new THREE.Group();
  const pearl = gloss(0xf1eefc, 0.18, { sheen: 1, sheenColor: new THREE.Color(0xc9a8ff) });
  g.add(mesh(sph(0.5, 0.85, 1.15, 0.8), pearl, 0, 1.55, 0));
  g.add(mesh(sph(0.33), pearl, 0, 2.5, 0.05));
  g.add(mesh(sph(0.085), gloss(0xff6fae, 0.3), 0, 2.42, 0.35));
  eyes(g, 2.56, 0.13, 0.085, 0x2a1a08, 0.27);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.CapsuleGeometry(0.1, 0.85, 8, 16), pearl, s * 0.17, 3.2, 0); ear.rotation.z = -s * 0.22;
    const inner = mesh(new THREE.CapsuleGeometry(0.055, 0.6, 6, 12), gloss(0xff9ecb, 0.4), s * 0.18, 3.2, 0.07); inner.rotation.z = -s * 0.22;
    g.add(ear, inner);
    const brow = mesh(new THREE.BoxGeometry(0.18, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0x20142a }), s * 0.13, 2.7, 0.3); brow.rotation.z = s * 0.45;
    g.add(brow);
    // pernas finíssimas à Dalí
    const leg = mesh(new THREE.CylinderGeometry(0.045, 0.07, 1.4, 12), pearl, s * 0.2, 0.75, 0);
    const foot = mesh(sph(0.1, 1, 0.5, 2), pearl, s * 0.2, 0.04, 0.12);
    g.add(leg, foot);
  }
  const vest = mesh(new THREE.CylinderGeometry(0.46, 0.4, 0.55, 40, 1, true), gloss(0x15161a, 0.3, { side: THREE.DoubleSide }), 0, 1.4, 0);
  g.add(vest);
  for (const y of [1.6, 1.4, 1.2]) g.add(mesh(new THREE.ConeGeometry(0.035, 0.09, 6), new THREE.MeshStandardMaterial({ color: 0xc8ccd6, metalness: 0.9, roughness: 0.25 }), 0.2, y, 0.42));
  for (const s of [-1, 1]) g.add(mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 14), emit(0xff4fd8, 1.6), s * 0.33, 2.6, 0.05));
  // muleta
  const crutch = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 8), gloss(0x7a5232, 0.6), 0.95, 1.15, 0.1); crutch.rotation.z = 0.12;
  const fork = mesh(new THREE.BoxGeometry(0.34, 0.05, 0.05), gloss(0x7a5232, 0.6), 0.82, 2.28, 0.1);
  g.add(crutch, fork);
  // relógio mole pendurado da muleta
  const ct = makeClockTexture();
  const cg = new THREE.CircleGeometry(0.42, 40);
  const p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) - 0.28 * (x / 0.42) ** 2 - 0.05); }
  const clock = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: ct, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
  clock.position.set(1.05, 1.5, 0.15);
  g.add(clock);
  g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), emit(0xffcf4a, 1), 1.0, 1.95, 0.12));
  return g;
}

function lagarta(): THREE.Group {
  const g = new THREE.Group();
  const n = 7;
  for (let i = 0; i < n; i++) {
    const r = 0.44 - i * 0.015;
    const col = i % 2 ? 0x3fbf6a : 0x7be08f;
    g.add(mesh(sph(r), gloss(col, 0.2, { emissive: col, emissiveIntensity: 0.08 }), Math.sin(i * 0.75) * 0.55, 0.45 + i * 0.5, Math.cos(i * 0.75) * 0.12));
    if (i < n - 1) for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), gloss(0x2a7a44, 0.5), Math.sin(i * 0.75) * 0.55 + s * 0.22, 0.12 + i * 0.5, 0.12));
  }
  const hx = Math.sin((n - 1) * 0.75) * 0.55, hy = 0.45 + (n - 1) * 0.5, hz = Math.cos((n - 1) * 0.75) * 0.12;
  const head = new THREE.Group(); head.position.set(hx, hy, hz);
  eyes(head, 0.02, 0.15, 0.1, 0x10301a, 0.3);
  head.add(mesh(new THREE.TorusGeometry(0.15, 0.018, 10, 32), emit(0xffcf4a, 1.6), 0.15, 0.02, 0.37)); // monóculo
  const cap = new THREE.SphereGeometry(0.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.7, 1);
  head.add(mesh(cap, gloss(0xe04a6a, 0.3, { emissive: 0xe04a6a, emissiveIntensity: 0.15 }), 0, 0.28, 0));
  for (const [x, z] of [[-0.2, 0.2], [0.18, 0.28], [0.05, -0.25], [0.3, -0.05], [-0.32, -0.1]]) head.add(mesh(sph(0.065, 1, 0.5, 1), emit(0xffffff, 1.1), x, 0.5 - Math.abs(x) * 0.35 - Math.abs(z) * 0.1, z));
  const smile = mesh(new THREE.TorusGeometry(0.11, 0.015, 8, 20, Math.PI), new THREE.MeshBasicMaterial({ color: 0x20301a }), 0, -0.14, 0.38); smile.rotation.z = Math.PI;
  head.add(smile);
  g.add(head);
  // fumo de cachimbo
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(sph(0.1 + i * 0.06), new THREE.MeshBasicMaterial({ color: 0xd8c8ff, transparent: true, opacity: 0.34 - i * 0.045, depthWrite: false }));
    s.position.set(hx + 0.5 + i * 0.14 + Math.sin(i * 1.7) * 0.12, hy - 0.2 + i * 0.28, 0.25);
    g.add(s);
  }
  return g;
}

function sorriso(): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(sph(0.9 + (i % 3) * 0.3), new THREE.MeshBasicMaterial({ color: 0x3a1a6a, transparent: true, opacity: 0.16, depthWrite: false }));
    m.position.set(Math.sin(i * 2.1) * 0.9, 1.5 + Math.cos(i * 1.3) * 0.7, -0.4 + Math.sin(i) * 0.3);
    g.add(m);
  }
  for (const s of [-1, 1]) {
    const e = mesh(sph(0.22, 1.5, 0.85, 0.4), emit(0xffe36b, 2.4), s * 0.62, 1.95, 0.2); e.rotation.z = -s * 0.35;
    g.add(e, mesh(sph(0.05, 0.4, 2.2, 0.3), new THREE.MeshBasicMaterial({ color: 0x10051f }), s * 0.62, 1.95, 0.4));
    const ear = mesh(new THREE.ConeGeometry(0.28, 0.6, 3), new THREE.MeshBasicMaterial({ color: 0x4a2a8a }), s * 1.0, 2.7, -0.1); ear.rotation.z = -s * 0.35;
    g.add(ear);
    for (const k of [-1, 0, 1]) { const w = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 5), emit(0xb98aff, 1.2), s * 1.3, 1.3 + k * 0.1, 0.1); w.rotation.z = Math.PI / 2 + k * 0.18; g.add(w); }
  }
  const smile = mesh(new THREE.TorusGeometry(1.15, 0.075, 12, 64, Math.PI * 0.8), emit(0xffffff, 2.2), 0, 1.5, 0.2);
  smile.rotation.z = Math.PI + Math.PI * 0.1;
  g.add(smile);
  for (let i = -5; i <= 5; i++) {
    const a = Math.PI * 1.5 + i * 0.12;
    const t = mesh(new THREE.BoxGeometry(0.1, 0.18, 0.05), emit(0xffffff, 1.8), Math.cos(a) * 1.15, 1.5 + Math.sin(a) * 1.15 + 0.12, 0.2);
    t.rotation.z = a + Math.PI / 2;
    g.add(t);
  }
  g.add(glowSprite(0xb98aff, 5, 0.35)); (g.children[g.children.length - 1] as THREE.Sprite).position.set(0, 1.7, -0.5);
  return g;
}

function rainha(): THREE.Group {
  const g = new THREE.Group();
  const roseA = gloss(0xd62a5e, 0.28, { emissive: 0x8a1038, emissiveIntensity: 0.4 }), roseB = gloss(0xff7a9e, 0.28, { emissive: 0xff3f7a, emissiveIntensity: 0.2 });
  for (let j = 0; j < 7; j++) {
    const r = 1.05 - j * 0.14, y = 0.22 + j * 0.27, n = Math.max(6, Math.round(15 - j * 1.4));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + j * 0.4;
      const rose = mesh(sph(0.2 - j * 0.012, 1, 0.7, 1), (i + j) % 2 ? roseA : roseB, Math.cos(a) * r, y, Math.sin(a) * r);
      g.add(rose);
    }
  }
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.7, 24), gloss(0xf4e8f0, 0.2), 0, 2.2, 0));
  g.add(mesh(sph(0.34, 0.9, 1.1, 0.9), gloss(0xf6ece6, 0.15), 0, 2.78, 0));
  for (const s of [-1, 1]) {
    const eye = mesh(sph(0.075, 1.8, 0.6, 0.4), emit(0xff3050, 2), s * 0.13, 2.82, 0.28); eye.rotation.z = -s * 0.35; g.add(eye);
    const brow = mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0x20081a }), s * 0.13, 2.95, 0.3); brow.rotation.z = s * 0.4; g.add(brow);
  }
  g.add(mesh(sph(0.04, 1.6, 0.6, 0.5), emit(0xb01848, 1.2), 0, 2.64, 0.3));
  const crown = new THREE.Group(); crown.position.set(0, 3.25, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const c = mesh(new THREE.ConeGeometry(0.075, 0.38, 6), emit(0xffcf4a, 1.8), Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3); crown.add(c);
  }
  crown.add(mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 40), emit(0xffcf4a, 1.8)).rotateX(Math.PI / 2));
  crown.add(mesh(sph(0.07), emit(0xff2b88, 2.6), 0, 0.28, 0));
  g.add(crown);
  const sc = mesh(new THREE.CylinderGeometry(0.03, 0.03, 3, 8), emit(0xffcf4a, 1.3), 1.35, 1.5, 0.2);
  g.add(sc, mesh(sph(0.2, 1, 0.8, 1), roseB, 1.35, 3.05, 0.2), glowSprite(0xff3f7a, 1.2, 0.8));
  (g.children[g.children.length - 1] as THREE.Sprite).position.set(1.35, 3.05, 0.2);
  return g;
}


/** A Raposa: magra, de olhos que não perdoam, cauda enorme. */
function raposa(): THREE.Group {
  const g = new THREE.Group(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const mk = (c: number) => gloss(c, 0.9, { clearcoat: 0 }), fur = mk(0xd8702c), furD = mk(0x9a4418), cream = mk(0xf2e2c4), dk = mk(0x2a1a14);
  const tb = (p: THREE.Vector3[], r: number, m: THREE.Material, to: THREE.Object3D = g) => to.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 20, r, 12), m));
  const lathe = (pts: [number, number][], m: THREE.Material) => mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(28).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), 30), m);
  // sentada, esguia: ancas largas, peito estreito
  const trunk = lathe([[0, 0.02], [0.42, 0.06], [0.54, 0.35], [0.46, 0.8], [0.31, 1.25], [0.22, 1.62], [0.16, 1.85], [0, 1.95]], fur); trunk.rotation.x = 0.06; g.add(trunk);
  for (const s of [-1, 1]) {
    g.add(mesh(sph(0.3, 0.75, 1.05, 1.15), fur, s * 0.36, 0.36, 0.08)); g.add(mesh(sph(0.13, 1, 0.6, 1.7), dk, s * 0.4, 0.09, 0.42));
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.062, 1.0, 10), fur, s * 0.15, 0.95, 0.33)); g.add(mesh(new THREE.CylinderGeometry(0.066, 0.055, 0.55, 10), dk, s * 0.15, 0.33, 0.36)); g.add(mesh(sph(0.095, 1, 0.6, 1.45), dk, s * 0.15, 0.07, 0.44));
  }
  // peitilho de pelo em madeixas
  const lock = (x: number, y: number, z: number, L: number, w: number, rx: number, rz: number, m: THREE.Material, to: THREE.Object3D = g) => { const c = mesh(new THREE.ConeGeometry(w, L, 9).rotateX(Math.PI).translate(0, -L / 2, 0).scale(1, 1, 0.55), m, x, y, z); c.rotation.set(rx, 0, rz); to.add(c); };
  for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.3; lock(Math.sin(a) * (0.25 + r * 0.012), 1.72 - r * 0.15, Math.cos(a) * (0.2 + r * 0.028) + 0.03, 0.34, 0.075, -0.22, a * 0.35, cream); }
  // cauda enorme, de madeixas, com a ponta creme
  const tail = new THREE.CatmullRomCurve3([V(-0.2, 0.2, -0.4), V(-0.8, 0.2, -0.45), V(-1.12, 0.75, -0.35), V(-0.98, 1.4, -0.3), V(-0.7, 1.85, -0.3)]);
  for (let i = 0; i < 22; i++) { const u = i / 21, p = tail.getPoint(u), d = tail.getTangent(u), R = 0.1 + 0.27 * Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.8, m = u > 0.74 ? cream : i % 5 ? fur : furD;
    g.add(mesh(new THREE.SphereGeometry(R * 0.86, 14, 10), m, p.x, p.y, p.z));
    for (let k = 0; k < 8; k++) { const a = k * 0.785 + i * 0.5, n = V(Math.cos(a), 0, Math.sin(a)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)), c = mesh(new THREE.ConeGeometry(R * 0.36, R * 1.7, 7).translate(0, R * 0.6, 0), m, p.x + n.x * R * 0.55, p.y + n.y * R * 0.55, p.z + n.z * R * 0.55); c.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().multiplyScalar(1.5).add(n).normalize()); g.add(c); } }
  // cabeça: focinho fino, bochechas de pelo, olhos de fenda
  const head = new THREE.Group(); head.position.set(0, 2.16, 0.12); head.rotation.z = 0.06; g.add(head);
  head.add(mesh(sph(0.36, 1.08, 0.88, 0.95), fur)); head.add(mesh(sph(0.17, 1, 0.82, 1), fur, 0, -0.05, 0.3));
  const muz = mesh(new THREE.CapsuleGeometry(0.085, 0.3, 8, 18).rotateX(Math.PI / 2), cream, 0, -0.11, 0.42); head.add(muz); head.add(mesh(new THREE.CapsuleGeometry(0.062, 0.34, 8, 16).rotateX(Math.PI / 2), fur, 0, -0.05, 0.43));
  head.add(mesh(sph(0.052, 1.1, 0.85, 0.9), gloss(0x120c0a, 0.2), 0, -0.055, 0.67)); tb([V(-0.075, -0.15, 0.5), V(0, -0.185, 0.6), V(0.075, -0.15, 0.5)], 0.007, gloss(0x120c0a, 0.4), head);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) lock(s * (0.27 + k * 0.012), 0.02 - k * 0.055, 0.14 - k * 0.02, 0.34 - k * 0.02, 0.07, 0.1, s * (0.95 - k * 0.12), k < 2 ? fur : cream, head);
    const ear = mesh(new THREE.ConeGeometry(0.15, 0.6, 18).scale(1, 1, 0.5), fur, s * 0.24, 0.47, -0.02); ear.rotation.z = -s * 0.24; head.add(ear);
    const inn = mesh(new THREE.ConeGeometry(0.1, 0.42, 18).scale(1, 1, 0.35), dk, s * 0.235, 0.43, 0.045); inn.rotation.z = -s * 0.24; head.add(inn); const tp = mesh(new THREE.ConeGeometry(0.052, 0.2, 14).scale(1, 1, 0.56), dk, s * 0.288, 0.67, -0.02); tp.rotation.z = -s * 0.24; head.add(tp);
    const rim = mesh(sph(0.078, 1.65, 0.8, 0.45), gloss(0x120c0a, 0.3), s * 0.165, 0.075, 0.288); rim.rotation.z = s * 0.38; head.add(rim);
    const eye = mesh(sph(0.058, 1.6, 0.72, 0.5), emit(0xffd24a, 2.4), s * 0.165, 0.075, 0.306); eye.rotation.z = s * 0.38; head.add(eye); head.add(mesh(sph(0.018, 0.5, 2.1, 0.5), new THREE.MeshBasicMaterial({ color: 0x000000 }), s * 0.16, 0.075, 0.332));
    for (let k = 0; k < 3; k++) tb([V(s * 0.06, -0.11, 0.55), V(s * 0.24, -0.1 - k * 0.035, 0.56), V(s * 0.42, -0.06 - k * 0.07, 0.48)], 0.004, cream, head);
  }
  // o cachecol dourado do príncipe, com franjas
  const gold = mk(0xf2b73c), sc = mesh(new THREE.TorusGeometry(0.24, 0.085, 12, 36).rotateX(Math.PI / 2), gold, 0, 1.79, 0.05); sc.rotation.z = 0.1; g.add(sc);
  tb([V(0.16, 1.76, 0.22), V(0.3, 1.5, 0.4), V(0.34, 1.15, 0.44)], 0.053, gold); for (let k = 0; k < 5; k++) lock(0.3 + k * 0.022, 1.16, 0.44, 0.17, 0.016, 0, (k - 2) * 0.08, gold);
  return g;
}

/** O Rei Sem Súbditos: coroa maior do que a cabeça, manto vazio, dedo apontado. */
function rei(): THREE.Group {
  const g = new THREE.Group();
  const robe = gloss(0x6a1a26, 0.9, { clearcoat: 0, side: THREE.DoubleSide }), ermine = gloss(0xe9e2d4, 0.95, { clearcoat: 0 }), skin = gloss(0xd0c0a6, 0.85, { clearcoat: 0 });
  const goldM = gloss(0xd9ad3c, 0.35, { metalness: 0.7, emissive: 0x5a3c08, emissiveIntensity: 0.7 });
  g.add(mesh(new THREE.CylinderGeometry(0.3, 1.2, 2.4, 20, 1, true), robe, 0, 1.2, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.48, 0.4, 0.34, 20), ermine, 0, 2.38, 0));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.add(mesh(sph(0.04, 1, 2.4, 1), new THREE.MeshBasicMaterial({ color: 0x15100e }), Math.cos(a) * 0.46, 2.3, Math.sin(a) * 0.46)); }
  g.add(mesh(sph(0.26, 0.9, 1.15, 0.95), skin, 0, 2.8, 0.04));
  for (const s of [-1, 1]) {
    g.add(mesh(sph(0.05, 1.4, 0.7, 0.5), emit(0xffd36a, 2.2), s * 0.09, 2.82, 0.26));
    g.add(mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x20120c }), s * 0.09, 2.92, 0.27).rotateZ(s * 0.35));
  }
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.012, 0.02), new THREE.MeshBasicMaterial({ color: 0x20120c }), 0, 2.68, 0.28));
  const crown = new THREE.Group(); crown.position.y = 3.15;
  crown.add(mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.2, 16, 1, true), goldM, 0, 0, 0));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; crown.add(mesh(new THREE.ConeGeometry(0.075, 0.34, 5), goldM, Math.cos(a) * 0.33, 0.25, Math.sin(a) * 0.33)); }
  crown.add(mesh(sph(0.06), emit(0xff2b50, 2.2), 0, 0.02, 0.36));
  crown.rotation.z = 0.12; g.add(crown);
  // braço comprido a apontar
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), tb = (p: THREE.Vector3[], r: number, m: THREE.Material) => g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 20, r, 12), m));
  tb([P(0.3, 2.2, 0.05), P(0.72, 1.98, 0.25), P(1.08, 2.06, 0.6)], 0.054, robe); g.add(mesh(new THREE.TorusGeometry(0.075, 0.03, 8, 20), ermine, 1.06, 2.06, 0.58).rotateY(0.8));
  g.add(mesh(sph(0.075, 1, 0.8, 1), skin, 1.14, 2.08, 0.66)); tb([P(1.16, 2.09, 0.68), P(1.27, 2.12, 0.78), P(1.4, 2.13, 0.88)], 0.02, skin);
  for (let f = 0; f < 3; f++) tb([P(1.16, 2.05 - f * 0.02, 0.69), P(1.23, 2.03 - f * 0.03, 0.74), P(1.19, 1.98 - f * 0.02, 0.7)], 0.02, skin);
  tb([P(-0.3, 2.2, 0.05), P(-0.66, 1.9, 0.2), P(-0.79, 1.72, 0.3)], 0.054, robe); g.add(mesh(sph(0.08), skin, -0.8, 1.7, 0.32));
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; g.add(mesh(new THREE.IcosahedronGeometry(0.1, 1), ermine, Math.cos(a) * 1.2, 0.07, Math.sin(a) * 1.2)); }
  const sc = mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), goldM, -0.8, 1.3, 0.3); g.add(sc, mesh(sph(0.14), goldM, -0.8, 2.55, 0.3));
  return g;
}

/** O Acendedor: fino como o próprio candeeiro, de costas curvadas, a segurar a única luz. */
function acendedor(): THREE.Group {
  const g = new THREE.Group(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const mk = (c: number, r = 0.9) => gloss(c, r, { clearcoat: 0 }), coat = mk(0x3a4a6a), skin = mk(0xd8c8ae, 0.85), dk = mk(0x24222a, 0.45), wool = mk(0xb03a3a), iron = new THREE.MeshStandardMaterial({ color: 0x4a4e58, roughness: 0.4, metalness: 0.85 }), brass = new THREE.MeshStandardMaterial({ color: 0xd0a040, roughness: 0.3, metalness: 0.85 });
  const tb = (p: THREE.Vector3[], r: number, m: THREE.Material) => g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 22, r, 12), m));
  for (const s of [-1, 1]) { g.add(mesh(new THREE.CylinderGeometry(0.075, 0.06, 1.3, 10), dk, s * 0.15, 0.75, 0)); g.add(mesh(sph(0.12, 0.9, 0.6, 1.8), dk, s * 0.15, 0.07, 0.1)); }
  // casacão gasto, de abas abertas, costas curvadas ao peso da noite
  const body = new THREE.Group(); body.position.set(0, 1.35, 0); body.rotation.x = 0.2; g.add(body);
  body.add(mesh(new THREE.LatheGeometry(new THREE.SplineCurve([[0.27, 0], [0.3, 0.25], [0.31, 0.65], [0.29, 0.95], [0.2, 1.18], [0.08, 1.27]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(24), 32), coat));
  const skirt = mesh(drape(0.28, 0.5, 0.95, 9, 0.12, 0.3, Math.PI * 2 - 0.6), gloss(0x3a4a6a, 0.9, { clearcoat: 0, side: THREE.DoubleSide }), 0, 1.4, 0); g.add(skirt);
  for (let k = 0; k < 5; k++) for (const s of [-1, 1]) body.add(mesh(sph(0.026, 1, 1, 0.6), brass, s * 0.09, 0.16 + k * 0.17, 0.302 - Math.max(0, k - 3) * 0.03));
  const cape = mesh(drape(0.17, 0.44, 0.42, 8, 0.05), gloss(0x2c3a56, 0.9, { clearcoat: 0, side: THREE.DoubleSide }), 0, 2.62, 0.22); cape.rotation.x = 0.2; g.add(cape);
  // cachecol comprido ao vento
  g.add(mesh(new THREE.TorusGeometry(0.15, 0.075, 12, 30).rotateX(Math.PI / 2), wool, 0, 2.68, 0.26)); tb([V(-0.1, 2.66, 0.16), V(-0.5, 2.6, -0.1), V(-0.85, 2.75, -0.2), V(-1.2, 2.6, -0.32)], 0.052, wool);
  // cabeça e cartola amolgada
  g.add(mesh(sph(0.19, 0.95, 1.2, 1), skin, 0, 2.97, 0.33));
  for (const s of [-1, 1]) { g.add(mesh(sph(0.034, 1.4, 0.8, 0.5), new THREE.MeshBasicMaterial({ color: 0x0a0706 }), s * 0.074, 3.0, 0.483)); g.add(mesh(sph(0.02, 1.4, 0.8, 0.6), emit(0xffc060, 2.4), s * 0.074, 3.0, 0.498)); tb([V(s * 0.02, 2.9, 0.53), V(s * 0.09, 2.88, 0.52), V(s * 0.16, 2.92, 0.46)], 0.022, mk(0xc8c0b4)); }
  const hat = new THREE.Group(); hat.position.set(0, 3.14, 0.31); hat.rotation.set(-0.08, 0, 0.12); g.add(hat);
  hat.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.025, 36), dk)); hat.add(mesh(new THREE.LatheGeometry([[0.185, 0], [0.18, 0.15], [0.172, 0.28], [0.195, 0.42], [0.18, 0.45], [0, 0.44]].map(([r, y]) => new THREE.Vector2(r, y)), 32), dk)); hat.add(mesh(new THREE.CylinderGeometry(0.19, 0.192, 0.07, 32), wool, 0, 0.055, 0));
  // braços: um segura a vara, o outro protege a chama
  const grip = (x: number, y: number, z: number) => { g.add(mesh(sph(0.075, 1, 1.1, 0.9), skin, x, y, z)); for (let f = 0; f < 4; f++) tb([V(x - 0.05, y + 0.06 - f * 0.036, z + 0.03), V(x + 0.03, y + 0.06 - f * 0.036, z + 0.085), V(x + 0.075, y + 0.05 - f * 0.036, z + 0.02)], 0.021, skin); };
  tb([V(0.24, 2.42, 0.2), V(0.6, 2.05, 0.42), V(0.8, 2.38, 0.34)], 0.0549, coat); g.add(mesh(new THREE.TorusGeometry(0.066, 0.02, 8, 20).rotateX(1.2), brass, 0.79, 2.35, 0.34)); grip(0.84, 2.48, 0.3);
  tb([V(-0.24, 2.42, 0.2), V(-0.42, 1.95, 0.44), V(-0.3, 1.72, 0.62)], 0.0549, coat); grip(-0.3, 1.66, 0.64);
  // vara com candeeiro de ferro e vidro
  g.add(mesh(new THREE.CylinderGeometry(0.028, 0.034, 3.3, 10), iron, 0.88, 1.65, 0.3)); for (const y of [0.9, 2.0, 3.0]) g.add(mesh(new THREE.TorusGeometry(0.036, 0.014, 8, 18).rotateX(Math.PI / 2), brass, 0.88, y, 0.3));
  const L = new THREE.Group(); L.position.set(0.88, 3.3, 0.3); g.add(L);
  L.add(mesh(new THREE.CylinderGeometry(0.15, 0.07, 0.09, 6), iron)); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6, b = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.44, 6), iron, Math.sin(a) * 0.165, 0.26, Math.cos(a) * 0.165); L.add(b); }
  L.add(mesh(new THREE.ConeGeometry(0.25, 0.17, 6), iron, 0, 0.55, 0), mesh(sph(0.035), brass, 0, 0.66, 0));
  L.add(mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.4, 6, 1, true), new THREE.MeshBasicMaterial({ color: hdr(0xffc060, 1.2), transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), 0, 0.26, 0));
  L.add(mesh(new THREE.LatheGeometry(new THREE.SplineCurve([[0, 0], [0.07, 0.05], [0.066, 0.13], [0.028, 0.24], [0, 0.33]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(18).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), 18), emit(0xffd98a, 2.6), 0, 0.08, 0));
  const gl = glowSprite(0xffc060, 3.2, 0.7); gl.position.set(0.88, 3.56, 0.3); g.add(gl);
  return g;
}

/** Pesadelo: tira cor e brilho de plástico a tudo o que não seja luz própria. */
function grimy(g: THREE.Group, k = 0.5) {
  const done = new Set<THREE.Material>();   // uma vez por material: repetido por peça, as cores acabavam pretas
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (!m || (m as THREE.MeshBasicMaterial).isMeshBasicMaterial || done.has(m)) return;
    done.add(m);
    const sm = m as THREE.MeshPhysicalMaterial;
    if (sm.color) { const hsl = { h: 0, s: 0, l: 0 }; sm.color.getHSL(hsl); sm.color.setHSL(hsl.h, hsl.s * (1 - k), hsl.l * 0.8); }
    if ('roughness' in sm) sm.roughness = Math.max(sm.roughness, 0.8);
    if ('clearcoat' in sm) sm.clearcoat = 0;
    if ('emissiveIntensity' in sm) sm.emissiveIntensity *= 0.5;
  });
}

type Portrait = { group: THREE.Group; center: THREE.Vector3; dist: number };
const moulds = new Map<CharKind, Portrait>();
/** Cada guardião é esculpido uma vez e copiado (o nível do concerto, o palco e o retrato partilham as peças). */
export function buildPortrait(kind: CharKind): Portrait {
  if (kind === 'uli') return buildPortraitRaw(kind);
  let p = moulds.get(kind);
  if (p) moulds.delete(kind);
  else { p = buildPortraitRaw(kind); if (kind === 'raposa' || kind === 'rei') grimy(p.group, 0.15); finish(p.group, kind); }
  moulds.set(kind, p); if (moulds.size > 4) moulds.delete(moulds.keys().next().value!);
  return { ...p, group: p.group.clone(true) };
}

function buildPortraitRaw(kind: CharKind): { group: THREE.Group; center: THREE.Vector3; dist: number } {
  switch (kind) {
    case 'uli': {
      const u = makeUli(); u.scale.setScalar(3.4);
      const U = u.userData; (U.armR as THREE.Object3D).rotation.z = -0.5; (U.armL as THREE.Object3D).rotation.z = 0.15;
      (U.scarf as THREE.Mesh[]).forEach((s, i) => { s.position.set(Math.sin(i * 0.9) * 0.05, 0.5 + i * 0.012, -0.1 - i * 0.085); s.rotation.z = Math.sin(i * 0.9) * 0.3; });
      u.rotation.y = 0.5;
      return { group: u, center: new THREE.Vector3(0, 1.45, 0), dist: 9.2 };
    }
    case 'pimpa': return { group: pimpaD(), center: new THREE.Vector3(0.1, 2.55, 0), dist: 11 };
    case 'lagarta': return { group: lagartaD(), center: new THREE.Vector3(-0.3, 2.3, 0), dist: 12.5 };
    case 'sorriso': return { group: sorrisoD(), center: new THREE.Vector3(0, 2.0, 0), dist: 7.6 };
    case 'raposa': return { group: raposa(), center: new THREE.Vector3(-0.25, 1.45, 0), dist: 7.6 };
    case 'rei': return { group: rei(), center: new THREE.Vector3(0.2, 1.9, 0), dist: 9.2 };
    case 'acendedor': return { group: acendedor(), center: new THREE.Vector3(0.1, 2.2, 0), dist: 9.4 };
    case 'carcereiro': return { group: carcereiroD(), center: new THREE.Vector3(0, 2.3, 0), dist: 9.2 };
    case 'geada': return { group: geadaD(), center: new THREE.Vector3(0.2, 2.4, 0), dist: 8.8 };
    case 'relojoeiro': return { group: relojoeiroD(), center: new THREE.Vector3(0, 2.2, 0), dist: 8.2 };
    case 'bibliotecario': return { group: bibliotecarioD(), center: new THREE.Vector3(0, 2.5, 0), dist: 8.6 };
    case 'dama': return { group: damaD(), center: new THREE.Vector3(0.15, 3.0, 0), dist: 8.4 };
    case 'jarl': return { group: jarlD(), center: new THREE.Vector3(0.1, 2.75, 0.3), dist: 9.0 };
    case 'esfinge': return { group: esfingeD(), center: new THREE.Vector3(0, 3.5, 0.3), dist: 8.8 };
    case 'mestra': return { group: mestraD(), center: new THREE.Vector3(0, 3.0, 0), dist: 9.6 };
    case 'polvo': return { group: polvoD(), center: new THREE.Vector3(0, 2.6, 0.3), dist: 10.6 };
    case 'glitch': return { group: glitchD(), center: new THREE.Vector3(0, 2.7, 0), dist: 9.8 };
    case 'comandante': return { group: comandanteD(), center: new THREE.Vector3(0, 2.9, 0), dist: 9.4 };
    case 'cartografa': return { group: cartografaD(), center: new THREE.Vector3(0, 3.0, 0.3), dist: 9.4 };
    case 'serafim': return { group: serafimD(), center: new THREE.Vector3(0, 3.0, 0), dist: 10.2 };
    case 'leao': return { group: leaoD(), center: new THREE.Vector3(0, 2.5, 0.5), dist: 9.4 };
    case 'lenda': return { group: lendaD(), center: new THREE.Vector3(0, 2.9, 0.3), dist: 9.0 };
    case 'rainha': return { group: rainhaD(), center: new THREE.Vector3(0.5, 2.35, 0), dist: 10.5 };
  }
}
