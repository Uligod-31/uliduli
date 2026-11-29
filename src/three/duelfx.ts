// O cenário do Concerto do Guardião: o guardião gigante a tocar para lá do labirinto, focos que mudam de cor a
// cada compasso e as muralhas de som, barras de equalizador que sobem nas passagens.
import * as THREE from 'three';
import { SoundWall } from '../core/concerto';
import { CharKind } from '../art/characters';
import { brandAt } from '../core/theme';
import { buildPortrait } from './characters3d';
import { glowSprite, hdr, disposeTree } from './common';

type CellPos = (i: number, out?: THREE.Vector3) => THREE.Vector3;
const BARS = 5;

export class DuelFx {
  group = new THREE.Group();
  private giant: THREE.Group;
  private walls: { w: SoundWall; root: THREE.Group; bars: THREE.Mesh[]; caps: THREE.Mesh[]; mat: THREE.MeshBasicMaterial; floor: THREE.MeshBasicMaterial; cur: number }[] = [];
  private spots: { pivot: THREE.Group; mat: THREE.MeshBasicMaterial; i: number }[] = [];
  private closed = -1;
  private warn = -1;
  private bar = 0;
  private beat = 0;
  private kick = 0;
  private baseY: number;
  private colors: number[];

  constructor(cellPos: CellPos, walls: SoundWall[], guardian: CharKind, radius: number, accent: number) {
    this.colors = [brandAt(0), accent, brandAt(1), brandAt(0.55)];
    // o guardião, enorme, por detrás do labirinto
    const p = buildPortrait(guardian);
    const box = new THREE.Box3(), one = new THREE.Box3();
    p.group.updateMatrixWorld(true);
    p.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !((m.material as THREE.Material).transparent && (m.material as THREE.Material).opacity < 0.45)) box.union(one.setFromObject(m)); });
    const size = box.getSize(new THREE.Vector3()), k = (radius * 1.25) / Math.max(0.1, size.y, size.x * 0.9);
    p.group.scale.multiplyScalar(k);
    p.group.position.multiplyScalar(k).y -= box.min.y * k;
    this.giant = new THREE.Group(); this.giant.add(p.group);
    this.baseY = -radius * 0.35;
    this.giant.position.set(0, this.baseY, -radius * 1.55);
    this.group.add(this.giant);
    const halo = glowSprite(accent, radius * 2.2, 0.35); halo.position.set(0, radius * 0.5, -radius * 1.9); this.group.add(halo);

    for (const w of walls) {
      const a = cellPos(w.a), b = cellPos(w.b), root = new THREE.Group();
      root.position.copy(a).lerp(b, 0.5);
      root.rotation.y = w.dir === 1 ? Math.PI / 2 : 0;
      const color = w.group ? brandAt(1) : brandAt(0);
      const mat = new THREE.MeshBasicMaterial({ color: hdr(color, 1.15), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, fog: false });
      // um tampo branco em cada barra: não se confunde com nada que o mundo já tenha no chão
      const white = new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 1.7), toneMapped: false, fog: false });
      const bars: THREE.Mesh[] = [], caps: THREE.Mesh[] = [];
      for (let i = 0; i < BARS; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.095, 1, 0.07).translate(0, 0.5, 0), mat);
        bar.position.x = (i - (BARS - 1) / 2) * 0.18; bars.push(bar); root.add(bar);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.095), white); cap.position.x = bar.position.x; caps.push(cap); root.add(cap);
      }
      const floor = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false, fog: false });
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.26).rotateX(-Math.PI / 2), floor); strip.position.y = 0.03; strip.renderOrder = 3;
      root.add(strip);
      this.group.add(root);
      this.walls.push({ w, root, bars, caps, mat, floor, cur: 0 });
    }

    const beam = new THREE.CylinderGeometry(0.08, radius * 0.32, radius * 2.6, 24, 1, true).translate(0, -radius * 1.3, 0);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: this.colors[i], transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
      const pivot = new THREE.Group();
      pivot.position.set((i < 2 ? -1 : 1) * radius * 1.05, radius * 1.9, (i % 2 ? 1 : -1) * radius * 0.8);
      pivot.add(new THREE.Mesh(beam, mat), glowSprite(this.colors[i], 1.2, 0.8));
      this.group.add(pivot); this.spots.push({ pivot, mat, i });
    }
  }

  /** `closed`: o grupo de muralhas levantado (-1 = nenhum). `warn`: o grupo que vai levantar-se a seguir. */
  setWalls(closed: number, warn: number) { this.closed = closed; this.warn = warn; }
  /** um tempo da música */
  onBeat(bar: number, strong: boolean) { this.bar = bar; this.beat++; this.kick = strong ? 1 : 0.6; }

  update(dt: number, t: number) {
    this.kick = Math.max(0, this.kick - dt * 4.5);
    const k = this.kick;
    this.giant.position.y = this.baseY + k * 0.35;
    this.giant.rotation.z = Math.sin(t * 1.4) * 0.05 + (this.beat % 2 ? 1 : -1) * k * 0.04;
    this.giant.scale.set(1 - k * 0.02, 1 + k * 0.045, 1);
    for (const x of this.walls) {
      const up = x.w.group === this.closed, soon = x.w.group === this.warn;
      x.cur += ((up ? 1 : 0) - x.cur) * Math.min(1, dt * 16);
      const flicker = soon ? 0.5 + 0.5 * Math.sin(t * 26) : 0;
      x.bars.forEach((b, i) => {
        const dance = 0.46 + 0.34 * Math.abs(Math.sin(t * 9 + i * 1.7)) + 0.25 * k * (i % 2 ? 1 : 0.6);
        b.scale.y = Math.max(0.03, x.cur * dance + (1 - x.cur) * flicker * 0.22);
        b.visible = x.cur > 0.02 || soon;
        x.caps[i].visible = b.visible; x.caps[i].position.y = b.scale.y + 0.05;
      });
      x.mat.opacity = x.cur > 0.5 ? 0.82 : 0.3 + 0.45 * flicker;
      x.floor.opacity = 0.12 + 0.6 * x.cur + 0.5 * flicker;
    }
    for (const s of this.spots) {
      s.mat.color.set(this.colors[(this.bar + s.i) % this.colors.length]);
      s.mat.opacity = 0.012 + 0.05 * k * ((this.beat + s.i) % 2 ? 1 : 0.35);
      s.pivot.rotation.z = (s.i < 2 ? 1 : -1) * (0.55 + Math.sin(t * 0.8 + s.i) * 0.25);
      s.pivot.rotation.x = (s.i % 2 ? -1 : 1) * (0.35 + Math.cos(t * 0.6 + s.i * 2) * 0.2);
    }
  }

  dispose() { disposeTree(this.group); }
}
