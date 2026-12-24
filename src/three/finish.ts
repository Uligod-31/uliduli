import * as THREE from 'three';
import { CharKind, CHAR_COLORS } from '../art/characters';
import { drape, faceGeo, grade, Surf, weld } from './sculpt';

// Acabamento dos guardiões: a pose e as ideias de cada um ficam; mudam as matérias, os rostos, as pregas e a luz.

/** raio da cabeça que recebe um rosto esculpido (fundura das olheiras) */
const FACES: Partial<Record<CharKind, [number, number]>> = {
  rei: [0.26, 0.5], acendedor: [0.19, 0.6], rainha: [0.27, 0.35], carcereiro: [0.31, 0.3], geada: [0.28, 0.4], dama: [0.25, 0.4], relojoeiro: [0.38, 0.25], jarl: [0.34, 0.35],
  esfinge: [0.43, 0.3], mestra: [0.36, 0.2], cartografa: [0.34, 0.35], serafim: [0.35, 0.2], lenda: [0.4, 0.3],
};
/** matéria principal (panos e peles) quando não é tecido */
const BODY: Partial<Record<CharKind, Surf>> = { raposa: 'fur', pimpa: 'fur', leao: 'fur', lagarta: 'skin', polvo: 'skin', glitch: 'metal', geada: 'ice', dama: 'bark', sorriso: 'skin', esfinge: 'skin', lenda: 'leather', bibliotecario: 'leather', comandante: 'cloth' };

type Params = Record<string, any>;
const sizeOf = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };
const uvScale = (g: THREE.BufferGeometry, x: number, y: number) => { const u = g.attributes.uv; if (u) for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * x, u.getY(i) * y); return g; };
/** a peça ainda tem a forma com que nasceu (não foi esticada depois)? */
const plain = (g: THREE.BufferGeometry, w: number, h: number) => { const s = sizeOf(g); const c = g.boundingBox!.getCenter(new THREE.Vector3()); return Math.abs(s.x - w) < w * 0.06 && Math.abs(s.z - w) < w * 0.08 && Math.abs(s.y - h) < h * 0.03 && c.length() < h * 0.03; };

function remake(m: THREE.Mesh, kind: CharKind, skins: Set<THREE.Material>): THREE.BufferGeometry | undefined {
  const g = m.geometry, P = (g as any).parameters as Params | undefined, face = FACES[kind];
  if (!P) return;
  if (g.type === 'SphereGeometry' && face && P.radius === face[0]) {
    skins.add(m.material as THREE.Material);
    const s = sizeOf(g), f = faceGeo(face[1]); f.scale(s.x / 0.2, s.y / 0.2, s.z / 0.2); return f;
  }
  if (kind === 'comandante' && g.type === 'SphereGeometry' && P.radius === 0.5) skins.add(m.material as THREE.Material);
  if (g.type === 'SphereGeometry' && P.radius > 0.5) return uvScale(g.clone(), 2.6, 2.6);   // bolas grandes: textura à mesma escala das pequenas
  if (g.type === 'CylinderGeometry') {
    const { radiusTop: a, radiusBottom: b, height: h, radialSegments: n } = P, r = Math.max(a, b);
    if (b >= 0.75 && h > 1.4 && n >= 12 && plain(g, 2 * r, h)) return uvScale(drape(a, b, h, 11, 0.05, 0, Math.PI * 2, kind === 'rainha' ? 0.025 : 0.11).translate(0, h / 2, 0), 2.4, 2);   // saias e mantos ganham pregas
    if (!P.openEnded && n <= 12 && r > 0.035 && r < 0.36 && h > 0.28 && plain(g, 2 * r, h)) {     // braços e pernas: pontas redondas e um pouco de músculo
      const pts: THREE.Vector2[] = [], N = 14;
      for (let i = 0; i <= 5; i++) { const t = (i / 5) * Math.PI / 2; pts.push(new THREE.Vector2(b * Math.sin(t), -h / 2 - b * 0.55 * Math.cos(t))); }
      for (let i = 1; i < N; i++) { const u = i / N; pts.push(new THREE.Vector2((b + (a - b) * u) * (1 + 0.13 * Math.sin(u * Math.PI)), -h / 2 + h * u)); }
      for (let i = 0; i <= 5; i++) { const t = (i / 5) * Math.PI / 2; pts.push(new THREE.Vector2(a * Math.cos(t), h / 2 + a * 0.55 * Math.sin(t))); }
      return new THREE.LatheGeometry(pts, 16);
    }
  }
  if (g.type === 'TubeGeometry' && P.radius > 0.02) {
    const { path, tubularSegments: n, radius: r } = P, t = new THREE.TubeGeometry(path, Math.max(20, n), r, 12);
    const thin = r > 0.055 && kind !== 'pimpa';                                                    // tentáculos e cornos afilam até à ponta
    if (thin) { const p = t.attributes.position, c = new THREE.Vector3(), rows = Math.max(20, n); for (let i = 0; i <= rows; i++) { path.getPointAt(i / rows, c); const k = 1 - 0.82 * Math.pow(i / rows, 1.7); for (let j = 0; j <= 12; j++) { const q = i * 13 + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * k, c.y + (p.getY(q) - c.y) * k, c.z + (p.getZ(q) - c.z) * k); } } t.computeVertexNormals(); }
    return t;
  }
  if (g.type === 'ConeGeometry' && P.radialSegments <= 5 && P.radius > 0.02 && kind !== 'geada' && kind !== 'glitch' && kind !== 'mestra' && plain(g, 2 * P.radius, P.height)) return new THREE.ConeGeometry(P.radius, P.height, 12);
  if (g.type === 'TorusGeometry' && P.radialSegments < 9) return new THREE.TorusGeometry(P.radius, P.tube, P.radius < 0.13 ? 8 : 10, Math.max(P.radius < 0.13 ? 18 : 40, P.tubularSegments), P.arc);
  return;
}

/** Aplica o acabamento e solda tudo por material: mais bonito e com muito menos chamadas de desenho. */
export function finish(group: THREE.Group, kind: CharKind) {
  const skins = new Set<THREE.Material>(), mats = new Set<THREE.MeshStandardMaterial>(), one = new Map<string, THREE.MeshStandardMaterial>();
  group.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    const g = remake(m, kind, skins); if (g) { m.geometry.dispose(); m.geometry = g; }
    let mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.transparent && !mat.map && !Array.isArray(mat)) {   // materiais repetidos passam a um só
      const k = [mat.type, mat.color?.getHex(), mat.roughness, mat.metalness, mat.emissive?.getHex(), mat.emissiveIntensity, mat.side, mat.color ? Math.max(mat.color.r, mat.color.g, mat.color.b).toFixed(2) : ''].join();
      const same = one.get(k); if (same && same !== mat) { if (skins.has(mat)) skins.add(same); m.material = mat = same; } else one.set(k, mat);
    }
    if (mat.isMeshStandardMaterial) mats.add(mat);
  });
  for (const m of mats) {
    if (m.transparent || m.map) continue;
    const hsl = m.color.getHSL({ h: 0, s: 0, l: 0 });
    if (Math.max(m.color.r, m.color.g, m.color.b) < 0.0072 || (m.roughness <= 0.25 && kind !== 'polvo' && kind !== 'comandante')) { m.roughness = Math.min(m.roughness, 0.35); continue; }   // olhos e bocas ficam lisos e húmidos
    grade(m, skins.has(m) ? 'skin' : m.metalness > 0.5 || (kind === 'jarl' && hsl.s < 0.12 && hsl.l > 0.05 && hsl.l < 0.5) ? 'metal' : BODY[kind] ?? (m.roughness < 0.5 ? 'leather' : 'cloth'));
    if (kind === 'polvo') { m.roughness = 0.24; m.normalScale.setScalar(0.9); }
    const L = Math.max(m.color.r, m.color.g, m.color.b); if (L < 0.11) { m.color.multiplyScalar(0.11 / L); m.color.lerp(new THREE.Color(0xffffff), 0.012); }                 // o escuro mostra a textura em vez de ficar buraco
  }
  weld([group], new THREE.Color(CHAR_COLORS[kind]));
}
