// A Galeria de Vinis: cada nível ganho dá um disco. A capa é o trilho que pintaste; o disco gira, toca o tema do
// nível, deixa-se arrastar com o dedo e partilha-se como imagem.
import Phaser from 'phaser';
import { W, H, ST, MID, UI, FONT, FONT_HEAD } from '../core/theme';
import { paintedBg, chromeHeading, button, enableScroll, label, signatureLine, Btn } from '../core/ui';
import { drawFlameHero } from '../three/menuArt';
import { WORLDS } from '../worlds';
import { artFor, levelMaze } from '../art/thumb';
import { Record, drawSleeve, drawDisc, drawSheen, discName, shareCard, shareImage } from '../art/vinyl';
import { MENU, music } from '../audio/player';
import { BANDS } from '../audio/bands';
import { sfx } from '../core/audio';
import { save } from '../core/save';
import { t } from '../core/i18n';

const CW = 316, CH = 344, BASE = 214;
const TURN = (Math.PI * 2 * 33.3) / 60; // 33 rotações por minuto, em radianos por segundo

export class GalleryScene extends Phaser.Scene {
  private records: Record[] = [];
  private list!: Phaser.GameObjects.Container;
  private pending: number[] = [];
  private open?: {
    r: Record; root: Phaser.GameObjects.Container; disc: Phaser.GameObjects.Image; arm: Phaser.GameObjects.Graphics;
    ring: Phaser.GameObjects.Graphics; playing: boolean; spin: number; drag?: { angle: number; at: number }; scratched: number;
  };
  private focus?: { world: string; level: number };
  constructor() { super('Gallery'); }

  init(d?: { world?: string; level?: number }) {
    this.focus = d?.world !== undefined ? { world: d.world, level: d.level ?? 0 } : undefined;
    this.sys.settings.data = {}; // o Phaser guarda os dados do último arranque: o disco pedido só se abre uma vez
  }

  create() {
    music.play(MENU);
    paintedBg(this, 0.55);
    this.open = undefined;
    this.records = [];
    this.events.once('shutdown', () => this.forget(/^(sleeve_|disc_|sheen$)/));
    for (const wd of WORLDS) wd.levels.forEach((def, li) => {
      const s = save.level(wd.id, li);
      if (s) this.records.push({ wd, def, li, m: levelMaze(def), stars: s.stars, moves: s.moves, trail: s.rev === def.rev ? s.trail : undefined });
    });

    this.list = this.add.container(0, 0);
    // as capas desenham-se aos poucos, à medida que se aproximam do ecrã
    this.pending = this.records.map((_, i) => i);

    const head = this.add.graphics().setDepth(10);
    head.fillGradientStyle(0x05070d, 0x05070d, 0x05070d, 0x05070d, 0.97, 0.97, 0.7, 0.7); head.fillRect(0, 0, W, ST + 196);
    chromeHeading(this, W / 2 + 40, ST + 74, t('Galeria'), 400).setDepth(11);
    const gold = this.records.filter((r) => r.stars >= 3).length;
    const total = WORLDS.reduce((a, w) => a + w.levels.length, 0);
    label(this, W / 2, ST + 152, this.records.length ? t('{0} de {1} vinis  ·  {2} de ouro', this.records.length, total, gold) : t('Os teus vinis'), 24, '#ffd45a', true).setDepth(11);
    signatureLine(this, ST + 192).setDepth(11);
    button(this, 100, ST + 74, 140, 80, '‹', () => this.scene.start('Title'), 'ghost', 44).setDepth(11);

    if (!this.records.length) {
      if (!this.textures.exists('flameHero')) this.textures.addCanvas('flameHero', drawFlameHero());
      const u = this.add.image(W / 2, MID + 520, 'flameHero').setScale(0.9);
      this.tweens.add({ targets: u, y: MID + 508, scaleX: 0.92, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.add.text(W / 2, MID + 720, t('Ainda sem vinis.\nCompleta um nível: o teu\ntrilho vira a capa!'), { fontFamily: FONT, fontSize: '34px', color: UI.text, align: 'center', lineSpacing: 10 }).setOrigin(0.5);
      button(this, W / 2, MID + 920, 440, 100, t('Jogar'), () => this.scene.start('Worlds'), 'primary', 36);
      return;
    }
    const rows = Math.ceil(this.records.length / 2);
    enableScroll(this, this.list, (ST + BASE), H - (ST + BASE), rows * CH + 30);
    const wanted = this.focus ? this.records.findIndex((r) => r.wd.id === this.focus!.world && r.li === this.focus!.level) : -1;
    if (wanted >= 0) {
      this.list.y = Phaser.Math.Clamp((ST + BASE) - ((wanted / 2) | 0) * CH, Math.min((ST + BASE), (ST + BASE) - (rows * CH + 30 - (H - (ST + BASE)))), (ST + BASE));
      this.show(this.records[wanted]);
    }
    this.fillVisible(6);
    this.events.once('shutdown', () => music.scratch(1));
  }

  /** Capas e discos ocupam muita memória gráfica (com a coleção cheia, mais de 100 MB): saem com o ecrã. */
  private forget(match: RegExp) { for (const k of this.textures.getTextureKeys()) if (match.test(k)) this.textures.remove(k); }

  private fillVisible(limit: number) {
    for (let k = 0; k < this.pending.length && limit > 0; k++) {
      const i = this.pending[k], y = this.list.y + ((i / 2) | 0) * CH;
      if (y > H + CH || y < -CH * 2) continue;
      this.pending.splice(k--, 1); limit--;
      this.card(i);
    }
  }

  private card(i: number) {
    const r = this.records[i], key = `sleeve_${r.wd.id}_${r.li}_${r.stars}_${r.moves}_${r.trail?.length ?? 0}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawSleeve(r, 320));
    const dk = `disc_s_${r.wd.id}_${r.li}_${r.stars}`;
    if (!this.textures.exists(dk)) this.textures.addCanvas(dk, drawDisc(r, 240));
    const x = 28 + (i % 2) * (CW + 32), y = ((i / 2) | 0) * CH + 8;
    // o disco espreita por cima e pela direita da capa
    const disc = this.add.image(x + 174, y + 140, dk).setDisplaySize(264, 264);
    const shade = this.add.rectangle(x + 8, y + 22, 276, 276, 0x000000, 0.5).setOrigin(0);
    const sleeve = this.add.image(x, y + 14, key).setOrigin(0).setDisplaySize(276, 276);
    const name = this.add.text(x + 138, y + 312, discName(r.stars), { fontFamily: FONT, fontSize: '19px', color: r.stars >= 3 ? '#ffd45a' : UI.textDim as string, stroke: '#05060b', strokeThickness: 4 }).setOrigin(0.5);
    const z = this.add.rectangle(x + CW / 2, y + CH / 2, CW, CH - 8, 0xffffff, 0.001).setInteractive();
    z.on('pointerup', (p: Phaser.Input.Pointer) => { if (!this.open && p.getDistance() <= 16 && p.y > (ST + BASE) - 20) this.show(r); });
    this.list.add([disc, shade, sleeve, name, z]);
    for (const o of [disc, shade, sleeve]) { o.setAlpha(0); this.tweens.add({ targets: o, alpha: o === shade ? 0.5 : 1, duration: 220 }); }
    this.tweens.add({ targets: disc, x: x + 188, duration: 600, delay: 120, ease: 'Cubic.Out' });
  }

  // ───────────────────────── o disco aberto ─────────────────────────
  private show(r: Record) {
    sfx.unlock(); sfx.ui();
    const root = this.add.container(0, 0).setDepth(100);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x090a0e, 0.96).setInteractive();
    const key = `sleeve_big_${r.wd.id}_${r.li}_${r.stars}_${r.moves}_${r.trail?.length ?? 0}`;
    if (!this.textures.exists(key)) this.textures.addCanvas(key, drawSleeve(r, 640));
    const dk = `disc_${r.wd.id}_${r.li}_${r.stars}`;
    if (!this.textures.exists(dk)) this.textures.addCanvas(dk, drawDisc(r, 480));
    if (!this.textures.exists('sheen')) this.textures.addCanvas('sheen', drawSheen(480));
    const DY = MID + 788;
    const disc = this.add.image(W / 2, MID + 460, dk);
    const sheen = this.add.image(W / 2, MID + 460, 'sheen');
    const ring = this.add.graphics();
    const arm = this.add.graphics();
    const sleeve = this.add.image(W / 2, MID + 306, key).setDisplaySize(500, 500);
    root.add([dim, disc, sheen, ring, sleeve, arm]);
    root.add(label(this, W / 2, MID + 30, `${BANDS[r.wd.id].band}  ·  ${discName(r.stars)}`, 24, r.stars >= 3 ? '#ffd45a' : '#eceef3', true));
    this.tweens.add({ targets: [disc, sheen], y: DY, duration: 620, ease: 'Cubic.Out' });

    const state = { r, root, disc, arm, ring, playing: true, spin: 0, scratched: 0 } as NonNullable<GalleryScene['open']>;
    this.open = state;
    music.play({ world: r.wd.id, level: r.li, title: r.def.title });

    const hint = label(this, W / 2, MID + 1050, t('Arrasta o disco para o riscar'), 20, UI.textDim as string);
    root.add(hint);
    const play: Btn = button(this, W / 2 - 160, MID + 1118, 290, 84, t('❚❚ Pausa'), () => {
      state.playing = !state.playing;
      music.scratch(state.playing ? 1 : 0);
      play.txt.setText(state.playing ? t('❚❚ Pausa') : t('▶ Tocar'));
    }, 'ghost', 28);
    const share: Btn = button(this, W / 2 + 160, MID + 1118, 290, 84, t('Partilhar'), () => {
      share.txt.setText(t('A preparar…'));
      void shareImage(shareCard(r), `uliduli-${r.wd.id}-${r.li + 1}.png`, t('«{0}», dos {1}: o meu vinil no ÜLidÜLi.', r.def.title, BANDS[r.wd.id].band))
        .then((how) => { if (share.active) share.txt.setText(how === 'saved' ? t('Guardada ✓') : how === 'shared' ? t('Enviada ✓') : t('Partilhar')); });
    }, 'primary', 28);
    root.add([play, share,
      button(this, W / 2 - 218, MID + 1212, 200, 76, t('♫ Ao vivo'), () => this.scene.start('Concert', { world: r.wd.id, level: r.li, back: { key: 'Gallery', data: { world: r.wd.id, level: r.li } } }), 'ghost', 22),
      button(this, W / 2, MID + 1212, 200, 76, t('Obra 3D'), () => this.sculpture(r), 'ghost', 22),
      button(this, W / 2 + 218, MID + 1212, 200, 76, t('Fechar'), () => this.shut(), 'ghost', 22),
    ]);

    // riscar: o dedo manda na rotação e na velocidade do som
    const angle = (p: Phaser.Input.Pointer) => Math.atan2(p.y - disc.y, p.x - disc.x);
    const grab = this.add.circle(W / 2, DY + 40, 190, 0xffffff, 0.001).setInteractive();
    root.addAt(grab, root.getIndex(sleeve) + 1);
    grab.on('pointerdown', (p: Phaser.Input.Pointer) => { state.drag = { angle: angle(p), at: this.time.now }; state.scratched = 0; });
    const move = (p: Phaser.Input.Pointer) => {
      if (!state.drag || !p.isDown) return;
      const a = angle(p), now = this.time.now;
      let d = a - state.drag.angle; d = Math.atan2(Math.sin(d), Math.cos(d));
      const dt = Math.max(8, now - state.drag.at) / 1000;
      state.drag = { angle: a, at: now };
      state.disc.rotation += d;
      state.scratched = now;
      music.scratch(Math.max(0, Math.min(3, Math.abs(d) / dt / TURN)));
    };
    const drop = () => { if (!state.drag) return; state.drag = undefined; music.scratch(state.playing ? 1 : 0); };
    this.input.on('pointermove', move); this.input.on('pointerup', drop);
    root.once('destroy', () => { this.input.off('pointermove', move); this.input.off('pointerup', drop); });
    root.setAlpha(0); this.tweens.add({ targets: root, alpha: 1, duration: 220 });
  }

  /** A ilha em 3D com o trilho, como na galeria antiga, com o botão de a guardar. */
  private sculpture(r: Record) {
    const root = this.add.container(0, 0).setDepth(120);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.94).setInteractive();
    const aw = 640, ah = 820;
    const art = artFor(this, levelMaze(r.def), r.wd, r.def.seed, aw, ah, r.trail).setPosition((W - aw) / 2, MID + 130);
    root.add([dim, art, label(this, W / 2, MID + 80, `${r.wd.name} · ${r.def.title}`, 30, '#ffffff', true)]);
    root.add(button(this, W / 2 - 150, MID + 1130, 280, 90, t('Guardar'), () => {
      if (!art.visible) return; // ainda a ser desenhada
      const si = this.textures.get(art.texture.key).getSourceImage() as HTMLCanvasElement | HTMLImageElement;
      const src = document.createElement('canvas'); src.width = si.width; src.height = si.height;
      src.getContext('2d')!.drawImage(si, 0, 0);
      void shareImage(src, `uliduli-obra-${r.wd.id}-${r.li + 1}.png`, t('A minha obra no ÜLidÜLi: «{0}».', r.def.title));
    }, 'primary', 30));
    root.add(button(this, W / 2 + 150, MID + 1130, 280, 90, t('Voltar'), () => this.time.delayedCall(30, () => root.destroy()), 'ghost', 30));
  }

  private shut() {
    const o = this.open;
    if (!o) return;
    music.scratch(1); music.play(MENU);
    // um instante depois, para o mesmo toque não abrir a capa que está por baixo
    this.time.delayedCall(40, () => { o.root.destroy(); this.open = undefined; this.forget(/^(sleeve_big_|disc_(?!s_))/); });
  }

  update(_t: number, delta: number) {
    this.fillVisible(2);
    const o = this.open;
    if (!o || !o.root.active) return;
    const dt = Math.min(0.05, delta / 1000);
    o.spin += ((o.playing && !o.drag ? 1 : 0) - o.spin) * Math.min(1, dt * 4);
    o.disc.rotation += TURN * o.spin * dt;
    const pulse = sfx.pulse();
    o.disc.setScale(1 + pulse * 0.012);
    // a agulha avança do bordo para o rótulo conforme o tema avança
    const at = music.position(o.r.wd.id, o.r.li), f = at ? at.at / at.length : 0;
    const x = o.disc.x, y = o.disc.y, g = o.arm;
    const tipR = 222 - f * 112, tip = { x: x + Math.cos(-0.5) * tipR, y: y + Math.sin(-0.5) * tipR };
    g.clear();
    g.lineStyle(10, 0x8b90a0, 1); g.beginPath(); g.moveTo(662, y - 214); g.lineTo(656, y - 150); g.lineTo(tip.x, tip.y); g.strokePath();
    g.fillStyle(0x373a43, 1); g.fillCircle(662, y - 214, 30); g.fillStyle(0xdfe3ee, 1); g.fillCircle(662, y - 214, 12);
    g.fillStyle(UI.fuchsia, 1); g.fillCircle(tip.x, tip.y, 11); g.fillStyle(0xffffff, 0.9); g.fillCircle(tip.x, tip.y, 4);
    o.ring.clear();
    if (at) { o.ring.lineStyle(6, UI.blue, 0.9); o.ring.beginPath(); o.ring.arc(x, y, 246, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); o.ring.strokePath(); }
  }
}
