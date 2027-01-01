// A banda em palco: o letreiro por cima do 3D. Usa-se no fim de cada nível, na Discoteca e nos vinis.
import Phaser from 'phaser';
import { W, H, ST, SB, UI, FONT, toHex, lighten } from '../core/theme';
import { button, gradText } from '../core/ui';
import { WorldDef, GUARDIANS, getWorld } from '../worlds';
import { CHAR_NAMES } from '../art/characters';
import { BANDS } from '../audio/bands';
import { music } from '../audio/player';
import { BeatClock } from '../core/beat';
import { chorusStart } from '../audio/score';
import { Concert } from '../three/concert';
import { stage } from '../three/Stage';
import { t } from '../core/i18n';

export interface Show {
  concert: Concert;
  /** o letreiro por cima do palco */
  root: Phaser.GameObjects.Container;
  /** o palco sobe e o letreiro encolhe: vem aí um cartão por baixo */
  toTop(): void;
}

/** O nome do tema (num labirinto da Oficina o nível tem o nome do labirinto, mas a música é a da banda). */
export const songTitle = (world: string, level: number) => getWorld(world).levels[level].title;

/** Leva a banda do mundo ao palco, no refrão do tema do nível. */
export function openStage(scene: Phaser.Scene, wd: WorldDef, level: number): Show {
  const title = songTitle(wd.id, level);
  music.play({ world: wd.id, level, title });
  const clock = new BeatClock(wd.id, level, title);
  const from = chorusStart(clock.score);
  clock.at = from;
  const concert = new Concert(wd, clock);
  stage.loadConcert(concert);
  stage.start('game');
  // salta para o refrão assim que o tema inteiro se ouvir (pode ainda estar a ser feito)
  if (!music.cue(wd.id, level, from)) {
    let left = 240; // um telemóvel modesto pode levar muitos segundos a fazer o tema
    const wait = scene.time.addEvent({ delay: 250, loop: true, callback: () => { if (--left < 0 || music.now?.mine || music.cue(wd.id, level, from)) wait.remove(); } });
  }

  const root = scene.add.container(0, 0).setDepth(120);
  const veil = scene.add.graphics();
  veil.fillGradientStyle(0x05060b, 0x05060b, 0x05060b, 0x05060b, 0.88, 0.88, 0, 0); veil.fillRect(0, 0, W, ST + 300);
  const band = BANDS[wd.id];
  const kicker = scene.add.text(W / 2, ST + 46, t('● AO VIVO'), { fontFamily: FONT, fontSize: '21px', fontStyle: 'bold', color: '#ff4fd8' }).setOrigin(0.5).setStyle({ letterSpacing: 6 } as any);
  const name = gradText(scene, W / 2, ST + 106, band.band.toUpperCase(), 62);
  name.setScale(Math.min(1, (W - 60) / name.width));
  const song = scene.add.text(W / 2, ST + 168, `«${title}»  ·  ${band.style}`, { fontFamily: FONT, fontSize: '24px', color: '#ffffff', fontStyle: 'bold', stroke: '#05060b', strokeThickness: 5 }).setOrigin(0.5);
  song.setScale(Math.min(1, (W - 50) / song.width));
  const who = scene.add.text(W / 2, ST + 206, t('Na voz: {0}', CHAR_NAMES[GUARDIANS[wd.id]]), { fontFamily: FONT, fontSize: '21px', color: toHex(lighten(wd.pal.accent, 0.35)), stroke: '#05060b', strokeThickness: 5 }).setOrigin(0.5);
  const line = scene.add.graphics();
  line.fillGradientStyle(UI.g1, UI.g3, UI.g1, UI.g3, 1); line.fillRect(W / 2 - 150, ST + 232, 300, 4);
  // quatro luzes que contam os tempos do compasso
  const lamps = scene.add.graphics();
  root.add([veil, kicker, name, song, who, line, lamps]);
  scene.tweens.add({ targets: kicker, alpha: 0.35, duration: 480, yoyo: true, repeat: -1 });
  root.setAlpha(0); scene.tweens.add({ targets: root, alpha: 1, duration: 420 });
  const draw = () => {
    if (!root.active) return;
    const beats = clock.score.beats;
    let on = beats[beats.length - 1];
    for (const b of beats) { if (b.t > clock.at) break; on = b; }
    lamps.clear();
    for (let i = 0; i < on.of; i++) { lamps.fillStyle(i === on.n ? (i ? UI.blue : UI.fuchsia) : UI.line, i === on.n ? 1 : 0.8); lamps.fillCircle(W / 2 + (i - (on.of - 1) / 2) * 30, ST + 260, i === on.n ? 10 : 7); }
  };
  scene.events.on('update', draw);
  const off = () => scene.events.off('update', draw);
  root.once('destroy', off);
  scene.events.once('shutdown', off);

  return {
    concert, root,
    toTop() {
      concert.frame = 'top';
      scene.tweens.add({ targets: [who, line, lamps], alpha: 0, duration: 250 });
    },
  };
}

/** O palco como ecrã próprio, aberto a partir da Discoteca (ou de um vinil), com o caminho de volta. */
export class ConcertScene extends Phaser.Scene {
  private from!: { world: string; level: number; back: { key: string; data?: object } };
  constructor() { super('Concert'); }
  init(d: { world: string; level: number; back: { key: string; data?: object } }) { this.from = d; }
  goBack() { this.scene.start(this.from.back.key, this.from.back.data); }
  create() {
    const { world, level } = this.from;
    this.cameras.main.fadeIn(320, 5, 6, 11);
    openStage(this, getWorld(world), level);
    button(this, W / 2, H - SB - 80, 360, 90, t('‹ Voltar'), () => this.goBack(), 'ghost', 32).setDepth(130);
    this.events.once('shutdown', () => stage.stop());
  }
}
