import { MENU, music } from '../audio/player';
import Phaser from 'phaser';
import { W, H, ST, SB, UI, FONT, toHex, lighten } from '../core/theme';
import { paintedBg, chromeHeading, button, enableScroll, signatureLine } from '../core/ui';
import { WORLDS } from '../worlds';
import { worldPreview } from '../art/thumb';
import { save } from '../core/save';
import { ensureWorldCard, CARD_H } from '../core/prewarm';
import { t } from '../core/i18n';

export class WorldsScene extends Phaser.Scene {
  private fromDive = false;
  constructor() { super('Worlds'); }
  init(d?: { dive?: boolean }) { this.fromDive = !!d?.dive; this.sys.settings.data = {}; }

  create() {
    music.play(MENU);
    paintedBg(this, 0.5);
    if (this.fromDive) {
      // saímos da pupila: clarão rosa que se dissipa e o ecrã a recuar até ao tamanho normal
      const cam = this.cameras.main;
      cam.setZoom(1.3); cam.fadeIn(700, 255, 214, 246);
      this.tweens.add({ targets: cam, zoom: 1, duration: 900, ease: 'Cubic.Out' });
    }
    const list = this.add.container(0, 0);
    const GAP = 26, TOP = ST + 190;

    WORLDS.forEach((wd, i) => {
      const y = i * (CARD_H + GAP);
      const ck = ensureWorldCard(this.textures, wd);
      const card = this.add.image(40, y - 44, ck).setOrigin(0, 0).setScale(1 / 1.5);

      const prev = worldPreview(this, wd, 170);
      prev.setPosition(60, y + 20);
      if (!wd.ready) prev.setAlpha(0.7);
      const frame = this.add.graphics();
      frame.lineStyle(3, wd.pal.accent, 0.8); frame.strokeRoundedRect(60, y + 20, 170, 170, 8);

      const name = this.add.text(256, y + 24, wd.name, { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: toHex(lighten(wd.pal.accent, 0.3)), stroke: '#05060b', strokeThickness: 6 });
      const tag = this.add.text(256, y + 70, wd.tagline, { fontFamily: FONT, fontSize: '22px', color: UI.text, wordWrap: { width: 410 }, lineSpacing: 4, stroke: '#05060b', strokeThickness: 4 });
      const status = wd.ready
        ? t('★ {0} / {1}  ·  {2}/{3} níveis', save.stars(wd.id), wd.levels.length * 3, save.completed(wd.id), wd.levels.length)
        : t('Em breve');
      const st = this.add.text(256, y + CARD_H - 44, status, { fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: wd.ready ? '#ffffff' : UI.textDim, stroke: '#05060b', strokeThickness: 5 });
      list.add([card, prev, frame, name, tag, st]);

      const zone = this.add.rectangle(W / 2, y + CARD_H / 2, W - 80, CARD_H, 0xffffff, 0.001).setInteractive();
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (p.getDistance() > 16) return;
        if (wd.ready) this.scene.start('Levels', { world: wd.id });
        else this.toast(`${wd.name}: ${wd.rule}`);
      });
      list.add(zone);
    });

    // cabeçalho por cima da lista
    const head = this.add.graphics().setDepth(10);
    head.fillGradientStyle(0x05070d, 0x05070d, 0x05070d, 0x05070d, 0.97, 0.97, 0.55, 0.55); head.fillRect(0, 0, W, ST + 170);
    chromeHeading(this, W / 2 + 30, ST + 84, t('Mundos'), 420).setDepth(11);
    signatureLine(this, ST + 166).setDepth(11);
    button(this, 110, ST + 80, 160, 80, '‹', () => this.scene.start('Title'), 'ghost', 44).setDepth(11);
    const foot = this.add.graphics().setDepth(10);
    foot.fillGradientStyle(0x05070d, 0x05070d, 0x05070d, 0x05070d, 0, 0, 0.95, 0.95); foot.fillRect(0, H - SB - 60, W, 60 + SB);

    const content = WORLDS.length * (CARD_H + GAP);
    enableScroll(this, list, TOP, H - SB - TOP - 40, content);
  }

  private toast(msg: string) {
    const t = this.add.text(W / 2, H - 120, msg, {
      fontFamily: FONT, fontSize: '26px', color: '#fff', backgroundColor: toHex(UI.surf),
      padding: { x: 24, y: 16 }, wordWrap: { width: W - 120 }, align: 'center',
    }).setOrigin(0.5).setDepth(50);
    this.tweens.add({ targets: t, alpha: 0, duration: 400, delay: 2200, onComplete: () => t.destroy() });
  }
}
