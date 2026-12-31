// O Concerto do Guardião dentro de um nível: o relógio da música manda nos guardas e nas muralhas de som, e os
// passos dados no tempo enchem os aplausos até o Uli ter o seu solo.
import Phaser from 'phaser';
import { W, ST, UI, FONT } from '../core/theme';
import { Maze } from '../core/maze';
import { BeatClock } from '../core/beat';
import { SoundWall, soundWalls, guardBeats, SWITCH_BARS, GRACE_BARS, SOLO_BARS, SOLO_STEPS, MISS, beatWindow } from '../core/concerto';
import { GUARDIANS, WorldDef, LevelDef } from '../worlds';
import { DuelFx } from '../three/duelfx';
import { stage } from '../three/Stage';
import { sfx } from '../core/audio';
import { t } from '../core/i18n';

export interface DuelHost {
  /** os guardas dão um passo */
  guardBeat(): void;
  /** as sebes dinâmicas trocam */
  shiftHedges(): void;
  /** o solo do Uli: os guardas ficam rendidos */
  solo(): void;
  say(msg: string, color: string): void;
}

export class Duel {
  readonly clock: BeatClock;
  readonly walls: SoundWall[];
  /** de quantos em quantos tempos andam os guardas, e quantos já passaram */
  readonly every: number;
  guardCount = 0;
  private fx: DuelFx;
  private bars = -GRACE_BARS;   // negativo = ainda na contagem
  private closed = -1;
  private quiet = 0;            // compassos que faltam de silêncio (solo)
  private applause = 0;         // 0..SOLO_STEPS
  private scored = -9;
  private beats = 0;
  private started = false;
  private lamps: Phaser.GameObjects.Graphics;
  private title: Phaser.GameObjects.Text;
  private last?: { n: number; of: number };
  private flash = 0;

  constructor(private scene: Phaser.Scene, wd: WorldDef, li: number, def: LevelDef, m: Maze, private host: DuelHost) {
    this.clock = new BeatClock(wd.id, li, def.title);
    this.every = guardBeats(this.clock.score.bpm);
    this.walls = soundWalls(m, def.seed);
    this.fx = new DuelFx((i, out) => stage.worldPos(i, out), this.walls, GUARDIANS[wd.id], stage.island!.radius, wd.pal.accent);
    stage.setDuel(this.fx);
    this.title = scene.add.text(W / 2, ST + 266, t('♫  CONCERTO DO GUARDIÃO'), { fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color: '#ff86e8', stroke: '#05060b', strokeThickness: 5 }).setOrigin(0.5).setDepth(30).setStyle({ letterSpacing: 3 } as any);
    this.lamps = scene.add.graphics().setDepth(30);
    this.draw();
  }

  /** Há uma muralha de som levantada entre estas duas casas? */
  blocks(a: number, b: number): boolean {
    return this.closed >= 0 && this.walls.some((w) => w.group === this.closed && ((w.a === a && w.b === b) || (w.a === b && w.b === a)));
  }
  get playing() { return this.bars >= 0; }

  /** Um passo do Uli: no tempo enche os aplausos (um prémio por tempo); fora dele esvazia-os. */
  stepTaken() {
    if (!this.started) return;
    const off = this.clock.offBeat();
    if (Math.abs(off) > beatWindow(this.clock.score.bpm)) { this.applause = Math.max(0, this.applause - MISS); return; }
    const near = this.beats + (off > 0 ? 1 : 0); // o tempo a que este passo pertence (o que vem aí ou o que acabou de cair)
    if (near === this.scored) return;
    this.scored = near; this.applause++; this.flash = 1;
    if (this.applause >= SOLO_STEPS) this.takeSolo();
  }

  private takeSolo() {
    this.applause = 0; this.quiet = SOLO_BARS; this.closed = -1;
    this.fx.setWalls(-1, -1);
    sfx.seal(); stage.shake(0.6); navigator.vibrate?.([30, 30, 30, 30, 90]);
    this.host.say(t('SOLO DO ULI!'), '#ffe28a');
    this.host.solo();
  }

  update(dt: number) {
    this.started = true;
    const beat = this.clock.tick(dt);
    this.flash = Math.max(0, this.flash - dt * 4);
    if (!beat) { this.draw(); return; }
    this.beats++; this.last = beat;
    if (beat.n === 0) this.nextBar();
    this.fx.onBeat(Math.max(0, this.bars), beat.n === 0);
    if (this.bars < 0) {
      // contagem de entrada: 1, 2, 3, 4 no último compasso antes de começar
      if (this.bars === -1) { this.host.say(String(beat.n + 1), '#ffffff'); sfx.tick(); }
    } else {
      // aviso: no último tempo antes da troca, as próximas muralhas piscam
      const last = beat.n === beat.of - 1 && (this.bars % SWITCH_BARS) === SWITCH_BARS - 1;
      if (last && this.quiet <= 1) this.fx.setWalls(this.closed, this.groupFor(this.bars + 1));
      if (++this.guardCount >= this.every) { this.guardCount = 0; this.host.guardBeat(); }
    }
    this.draw();
  }

  private groupFor(bar: number) { return Math.floor(bar / SWITCH_BARS) % 2; }

  private nextBar() {
    this.bars++;
    if (this.bars < 0) return;
    if (this.bars === 0) { this.host.say(t('A TOCAR!'), '#ff86e8'); this.guardCount = 0; }
    if (this.quiet > 0) { this.quiet--; if (this.quiet > 0) return; }
    const group = this.groupFor(this.bars), was = this.closed;
    this.closed = group;
    this.fx.setWalls(group, -1);
    if (group !== was) {
      if (this.walls.length) { sfx.shift(); stage.shake(0.2); }
      if (this.bars > 0) this.host.shiftHedges();
    }
  }

  private draw() {
    const g = this.lamps, y = ST + 292, b = this.last;
    g.clear();
    // os tempos do compasso
    const of = b?.of ?? 4;
    for (let i = 0; i < of; i++) {
      const on = b?.n === i;
      g.fillStyle(on ? (i ? UI.blue : UI.fuchsia) : UI.line, on ? 1 : 0.85);
      g.fillCircle(W / 2 + (i - (of - 1) / 2) * 28, y, on ? 10 : 7);
    }
    // aplausos
    const x = W / 2 - 150, w = 300, f = this.quiet > 0 ? 1 : Math.min(1, this.applause / SOLO_STEPS);
    g.fillStyle(0x0a0b10, 0.74); g.fillRoundedRect(x, y + 20, w, 14, 7);
    if (f > 0.01) { g.fillGradientStyle(UI.g1, UI.g3, UI.g1, UI.g3, 1); g.fillRect(x + 3, y + 23, (w - 6) * f, 8); }
    g.lineStyle(2, this.flash > 0 || this.quiet > 0 ? 0xffe28a : UI.line, 1); g.strokeRoundedRect(x, y + 20, w, 14, 7);
  }

  destroy() { this.lamps.destroy(); this.title.destroy(); }
}
