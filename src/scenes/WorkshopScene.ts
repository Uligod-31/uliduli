// A Oficina: desenhas o teu labirinto com o dedo, experimentas-o e mandas-no a quem quiseres.
import Phaser from 'phaser';
import { W, ST, SB, EX, UI, FONT, lighten, darken, brandAt } from '../core/theme';
import { paintedBg, chromeHeading, button, label, signatureLine, Btn } from '../core/ui';
import { DIRS, neighbor, Maze } from '../core/maze';
import { Design, SHAPES, SIZES, CODE_WORLDS, MAX_FLAMES, MAX_GUARDS, PROBLEM_TEXT, solidOf, setWall, randomize, reshape, blank, check, decode } from '../core/workshop';
import { library } from '../core/mylevels';
import { getWorld } from '../worlds';
import { BANDS } from '../audio/bands';
import { MENU, music } from '../audio/player';
import { sfx } from '../core/audio';
import { askName, shareDesign, myMazes, received } from '../ui/oficina';
import { t } from '../core/i18n';

type Tool = 'dig' | 'wall' | 'start' | 'exit' | 'flame' | 'guard';
const TOOLS: [Tool, string, string][] = [['dig', '✎', t('Escavar')], ['wall', '▮', t('Parede')], ['start', '●', t('Início')], ['exit', '◎', t('Saída')], ['flame', '🔥', t('Chama')], ['guard', '☠', t('Guarda')]];
const HELP: Record<Tool, string> = {
  dig: t('Arrasta o dedo de casa em casa para abrir caminho'),
  wall: t('Toca entre duas casas para pôr ou tirar uma parede'),
  start: t('Toca na casa onde o Uli começa'),
  exit: t('Toca na casa da saída'),
  flame: t('Toca para pôr ou tirar chamas (até {0})', MAX_FLAMES),
  guard: t('Toca para pôr ou tirar guardas (até {0})', MAX_GUARDS),
};
const SHAPE_NAMES: Record<string, string> = { rect: t('Retângulo'), circle: t('Círculo'), diamond: t('Diamante'), heart: t('Coração'), cross: t('Cruz'), ring: t('Anel') };
/** Zona da grelha: cresce com o ecrã. `foot()` é quanto descem as ferramentas e os botões. */
const foot = () => EX - SB;
const AREA = { x: 30, w: 660, get y() { return ST + 332; }, get h() { return 552 + EX - SB - ST; } };

export class WorkshopScene extends Phaser.Scene {
  private d!: Design;
  private tool: Tool = 'dig';
  private board!: Phaser.GameObjects.Graphics;
  private marks: Phaser.GameObjects.Text[] = [];
  private status!: Phaser.GameObjects.Text;
  private help!: Phaser.GameObjects.Text;
  private nameBtn!: Btn;
  private opts: Btn[] = [];
  private toolG!: Phaser.GameObjects.Graphics;
  private last = -1;
  private ok = false;
  private bad = -1;
  private inbox?: string;

  constructor() { super('Workshop'); }

  init(d?: { code?: string }) {
    this.inbox = d?.code;
    this.sys.settings.data = {}; // o Phaser guarda os dados do último arranque: o código recebido só se mostra uma vez
  }

  create() {
    music.play(MENU);
    paintedBg(this, 0.68);
    this.d = library.draft() ?? blank();
    this.tool = 'dig'; this.last = -1; this.marks = []; this.opts = [];

    chromeHeading(this, W / 2 + 40, ST + 70, t('Oficina'), 390);
    signatureLine(this, ST + 132);
    button(this, 100, ST + 70, 140, 80, '‹', () => this.scene.start('Title'), 'ghost', 44);
    this.nameBtn = button(this, W / 2, ST + 184, 640, 66, '', () => askName(this, this.d.name, (v) => { this.d.name = v; this.changed(); }), 'ghost', 26);

    // opções: mundo, forma, tamanho, ritmo e escuridão
    const opt = (x: number, y: number, w: number, run: () => void) => { const b = button(this, x, ST + y, w, 56, '', run, 'ghost', 19); this.opts.push(b); return b; };
    opt(190, 252, 320, () => this.cycleWorld());
    opt(530, 252, 320, () => this.cycleTheme());
    opt(98, 312, 164, () => this.cycleShape());
    opt(272, 312, 164, () => this.cycleSize());
    opt(448, 312, 168, () => { this.d.concert = !this.d.concert; this.changed(); });
    opt(622, 312, 164, () => { this.d.dark = !this.d.dark; this.changed(); });

    this.board = this.add.graphics();
    this.status = label(this, W / 2, foot() + 912, '', 25, UI.text, true);
    this.help = label(this, W / 2, foot() + 946, '', 19, UI.textDim as string);

    // ferramentas
    this.toolG = this.add.graphics();
    TOOLS.forEach(([tool, sign, name], i) => {
      const x = 66 + i * 117.6, y = foot() + 1010;
      this.add.text(x, y - 7, sign, { fontFamily: FONT, fontSize: tool === 'flame' ? '30px' : '36px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5).setDepth(2);
      label(this, x, y + 26, name, 16, '#eceef3').setDepth(2);
      const z = this.add.rectangle(x, y, 110, 82, 0xffffff, 0.001).setInteractive({ useHandCursor: true }).setDepth(3);
      z.on('pointerup', () => { sfx.unlock(); sfx.ui(); this.tool = tool; this.refresh(); });
    });

    button(this, 130, foot() + 1112, 216, 76, t('Sortear'), () => { randomize(this.d, 1 + ((Math.random() * 1e9) | 0)); library.origin = ''; this.changed(); sfx.shift(); }, 'ghost', 24);
    button(this, W / 2, foot() + 1112, 216, 76, t('Tapar tudo'), () => { this.d.pass.fill(0); this.tool = 'dig'; this.changed(); sfx.shift(); }, 'ghost', 24);
    button(this, 590, foot() + 1112, 216, 76, t('Os meus'), () => myMazes(this, this.actions()), 'ghost', 24);
    button(this, 130, foot() + 1208, 216, 84, t('Guardar'), () => { const done = this.keep(); this.flash(done ? t('Guardado em «Os meus» ✓') : t('Sem espaço para guardar'), done ? '#4cd08a' : '#ff8a8a'); }, 'ghost', 26);
    button(this, W / 2, foot() + 1208, 216, 84, t('Jogar'), () => { if (this.ready()) this.play(this.d); }, 'primary', 32);
    button(this, 590, foot() + 1208, 216, 84, t('Enviar'), () => { if (this.ready()) { this.keep(); shareDesign(this, this.d); } }, 'ghost', 26);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.touch(p, true));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) this.touch(p, false); });
    this.input.on('pointerup', () => { this.last = -1; });
    this.refresh();

    if (this.inbox) {
      const got = decode(this.inbox);
      this.inbox = undefined;
      if (got) received(this, got, this.actions()); else this.flash(t('Esse código não serve'), '#ff8a8a');
    }
  }

  private actions() {
    return {
      play: (d: Design) => this.play(d),
      edit: (d: Design, from: string) => { this.d = structuredClone(d); library.origin = from; this.changed(); },
    };
  }

  private play(d: Design) {
    library.keepDraft(this.d);
    this.cameras.main.fadeOut(220, 5, 6, 11);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game', { custom: structuredClone(d) }));
  }

  /** Guarda o labirinto aberto; se já vinha da lista, atualiza esse. */
  private keep(): boolean {
    const code = library.add(this.d, library.origin);
    if (code) library.origin = code;
    this.changed(); // o nome pode ter ganho um número
    return !!code;
  }

  private ready(): boolean {
    if (this.ok) return true;
    sfx.bump(); this.cameras.main.shake(140, 0.004);
    return false;
  }

  private flash(text: string, color: string) {
    const t = this.add.text(W / 2, foot() + 880, text, { fontFamily: FONT, fontSize: '28px', fontStyle: 'bold', color, backgroundColor: '#15161a', padding: { x: 18, y: 10 } }).setOrigin(0.5).setDepth(20);
    this.tweens.add({ targets: t, y: foot() + 850, alpha: 0, delay: 1400, duration: 500, onComplete: () => t.destroy() });
  }

  private cycleWorld() {
    const ids = CODE_WORLDS.filter((id) => getWorld(id)?.ready);
    this.d.world = ids[(ids.indexOf(this.d.world) + 1) % ids.length];
    this.changed();
  }
  private cycleTheme() {
    this.d.theme = (this.d.theme + 1) % 8;
    this.changed();
    music.play({ world: this.d.world, level: this.d.theme, title: getWorld(this.d.world).levels[this.d.theme].title }); // ouve-se logo o que se escolheu
  }
  private cycleShape() { reshape(this.d, SHAPES[(SHAPES.indexOf(this.d.shape) + 1) % SHAPES.length], this.d.cols, this.d.rows); this.changed(); }
  private cycleSize() {
    const i = SIZES.findIndex(([c, r]) => c === this.d.cols && r === this.d.rows);
    const [cols, rows] = SIZES[(i + 1) % SIZES.length];
    reshape(this.d, this.d.shape, cols, rows);
    this.changed();
  }

  private changed() { library.keepDraft(this.d); this.refresh(); }

  /** Onde fica a grelha e de que tamanho é cada casa. */
  private grid() {
    const { cols, rows } = this.d, k = Math.min(AREA.w / cols, (AREA.h - 8) / rows);
    return { k, ox: AREA.x + (AREA.w - cols * k) / 2, oy: AREA.y + 14 + (AREA.h - 8 - rows * k) / 2 };
  }

  private touch(p: Phaser.Input.Pointer, down: boolean) {
    const { k, ox, oy } = this.grid(), d = this.d;
    const fx = (p.x - ox) / k, fy = (p.y - oy) / k, x = Math.floor(fx), y = Math.floor(fy);
    if (x < 0 || y < 0 || x >= d.cols || y >= d.rows || p.y < ST + 345) { this.last = -1; return; }
    const c = y * d.cols + x, solid = solidOf(d);
    if (solid[c]) { this.last = -1; return; }
    if (this.tool === 'dig') {
      if (this.last >= 0 && this.last !== c) {
        // um arrastar rápido salta casas: escava-se casa a casa até onde o dedo vai
        let at = this.last, changed = false;
        for (let n = 0; n < 6 && at !== c; n++) {
          const dx = x - (at % d.cols), dy = y - ((at / d.cols) | 0);
          const dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
          const next = neighbor({ cols: d.cols, rows: d.rows } as Maze, at, dir);
          if (next < 0 || solid[next]) break;
          changed = setWall(d, at, dir, true) || changed;
          at = next;
        }
        if (changed) { sfx.step(); this.changed(); }
      }
      this.last = c;
      return;
    }
    if (!down) return;
    if (this.tool === 'wall') {
      // a aresta mais perto do dedo
      const rx = fx - x, ry = fy - y, gaps = [ry, 1 - rx, 1 - ry, rx];
      const dir = gaps.indexOf(Math.min(...gaps));
      if (setWall(d, c, dir, !(d.pass[c] & DIRS[dir].b))) { sfx.step(); this.changed(); }
      return;
    }
    const others = (self: 'start' | 'exit' | 'flames' | 'guards') => [
      ...(self === 'start' ? [] : [d.start]), ...(self === 'exit' ? [] : [d.exit]), ...(self === 'flames' ? [] : d.flames), ...(self === 'guards' ? [] : d.guards)];
    if (this.tool === 'start' || this.tool === 'exit') {
      if (others(this.tool).includes(c)) { sfx.bump(); return; }
      d[this.tool] = c;
    } else {
      const key = this.tool === 'flame' ? 'flames' : 'guards', list = d[key], max = key === 'flames' ? MAX_FLAMES : MAX_GUARDS;
      const i = list.indexOf(c);
      if (i >= 0) list.splice(i, 1);
      else if (others(key).includes(c)) { sfx.bump(); return; }
      else { if (list.length >= max) list.shift(); list.push(c); } // cheio: sai o mais antigo
    }
    sfx.step(); this.changed();
  }

  private refresh() {
    const d = this.d, wd = getWorld(d.world), accent = wd.pal.accent, res = check(d);
    this.ok = res.ok;
    this.bad = res.ok ? -1 : res.cell ?? -1;
    this.status.setText(res.ok ? t('✓ Tem saída  ·  par {0} passos', res.par) : `✕ ${t(PROBLEM_TEXT[res.why])}`).setColor(res.ok ? '#4cd08a' : '#ff8a8a');
    this.help.setText(HELP[this.tool]);
    this.nameBtn.txt.setText(`✎ ${d.name}`);
    this.nameBtn.txt.setScale(Math.min(1, 590 / this.nameBtn.txt.width));
    const texts = [wd.name, t('♫ Tema {0} · {1}', d.theme + 1, BANDS[d.world].band), SHAPE_NAMES[d.shape], `${d.cols} × ${d.rows}`, d.concert ? t('Concerto: sim') : t('Concerto: não'), d.dark ? t('Escuro: sim') : t('Escuro: não')];
    this.opts.forEach((b, i) => { b.txt.setText(texts[i]); b.txt.setScale(Math.min(1, ([300, 300, 150, 150, 154, 150][i]) / b.txt.width)); });

    const tg = this.toolG; tg.clear();
    TOOLS.forEach(([tool], i) => {
      const x = 66 + i * 117.6, y = foot() + 1010, on = tool === this.tool;
      if (on) { tg.fillGradientStyle(UI.g1, UI.g3, UI.g1, UI.g3, 1); tg.fillRect(x - 55, y - 42, 110, 84); }
      else { tg.fillStyle(UI.card, 0.95); tg.fillRect(x - 55, y - 42, 110, 84); }
      tg.lineStyle(2, on ? 0xffffff : UI.line, on ? 0.8 : 1); tg.strokeRect(x - 55, y - 42, 110, 84);
    });

    // ───────── a grelha ─────────
    const g = this.board, { k, ox, oy } = this.grid(), solid = solidOf(d);
    g.clear();
    const at = (i: number) => ({ x: ox + (i % d.cols) * k, y: oy + ((i / d.cols) | 0) * k });
    for (let i = 0; i < d.cols * d.rows; i++) {
      if (solid[i]) continue;
      const p = at(i), shut = !d.pass[i];
      g.fillStyle(shut ? 0x23252d : darken(accent, 0.72), 0.96); g.fillRect(p.x, p.y, k + 0.5, k + 0.5);
      g.lineStyle(1, 0xffffff, 0.07); g.strokeRect(p.x, p.y, k, k);
    }
    g.lineStyle(Math.max(4, k * 0.12), lighten(accent, 0.25), 1);
    for (let i = 0; i < d.cols * d.rows; i++) {
      if (solid[i]) continue;
      const p = at(i);
      for (let dir = 0; dir < 4; dir++) {
        if (d.pass[i] & DIRS[dir].b) continue;
        const n = neighbor({ cols: d.cols, rows: d.rows } as Maze, i, dir), edge = n < 0 || solid[n];
        if (!edge && (dir === 0 || dir === 3)) continue;
        const [x1, y1, x2, y2] = [[0, 0, 1, 0], [1, 0, 1, 1], [0, 1, 1, 1], [0, 0, 0, 1]][dir];
        g.lineBetween(p.x + x1 * k, p.y + y1 * k, p.x + x2 * k, p.y + y2 * k);
      }
    }
    if (this.bad >= 0) { const p = at(this.bad); g.lineStyle(5, 0xff5050, 1); g.strokeRect(p.x + 3, p.y + 3, k - 6, k - 6); }
    for (const m of this.marks) m.destroy();
    this.marks = [];
    const mark = (cell: number, sign: string, ring: number, color = '#ffffff') => {
      const p = at(cell), cx = p.x + k / 2, cy = p.y + k / 2;
      g.fillStyle(ring, 0.9); g.fillCircle(cx, cy, k * 0.34);
      g.lineStyle(2, 0xffffff, 0.85); g.strokeCircle(cx, cy, k * 0.34);
      this.marks.push(this.add.text(cx, cy, sign, { fontFamily: FONT, fontSize: `${Math.round(k * 0.4)}px`, color, fontStyle: 'bold' }).setOrigin(0.5));
    };
    mark(d.start, 'U', brandAt(0));
    mark(d.exit, '◎', brandAt(1));
    for (const f of d.flames) mark(f, '🔥', 0x5a2a0a);
    for (const s of d.guards) mark(s, '☠', 0x7a1020);
  }
}
