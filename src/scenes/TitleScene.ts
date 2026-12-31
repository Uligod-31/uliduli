import Phaser from 'phaser';
import { W, H, ST, SB, EX, UI, FONT, FONT_HEAD } from '../core/theme';
import { neoButton } from '../core/ui';
import { drawPlate } from '../three/menuArt';
import { drawLogo } from '../three/menuArt';
import { sfx } from '../core/audio';
import { MENU, music } from '../audio/player';
import { openJukebox } from '../ui/jukebox';
import { check } from '../core/update';
import { save } from '../core/save';
import { stage } from '../three/Stage';
import { warmMenus } from '../core/prewarm';
import { WORLDS } from '../worlds';
import { t, LANG, setLang } from '../core/i18n';

export class TitleScene extends Phaser.Scene {
  private shown = false;
  private diving = false;
  private flash!: Phaser.GameObjects.Rectangle;

  constructor() { super('Title'); }

  create() {
    this.diving = false;
    this.cameras.main.fadeIn(220, 5, 6, 11);
    music.play(MENU);

    // véus para legibilidade sobre o 3D
    const top = this.add.graphics();
    top.fillGradientStyle(0x05070a, 0x05070a, 0x05070a, 0x05070a, 0.85, 0.85, 0, 0); top.fillRect(0, 0, W, 380 + ST);
    const bot = this.add.graphics();
    bot.fillGradientStyle(0x05070a, 0x05070a, 0x05070a, 0x05070a, 0, 0, 0.94, 0.94); bot.fillRect(0, H - 430 - SB, W, 430 + SB);

    this.hud();

    // logótipo metálico com falhas: três camadas (ciano, magenta, cromado) que se desalinham
    if (!this.textures.exists('logoArt')) this.textures.addCanvas('logoArt', drawLogo());
    const LY = ST + 214 + EX * 0.05, foot = H - SB - 1280;   // altura do logótipo; os botões prendem-se ao fundo
    const mk = (tint: number | null, a: number, blend = false) => {
      const t = this.add.image(W / 2, LY, 'logoArt').setDisplaySize(690, (690 * 420) / 1440).setAlpha(a);
      if (tint !== null) t.setTint(tint);
      if (blend) t.setBlendMode(Phaser.BlendModes.ADD);
      return t;
    };
    const cy = mk(0x27d3ff, 0.55, true), mg = mk(0xff2bd6, 0.55, true), main = mk(null, 1);
    const slice = this.add.rectangle(W / 2, LY, W, 10, 0xffffff, 0).setBlendMode(Phaser.BlendModes.ADD);
    const glitch = () => {
      const n = 3 + ((Math.random() * 4) | 0);
      let k = 0;
      const step = () => {
        const j = k < n;
        const o = j ? 6 + Math.random() * 22 : 5;
        cy.x = W / 2 - o * (Math.random() < 0.5 ? 1 : 0.4); mg.x = W / 2 + o;
        main.x = W / 2 + (j ? (Math.random() - 0.5) * 16 : 0);
        main.setAlpha(j && Math.random() < 0.3 ? 0.35 : 1);
        cy.y = LY + (j ? (Math.random() - 0.5) * 8 : 0);
        slice.setAlpha(j ? 0.35 : 0).setY(LY - 54 + Math.random() * 120).setSize(W, 3 + Math.random() * 18);
        if (++k <= n + 1) this.time.delayedCall(45, step);
        else this.time.delayedCall(1400 + Math.random() * 2800, glitch);
      };
      step();
    };
    cy.x = W / 2 - 5; mg.x = W / 2 + 5;
    this.time.delayedCall(900, glitch);
    this.tweens.add({ targets: [cy, mg, main], y: '+=8', duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    const sub2 = this.add.text(W / 2, ST + 100, t('OS ADULTOS CRESCERAM. TU NÃO.'), { fontFamily: FONT, fontSize: '19px', color: '#ff86e8', fontStyle: 'bold', stroke: '#05060b', strokeThickness: 5 }).setOrigin(0.5);
    sub2.setStyle({ letterSpacing: 6 } as any);
    this.tweens.add({ targets: sub2, alpha: 0.25, duration: 90, yoyo: true, repeat: -1, repeatDelay: 1700 + Math.random() * 1200 });

    // planeta escolhido: nome e estrelas
    const ready = WORLDS.filter((w) => w.ready);
    const name = this.add.text(W / 2, foot + 942 - EX * 0.04, '', { fontFamily: FONT_HEAD, fontSize: '40px', color: '#f4f7ff', fontStyle: 'bold', stroke: '#05060b', strokeThickness: 8 }).setOrigin(0.5);
    const info = this.add.text(W / 2, foot + 978 - EX * 0.04, '', { fontFamily: FONT, fontSize: '22px', color: UI.textDim as string, stroke: '#05060b', strokeThickness: 5 }).setOrigin(0.5);
    const select = (i: number) => {
      const w = ready[i];
      name.setText(w.name.toUpperCase()).setScale(Math.min(1, 640 / Math.max(1, name.setScale(1).width)));
      info.setText(t('★ {0} / {1}   ·   toca noutro planeta ou desliza', save.stars(w.id), w.levels.length * 3));
      this.tweens.add({ targets: [name, info], alpha: { from: 0, to: 1 }, duration: 260 });
    };

    neoButton(this, 198, foot + 1078, 320, 112, t('Jogar aqui'), '01', () => this.dive(), true, 38);
    this.squareButton(420, foot + 1078, 100, '♫', '62px', () => openJukebox(this));
    this.squareButton(532, foot + 1078, 100, 'i', '80px', () => {
      this.cameras.main.fadeOut(180, 5, 6, 11);
      this.time.delayedCall(190, () => this.scene.start('Tutorial'));
    });
    const soundSign = () => [t('som'), save.mute ? '✕' : '✓'].join(String.fromCharCode(10));
    const snd = this.squareButton(644, foot + 1078, 100, soundSign(), '32px', () => {
      sfx.setMute(!save.mute);
      snd.setText(soundSign());
    });
    neoButton(this, W / 2 - 216, foot + 1190, 208, 80, t('Mundos'), '02', () => this.scene.start('Worlds'), false, 26);
    neoButton(this, W / 2 + 2, foot + 1190, 208, 80, t('Galeria'), '03', () => this.scene.start('Gallery'), false, 26);
    neoButton(this, W / 2 + 220, foot + 1190, 208, 80, t('Oficina'), '04', () => this.scene.start('Workshop'), false, 26);

    // película: linhas de varrimento, faixa que desce e cantos de mira
    if (!this.textures.exists('scan')) {
      const lt = this.textures.createCanvas('scan', 4, 4)!;
      const lc = lt.getContext(); lc.fillStyle = 'rgba(0,0,0,.55)'; lc.fillRect(0, 0, 4, 1); lt.refresh();
    }
    this.add.tileSprite(W / 2, H / 2, W, H, 'scan').setAlpha(0.28);
    const bar = this.add.rectangle(W / 2, 0, W, 90, 0x7aa8ff, 0.05).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: bar, y: H, duration: 5200, repeat: -1, ease: 'Linear' });
    this.input.once('pointerdown', () => sfx.unlock());

    // O Sistema Uli: 3D por baixo; toca num planeta (ou desliza) e o Uli salta para lá
    this.flash = this.add.rectangle(W / 2, H / 2, W, H, 0xffd6f6, 0).setDepth(100);
    stage.loadOrbit(ready.map((w) => w.id), select);
    stage.onOrbitFlash = (a) => { this.flash.setAlpha(a); };
    stage.start('title');
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => stage.orbit?.lookAt((p.x / W - 0.5) * 2, (p.y / H - 0.5) * 2));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.diving || p.downY < LY + 86 || p.downY > foot + 1010) return;
      const dx = p.x - p.downX;
      if (Math.abs(dx) > 60) stage.orbit?.step(dx < 0 ? 1 : -1);
      else stage.orbitTap((p.x / W) * 2 - 1, 1 - (p.y / H) * 2);
    });
    const tilt = (e: DeviceOrientationEvent) => { if (e.gamma != null && e.beta != null) stage.orbit?.tilt(e.gamma, e.beta); };
    window.addEventListener('deviceorientation', tilt);
    warmMenus(this, () => this.scene.isActive() && !this.diving);
    this.events.once('shutdown', () => { stage.onOrbitFlash = undefined; window.removeEventListener('deviceorientation', tilt); stage.stop(); });
  }

  /** Botões quadrados: «♫» abre a Discoteca, «i» abre o tutorial, «som» liga e desliga o som. */
  private squareButton(x: number, y: number, s: number, sign: string, size: string, action: () => void) {
    const key = `plate_${s}_${s}_0`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawPlate(s, s, false, 2));
    const img = this.add.image(0, -22, key).setScale(0.5);
    // «i» minúsculo, em letra serifada (as outras letras da app só têm maiúsculas)
    const t = this.add.text(0, -2, sign, { fontFamily: "Georgia,'Times New Roman',serif", fontSize: size, color: '#f4f7ff', fontStyle: 'bold italic', stroke: '#05060b', strokeThickness: 7, align: 'center', lineSpacing: -6 }).setOrigin(0.5);
    try { (t as any).postFX?.addGlow(0xff4fd8, 2.5, 0, false, 0.1, 8); } catch { /* sem FX */ }
    const c = this.add.container(x, y, [img, t]);
    c.setSize(s, s).setInteractive({ useHandCursor: true });
    c.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.getDistance() > 16 || this.diving) return;
      sfx.unlock(); sfx.ui();
      this.tweens.add({ targets: c, scale: 0.93, duration: 60, yoyo: true });
      action();
    });
    return t;
  }

  /** Jogar: a câmara mergulha no planeta escolhido e abre os níveis desse mundo. */
  private dive() {
    if (this.diving || !stage.orbit) return;
    this.diving = true;
    const world = WORLDS.filter((w) => w.ready)[stage.orbit.selected].id;
    this.tweens.add({ targets: this.children.list.filter((c) => c !== this.flash), alpha: 0, duration: 420, ease: 'Sine.In' });
    stage.orbitDive(() => this.scene.start('Levels', { world, dive: true }));
  }

  update() {
    // o ecrã de arranque só sai quando o 3D já desenhou algumas imagens (sem mostrar a câmara a assentar)
    if (!this.shown && stage.frames > 4) { this.shown = true; document.getElementById('splash')?.classList.add('hide'); }
  }

  /** «PT | EN»: um toque muda a língua do jogo. */
  private languageSwitch() {
    const x = 58, y = ST + 104;
    const g = this.add.graphics();
    g.fillStyle(0x15161a, 0.9); g.fillRoundedRect(x - 6, y - 20, 126, 40, 20);
    g.fillGradientStyle(UI.g1, UI.g3, UI.g1, UI.g3, 1); g.fillRect(LANG === 'pt' ? x + 6 : x + 66, y + 12, 42, 4);
    const both: Phaser.GameObjects.Text[] = (['pt', 'en'] as const).map((lang, i) => this.add.text(x + 27 + i * 60, y - 3, lang.toUpperCase(), { fontFamily: FONT, fontSize: '21px', fontStyle: 'bold', color: lang === LANG ? '#ffffff' : '#7a8092' }).setOrigin(0.5));
    const z = this.add.rectangle(x + 57, y, 138, 60, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    z.on('pointerup', (p: Phaser.Input.Pointer) => { if (p.getDistance() > 16 || this.diving) return; sfx.ui(); both[0].setAlpha(0.5); setLang(LANG === 'pt' ? 'en' : 'pt'); });
  }

  /** Moldura técnica: cantos de mira, REC e coordenadas. */
  private hud() {
    const g = this.add.graphics();
    g.lineStyle(3, 0xeceef3, 0.65);
    const m = 26, L = 54;
    for (const [x, y, sx, sy] of [[m, ST + m, 1, 1], [W - m, ST + m, -1, 1], [m, H - SB - m, 1, -1], [W - m, H - SB - m, -1, -1]] as const) {
      g.beginPath(); g.moveTo(x + sx * L, y); g.lineTo(x, y); g.lineTo(x, y + sy * L); g.strokePath();
    }
    g.lineStyle(1, 0x5b92ff, 0.5); g.beginPath(); g.moveTo(m + 70, ST + 70); g.lineTo(W - m - 70, ST + 70); g.strokePath();
    const dot = this.add.circle(64, ST + 50, 8, 0xff2030);
    this.tweens.add({ targets: dot, alpha: 0.1, duration: 600, yoyo: true, repeat: -1 });
    this.add.text(84, ST + 38, t('REC  ·  SETOR B-612'), { fontFamily: FONT, fontSize: '20px', color: '#eceef3' }).setAlpha(0.85);
    // tocar na versão procura uma atualização na hora
    const ver = this.add.text(W - 58, ST + 38, 'v' + __APP_VERSION__, { fontFamily: FONT, fontSize: '20px', color: '#9aa0ae' }).setOrigin(1, 0);
    ver.setInteractive({ hitArea: new Phaser.Geom.Rectangle(-50, -24, ver.width + 90, ver.height + 56), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
    ver.on('pointerup', async () => {
      ver.setText(t('a procurar…'));
      const found = await check();
      if (!this.scene.isActive()) return;
      ver.setText(found ? 'v' + found : t('está em dia ✓'));
      this.time.delayedCall(2200, () => ver.setText('v' + __APP_VERSION__));
    });
    this.languageSwitch();
    const coord = this.add.text(W - 58, ST + 62, '', { fontFamily: FONT, fontSize: '16px', color: '#9aa0ae' }).setOrigin(1, 0);
    this.time.addEvent({ delay: 140, loop: true, callback: () => { coord.setText(t('SINAL {0}%', (60 + Math.random() * 35) | 0)); } });
  }
}
