// As três montarias do Reino Animal: corpo esculpido, pele ou pelo com textura, manta com o gradiente da casa.
// Cada uma sabe animar-se (respirar, andar, abanar a cauda e as orelhas).
import * as THREE from 'three';
import { hdr } from './common';
import { brandAt } from '../core/theme';
import { stuff, turned, weld } from './sculpt';

export type Beast = 'elephant' | 'monkey' | 'gazelle';
export interface Animal { group: THREE.Group; ride: number; animate(t: number, speed: number): void }
export const BEAST_COLOR: Record<Beast, number> = { elephant: 0x9fb4ff, monkey: 0xffa24a, gazelle: 0xffe27a };
const RIDE: Record<Beast, number> = { elephant: 0.5, monkey: 0.5, gazelle: 0.475 };

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const put = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
const ball = (r: number, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const s = put(new THREE.SphereGeometry(r, 24, 18), m, x, y, z); s.scale.set(sx, sy, sz); return s; };
/** tubo que muda de grossura ao longo do caminho */
const taper = (pts: THREE.Vector3[], r0: number, r1: number, m: THREE.Material, n = 22, ring = 0) => {
  const path = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(path, n, 1, 12), p = g.attributes.position, c = V(0, 0, 0);
  for (let i = 0; i <= n; i++) { path.getPointAt(i / n, c); const r = (r0 + (r1 - r0) * (i / n)) * (1 + (ring && i % 2 ? ring : 0)); for (let j = 0; j <= 12; j++) { const q = i * 13 + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * r, c.y + (p.getY(q) - c.y) * r, c.z + (p.getZ(q) - c.z) * r); } }
  g.computeVertexNormals(); return new THREE.Mesh(g, m);
};

function eyes(head: THREE.Object3D, y: number, z: number, gap: number, r: number, lid: THREE.Material, iris: number, turn = 0.25) {
  const white = new THREE.MeshBasicMaterial({ color: hdr(0xfff6e8, 1.1), toneMapped: false }), black = new THREE.MeshBasicMaterial({ color: 0x0a0608 }), col = new THREE.MeshBasicMaterial({ color: hdr(iris, 1.1), toneMapped: false }), shine = new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 1.8), toneMapped: false });
  for (const s of [-1, 1]) {
    const e = new THREE.Group(); e.position.set(s * gap, y, z); e.rotation.y = s * turn; head.add(e);
    e.add(ball(r, white, 0, 0, 0, 1, 1.08, 0.7), ball(r * 0.68, col, 0, 0, r * 0.32, 1, 1.05, 0.6), ball(r * 0.44, black, 0, 0, r * 0.5, 1, 1.15, 0.6), ball(r * 0.17, shine, r * 0.24, r * 0.3, r * 0.7));
    const l = put(new THREE.SphereGeometry(r * 1.14, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), lid); l.rotation.x = -0.3; l.rotation.z = -s * 0.12; e.add(l);
  }
}

/** Manta de montar: gradiente azul, violeta e fúcsia, com debrum e borlas douradas. */
function saddle(body: THREE.Group, y: number, z: number, rx: number, ry: number, len: number, drop: number, gold: THREE.Material) {
  const g = new THREE.CylinderGeometry(1, 1, len, 30, 8, true, -drop, drop * 2).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getY(i)), v = p.getZ(i) / len + 0.5;   // a = 0 em cima
    k.set(brandAt(v)); const edge = Math.abs(a) > drop * 0.88 || v < 0.07 || v > 0.93; if (edge) k.set(0xffd060); else if (Math.abs(((v * 6) % 1) - 0.5) < 0.09 && Math.abs(a) > drop * 0.35) k.set(0xffe9b0);
    c.set([k.r, k.g, k.b], i * 3); p.setXYZ(i, Math.sin(a) * rx, Math.cos(a) * ry, p.getZ(i));
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
  body.add(put(g, stuff('cloth', 0xffffff, { side: THREE.DoubleSide, emissive: 0x5a2a8a, emissiveIntensity: 0.18 }), 0, y, z));
  for (const s of [-1, 1]) for (const e of [-1, 1]) { const x = s * Math.sin(drop) * rx, yy = y + Math.cos(drop) * ry; body.add(ball(0.013, gold, x, yy - 0.012, z + e * len * 0.44)); body.add(put(new THREE.ConeGeometry(0.013, 0.045, 10), gold, x, yy - 0.04, z + e * len * 0.44)); }
}

function sculpt(kind: Beast): THREE.Group {
  const group = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group(), legs: THREE.Group[] = [], wag: THREE.Group[] = [];
  group.add(body); body.add(head, tail);
  const gold = stuff('metal', 0xf0bc48, { emissive: 0x5a3c08, emissiveIntensity: 0.4 });
  const limb = (x: number, z: number, h: number, pts: [number, number][], m: THREE.Material) => { const l = new THREE.Group(); l.position.set(x, h, z); l.add(put(turned(pts, 18), m)); legs.push(l); body.add(l); return l; };
  const lock = (to: THREE.Object3D, m: THREE.Material, x: number, y: number, z: number, L: number, w: number, dir: THREE.Vector3) => { const c = put(new THREE.ConeGeometry(w, L, 7).translate(0, L * 0.42, 0), m, x, y, z); c.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize()); to.add(c); };
  if (kind === 'elephant') {
    const glow = { emissive: 0x2a3460, emissiveIntensity: 0.4 }, skin = stuff('leather', 0x9aa6d0, { roughness: 0.8, normalScale: new THREE.Vector2(0.35, 0.35), ...glow }), pink = stuff('skin', 0xffa8c8, { emissive: 0x7a2a4a, emissiveIntensity: 0.35 }), ivory = stuff('skin', 0xfff6e0, { roughness: 0.35 });
    body.add(ball(0.24, skin, 0, 0.32, -0.05, 1.04, 0.9, 1.22), ball(0.17, skin, 0, 0.36, 0.12, 1.02, 1, 0.9), ball(0.16, skin, 0, 0.33, -0.2, 1.1, 0.95, 0.9));
    head.position.set(0, 0.42, 0.25);
    head.add(ball(0.155, skin, 0, 0, 0, 1, 1.05, 0.95), ball(0.075, skin, -0.055, 0.115, 0.0), ball(0.075, skin, 0.055, 0.115, 0.0), ball(0.075, skin, 0, -0.09, 0.09, 1.1, 0.8, 1));
    head.add(taper([V(0, -0.01, 0.1), V(0, -0.1, 0.2), V(0, -0.22, 0.215), V(0, -0.29, 0.25), V(0, -0.27, 0.33)], 0.066, 0.03, skin, 30, 0.07));
    const tip = put(new THREE.TorusGeometry(0.022, 0.013, 8, 16), pink, 0, -0.262, 0.342); tip.rotation.x = -0.5; head.add(tip);
    for (const s of [-1, 1]) {
      // orelha em leque, côncava, com a orla ondulada
      const ear = new THREE.Group(); ear.position.set(s * 0.12, 0.035, -0.03); head.add(ear); wag.push(ear);
      for (const [m, k, z] of [[skin, 1, 0], [pink, 0.76, 0.012]] as const) {
        const g = new THREE.CircleGeometry(1, 40), q = g.attributes.position, n = 8, disc = new THREE.RingGeometry(0.001, 1, 40, n), p = disc.attributes.position; void q; g.dispose();
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x), w = 1 + 0.05 * Math.sin(a * 7) * r; p.setXYZ(i, x * 0.135 * k * w * (y > 0 ? 1 : 0.88), y * 0.165 * k * w - (y < 0 ? 0.02 * r : 0), 0.035 * r * r + z + 0.008 * Math.sin(a * 7) * r * r); }
        disc.computeVertexNormals(); const e = put(disc, m === skin ? stuff('leather', 0x9aa6d0, { side: THREE.DoubleSide, roughness: 0.8, ...glow }) : m, s * 0.115, 0, 0); ear.add(e);
      }
      head.add(taper([V(s * 0.065, -0.085, 0.1), V(s * 0.095, -0.15, 0.17), V(s * 0.085, -0.155, 0.26)], 0.02, 0.005, ivory, 14));
      head.add(put(new THREE.TorusGeometry(0.021, 0.007, 8, 16), gold, s * 0.072, -0.1, 0.118));
    }
    eyes(head, 0.045, 0.118, 0.082, 0.028, skin, 0x7a4a20, 0.5);
    // testeira dourada com pedra
    head.add(put(new THREE.OctahedronGeometry(0.026).scale(1, 1.4, 0.6), new THREE.MeshBasicMaterial({ color: hdr(0xff4fd8, 1.8), toneMapped: false }), 0, 0.1, 0.152)); const band = put(new THREE.TorusGeometry(0.155, 0.009, 8, 36), gold, 0, 0.075, 0.0); band.rotation.x = Math.PI / 2 - 0.25; head.add(band);
    for (const [x, z] of [[-0.13, 0.12], [0.13, 0.12], [-0.13, -0.22], [0.13, -0.22]]) { const l = limb(x, z, 0.22, [[0, 0.05], [0.078, 0.02], [0.068, -0.08], [0.062, -0.14], [0.074, -0.2], [0.07, -0.22], [0, -0.22]], skin); for (let k = -1; k <= 1; k++) l.add(ball(0.017, ivory, k * 0.032, -0.203, 0.064 - Math.abs(k) * 0.01, 1, 0.9, 0.5)); }
    saddle(body, 0.31, -0.06, 0.262, 0.236, 0.27, 1.15, gold);
    tail.position.set(0, 0.42, -0.33); tail.add(taper([V(0, 0, 0), V(0, -0.08, -0.035), V(0, -0.19, -0.03)], 0.015, 0.007, skin, 12)); for (let k = 0; k < 6; k++) lock(tail, stuff('fur', 0x4a4e70), 0, -0.18, -0.03, 0.07, 0.009, V(Math.cos(k) * 0.3, -1, Math.sin(k) * 0.3));
  } else if (kind === 'monkey') {
    const glow = { emissive: 0x5a2408, emissiveIntensity: 0.35 }, fur = stuff('fur', 0xd07a34, glow), furD = stuff('fur', 0x9a4e1e, glow), face = stuff('skin', 0xffd8ac, { emissive: 0x6a3a1a, emissiveIntensity: 0.35 }), fez = stuff('cloth', 0xe02bc0, { emissive: 0x5a0a4a, emissiveIntensity: 0.4 });
    body.add(put(turned([[0, 0.08], [0.1, 0.1], [0.148, 0.18], [0.13, 0.3], [0.09, 0.38], [0, 0.42]], 28), fur, 0, 0, -0.03), ball(0.095, face, 0, 0.225, 0.062, 1, 1.15, 0.62));
    for (let k = 0; k < 14; k++) { const a = (k - 6.5) * 0.2; lock(body, k % 2 ? furD : fur, Math.sin(a) * 0.09, 0.36, Math.cos(a) * 0.075 - 0.02, 0.085, 0.017, V(Math.sin(a) * 0.8, -1, Math.cos(a) * 0.7)); }
    head.position.set(0, 0.49, 0.05);
    head.add(ball(0.125, fur, 0, 0, 0, 1.03, 0.98, 0.98), ball(0.05, face, -0.043, 0.028, 0.088, 1.1, 1.15, 0.62), ball(0.05, face, 0.043, 0.028, 0.088, 1.1, 1.15, 0.62), ball(0.078, face, 0, -0.045, 0.085, 1.15, 0.8, 0.85));
    for (let k = 0; k < 44; k++) { const a = (k / 44) * Math.PI * 2; if (Math.sin(a) > 0.7) continue; lock(head, k % 3 ? fur : furD, Math.cos(a) * 0.1, Math.sin(a) * 0.095, 0.04, 0.05, 0.017, V(Math.cos(a), Math.sin(a) - 0.3, 0.15)); }
    for (const s of [-1, 1]) { head.add(ball(0.05, fur, s * 0.137, 0.015, -0.01, 0.8, 1.05, 0.45), ball(0.034, face, s * 0.142, 0.015, 0.008, 0.75, 1.05, 0.35), ball(0.006, furD, s * 0.014, -0.018, 0.151)); }
    head.add(taper([V(-0.042, -0.058, 0.142), V(0, -0.08, 0.158), V(0.042, -0.058, 0.142)], 0.0045, 0.0045, furD, 12));
    eyes(head, 0.03, 0.112, 0.043, 0.0255, face, 0x8a4a1a);
    // barrete fúcsia com borla
    const cap = new THREE.Group(); cap.position.set(0.02, 0.112, -0.01); cap.rotation.z = -0.2; head.add(cap); cap.add(put(turned([[0.066, 0], [0.062, 0.03], [0.05, 0.072], [0.044, 0.078], [0, 0.079]], 26), fez), put(new THREE.TorusGeometry(0.066, 0.007, 8, 28).rotateX(Math.PI / 2), gold, 0, 0.005, 0), taper([V(0, 0.08, 0), V(0.05, 0.085, 0.01), V(0.075, 0.03, 0.015)], 0.004, 0.004, gold, 10), put(new THREE.ConeGeometry(0.013, 0.036, 10), gold, 0.075, 0.015, 0.015));
    for (const s of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(s * 0.115, 0.35, -0.01); arm.rotation.z = s * 0.45; body.add(arm); wag.push(arm);
      arm.add(put(turned([[0, 0.03], [0.04, 0.01], [0.036, -0.08], [0.029, -0.15], [0.032, -0.22], [0, -0.235]], 16), fur), ball(0.032, face, 0, -0.25, 0.004, 0.9, 1.1, 0.6), put(new THREE.TorusGeometry(0.032, 0.007, 8, 20).rotateX(Math.PI / 2), gold, 0, -0.212, 0));
      for (let f = -1; f <= 1; f++) arm.add(taper([V(f * 0.015, -0.27, 0.004), V(f * 0.021, -0.3, 0.012), V(f * 0.02, -0.318, 0.004)], 0.0085, 0.006, face, 8));
      const l = limb(s * 0.075, -0.02, 0.14, [[0, 0.05], [0.058, 0.02], [0.046, -0.05], [0.034, -0.11], [0, -0.125]], fur); l.add(ball(0.04, face, 0, -0.124, 0.03, 0.9, 0.42, 1.55));
    }
    tail.position.set(0, 0.17, -0.13); tail.add(taper([V(0, 0, 0), V(0, -0.05, -0.15), V(0.03, 0.08, -0.26), V(0.07, 0.24, -0.23), V(0.09, 0.27, -0.13), V(0.08, 0.2, -0.11)], 0.025, 0.013, fur, 34, 0.12));
    // faixa à cintura, com nó
    const sash = stuff('cloth', 0x4a80ff, { emissive: 0x16307a, emissiveIntensity: 0.4 }); body.add(put(new THREE.TorusGeometry(0.146, 0.018, 10, 36).rotateX(Math.PI / 2).scale(1, 1.7, 1), sash, 0, 0.155, -0.03)); for (const s of [-1, 1]) body.add(taper([V(0.09, 0.15, 0.1), V(0.1 + s * 0.012, 0.11, 0.12), V(0.105 + s * 0.028, 0.06, 0.115)], 0.013, 0.018, sash, 10)); body.add(ball(0.02, gold, 0.09, 0.152, 0.105));
  } else {
    const glow = { emissive: 0x5a3a0a, emissiveIntensity: 0.35 }, hide = stuff('fur', 0xf0b050, glow), cream = stuff('fur', 0xfff4da, { emissive: 0x5a4a30, emissiveIntensity: 0.35 }), dark = stuff('fur', 0x5a3418), horn = stuff('bark', 0x6a4a34), hoof = stuff('leather', 0x3a2a24);
    // tronco: peito fundo, cintura fina, risca escura no flanco
    const trunk = put(turned([[0, -0.235], [0.075, -0.215], [0.115, -0.13], [0.1, -0.02], [0.128, 0.11], [0.1, 0.195], [0, 0.235]], 28).rotateX(Math.PI / 2), hide, 0, 0.375, -0.03); trunk.scale.set(0.92, 1.05, 1); body.add(trunk);
    body.add(ball(0.1, cream, 0, 0.325, -0.01, 0.86, 0.62, 1.85));
    for (const s of [-1, 1]) body.add(taper([V(s * 0.106, 0.35, 0.12), V(s * 0.108, 0.325, 0.02), V(s * 0.1, 0.335, -0.08), V(s * 0.103, 0.36, -0.16)], 0.013, 0.007, dark, 16));
    body.add(taper([V(0, 0.4, 0.13), V(0, 0.5, 0.2), V(0, 0.6, 0.235)], 0.078, 0.043, hide, 20), taper([V(0, 0.36, 0.2), V(0, 0.47, 0.247), V(0, 0.57, 0.265)], 0.04, 0.026, cream, 16));
    head.position.set(0, 0.64, 0.27);
    head.add(ball(0.07, hide, 0, 0, 0, 0.95, 1, 1.05), taper([V(0, -0.005, 0.03), V(0, -0.025, 0.095), V(0, -0.045, 0.145)], 0.052, 0.03, hide, 14), ball(0.032, cream, 0, -0.05, 0.142, 1, 0.8, 0.8), ball(0.016, dark, 0, -0.035, 0.172, 1.2, 0.8, 0.6));
    for (const s of [-1, 1]) {
      head.add(taper([V(s * 0.026, 0.055, -0.005), V(s * 0.045, 0.14, -0.045), V(s * 0.07, 0.22, -0.075), V(s * 0.055, 0.3, -0.055)], 0.0165, 0.004, horn, 28, 0.24));   // cornos em lira, com anéis, presos à cabeça
      const ear = new THREE.Group(); ear.position.set(s * 0.055, 0.045, -0.02); ear.rotation.z = -s * 0.95; head.add(ear); wag.push(ear); ear.add(ball(0.05, hide, 0, 0.05, 0, 0.5, 1.15, 0.26), ball(0.036, cream, 0, 0.05, 0.007, 0.45, 1.1, 0.2));
      head.add(taper([V(s * 0.05, 0.012, 0.05), V(s * 0.043, -0.02, 0.1), V(s * 0.028, -0.042, 0.142)], 0.007, 0.004, dark, 10));
    }
    eyes(head, 0.02, 0.042, 0.05, 0.0215, hide, 0x6a3a10, 0.75);
    for (const [x, z, back] of [[-0.066, 0.12, 0], [0.066, 0.12, 0], [-0.07, -0.18, 1], [0.07, -0.18, 1]]) {
      const l = limb(x, z, 0.3, back ? [[0, 0.09], [0.06, 0.05], [0.052, -0.03], [0.024, -0.12], [0.021, -0.15], [0.0155, -0.24], [0.018, -0.275], [0, -0.28]] : [[0, 0.06], [0.04, 0.03], [0.03, -0.06], [0.021, -0.14], [0.015, -0.23], [0.018, -0.275], [0, -0.28]], hide);
      l.add(put(turned([[0, 0], [0.024, 0.002], [0.017, 0.032], [0, 0.034]], 14), hoof, 0, -0.3, 0.004), put(turned([[0.0175, 0], [0.0205, 0.02], [0.018, 0.05]], 14), cream, 0, -0.265, 0));
    }
    tail.position.set(0, 0.43, -0.255); for (let k = 0; k < 9; k++) lock(tail, k % 3 ? dark : cream, 0, 0, 0, 0.12, 0.015, V(Math.cos(k * 0.7) * 0.35, -0.6 + (k % 2) * 0.3, -1));
    saddle(body, 0.375, -0.035, 0.12, 0.128, 0.19, 1.2, gold);
  }
  Object.entries({ body, head, tail }).forEach(([n, o]) => { o.name = n; }); legs.forEach((o, i) => { o.name = 'leg' + i; }); wag.forEach((o, i) => { o.name = 'wag' + i; });
  weld([body, head, tail, ...legs, ...wag], new THREE.Color(BEAST_COLOR[kind]));
  return group;
}

const moulds = new Map<Beast, THREE.Group>();
/** Esculpida uma vez e copiada: montar a meio do jogo não pode dar um soluço. */
export function makeAnimal(kind: Beast): Animal {
  if (!moulds.has(kind)) moulds.set(kind, sculpt(kind));
  const group = moulds.get(kind)!.clone(true), at = (n: string) => group.getObjectByName(n), row = (n: string) => { const l: THREE.Object3D[] = []; for (let i = 0, o; (o = at(n + i)); i++) l.push(o); return l; };
  const body = at('body')!, head = at('head')!, tail = at('tail')!, legs = row('leg'), wag = row('wag');
  return {
    group, ride: RIDE[kind],
    animate(t, speed) {
      const run = Math.min(1, speed), f = t * (kind === 'gazelle' ? 16 : kind === 'monkey' ? 13 : 9);
      body.position.y = Math.abs(Math.sin(f)) * 0.05 * run + Math.sin(t * 2.2) * 0.008;
      legs.forEach((l, i) => { l.rotation.x = Math.sin(f + (i % 2 === 0 ? 0 : Math.PI) + (i > 1 ? Math.PI : 0)) * 0.6 * run; });
      head.rotation.y = Math.sin(t * 0.9) * 0.16 * (1 - run); head.rotation.x = Math.sin(t * 1.4) * 0.05;
      tail.rotation.z = Math.sin(t * 3.4) * 0.3;
      wag.forEach((e, i) => { const s = i % 2 ? 1 : -1; if (kind === 'elephant') e.rotation.y = -s * (0.3 + Math.sin(t * 2.6) * 0.24); else if (kind === 'monkey') e.rotation.x = Math.sin(f + i * Math.PI) * 0.7 * run; });
    },
  };
}
