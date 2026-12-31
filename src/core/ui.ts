import Phaser from 'phaser';
import { FONT, FONT_HEAD, UI, W, H, toHex } from './theme';
import { sfx } from './audio';
import { drawPlate, drawSky, drawFrame, drawChrome } from '../three/menuArt';

export interface Btn extends Phaser.GameObjects.Container { txt: Phaser.GameObjects.Text }

function pill(ctx: CanvasRenderingContext2D, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.lineTo(w - r, 0); ctx.quadraticCurveTo(w, 0, w, r);
  ctx.lineTo(w, h - r); ctx.quadraticCurveTo(w, h, w - r, h);
  ctx.lineTo(r, h); ctx.quadraticCurveTo(0, h, 0, h - r);
  ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0); ctx.closePath();
}

export type Variant = 'primary' | 'ghost';

export function button(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string,
  cb: () => void, variant: Variant = 'primary', fontSize = 32): Btn {
  const PAD = 44, hot = variant === 'primary';
  const key = `plate_${w}_${h}_${hot ? 1 : 0}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, drawPlate(w, h, hot, 2));
  const img = scene.add.image(0, -PAD / 2, key).setScale(0.5);
  const txt = scene.add.text(0, -1, label.toUpperCase(), { fontFamily: FONT_HEAD, fontSize: `${Math.round(fontSize * 1.12)}px`, color: '#f4f7ff', fontStyle: 'bold', stroke: '#05060b', strokeThickness: Math.max(4, Math.round(fontSize / 5)) }).setOrigin(0.5);
  txt.setStyle({ letterSpacing: 2 } as any);
  const orig = txt.setText.bind(txt);
  const fit = () => txt.setScale(Math.min(1, (w - 34) / Math.max(1, txt.width)));
  (txt as any).setText = (v: any) => { orig(String(v).toUpperCase()); fit(); return txt; };
  fit();
  const c = scene.add.container(x, y, [img, txt]) as Btn;
  c.txt = txt;
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (p.getDistance() > 16) return;
    sfx.unlock(); sfx.ui();
    scene.tweens.add({ targets: c, scale: 0.94, duration: 70, yoyo: true });
    cb();
  });
  return c;
}

/** Fundo pintado (céu com lua) escurecido, com a moldura de ramos por cima. */
export function paintedBg(scene: Phaser.Scene, dim = 0.5) {
  if (!scene.textures.exists('skyArt')) scene.textures.addCanvas('skyArt', drawSky(720));
  if (!scene.textures.exists('frameArt2')) scene.textures.addCanvas('frameArt2', drawFrame(720));
  scene.add.image(W / 2, H / 2, 'skyArt').setDisplaySize(H * (720 / 1280), H); // enche a altura sem esticar a lua
  scene.add.rectangle(W / 2, H / 2, W, H, 0x05070d, dim);
  scene.add.image(W / 2, H / 2, 'frameArt2').setDisplaySize(W, H).setAlpha(0.85);
}

/** Título em metal cromado, com extrusão e brilho (imagem desenhada à parte). */
export function chromeHeading(scene: Phaser.Scene, x: number, y: number, text: string, width = 480): Phaser.GameObjects.Image {
  const key = `chrome_${text}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, drawChrome(text.toUpperCase(), 1100, 260, 200, false));
  return scene.add.image(x, y, key).setDisplaySize(width, (width * 260) / 1100);
}

/** Botão redondo de vidro (semitransparente), com legenda pequena opcional. */
export function roundBtn(scene: Phaser.Scene, x: number, y: number, r: number, label: string, sub: string, cb: () => void, size = 40): Btn {
  const g = scene.add.graphics();
  g.fillStyle(0x0a0b10, 0.42); g.fillCircle(0, 0, r);
  g.lineStyle(3, UI.blue, 0.55); g.strokeCircle(0, 0, r);
  g.lineStyle(2, UI.fuchsia, 0.35); g.strokeCircle(0, 0, r - 7);
  const txt = scene.add.text(0, sub ? -8 : 0, label, { fontFamily: FONT, fontSize: `${size}px`, color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
  const items: Phaser.GameObjects.GameObject[] = [g, txt];
  if (sub) items.push(scene.add.text(0, r * 0.52, sub, { fontFamily: FONT, fontSize: '17px', color: UI.textDim as string }).setOrigin(0.5));
  const c = scene.add.container(x, y, items) as Btn;
  c.txt = txt;
  c.setSize(r * 2, r * 2).setInteractive(new Phaser.Geom.Circle(r, r, r), Phaser.Geom.Circle.Contains);
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (p.getDistance() > 16) return;
    sfx.unlock(); sfx.ui();
    scene.tweens.add({ targets: c, scale: 0.92, duration: 70, yoyo: true });
    cb();
  });
  return c;
}

/** Texto com o gradiente de assinatura. */
export function gradText(scene: Phaser.Scene, x: number, y: number, s: string, size: number): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, s, { fontFamily: FONT_HEAD, fontSize: `${Math.round(size * 1.1)}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
  const g = t.context.createLinearGradient(0, 0, t.width, t.height);
  g.addColorStop(0, '#5b92ff'); g.addColorStop(0.55, '#a46bff'); g.addColorStop(1, '#ff4fd8');
  t.setFill(g);
  return t;
}

export function label(scene: Phaser.Scene, x: number, y: number, s: string, size = 26, color: string = UI.text, bold = false) {
  return scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' }).setOrigin(0.5);
}

/** Fundo com gradiente vertical. */
export function bgGradient(scene: Phaser.Scene, top: number, bottom: number) {
  const g = scene.add.graphics();
  g.fillGradientStyle(top, top, bottom, bottom, 1);
  g.fillRect(0, 0, W, H);
  return g;
}

/** Linha de assinatura sob o cabeçalho. */
export function signatureLine(scene: Phaser.Scene, y: number) {
  const g = scene.add.graphics();
  g.fillGradientStyle(UI.g1, UI.g3, UI.g1, UI.g3, 1);
  g.fillRect(0, y, W, 4);
  return g;
}

/** Lista com scroll por arrasto. */
export function enableScroll(scene: Phaser.Scene, list: Phaser.GameObjects.Container, top: number, viewH: number, contentH: number) {
  const minY = Math.min(top, top - (contentH - viewH));
  let startY = 0, startList = 0, dragging = false;
  list.y = top;
  scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => { dragging = true; startY = p.y; startList = list.y; });
  scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (!dragging || !p.isDown) return;
    list.y = Phaser.Math.Clamp(startList + (p.y - startY), minY, top);
  });
  scene.input.on('pointerup', () => { dragging = false; });
  scene.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
    list.y = Phaser.Math.Clamp(list.y - dy * 0.6, minY, top);
  });
}

export function burst(scene: Phaser.Scene, x: number, y: number, colors: number[], n = 18, depth = 50) {
  for (let i = 0; i < n; i++) {
    const c = scene.add.circle(x, y, 4 + Math.random() * 6, colors[i % colors.length]).setDepth(depth);
    const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 110;
    scene.tweens.add({
      targets: c, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d + 30, alpha: 0, scale: 0.2,
      duration: 600 + Math.random() * 400, ease: 'Cubic.Out', onComplete: () => c.destroy(),
    });
  }
}

/** Botão "neo": placa de metal rebitada e riscada (desenhada em canvas), contorno em gradiente, número e setas a pulsar. */
export function neoButton(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, idx: string,
  cb: () => void, hot = false, fontSize = 40): Btn {
  const PAD = 44;
  const key = `plate_${w}_${h}_${hot ? 1 : 0}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, drawPlate(w, h, hot, 2));
  const img = scene.add.image(0, -PAD / 2, key).setScale(0.5);
  const tag = scene.add.text(-w / 2 + 30, -h / 2 + 14, idx, { fontFamily: FONT_HEAD, fontSize: '20px', color: '#ff4fd8' });
  const narrow = w < 240, left = -w / 2 + (narrow ? 22 : 30), arrowX = w / 2 - (narrow ? 36 : 54);
  const txt = scene.add.text(left, 6, label.toUpperCase(), { fontFamily: FONT_HEAD, fontSize: `${Math.round(fontSize * 1.12)}px`, color: '#f4f7ff', fontStyle: 'bold', stroke: '#05060b', strokeThickness: 7 }).setOrigin(0, 0.5);
  txt.setStyle({ letterSpacing: 6 } as any);
  try { (txt as any).postFX?.addGlow(hot ? 0xff4fd8 : 0x5b92ff, 2.5, 0, false, 0.1, 8); } catch { /* sem FX */ }
  const orig = txt.setText.bind(txt);
  const fit = () => txt.setScale(Math.min(1, (arrowX - 14 - left) / txt.width));
  (txt as any).setText = (v: any) => { orig(String(v).toUpperCase()); fit(); return txt; };
  fit();
  const arrows = scene.add.text(arrowX, 6, '»', { fontFamily: FONT_HEAD, fontSize: `${Math.round(fontSize * 1.3)}px`, color: '#ffffff', stroke: '#05060b', strokeThickness: 5 }).setOrigin(0.5);
  scene.tweens.add({ targets: arrows, x: arrows.x + 12, alpha: 0.3, duration: hot ? 520 : 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  const c = scene.add.container(x, y, [img, tag, txt, arrows]) as Btn;
  c.txt = txt;
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (p.getDistance() > 16) return;
    sfx.unlock(); sfx.ui();
    scene.tweens.add({ targets: c, scale: 0.95, x: x + 6, duration: 60, yoyo: true });
    cb();
  });
  return c;
}
