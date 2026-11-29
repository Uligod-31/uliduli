// Os vinis: a capa é o labirinto visto de cima com o trilho que pintaste; o disco é preto, de prata ou de ouro
// conforme as estrelas. Tudo desenhado em canvas, para ser rápido e para sair bem numa imagem partilhada.
import { Maze, DIRS, neighbor } from '../core/maze';
import { WorldDef, LevelDef } from '../worlds';
import { BANDS } from '../audio/bands';
import { toHex, lighten, darken, brandAt, FONT, FONT_HEAD } from '../core/theme';
import { mulberry32 } from '../core/rng';
import { t } from '../core/i18n';

export interface Record {
  wd: WorldDef; def: LevelDef; li: number; m: Maze;
  stars: number; moves: number;
  /** o trilho guardado (só se for do desenho atual do nível) */
  trail?: number[];
}

type Ctx = CanvasRenderingContext2D;
const canvas = (w: number, h: number): [HTMLCanvasElement, Ctx] => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.lineJoin = 'round'; g.lineCap = 'round';
  return [c, g];
};
const rgba = (c: number, a: number) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

/** Escreve centrado, encolhendo a letra até caber na largura. */
export function fitText(g: Ctx, text: string, x: number, y: number, width: number, size: number, font = FONT_HEAD, weight = 'bold') {
  let s = size;
  do { g.font = `${weight} ${s}px ${font}`; s -= 1; } while (s > 8 && g.measureText(text).width > width);
  g.fillText(text, x, y);
}

/** O labirinto visto de cima, dentro do quadrado (x, y, side), com o trilho por cima. */
function drawPath(g: Ctx, r: Record, x: number, y: number, side: number) {
  const { m, wd, trail } = r;
  const k = side / Math.max(m.cols, m.rows), ox = x + (side - m.cols * k) / 2, oy = y + (side - m.rows * k) / 2;
  const cx = (i: number) => ox + ((i % m.cols) + 0.5) * k, cy = (i: number) => oy + (((i / m.cols) | 0) + 0.5) * k;
  // paredes, finas e na cor do mundo
  g.strokeStyle = rgba(lighten(wd.pal.accent, 0.45), trail ? 0.34 : 0.62); g.lineWidth = Math.max(1, k * 0.09);
  g.beginPath();
  for (let i = 0; i < m.cols * m.rows; i++) {
    if (m.solid[i]) continue;
    const px = ox + (i % m.cols) * k, py = oy + ((i / m.cols) | 0) * k;
    for (let d = 0; d < 4; d++) {
      if (m.pass[i] & DIRS[d].b) continue;
      const n = neighbor(m, i, d), edge = n < 0 || m.solid[n];
      if (!edge && (d === 0 || d === 3)) continue; // cada parede de dentro desenha-se uma vez
      if (d === 0) { g.moveTo(px, py); g.lineTo(px + k, py); }
      else if (d === 1) { g.moveTo(px + k, py); g.lineTo(px + k, py + k); }
      else if (d === 2) { g.moveTo(px, py + k); g.lineTo(px + k, py + k); }
      else { g.moveTo(px, py); g.lineTo(px, py + k); }
    }
  }
  g.stroke();
  const near = (a: number, b: number) => Math.abs((a % m.cols) - (b % m.cols)) + Math.abs(((a / m.cols) | 0) - ((b / m.cols) | 0)) === 1;
  if (trail && trail.length > 1) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [wide, alpha] of [[0.95, 0.1], [0.55, 0.28], [0.26, 1]] as const) {
      g.lineWidth = Math.max(1.5, k * wide);
      for (let i = 1; i < trail.length; i++) {
        if (!near(trail[i - 1], trail[i])) continue; // saltos (arcos e buracos) não se riscam
        g.strokeStyle = rgba(brandAt(i / (trail.length - 1)), alpha);
        g.beginPath(); g.moveTo(cx(trail[i - 1]), cy(trail[i - 1])); g.lineTo(cx(trail[i]), cy(trail[i])); g.stroke();
      }
    }
    g.restore();
  }
  const dot = (i: number, color: string, glow: string, rad: number) => {
    const gr = g.createRadialGradient(cx(i), cy(i), 0, cx(i), cy(i), k * rad * 2.4);
    gr.addColorStop(0, glow); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx(i), cy(i), k * rad * 2.4, 0, 6.283); g.fill();
    g.fillStyle = color; g.beginPath(); g.arc(cx(i), cy(i), k * rad, 0, 6.283); g.fill();
  };
  for (const f of m.rosas) dot(f, '#ffd27a', 'rgba(255,130,30,.75)', 0.24);
  dot(m.start, '#ffffff', 'rgba(91,146,255,.8)', 0.2);
  dot(m.exit, '#ffffff', 'rgba(255,79,216,.85)', 0.27);
}

/** A capa do vinil (quadrada). */
export function drawSleeve(r: Record, size = 320): HTMLCanvasElement {
  const [c, g] = canvas(size, size), S = size / 320;
  g.scale(S, S);
  const { wd, def, li } = r, accent = wd.pal.accent, rnd = mulberry32(def.seed * 7 + li);
  const bg = g.createLinearGradient(0, 0, 320, 320);
  bg.addColorStop(0, toHex(darken(accent, 0.68))); bg.addColorStop(0.55, '#15161a'); bg.addColorStop(1, toHex(darken(accent, 0.8)));
  g.fillStyle = bg; g.fillRect(0, 0, 320, 320);
  // um sol atrás do labirinto, diferente de capa para capa
  const sx = 70 + rnd() * 180, sy = 90 + rnd() * 140;
  const sun = g.createRadialGradient(sx, sy, 0, sx, sy, 190);
  sun.addColorStop(0, rgba(accent, 0.36)); sun.addColorStop(1, rgba(accent, 0));
  g.fillStyle = sun; g.fillRect(0, 0, 320, 320);
  g.strokeStyle = rgba(accent, 0.13); g.lineWidth = 1;
  for (let k = 1; k < 8; k++) { g.beginPath(); g.arc(sx, sy, k * 28, 0, 6.283); g.stroke(); }

  drawPath(g, r, 42, 56, 236);

  g.textAlign = 'center'; g.textBaseline = 'middle';
  const top = g.createLinearGradient(0, 0, 0, 62); top.addColorStop(0, 'rgba(8,9,13,.92)'); top.addColorStop(1, 'rgba(8,9,13,0)');
  g.fillStyle = top; g.fillRect(0, 0, 320, 62);
  const bot = g.createLinearGradient(0, 246, 0, 320); bot.addColorStop(0, 'rgba(8,9,13,0)'); bot.addColorStop(0.55, 'rgba(8,9,13,.92)');
  g.fillStyle = bot; g.fillRect(0, 246, 320, 74);
  g.fillStyle = '#ffffff';
  fitText(g, BANDS[wd.id].band.toUpperCase(), 160, 27, 292, 34);
  g.fillStyle = toHex(lighten(accent, 0.45));
  fitText(g, wd.name, 160, 49, 280, 13, FONT);
  g.fillStyle = '#ffffff';
  fitText(g, def.title, 160, 290, 296, 21, FONT);
  const line = g.createLinearGradient(60, 0, 260, 0); line.addColorStop(0, '#3b74f2'); line.addColorStop(0.55, '#8a4bea'); line.addColorStop(1, '#e02bc0');
  g.fillStyle = line; g.fillRect(100, 273, 120, 3);
  g.fillStyle = '#ffd45a'; g.font = `15px ${FONT}`;
  g.fillText('★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), 160, 309);
  g.fillStyle = 'rgba(236,238,243,.65)'; g.font = `11px ${FONT}`;
  g.textAlign = 'left'; g.fillText(def.bonus ? t('BÓNUS') : t('FAIXA {0}', li + 1), 10, 309);
  g.textAlign = 'right'; g.fillText(t('{0} passos', r.moves), 310, 309);
  // desgaste do cartão
  g.strokeStyle = 'rgba(255,255,255,.07)';
  for (let k = 0; k < 26; k++) { const x = rnd() * 320, y = rnd() * 320; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 26 - 13, y + rnd() * 5 - 2); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2; g.strokeRect(1, 1, 318, 318);
  if (!r.trail) { // nível redesenhado depois de o teres ganho: a capa fica à espera de tinta nova
    g.fillStyle = 'rgba(8,9,13,.86)'; g.beginPath(); g.roundRect(78, 246, 164, 22, 11); g.fill();
    g.fillStyle = '#9aa0ae'; g.textAlign = 'center'; fitText(g, t('joga outra vez para pintar'), 160, 257.5, 150, 12, FONT);
  }
  return c;
}

/** 1 estrela: vinil preto · 2: prata · 3: ouro. */
export const discName = (stars: number) => t(stars >= 3 ? 'Disco de ouro' : stars === 2 ? 'Disco de prata' : 'Vinil preto');

export function drawDisc(r: Record, size = 480): HTMLCanvasElement {
  const [c, g] = canvas(size, size), R = size / 2;
  g.translate(R, R);
  const tone = r.stars >= 3 ? ['#f7d878', '#b8860f', '#6d4c05'] : r.stars === 2 ? ['#e9edf6', '#9aa2b4', '#545a68'] : ['#2c2e36', '#111216', '#050507'];
  const body = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R);
  body.addColorStop(0, tone[0]); body.addColorStop(0.55, tone[1]); body.addColorStop(1, tone[2]);
  g.fillStyle = body; g.beginPath(); g.arc(0, 0, R - 2, 0, 6.283); g.fill();
  const rnd = mulberry32(r.def.seed + 11);
  for (let rad = R * 0.4; rad < R * 0.96; rad += R * 0.011) {
    g.strokeStyle = rnd() < 0.5 ? 'rgba(0,0,0,.34)' : 'rgba(255,255,255,.09)'; g.lineWidth = 1;
    g.beginPath(); g.arc(0, 0, rad, 0, 6.283); g.stroke();
  }
  // marcas que se veem rodar
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2;
  for (let k = 0; k < 7; k++) { const a = rnd() * 6.283, rad = R * (0.45 + rnd() * 0.48); g.beginPath(); g.arc(0, 0, rad, a, a + 0.12 + rnd() * 0.3); g.stroke(); }
  // rótulo na cor do mundo
  const label = g.createLinearGradient(-R * 0.36, -R * 0.36, R * 0.36, R * 0.36);
  label.addColorStop(0, '#3b74f2'); label.addColorStop(0.5, toHex(r.wd.pal.accent)); label.addColorStop(1, '#e02bc0');
  g.fillStyle = label; g.beginPath(); g.arc(0, 0, R * 0.36, 0, 6.283); g.fill();
  g.fillStyle = 'rgba(10,11,16,.78)'; g.beginPath(); g.arc(0, 0, R * 0.31, 0, 6.283); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
  fitText(g, BANDS[r.wd.id].band.toUpperCase(), 0, -R * 0.17, R * 0.5, R * 0.1);
  fitText(g, r.def.title, 0, R * 0.16, R * 0.5, R * 0.065, FONT);
  g.fillStyle = '#ffd45a'; g.font = `${R * 0.07}px ${FONT}`; g.fillText('★'.repeat(r.stars), 0, R * 0.25);
  g.fillStyle = '#ece6d8'; g.beginPath(); g.arc(0, 0, R * 0.035, 0, 6.283); g.fill();
  g.fillStyle = '#08090c'; g.beginPath(); g.arc(0, 0, R * 0.02, 0, 6.283); g.fill();
  return c;
}

/** O brilho que não roda: dois leques de luz sobre o disco. */
export function drawSheen(size = 480): HTMLCanvasElement {
  const [c, g] = canvas(size, size), R = size / 2;
  g.translate(R, R);
  for (const [a, strength] of [[-2.25, 0.22], [0.9, 0.14]] as const) {
    for (let k = -14; k <= 14; k++) {
      g.fillStyle = `rgba(255,255,255,${strength * (1 - Math.abs(k) / 15) ** 2})`;
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R - 4, a + k * 0.022, a + (k + 1) * 0.022); g.closePath(); g.fill();
    }
  }
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(0, 0, R * 0.37, 0, 6.283); g.fill();
  return c;
}

/** A imagem para partilhar: capa, disco a espreitar, banda, tema e estrelas. */
export function shareCard(r: Record): HTMLCanvasElement {
  const [c, g] = canvas(1080, 1350);
  const bg = g.createLinearGradient(0, 0, 0, 1350); bg.addColorStop(0, '#1e2025'); bg.addColorStop(1, '#101115');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
  const glow = g.createRadialGradient(540, 620, 40, 540, 620, 700);
  glow.addColorStop(0, rgba(r.wd.pal.accent, 0.34)); glow.addColorStop(1, rgba(r.wd.pal.accent, 0));
  g.fillStyle = glow; g.fillRect(0, 0, 1080, 1350);
  const line = g.createLinearGradient(0, 0, 1080, 0); line.addColorStop(0, '#3b74f2'); line.addColorStop(0.55, '#8a4bea'); line.addColorStop(1, '#e02bc0');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; fitText(g, 'ÜLidÜLi', 540, 92, 700, 100);
  g.fillStyle = line; g.fillRect(340, 160, 400, 7);
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 40; g.shadowOffsetY = 18;
  g.drawImage(drawDisc(r, 760), 290, 270, 760, 760);
  g.restore();
  g.drawImage(drawSheen(760), 290, 270, 760, 760);
  g.save(); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 50; g.shadowOffsetY = 20;
  g.drawImage(drawSleeve(r, 760), 60, 270, 760, 760);
  g.restore();
  g.fillStyle = '#ffffff'; fitText(g, `«${r.def.title}»`, 540, 1102, 980, 62, FONT);
  g.fillStyle = '#a3a8b6'; fitText(g, `${BANDS[r.wd.id].band}  ·  ${BANDS[r.wd.id].style}`, 540, 1166, 980, 34, FONT, 'normal');
  g.fillStyle = r.stars >= 3 ? '#ffd45a' : '#eceef3';
  fitText(g, `${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}  ${discName(r.stars)}`, 540, 1226, 900, 40, FONT);
  g.fillStyle = '#5b92ff'; fitText(g, 'uligod-31.github.io/uliduli', 540, 1300, 900, 30, FONT, 'normal');
  return c;
}

/** Partilha a imagem pelo telemóvel; onde isso não existir, guarda o ficheiro. */
export async function shareImage(c: HTMLCanvasElement, name: string, text: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
  if (!blob) return 'cancelled';
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: 'ÜLidÜLi', text }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'saved';
}
