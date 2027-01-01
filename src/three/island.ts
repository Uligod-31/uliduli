import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Maze, neighbor, DIRS } from '../core/maze';
import { buildIceFx, buildLavaFx, buildWarpFx, buildHoleFx, buildHazardFx, buildCloudFx, IceFx, LavaFx, WorldFx } from './mechfx';
import { Pal } from '../core/theme';
import { mulberry32 } from '../core/rng';
import { collectWalls } from '../art/render';
import { buildBarrierFx, BarrierFx } from './barriers';
import { buildRuleFx, RuleFx } from './rulefx';
import { isRule, startState } from '../core/rules';
import { smooth, vnoise, disposeTree, hdr } from './common';
import { FLOOR_COVER, TURN } from './cover';
import { contactMap, litByFire, matter, MATTER } from './firelight';
import { noiseNormal } from './pbr';
import { buildPlanetBody } from './planet';
import { wallPBR, floorPBR } from './pbr2';
import { Spray } from './spray';
import { buildDecor, DecorOpts } from './decor';

export const WALL_H = 0.52;
export const WALL_T = 0.27;
export const FLOOR_T = 0.45;

export interface DynWall { group: THREE.Group; closed: boolean; cur: number; vel: number; target: number }

export interface Island {
  group: THREE.Group;
  dyn: DynWall[];
  radius: number;
  barriers?: BarrierFx;
  rule?: RuleFx;
  cellPos(i: number, out?: THREE.Vector3): THREE.Vector3;
  gridPos(gx: number, gy: number, out?: THREE.Vector3): THREE.Vector3;
  update(dt: number, t?: number): void;
  pulse(p: number): void;
  dispose(): void;
  layers?: THREE.Group[];                 // anéis: um grupo por camada (roda inteiro)
  setRingTarget?(layer: number): void;    // assinala o anel que o botão vai rodar
  ice?: IceFx;
  lava?: LavaFx;
  fx?: WorldFx;
}

function paint(g: THREE.BufferGeometry, v: number) {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3).fill(v);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

/** Como se gasta cada matéria: raio da aresta, lascas arrancadas, brilho do gume e quanto a parede amolece. */
interface Edge { r: number; chip: number; wear: number; soft: number }
const EDGES: Record<string, Edge> = {
  stone: { r: 0.062, chip: 0.03, wear: 0.34, soft: 1 }, obsidian: { r: 0.05, chip: 0.034, wear: 0.5, soft: 0.8 }, hiero: { r: 0.06, chip: 0.036, wear: 0.26, soft: 0.8 },
  runes: { r: 0.06, chip: 0.032, wear: 0.4, soft: 0.8 }, bark: { r: 0.085, chip: 0.022, wear: 0.22, soft: 1.1 }, jungle: { r: 0.08, chip: 0.008, wear: 0.24, soft: 0.8 },
  ice: { r: 0.07, chip: 0.018, wear: 0.42, soft: 1 }, cloud: { r: 0.105, chip: 0, wear: 0.06, soft: 1.2 }, ink: { r: 0.06, chip: 0.014, wear: 0.4, soft: 0.9 },
  brass: { r: 0.042, chip: 0.004, wear: 0.55, soft: 0.6 }, mandala: { r: 0.05, chip: 0.008, wear: 0.42, soft: 0.8 }, hull: { r: 0.042, chip: 0.004, wear: 0.5, soft: 0.4 },
  circuit: { r: 0.04, chip: 0.002, wear: 0.6, soft: 0.4 }, astral: { r: 0.052, chip: 0.012, wear: 0.42, soft: 0.8 }, shelves: { r: 0.038, chip: 0.006, wear: 0.36, soft: 0.5 }, amp: { r: 0.046, chip: 0.004, wear: 0.5, soft: 0.4 },
};

const SOFT = new Set(['stone', 'cloud', 'ink']);
/** Fiadas de cada textura: dá para subir ou descer um número certo delas sem cortar pedras. */
const COURSES: Record<string, number> = { obsidian: 6, ice: 6, brass: 5, runes: 5, hiero: 5, shelves: 4 };
const WALL_LEN = 1 + WALL_T;
const moulds = new Map<string, { g: THREE.BufferGeometry; side: Uint8Array; edge: Float32Array; twins: Uint32Array }>();
/** Molde da parede: caixa sem base (nunca se vê), com linhas a mais junto às arestas para as poder arredondar. Faz-se uma vez por matéria. */
function wallMould(kind: string, r: number) {
  const old = moulds.get(kind); if (old) return old;
  const h = WALL_H, t = WALL_T, L = WALL_LEN, hx = L / 2, hz = t / 2;
  const line = (half: number, mid: number[]) => [-half, -half + r * 0.34, -half + r, ...mid, half - r, half - r * 0.34, half];
  const xs = line(hx, [-0.42, -0.25, -0.08, 0.08, 0.25, 0.42]), zs = line(hz, []), ys = [0, 0.16, 0.3, h - r, h - r * 0.34, h];
  const P: number[] = [], S: number[] = [], I: number[] = [];
  const sheet = (us: number[], vs: number[], at: (u: number, v: number) => [number, number, number], side: number, flip: boolean) => {
    const base = P.length / 3, w = us.length;
    for (const v of vs) for (const u of us) { P.push(...at(u, v)); S.push(side); }
    for (let j = 0; j + 1 < vs.length; j++) for (let i = 0; i + 1 < w; i++) { const a = base + j * w + i, b = a + 1, c = a + w, d = c + 1; if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
  };
  sheet(xs, ys, (x, y) => [x, y, hz], 0, false); sheet(xs, ys, (x, y) => [x, y, -hz], 0, true);
  sheet(zs, ys, (z, y) => [hx, y, z], 1, true); sheet(zs, ys, (z, y) => [-hx, y, z], 1, false);
  sheet(xs, zs, (x, z) => [x, h, z], 2, true);
  const n = P.length / 3, edge = new Float32Array(n), key = new Map<string, number>(), twins = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const k = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`; if (!key.has(k)) key.set(k, i); twins[i] = key.get(k)!;
    // esfera a rolar na aresta: o que passa do miolo volta para o raio
    const cx = Math.max(-hx + r, Math.min(hx - r, x)), cy = Math.min(h - r, y), cz = Math.max(-hz + r, Math.min(hz - r, z));
    const dx = x - cx, dy = y - cy, dz = z - cz, d = Math.hypot(dx, dy, dz), out = +(Math.abs(dx) > 1e-6) + +(dy > 1e-6) + +(Math.abs(dz) > 1e-6);
    if (out > 1) { P[i * 3] = cx + (dx / d) * r; P[i * 3 + 1] = cy + (dy / d) * r; P[i * 3 + 2] = cz + (dz / d) * r; }
    edge[i] = dy > 1e-6 && Math.hypot(dx, dz) > 1e-6 ? 1 : 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const out = { g, side: Uint8Array.from(S), edge, twins }; moulds.set(kind, out); return out;
}

/** Parede macia, "a derreter": topo caído, arestas boleadas e gastas, lábio inchado, pingos e linha neon. */
function wallParts(kind: string, rng: () => number, bites = true) {
  const len = WALL_LEN, h = WALL_H, t = WALL_T, E = EDGES[kind] ?? EDGES.stone, mould = wallMould(kind, E.r);
  const g = mould.g.clone();
  const ph = rng() * 50;
  const droop = (rng() < 0.3 ? 0.16 + rng() * 0.18 : 0.03 + rng() * 0.04) * E.soft;
  const topDrop = (x: number) => h * (0.05 * E.soft * vnoise(x * 2.4 + ph) + droop * Math.max(0, 1 - Math.pow((2 * x) / len, 2)));
  const pos = g.attributes.position, N = pos.count;
  const col = new Float32Array(N * 3), uv = new Float32Array(N * 2), off = ph * 0.37, flip = kind !== 'shelves' && ((ph * 7) | 0) % 2 ? -1 : 1, up = COURSES[kind] ? ((ph * 13) | 0) % COURSES[kind] / COURSES[kind] : 0;
  for (let i = 0; i < N; i++) {
    const x = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i), e = mould.edge[i];
    const u = y0 / h, n = vnoise(x * 2.4 + ph), s = Math.sign(z0);
    // lascas: só no gume, mais fundas onde o ruído manda (cada lado da parede gasta-se à sua maneira)
    const bite = e ? E.chip * Math.pow(vnoise(x * 7.3 + ph * 3 + s * 9), 2) * 1.6 : 0;
    const y = y0 - topDrop(x) * smooth(0.4, 1, u) - bite;
    const z = z0 + (z0 / (t / 2)) * 0.045 * E.soft * smooth(0.35, 0.95, u) * (0.4 + n) - s * bite * 0.8;
    pos.setXYZ(i, x, y, z);
    const v = (0.46 + 0.54 * Math.pow(Math.min(1, u), 0.85)) * (0.88 + 0.12 * n) * (1 + e * E.wear * (0.45 + 0.9 * vnoise(x * 5.1 + ph + s * 4)));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
    if (mould.side[i] === 2) uv.set([x * 1.1 * flip + off, z * 1.1 + up], i * 2); else if (mould.side[i] === 1) uv.set([z * 1.1 * flip + off, y * 1.1 + up], i * 2); else uv.set([x * 1.1 * flip + off, y * 1.1 + up], i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  {  // as faces encontram-se na aresta: a normal é a mesma dos dois lados, para a luz correr sem costura
    const nr = g.attributes.normal as THREE.BufferAttribute, tw = mould.twins;
    for (let i = 0; i < N; i++) { const j = tw[i]; if (j !== i) nr.setXYZ(j, nr.getX(j) + nr.getX(i), nr.getY(j) + nr.getY(i), nr.getZ(j) + nr.getZ(i)); }
    for (let i = 0; i < N; i++) { const j = tw[i]; if (j === i) { const l = 1 / (Math.hypot(nr.getX(i), nr.getY(i), nr.getZ(i)) || 1); nr.setXYZ(i, nr.getX(i) * l, nr.getY(i) * l, nr.getZ(i) * l); } else nr.setXYZ(i, nr.getX(j), nr.getY(j), nr.getZ(j)); }
  }

  const parts: THREE.BufferGeometry[] = [g];
  // pingos só onde a matéria derrete ou escorre (nos outros mundos pareciam casulos presos à parede)
  const melt = rng(), many = rng(), drips = SOFT.has(kind) && melt < 0.6 ? 1 + Math.floor(many * 2) : 0;
  for (let k = 0; k < drips; k++) {
    const d = new THREE.SphereGeometry(0.045, 8, 6);
    const x = (rng() - 0.5) * len * 0.8;
    d.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, h - topDrop(x) - 0.1, (rng() < 0.5 ? -1 : 1) * (t / 2 + 0.035)),
      new THREE.Quaternion(), new THREE.Vector3(1, 2.4 + rng() * 2.2, 1)));
    paint(d, 0.95);
    parts.push(d);
  }
  // espinhos nas sebes (o jardim morde)
  const thorns = 2 + Math.floor(rng() * 3);
  for (let k = 0; k < thorns; k++) {
    const x = (rng() - 0.5) * len * 0.85, side = rng() < 0.5 ? -1 : 1;
    const c = new THREE.ConeGeometry(0.028, 0.15 + rng() * 0.08, 5);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(side * (0.5 + rng() * 0.5), 0, (rng() - 0.5) * 0.5));
    c.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, h - topDrop(x) + 0.03, side * t * 0.32), q, new THREE.Vector3(1, 1, 1)));
    if (!bites) { c.dispose(); continue; }
    paint(c, 0.4);
    parts.push(c);
  }
  // linha neon no topo (a "Maze Art" a brilhar)
  const s = new THREE.BoxGeometry(len * 0.94, 0.022, 0.036, Math.max(4, Math.round(len * 8)), 1, 1);
  const sp = s.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setY(i, h - topDrop(sp.getX(i)) + 0.012 + sp.getY(i));
  return { solid: parts, strip: s };
}

/** Desenho luminoso do chão: discreto onde as paredes têm o mesmo padrão, para se distinguir o caminho. */
const FLOOR_GLOW: Record<string, number> = { chart: 0.22, mosaic: 0.5, wet: 0.6, deck: 0.9 };
const FLOOR_TINT: Record<string, [number, number, number]> = { chart: [0.5, 0.95, 2.6], stage: [1.35, 1.2, 1.35] };

interface WSeg { x1: number; y1: number; x2: number; y2: number; ix?: number; iy?: number }
function wallSegments(m: Maze): WSeg[][] {
  const { cols, rows } = m, R2 = m.rings;
  const wallSets: WSeg[][] = [];
  if (R2) {
    for (let l = 0; l <= R2.n; l++) {
      const list: WSeg[] = [];
      for (let u = 0; u < cols * rows; u++) {
        if (R2.layer[u] !== l) continue;
        const c = u % cols, r = (u / cols) | 0;
        const edge = [[c, r, c + 1, r], [c + 1, r, c + 1, r + 1], [c, r + 1, c + 1, r + 1], [c, r, c, r + 1]];
        for (let d = 0; d < 4; d++) {
          const v = neighbor(m, u, d), [x1, y1, x2, y2] = edge[d];
          if (v < 0) list.push({ x1, y1, x2, y2 });
          else if (R2.layer[v] === l) { if (u < v && !R2.intra[l].has(u * 10000 + v)) list.push({ x1, y1, x2, y2 }); }
          else if (!R2.door[l].has(u * 10000 + v)) list.push({ x1, y1, x2, y2, ix: -DIRS[d].dx, iy: -DIRS[d].dy });
        }
      }
      wallSets.push(list);
    }
  } else wallSets.push(collectWalls(m));
  return wallSets;
}

let _chev: THREE.CanvasTexture | undefined;
/** Setas de luz para cima e para baixo: em qualquer mundo querem dizer «esta parede sobe e desce». */
function chevrons(): THREE.CanvasTexture {
  if (_chev) return _chev;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#747474'; g.fillRect(0, 0, 256, 256); g.lineCap = g.lineJoin = 'round';
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const x = i * 64 + 32, y = j * 64 + 32, s = (i + j) % 2 ? 1 : -1;
    for (const [w, col] of [[19, '#262626'], [9, '#ffffff']] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x - 17, y + 9 * s); g.lineTo(x, y - 9 * s); g.lineTo(x + 17, y + 9 * s); g.stroke(); }
  }
  _chev = new THREE.CanvasTexture(c); _chev.wrapS = _chev.wrapT = THREE.RepeatWrapping; _chev.colorSpace = THREE.SRGBColorSpace; _chev.anisotropy = 8;
  return _chev;
}

let _slats: THREE.CanvasTexture | undefined;
/** Luz dos blocos de néon: painéis com caixilho aceso e miolo mais escuro, em vez de uma chapa de cor lisa. */
function slats(): THREE.CanvasTexture {
  if (_slats) return _slats;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 64, y = j * 64, k = g.createLinearGradient(x, y, x, y + 64); k.addColorStop(0, '#7a7a7a'); k.addColorStop(1, '#303030');
    g.fillStyle = k; g.fillRect(x, y, 64, 64); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, 54, 54);
    if ((i * 3 + j * 5) % 4 === 0) { g.fillStyle = '#e8e8e8'; g.fillRect(x + 20, y + 28, 24, 6); }
  }
  _slats = new THREE.CanvasTexture(c); _slats.wrapS = _slats.wrapT = THREE.RepeatWrapping; _slats.colorSpace = THREE.SRGBColorSpace; _slats.anisotropy = 8;
  return _slats;
}

/** Flor de cinco pétalas com miolo dourado. */
function blossom(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) {
    const p = new THREE.SphereGeometry(0.044, 8, 5).scale(1.25, 0.3, 0.85).rotateZ(0.42).translate(0.052, 0.012, 0).rotateY((k / 5) * Math.PI * 2), q = p.attributes.position, col = new Float32Array(q.count * 3);
    for (let i = 0; i < q.count; i++) { const r = Math.min(1, Math.hypot(q.getX(i), q.getZ(i)) / 0.1); col.set([1, 0.62 + 0.38 * r, 0.8 + 0.2 * r], i * 3); }
    p.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(p);
  }
  const m = new THREE.SphereGeometry(0.024, 8, 6).translate(0, 0.018, 0), n = m.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([1, 0.62, 0.08], i * 3);
  m.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(m);
  return mergeGeometries(parts, false)!;
}

/** Rocha pendurada: quadrada em cima (encaixa nas vizinhas), partida em lascas e cada vez mais escura para baixo. */
function stalactite(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.7, 0.02, 1, 8, 6, true).rotateY(Math.PI / 8).translate(0, -0.5, 0), p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = -y, a = Math.atan2(z, x), top = Math.max(0, 1 - u * 3);
    const sq = 0.5 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));            // contorno quadrado da casa
    const r = (0.52 * Math.pow(1 - u, 0.72) + 0.02) * (0.78 + 0.42 * vnoise(Math.round(a * 4) * 3.7 + Math.round(u * 6) * 1.9 + 60));
    const k = u < 0.01 ? sq : sq * top * 0.55 + r * (1 - top * 0.55);
    p.setXYZ(i, Math.cos(a) * k, y, Math.sin(a) * k);
    const v = (0.95 - 0.78 * Math.pow(u, 0.7)) * (0.8 + 0.3 * vnoise(a * 5 + u * 11));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return g;
}

export function buildIsland(m: Maze, pal: Pal, seed: number, planet = false, look?: { wall: string; floor: string; decor: string }): Island {
  const L = look ?? { wall: 'stone', floor: 'flag', decor: planet ? 'planet' : 'garden' };
  const group = new THREE.Group();
  const { cols, rows } = m;
  const rng = mulberry32(seed * 977 + 13);
  const open: number[] = [];
  for (let i = 0; i < cols * rows; i++) if (!m.solid[i]) open.push(i);
  const px = (i: number) => (i % cols) + 0.5 - cols / 2;
  const pz = (i: number) => ((i / cols) | 0) + 0.5 - rows / 2;
  let R = 0;
  for (const i of open) R = Math.max(R, Math.hypot(px(i), pz(i)));

  // paredes fixas (nos anéis, cada camada tem as suas; as de fronteira são meias paredes recuadas, com as portas abertas)
  const wallSets = wallSegments(m);
  const contact = contactMap(cols, rows, wallSets.flat(), mulberry32(seed * 19 + 3), L.wall === 'cloud' ? 0.6 : 1);

  const flag = floorPBR(L.floor);
  const fk = L.floor;
  // chão em xadrez (o plano de xadrez surreal de Dalí)
  const boxG = new THREE.BoxGeometry(0.985, FLOOR_T, 0.985);
  const floorAt = new Map<number, [THREE.InstancedMesh, number][]>(); // para as nuvens poderem abrir um buraco
  const nA = open.filter((i) => ((i % cols) + ((i / cols) | 0)) % 2 === 0);
  const nB = open.filter((i) => ((i % cols) + ((i / cols) | 0)) % 2 === 1);
  const mk = (list: number[], color: number) => {
    const mesh = new THREE.InstancedMesh(boxG, litByFire(new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), fk === 'flag' ? 0.32 : 0.86).multiply(new THREE.Color(...(FLOOR_TINT[fk] ?? [1, 1, 1]))), map: flag.map, normalMap: flag.normal, normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: fk === 'ice' ? 0.12 : fk === 'obsidian' ? 0.55 : fk === 'wood' ? 0.8 : fk === 'metal' ? 0.5 : planet ? 0.92 : 0.62,
      metalness: fk === 'metal' ? 0.55 : 0.03, envMapIntensity: fk === 'ice' ? 1.8 : 0.7,
      emissiveMap: flag.emissive ?? null, emissive: flag.emissive ? new THREE.Color(0xffffff) : new THREE.Color(0x000000), emissiveIntensity: flag.emissive ? (m.mech === 'lava' ? 0.22 : FLOOR_GLOW[fk] ?? 1.1) : 0,
    }), contact, undefined, { ...MATTER[fk], cover: R2 ? undefined : FLOOR_COVER[planet ? 'planet' : fk], turn: TURN[fk] ?? 'eight' }), list.length);
    const mat = new THREE.Matrix4();
    list.forEach((i, k) => { mesh.setMatrixAt(k, mat.makeTranslation(px(i), -FLOOR_T / 2, pz(i))); (floorAt.get(i) ?? floorAt.set(i, []).get(i)!).push([mesh, k]); });
    mesh.receiveShadow = true;
    return mesh;
  };
  const R2 = m.rings;
  const layers: THREE.Group[] = [];
  if (R2) {
    // cada anel tem o seu chão (mais quente para o centro) e roda como uma peça só
    for (let l = 0; l <= R2.n; l++) {
      const g = new THREE.Group(); g.rotation.y = -R2.rot[l] * Math.PI / 2; layers.push(g); group.add(g);
      // cores bem distintas, para se ver de relance o que roda: bronze escuro (fixo), ouro, fúcsia
      const [ca, cb] = ([[0x4a3828, 0x3e2e20], [0xe8a018, 0xc98608], [0xd83a98, 0xb82a80]] as const)[l];
      for (const [list, color] of [[nA, ca], [nB, cb]] as const) {
        const mesh = mk(list.filter((i) => R2.layer[i] === l), color);
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.map = null; mat.color.setHex(color); mat.roughness = 0.5; mat.metalness = 0.25; mat.emissiveIntensity = 0.16;
        g.add(mesh);
      }
    }
  } else group.add(mk(nA, pal.floorA), mk(nB, pal.floorB));

  let planetAnim: ((t: number) => void) | undefined;
  if (planet) {
    const pb = buildPlanetBody(open.map((i) => new THREE.Vector2(px(i), pz(i))), R, rng);
    group.add(pb.group); planetAnim = pb.anim;
  } else {
    // ventre rochoso (estalactites) — a ilha flutua
    const cone = stalactite();
    const rocks = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ roughness: 0.94, flatShading: true, vertexColors: true, normalMap: noiseNormal(), normalScale: new THREE.Vector2(0.7, 0.7) }), open.length);
    const mat = new THREE.Matrix4();
    const bellyP: Record<string, [number, number]> = { angel: [0xb8b4d4, 0xf0ecff], ink: [0x0a1a3a, 0x1a4a8a], neon: [0x1a1030, 0x3a2060], space: [0x2a3040, 0x5a6878], stars: [0x10163a, 0x2a3470], egypt: [0x6a4a22, 0xa88040], mandala: [0x5a2a0a, 0xa86a20], animal: [0x4a3418, 0x8a6a30], rock: [0x14141a, 0x34343e] };
    const bp = bellyP[L.decor] ?? [0x3a2a30, 0x6a4a3c];
    const cA = new THREE.Color(bp[0]), cB = new THREE.Color(bp[1]), cc = new THREE.Color();
    open.forEach((i, k) => {
      const dn = Math.hypot(px(i), pz(i)) / Math.max(R, 1);
      const depth = (1.5 + 6.5 * Math.pow(1 - dn, 1.4)) * (0.75 + 0.5 * rng());
      mat.compose(new THREE.Vector3(px(i), -FLOOR_T, pz(i)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (k % 4) * Math.PI / 2), new THREE.Vector3(1, depth, 1));
      rocks.setMatrixAt(k, mat);
      (floorAt.get(i) ?? floorAt.set(i, []).get(i)!).push([rocks, k]);
      rocks.setColorAt(k, cc.copy(cA).lerp(cB, rng()));
    });
    rocks.castShadow = false;
    group.add(rocks);

  }

  const bites = ['stone', 'bark', 'jungle', 'obsidian'].includes(L.wall);
  const segs: WSeg[] = R2 ? wallSets[0].filter((w) => w.ix === undefined) : wallSets[0];
  const built = wallSets.map((set, l) => {
    const solids: THREE.BufferGeometry[] = [], strips: THREE.BufferGeometry[] = [];
    set.forEach((w, k) => {
      const { solid, strip } = wallParts(L.wall, mulberry32(seed * 31 + (k + l * 500) * 7 + 1), bites);
      const half = w.ix !== undefined;
      const cx = (w.x1 + w.x2) / 2 - cols / 2 + (half ? w.ix! * 0.076 : 0), cz = (w.y1 + w.y2) / 2 - rows / 2 + (half ? w.iy! * 0.076 : 0);
      const m4 = new THREE.Matrix4().compose(
        new THREE.Vector3(cx, 0, cz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), w.y1 === w.y2 ? 0 : Math.PI / 2),
        new THREE.Vector3(1, 1, half ? 0.52 : 1));
      for (const g of solid) { g.applyMatrix4(m4); solids.push(g); }
      strip.applyMatrix4(m4); strips.push(strip);
    });
    return { solids, strips };
  });
  const stone = wallPBR(L.wall);
  const wk = L.wall;
  const hedgeMat = matter(new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.wall).lerp(new THREE.Color(0xffffff), wk === 'stone' ? 0.82 : 0.93).multiplyScalar(wk === 'astral' ? 2.6 : wk === 'mandala' ? 1.5 : wk === 'amp' ? 1.35 : 1), map: stone.map, normalMap: stone.normal, normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: wk === 'ice' ? 0.22 : wk === 'brass' ? 0.5 : wk === 'obsidian' ? 0.4 : wk === 'shelves' ? 0.85 : 0.92,
    metalness: wk === 'brass' ? 0.6 : wk === 'ice' ? 0.1 : 0, vertexColors: true, envMapIntensity: wk === 'ice' ? 1.7 : 0.6,
    emissiveMap: stone.emissive ?? null, emissive: stone.emissive ? new THREE.Color(0xffffff) : new THREE.Color(0x000000), emissiveIntensity: stone.emissive ? 1.6 : 0,
  }), wk);
  const stripMat = new THREE.MeshBasicMaterial({ color: hdr(pal.accent, planet ? 0.8 : 1.05), toneMapped: false });
  built.forEach(({ solids, strips }, l) => {
    const target = layers[l] ?? group;
    let wm = hedgeMat, sm = stripMat;
    if (R2) {
      wm = matter(hedgeMat.clone(), wk); wm.color.setHex([0xb49a80, 0xffd878, 0xff9ad8][l]);
      sm = stripMat.clone(); sm.color.copy(hdr([0x8a6a40, 0xffd24a, 0xff4fd8][l], l ? 1.5 : 0.8));
    }
    const walls = new THREE.Mesh(mergeGeometries(solids, false)!, wm);
    walls.castShadow = true; walls.receiveShadow = true;
    target.add(walls, new THREE.Mesh(mergeGeometries(strips, false)!, sm));
    solids.forEach((g) => g.dispose()); strips.forEach((g) => g.dispose());
  });
  const stripBase = stripMat.color.clone();

  // anéis: moldura de luz em cada fronteira (com quatro losangos que mostram a rotação) e destaque do anel-alvo
  const marks: THREE.Mesh[] = [];
  if (R2) {
    const half = (cols - 1) / 2;
    for (let l = 1; l <= R2.n; l++) {
      let rad = 0;
      for (let i = 0; i < cols * rows; i++) if (R2.layer[i] === l) rad = Math.max(rad, Math.abs((i % cols) - half), Math.abs(((i / cols) | 0) - half));
      const side = 2 * rad + 1, tone = hdr(l === 1 ? 0xffd24a : 0xff5ad0, 1.8);
      const frame = new THREE.MeshBasicMaterial({ color: tone, toneMapped: false });
      const mark = new THREE.MeshBasicMaterial({ color: tone, toneMapped: false, transparent: true, opacity: 0, depthWrite: false });
      for (let k = 0; k < 4; k++) {
        const rot = new THREE.Matrix4().makeRotationY((k * Math.PI) / 2);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(side - 0.02, 0.022, 0.09).translate(0, 0.018, side / 2 - 0.03).applyMatrix4(rot), frame);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13).scale(1, 0.7, 1).translate(0, WALL_H + 0.2, side / 2).applyMatrix4(rot), frame);
        const glowBar = new THREE.Mesh(new THREE.BoxGeometry(side + 0.04, 0.02, 0.17).translate(0, WALL_H + 0.09, side / 2).applyMatrix4(rot), mark);
        glowBar.userData.layer = l; marks.push(glowBar);
        layers[l].add(bar, gem, glowBar);
      }
    }
  }
  let ringTargetL = 0;

  // sebes dinâmicas (flores brancas): sobem e descem com mola
  const dyn: DynWall[] = [];
  // a mesma matéria das paredes fixas (relevo, brilho e luz das chamas), tingida com a cor do mundo para se saber que mexe
  const dynMat = matter(new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.wall).lerp(new THREE.Color(pal.accent), 0.6).multiplyScalar(1.15), map: stone.map, normalMap: stone.normal, normalScale: new THREE.Vector2(1, 1),
    roughness: hedgeMat.roughness, metalness: hedgeMat.metalness, envMapIntensity: hedgeMat.envMapIntensity, vertexColors: true, emissive: new THREE.Color(pal.accent).lerp(new THREE.Color(0xffffff), 0.1), emissiveMap: chevrons(), emissiveIntensity: 1.25,
  }), wk);
  let beat = 1.25;
  // três sinais no topo dizem «esta parede mexe»: flores nos mundos vivos, cravos lapidados nos outros
  const alive = ['stone', 'bark', 'jungle'].includes(wk), signGeo = alive ? blossom() : new THREE.OctahedronGeometry(0.066).scale(1, 0.62, 1); signGeo.computeVertexNormals();
  const blossomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: alive, side: alive ? THREE.DoubleSide : THREE.FrontSide, roughness: alive ? 0.7 : 0.18, metalness: alive ? 0 : 0.35, emissive: alive ? 0xffffff : new THREE.Color(pal.accent).lerp(new THREE.Color(0xffffff), 0.5), emissiveIntensity: 0.25 });
  // biblioteca: as paredes que a página troca são fúcsia; quando descem deixam uma marca azul no chão
  const page = m.mech === 'page';
  if (page) { dynMat.color.set(0xff4fd8); dynMat.emissive.set(0xc8179f); beat = 1.1; }
  // neon: dois conjuntos de blocos, ciano e magenta, que o interruptor troca
  const swap = m.mech === 'glitch';
  const blockMats = swap ? [0x27d3ff, 0xff2bd6].map((c) => matter(new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.55), map: stone.map, normalMap: stone.normal, normalScale: new THREE.Vector2(1.6, 1.6), emissive: new THREE.Color(c), emissiveMap: slats(), emissiveIntensity: 0.62, roughness: 0.35, metalness: 0.2, vertexColors: true }), wk, { crown: true, cover: undefined })) : undefined;
  const ghostMats = swap ? [0x27d3ff, 0xff2bd6].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })) : undefined;
  const ghosts: THREE.Mesh[] = [];
  const ghostGeo = page || swap ? new THREE.PlaneGeometry(0.92, 0.2).rotateX(-Math.PI / 2) : undefined;
  const ghostMat = page ? new THREE.MeshBasicMaterial({ color: 0x3b74f2, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }) : undefined;
  m.dyn.forEach((e, k) => {
    const horizontal = e.dir === 2;
    const r2 = mulberry32(seed * 53 + k);
    const { solid, strip } = wallParts(L.wall, r2, bites);
    const g = new THREE.Group();
    const body = new THREE.Mesh(mergeGeometries(solid, false)!, blockMats ? blockMats[e.group] : dynMat);
    body.castShadow = body.receiveShadow = true;
    g.add(body, new THREE.Mesh(strip, new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 1.6), toneMapped: false })));
    for (let b = -1; b <= 1; b++) {
      const f = new THREE.Mesh(signGeo, blossomMat);
      f.position.set(b * 0.3, WALL_H + (alive ? 0.03 : 0.015), 0); f.rotation.y = k * 1.3 + b * 2.1;
      g.add(f);
    }
    g.position.set((e.a % cols) + (horizontal ? 0.5 : 1) - cols / 2, 0, ((e.a / cols) | 0) + (horizontal ? 1 : 0.5) - rows / 2);
    if (!horizontal) g.rotation.y = Math.PI / 2;
    group.add(g);
    if (ghostGeo) {
      const gh = new THREE.Mesh(ghostGeo, ghostMats ? ghostMats[e.group] : ghostMat!);
      gh.position.set(g.position.x, 0.025, g.position.z); gh.rotation.y = g.rotation.y;
      group.add(gh); ghosts.push(gh);
    }
    dyn.push({ group: g, closed: true, cur: 1, vel: 0, target: 1 });
  });

  // detalhe de cenário: musgo, poças, ossos, lápides, velas, archotes
  const reserved = new Set<number>([m.start, m.exit, ...m.rosas, ...(m.barriers ?? []).flatMap((b) => [b.a, b.b]), ...(m.items ?? []).map((i) => i.c), ...(m.water ?? [])]);
  // com mecânica, o chão fica limpo: nada se pode confundir com neve, lava ou anéis (nos anéis só o exterior tem adereços)
  const decorOpen = R2 ? open.filter((i) => R2.layer[i] === 0) : m.mech ? [] : open;
  const decor = buildDecor({ cols, rows, open: decorOpen, reserved, segs, rng: mulberry32(seed * 71 + 5), style: L.decor as DecorOpts['style'], accent: pal.accent, wallH: WALL_H, wallT: WALL_T });
  group.add(decor.group);

  // glaciar: o vento arranca pó de neve do cimo das paredes
  const drift = L.wall === 'ice' && !R2 ? new Spray('powder', segs.filter((_, k) => k % 2 === 0).map((w) => ({ x: (w.x1 + w.x2) / 2 - cols / 2, y: WALL_H - 0.04, z: (w.y1 + w.y2) / 2 - rows / 2, dx: 0.94, dz: 0.34 })), 3, 1) : undefined;
  if (drift) group.add(drift.mesh);

  const cellPos = (i: number, out = new THREE.Vector3()) => out.set(px(i), 0, pz(i));
  const ice = m.mech === 'ice' ? buildIceFx(m, cellPos) : undefined;
  const lava = m.mech === 'lava' ? buildLavaFx(m, cellPos) : undefined;
  if (ice) group.add(ice.group);
  if (lava) group.add(lava.mesh);
  const hideFloor = (c: number) => { const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (const [mesh, k] of floorAt.get(c) ?? []) { mesh.setMatrixAt(k, zero); mesh.instanceMatrix.needsUpdate = true; } };
  const fx = m.warp ? buildWarpFx(m, cellPos) : m.holes ? buildHoleFx(m, cellPos) : m.haz ? buildHazardFx(m, cellPos) : m.clouds ? buildCloudFx(m, cellPos, hideFloor) : undefined;
  if (fx) group.add(fx.group);
  const barriers = m.barriers?.length ? buildBarrierFx(m, cellPos) : undefined;
  if (barriers) group.add(barriers.group);
  const rule = isRule(m.mech) ? buildRuleFx(m, cellPos) : undefined;
  if (rule) { group.add(rule.group); rule.set(startState(m), m.start, true); rule.update(1, 0); }

  return {
    group, dyn, radius: R, ice, lava, fx, barriers, rule,
    layers: R2 ? layers : undefined,
    setRingTarget: R2 ? (l: number) => { ringTargetL = l; } : undefined,
    pulse(p: number) { stripMat.color.copy(stripBase).multiplyScalar(1 + 1.1 * p); },
    cellPos,
    gridPos: (gx, gy, out = new THREE.Vector3()) => out.set(gx - cols / 2, 0, gy - rows / 2),
    update(dt: number, t = 0) {
      planetAnim?.(t);
      drift?.update(t);
      decor.update(t);
      ice?.update(t);
      lava?.update(dt, t);
      fx?.update(dt, t);
      barriers?.update(dt, t);
      rule?.update(dt, t);
      for (const g of marks) (g.material as THREE.MeshBasicMaterial).opacity = g.userData.layer === ringTargetL ? 0.35 + 0.3 * Math.sin(t * 4.5) : 0;
      dynMat.emissiveIntensity = beat * (0.78 + 0.3 * Math.sin(t * 2.4));
      for (const d of dyn) {
        d.vel += (d.target - d.cur) * 190 * dt;
        d.vel *= Math.exp(-9 * dt);
        d.cur += d.vel * dt;
        const s = Math.max(0.001, d.cur);
        d.group.scale.y = s;
        d.group.visible = d.cur > 0.03 || d.target > 0.5;
      }
      ghosts.forEach((gh, k) => { gh.visible = dyn[k].cur < 0.5; });
      if (ghostMat) ghostMat.opacity = 0.62 + 0.26 * Math.sin(t * 3);
      ghostMats?.forEach((g) => { g.opacity = 0.6 + 0.28 * Math.sin(t * 3); });
    },
    dispose() { disposeTree(group); contact.map.dispose(); },
  };
}
