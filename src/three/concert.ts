// A banda em palco: o guardião do mundo ao microfone, três dos seus guardas nos instrumentos e o Uli na primeira
// fila. Ninguém finge: a bateria, a guitarra, o baixo e a voz mexem-se pela partitura do tema que se ouve.
import * as THREE from 'three';
import { WorldDef, GUARDIANS } from '../worlds';
import { BeatClock } from '../core/beat';
import { brandAt } from '../core/theme';
import { buildPortrait } from './characters3d';
import { makeGuard, makeUli, animateFlame } from './nightmare';
import { makeFlame } from './actors';
import { glowSprite, hdr } from './common';

/** «full»: o ecrã é do palco; «top»: o palco sobe para dar lugar a um cartão em baixo. */
export type ConcertFrame = 'full' | 'top';

const std = (color: number, rough = 0.55, metal = 0.2, emissive = 0x000000, k = 1) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity: k });
const neon = (color: number, k = 1.8) => new THREE.MeshBasicMaterial({ color: hdr(color, k), toneMapped: false });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o; };
/** envelope de um golpe: 1 no instante, quase nada um quarto de segundo depois */
const hit = (since: number, k = 14) => Math.exp(-Math.min(since, 9) * k);

/** Encolhe ou estica um modelo para a altura pedida (contando só o que é matéria) e assenta-o no chão. */
function fit(model: THREE.Object3D, height: number, width: number): THREE.Group {
  const box = new THREE.Box3(), one = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent && mat.opacity < 0.45) return;
    box.union(one.setFromObject(m));
  });
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const k = Math.min(height / Math.max(0.1, size.y), width / Math.max(0.1, size.x));
  const holder = new THREE.Group();
  model.scale.multiplyScalar(k);
  model.position.set(model.position.x * k - mid.x * k, model.position.y * k - box.min.y * k, model.position.z * k - mid.z * k * 0.5);
  holder.add(model);
  return holder;
}

/** Uma guitarra (ou baixo) em V, com braço comprido e o fio de néon na orla. */
function guitar(body: number, edge: number, neckLen: number): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(0, 0.16); s.lineTo(0.52, -0.34); s.lineTo(0.34, -0.42); s.lineTo(0, -0.1); s.lineTo(-0.34, -0.42); s.lineTo(-0.52, -0.34); s.closePath();
  const flat = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false });
  g.add(mesh(flat, std(body, 0.25, 0.65, body, 0.25), 0, 0, -0.035));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(flat), new THREE.LineBasicMaterial({ color: hdr(edge, 2.4), toneMapped: false })).translateZ(-0.035));
  g.add(mesh(new THREE.BoxGeometry(0.075, neckLen, 0.04), std(0x1c120c, 0.6), 0, 0.12 + neckLen / 2, 0));
  g.add(mesh(new THREE.BoxGeometry(0.15, 0.2, 0.045), std(body, 0.3, 0.6), 0, 0.2 + neckLen, 0));
  for (const x of [-0.018, 0.018]) g.add(mesh(new THREE.BoxGeometry(0.006, neckLen + 0.1, 0.006), neon(0xdfe8ff, 1.2), x, 0.1 + neckLen / 2, 0.028));
  return g;
}

interface Member { root: THREE.Group; fig: THREE.Group; armL: THREE.Object3D; armR: THREE.Object3D; head: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D }

export class Concert {
  group = new THREE.Group();
  frame: ConcertFrame = 'full';
  /** 0..1 do último bombo, para quem quiser pulsar com o palco */
  pulse = 0;
  private singer: THREE.Group;
  private mic: THREE.Sprite;
  private guitarist: Member;
  private bassist: Member;
  private drummer: Member;
  private kick: THREE.Group;
  private cymbals: { m: THREE.Object3D; key: 'h' | 'c' }[] = [];
  private cones: THREE.Object3D[] = [];
  private uli = makeUli();
  private crowd: { g: THREE.Group; ph: number; y: number }[] = [];
  private bars: THREE.InstancedMesh;
  private levels = new Float32Array(28);
  private spots: { pivot: THREE.Group; mat: THREE.MeshBasicMaterial; i: number }[] = [];
  private lights: THREE.PointLight[] = [];
  private floorRing: THREE.MeshBasicMaterial;
  private confetti: THREE.InstancedMesh;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; r: number; life: number }[] = [];
  private lastCrash = 9;
  private bar = 0;
  private shot = 0;
  private cut = true;
  private eye = new THREE.Vector3(0, 4, 14);
  private aim = new THREE.Vector3(0, 1.5, 0);
  private t = 0;
  private colors: number[];
  private M = new THREE.Matrix4();
  private Q = new THREE.Quaternion();
  private E = new THREE.Euler();
  private P = new THREE.Vector3();
  private S = new THREE.Vector3();
  private beatN = 0;

  constructor(wd: WorldDef, readonly clock: BeatClock) {
    const accent = wd.pal.accent;
    this.colors = [brandAt(0), accent, brandAt(1), brandAt(0.55), accent];
    const G = this.group;

    // ───────── palco ─────────
    const deck = std(0x1b1c22, 0.35, 0.55);
    G.add(mesh(new THREE.CylinderGeometry(4.3, 4.55, 0.5, 56), deck, 0, -0.25, -0.6));
    this.floorRing = neon(0x8a4bea, 1.6);
    G.add(mesh(new THREE.TorusGeometry(4.33, 0.045, 8, 96).rotateX(Math.PI / 2), this.floorRing, 0, 0.02, -0.6));
    G.add(mesh(new THREE.TorusGeometry(2.4, 0.016, 6, 80).rotateX(Math.PI / 2), neon(accent, 1.2), 0, 0.012, -0.6));
    G.add(mesh(new THREE.CircleGeometry(18, 48).rotateX(-Math.PI / 2), std(0x0d0e13, 0.85, 0.1), 0, -0.52, 0));

    // colunas de som, com cones que batem com o bombo
    const cab = std(0x101116, 0.7, 0.2), grill = std(0x23252d, 0.4, 0.5);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const x = s * 3.25, y = 0.42 + k * 0.85, z = -2.0;
      const box = mesh(new THREE.BoxGeometry(1.05, 0.8, 0.6), cab, x, y, z); box.rotation.y = -s * 0.35;
      const cone = mesh(new THREE.CircleGeometry(0.27, 28), grill, 0, 0, 0.31);
      cone.add(mesh(new THREE.TorusGeometry(0.28, 0.018, 6, 32), neon(k % 2 ? accent : brandAt(s > 0 ? 1 : 0), 1.5)), mesh(new THREE.CircleGeometry(0.08, 16), std(0x08090c, 0.3, 0.7), 0, 0, 0.012));
      box.add(cone); this.cones.push(cone); G.add(box);
    }

    // parede de barras de luz ao fundo
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1, 0.08).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), this.levels.length);
    for (let i = 0; i < this.levels.length; i++) this.bars.setColorAt(i, hdr(brandAt(i / (this.levels.length - 1)), 1.35));
    this.bars.frustumCulled = false; G.add(this.bars);

    // ───────── o guardião ao microfone ─────────
    const p = buildPortrait(GUARDIANS[wd.id] ?? 'uli');
    this.singer = fit(p.group, 2.55, 2.7); this.singer.position.set(0, 0, -0.45); G.add(this.singer);
    const chrome = std(0xc8ccd6, 0.22, 0.95);
    const stand = new THREE.Group(); stand.position.set(0.55, 0, 0.75);
    stand.add(mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.25, 8), chrome, 0, 0.62, 0), mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.04, 20), chrome, 0, 0.02, 0), mesh(new THREE.SphereGeometry(0.085, 16, 12), std(0x2a2c33, 0.35, 0.8), -0.04, 1.3, -0.05));
    this.mic = glowSprite(accent, 0.7, 0); this.mic.position.set(-0.04, 1.3, 0.02); stand.add(this.mic); G.add(stand);

    // ───────── os músicos: guardas deste mundo ─────────
    const member = (variant: number, x: number, z: number, turn: number, height: number): Member => {
      const model = makeGuard(variant, wd.guardStyle ?? 0);
      const U = model.userData;
      if (U.glow) (U.glow as THREE.Sprite).material.opacity = 0.18;
      const root = fit(model, height, 2.6); root.position.set(x, 0, z); root.rotation.y = turn; G.add(root);
      return { root, fig: U.body, armL: U.armL, armR: U.armR, head: U.head, legL: U.legL, legR: U.legR };
    };
    this.guitarist = member(1, -2.15, 0.2, 0.38, 2.35);
    this.bassist = member(2, 2.15, 0.2, -0.38, 2.35);
    const axe = guitar(0x2a2c33, brandAt(1), 0.82); axe.position.set(-1.98, 0.98, 0.62); axe.rotation.set(0, 0.38, -1.02); axe.scale.setScalar(0.92); G.add(axe);
    const low = guitar(0x1a1c22, brandAt(0), 1.08); low.position.set(1.98, 0.92, 0.62); low.rotation.set(0, -0.38, 1.12); low.scale.setScalar(0.92); G.add(low);

    // ───────── bateria num estrado ─────────
    G.add(mesh(new THREE.CylinderGeometry(1.35, 1.5, 1.05, 40), std(0x23242b, 0.4, 0.5), 0, 0.525, -3.0), mesh(new THREE.TorusGeometry(1.37, 0.03, 6, 64).rotateX(Math.PI / 2), neon(accent, 1.6), 0, 1.05, -3.0));
    this.drummer = member(0, 0, -3.35, 0, 2.15); this.drummer.root.position.y = 1.05;
    const rig = new THREE.Group(); rig.position.y = 0.55; G.add(rig);
    const shell = std(0x32343e, 0.2, 0.75, accent, 0.12), skin = std(0xe9e6dc, 0.5, 0.05), gold = std(0xd9ad3c, 0.25, 0.9, 0x5a3c08, 0.6);
    const drum = (r: number, h: number, x: number, y: number, z: number, tilt = 0.25) => {
      const d = new THREE.Group(); d.position.set(x, y, z); d.rotation.x = tilt;
      d.add(mesh(new THREE.CylinderGeometry(r, r, h, 28), shell), mesh(new THREE.CircleGeometry(r * 0.94, 28).rotateX(-Math.PI / 2), skin, 0, h / 2 + 0.006, 0), mesh(new THREE.TorusGeometry(r, 0.018, 6, 36).rotateX(Math.PI / 2), chrome, 0, h / 2, 0));
      rig.add(d); return d;
    };
    this.kick = new THREE.Group(); this.kick.position.set(0, 0.98, -2.2);
    this.kick.add(mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.42, 36).rotateX(Math.PI / 2), shell), mesh(new THREE.CircleGeometry(0.43, 36), std(0x111217, 0.5, 0.2), 0, 0, 0.215), mesh(new THREE.TorusGeometry(0.47, 0.03, 8, 48), neon(brandAt(0.55), 1.8), 0, 0, 0.22), mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 32), neon(accent, 1.8), 0, 0, 0.225));
    const heart = glowSprite(accent, 0.55, 0.5); heart.position.z = 0.25; this.kick.add(heart);
    rig.add(this.kick);
    drum(0.24, 0.17, -0.68, 1.12, -2.55); drum(0.2, 0.2, -0.28, 1.55, -2.5, 0.45); drum(0.2, 0.2, 0.28, 1.55, -2.5, 0.45); drum(0.3, 0.38, 0.75, 0.98, -2.6, 0.1);
    for (const [x, y, z, r, key] of [[-1.05, 1.55, -2.5, 0.28, 'h'], [-0.85, 2.15, -2.75, 0.36, 'c'], [0.95, 2.05, -2.7, 0.4, 'c']] as const) {
      rig.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, y - 0.5, 6), chrome, x, 0.5 + (y - 0.5) / 2, z));
      const c = mesh(new THREE.CylinderGeometry(0.03, r, 0.04, 32), gold, x, y, z); rig.add(c); this.cymbals.push({ m: c, key });
    }
    for (const a of [this.drummer.armL, this.drummer.armR]) { const stick = mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.5, 6), neon(0xfff2cf, 1.1), 0, -1.12, 0.08); stick.rotation.x = -0.35; a.add(stick); }

    // ───────── o público ─────────
    this.uli.position.set(-0.25, -0.5, 3.15); this.uli.scale.setScalar(1.45); this.uli.rotation.y = Math.PI; G.add(this.uli);
    const spotsAt = [[-1.7, 3.2], [1.5, 3.1], [-2.9, 3.7], [2.8, 3.6], [-0.95, 4.1], [0.9, 4.2], [-2.1, 4.8], [2.0, 4.7], [-3.7, 2.6], [3.7, 2.5], [0.1, 5.2], [-3.3, 5.1], [3.4, 5.0]] as const;
    spotsAt.forEach(([x, z], i) => {
      const f = makeFlame(accent); f.scale.setScalar(0.5 + (i % 3) * 0.07); f.position.set(x, -0.45, z);
      const body = f.userData.body as THREE.Object3D | undefined; if (body) body.rotation.y = Math.PI + (x > 0 ? 0.25 : -0.25);
      G.add(f); this.crowd.push({ g: f, ph: i * 1.7, y: -0.45 });
    });

    // ───────── luzes ─────────
    G.add(new THREE.HemisphereLight(0xaebcff, 0x1a1020, 0.9));
    const key = new THREE.DirectionalLight(0xfff0dc, 1.7); key.position.set(-3, 7, 8); G.add(key);
    for (const [x, y, z] of [[-3.4, 3.4, 1.4], [3.4, 3.4, 1.4], [0, 3.8, -3.4]]) { const l = new THREE.PointLight(brandAt(0.5), 10, 14, 1.6); l.position.set(x, y, z); G.add(l); this.lights.push(l); }
    const beam = new THREE.CylinderGeometry(0.05, 0.75, 7.5, 24, 1, true).translate(0, -3.75, 0);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: brandAt(i / 5), transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const pivot = new THREE.Group(); pivot.position.set((i - 2.5) * 1.55, 6.6, -2.4 + (i % 2) * 0.8);
      pivot.add(mesh(beam, mat), glowSprite(brandAt(i / 5), 0.8, 0.8));
      G.add(pivot); this.spots.push({ pivot, mat, i });
    }

    // papelinhos a cada pancada de prato
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.13), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), 150);
    for (let i = 0; i < 150; i++) { this.confetti.setColorAt(i, hdr(this.colors[i % this.colors.length], 1.2)); this.confetti.setMatrixAt(i, this.M.makeScale(0, 0, 0)); this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0, life: 0 }); }
    this.confetti.frustumCulled = false; G.add(this.confetti);
  }

  private burstConfetti() {
    let n = 40;
    for (const b of this.bits) {
      if (b.life > 0) continue;
      const s = n % 2 ? 1 : -1;
      b.p.set(s * 2.6, 0.4, 0.6);
      b.v.set(-s * (0.3 + Math.random() * 1.9), 3.4 + Math.random() * 3.2, (Math.random() - 0.35) * 1.8);
      b.r = Math.random() * 6; b.life = 2.6;
      if (--n <= 0) break;
    }
  }

  update(dt: number, camera: THREE.PerspectiveCamera) {
    this.t += dt;
    const t = this.t, C = this.clock, S = C.score;
    const beat = C.tick(dt);
    if (beat) {
      this.beatN = beat.n;
      if (beat.n === 0) this.bar++;
      // muda de plano de dois em dois compassos
      if (beat.n === 0 && this.bar % 2 === 0) { this.shot = (this.shot + 1) % 5; this.cut = true; }
    }
    const kick = Math.max(hit(C.since(S.hits.k), 11), hit(C.since(S.hits.w), 9));
    const snare = Math.max(hit(C.since(S.hits.s)), hit(C.since(S.hits.t)));
    const crash = Math.min(C.since(S.hits.c), C.since(S.hits.z));
    const tick = Math.min(C.since(S.hits.h), C.since(S.hits.o), C.since(S.hits.r), C.since(S.hits.i));
    const near = C.offBeat(), onBeat = near > 0 ? Math.exp(-near * 9) : Math.exp(near * 14);
    this.pulse = kick;
    if (crash < 0.08 && this.lastCrash >= 0.08) this.burstConfetti();
    this.lastCrash = crash;

    // guardião: baloiça ao compasso e abre-se quando canta
    const sung = C.sounding(S.lead), shout = hit(C.since(S.shouts), 7);
    const open = Math.max(sung ? 1 : 0, shout);
    const sg = this.singer;
    sg.position.y += ((onBeat * 0.16 + open * 0.06) - sg.position.y) * Math.min(1, dt * 18);
    sg.rotation.z = Math.sin(t * 2.2) * 0.035 + (this.bar % 2 ? 1 : -1) * onBeat * 0.04;
    sg.rotation.y = Math.sin(t * 0.7) * 0.16;
    sg.scale.set(1 - 0.02 * open + 0.015 * kick, 1 + 0.035 * open + shout * 0.05, 1);
    const mm = this.mic.material;
    mm.opacity += ((open ? 0.85 : 0) - mm.opacity) * Math.min(1, dt * 14);
    this.mic.scale.setScalar(0.5 + 0.5 * open + (sung ? ((sung.semi % 12) / 12) * 0.3 : 0));

    // guitarra e baixo: uma palhetada por nota, cabeça a bater no tempo
    const strum = (M: Member, since: number, ph: number) => {
      const e = hit(since, 16);
      M.armL.rotation.set(-1.25 + Math.sin(t * 3 + ph) * 0.07, 0, -0.55);
      M.armR.rotation.set(-0.55 - e * 0.55, 0, 0.18 + e * 0.12);
      M.head.rotation.x = 0.1 + onBeat * 0.5;
      M.fig.position.y = onBeat * 0.05;
      M.fig.rotation.z = Math.sin(t * 2 + ph) * 0.05;
      M.legL.rotation.z = -0.12; M.legR.rotation.z = 0.12;
    };
    const riff = C.sounding(S.riff);
    strum(this.guitarist, riff ? C.at - riff.t : 9, 0);
    strum(this.bassist, C.since(S.hits.k), 2);
    // baterista: a direita nos pratos e no tique, a esquerda na tarola e nos timbalões
    const D = this.drummer, right = Math.max(hit(tick, 20), hit(crash, 9));
    D.armR.rotation.set(-1.45 - (1 - right) * 0.5 + (crash < 0.2 ? -0.5 : 0), 0, crash < 0.2 ? 0.7 : 0.3);
    D.armL.rotation.set(-1.15 - (1 - snare) * 0.75, 0, -0.35);
    D.head.rotation.x = 0.05 + snare * 0.35; D.head.rotation.y = Math.sin(t * 1.3) * 0.25;
    D.fig.position.y = kick * 0.03;
    this.kick.scale.setScalar(1 + kick * 0.09);
    for (const c of this.cymbals) { const e = hit(c.key === 'h' ? tick : crash, c.key === 'h' ? 12 : 3.5); c.m.rotation.z = Math.sin(t * 30) * e * (c.key === 'h' ? 0.1 : 0.32); c.m.rotation.x = 0.12 + e * 0.1; }
    for (const c of this.cones) c.scale.setScalar(1 + kick * 0.16);

    // barras: sobem com a melodia e com a bateria
    const n = this.levels.length, note = sung ?? riff;
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1), side = Math.abs(x - 0.5) * 2;
      const tune = note ? Math.exp(-(((x - (((note.semi % 24) + 24) % 24) / 24) * 9) ** 2)) : 0;
      const want = 0.18 + side * kick * 1.7 + (1 - side) * snare * 1.2 + tune * 2.1 + 0.14 * (1 + Math.sin(t * 5 + i * 1.3));
      this.levels[i] += (want - this.levels[i]) * Math.min(1, dt * (want > this.levels[i] ? 26 : 6));
      const a = (x - 0.5) * 2.1, R = 6.4;
      this.Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -a * 0.55);
      this.bars.setMatrixAt(i, this.M.compose(this.P.set(Math.sin(a) * R * 0.86, 0.1, -Math.cos(a * 0.7) * 5.2), this.Q, this.S.set(1, this.levels[i], 1)));
    }
    this.bars.instanceMatrix.needsUpdate = true;

    // focos e luzes: mudam de cor a cada compasso
    const col = (i: number) => this.colors[(this.bar + i) % this.colors.length];
    for (const s of this.spots) {
      s.pivot.rotation.z = Math.sin(t * (0.9 + s.i * 0.07) + s.i * 1.9) * 0.5;
      s.pivot.rotation.x = -0.25 + Math.sin(t * 0.7 + s.i) * 0.2;
      s.mat.color.set(col(s.i));
      s.mat.opacity = 0.035 + 0.12 * ((s.i + this.beatN) % 2 ? kick : snare);
    }
    this.lights.forEach((l, i) => { l.color.set(col(i * 2)); l.intensity = 7 + 22 * (i === 2 ? snare : kick); });
    this.floorRing.color.copy(hdr(col(1), 1 + 1.4 * kick));

    // público: o Uli salta com os braços no ar; as chamas fazem de isqueiros
    const jump = onBeat, U = this.uli.userData;
    this.uli.position.y = -0.5 + jump * 0.34;
    (U.armL as THREE.Object3D).rotation.set(0, 0, 2.45 + Math.sin(t * 7) * 0.35);
    (U.armR as THREE.Object3D).rotation.set(0, 0, -2.45 + Math.sin(t * 7 + 1) * 0.35);
    animateFlame(U.head as THREE.Object3D, t, 0.4, Math.sin(t * 3) * 0.12, 1);
    for (const c of this.crowd) {
      c.g.position.y = c.y + Math.max(0, Math.sin(t * 2 + c.ph) * 0.06) + jump * (0.08 + (c.ph % 1) * 0.16);
      c.g.rotation.z = Math.sin(t * 2.6 + c.ph) * 0.18;
    }

    // papelinhos
    let i = 0;
    for (const b of this.bits) {
      if (b.life > 0) {
        b.life -= dt; b.v.y -= 5.5 * dt; b.v.multiplyScalar(1 - dt * 0.8); b.p.addScaledVector(b.v, dt); b.r += dt * 7;
        this.Q.setFromEuler(this.E.set(b.r, b.r * 0.7, b.r * 0.3));
        this.confetti.setMatrixAt(i, this.M.compose(b.p, this.Q, this.S.setScalar(Math.min(1, b.life))));
      } else this.confetti.setMatrixAt(i, this.M.makeScale(0, 0, 0));
      i++;
    }
    this.confetti.instanceMatrix.needsUpdate = true;

    this.film(dt, camera, kick);
  }

  /** Realização: plano geral, o guardião de perto, a bateria, a guitarra e a vista do meio do público. */
  private film(dt: number, camera: THREE.PerspectiveCamera, kick: number) {
    const asp = camera.aspect, wide = Math.max(1, 0.5625 / asp);
    const t = this.t;
    const eye = new THREE.Vector3(), aim = new THREE.Vector3();
    if (this.frame === 'top') { eye.set(Math.sin(t * 0.18) * 2.2, 4.4, 15.2 * wide); aim.set(0, -1.9, -0.8); }
    else switch (this.shot) {
      case 1: eye.set(-1.5 + Math.sin(t * 0.35) * 0.7, 2.5, 7.4 * wide); aim.set(0, 1.45, -0.5); break;
      case 2: eye.set(2.8 - Math.sin(t * 0.3) * 0.6, 4.6, 4.6 * wide); aim.set(0, 2.0, -2.7); break;
      case 3: eye.set(-4.4, 1.7 + Math.sin(t * 0.5) * 0.3, 5.6 * wide); aim.set(-1.2, 1.15, -0.2); break;
      case 4: eye.set(Math.sin(t * 0.25) * 1.2, 1.05, 8.6 * wide); aim.set(0, 1.75, -1); break;
      default: eye.set(Math.sin(t * 0.22) * 2.6, 4.6, 13.2 * wide); aim.set(0, 1.05, -0.7);
    }
    const k = this.cut || this.frame === 'top' ? 1 : 1 - Math.exp(-dt * 2.2);
    if (this.frame === 'top') { const s = 1 - Math.exp(-dt * 3); this.eye.lerp(eye, s); this.aim.lerp(aim, s); }
    else { this.eye.lerp(eye, k); this.aim.lerp(aim, k); this.cut = false; }
    camera.position.copy(this.eye);
    camera.position.y += kick * 0.045;
    camera.lookAt(this.aim);
  }
}
