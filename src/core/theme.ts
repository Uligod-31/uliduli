// Identidade visual do UliDUli (assinatura): azul + cinzento escuro + fúcsia, gradiente 135°.
export const W = 720;
/** Altura do ecrã em unidades de jogo: 1280 num ecrã 16:9 e mais nos telemóveis compridos, para o jogo os encher até às pontas. */
export let H = 1280;
/** O que a altura cresceu (`EX`) e metade disso (`MID`, para centrar o que foi desenhado para 1280). */
export let EX = 0;
export let MID = 0;
/** Margens de segurança em cima (câmara, cantos redondos) e em baixo (barra de gestos). */
export let ST = 0;
export let SB = 0;

const inset = (side: 'top' | 'bottom') => {
  const p = document.createElement('div');
  p.style.cssText = `position:fixed;visibility:hidden;height:env(safe-area-inset-${side},0px)`;
  document.body.appendChild(p); const v = p.getBoundingClientRect().height; p.remove(); return v;
};
/** Mede o ecrã. Devolve `true` se a altura mudou a sério. Só se chama entre ecrãs: tudo o que se desenha conta com ela. */
export function fitScreen(): boolean {
  if (typeof window === 'undefined' || !window.innerWidth) return false;
  const k = W / window.innerWidth, was = H;
  H = Math.max(1280, Math.min(1640, 2 * Math.round((window.innerHeight * k) / 2)));
  EX = H - 1280; MID = Math.round(EX / 2);
  const tall = EX > 0;
  ST = Math.round(tall ? Math.max(EX * 0.12, Math.min(110, inset('top') * k)) : 0);
  SB = Math.round(tall ? Math.max(EX * 0.1, Math.min(90, inset('bottom') * k)) : 0);
  return Math.abs(H - was) > 6;
}
fitScreen();

export const UI = {
  bg: 0x15161a,
  card: 0x1e2025,
  surf: 0x2a2c33,
  line: 0x373a43,
  text: '#eceef3',
  textDim: '#9aa0ae',
  blue: 0x5b92ff,
  fuchsia: 0xff4fd8,
  g1: 0x3b74f2,
  g2: 0x8a4bea,
  g3: 0xe02bc0,
  ok: 0x4cd08a,
  warn: 0xffc457,
};

/** Títulos/botões: tipografia condensada, dura e industrial (cai para Impact/Roboto Condensed). */
export const FONT_HEAD = "'Bebas Neue','Oswald','Impact','Haettenschweiler','Arial Narrow Bold','sans-serif-condensed',sans-serif";
export const FONT ="'Trebuchet MS','Segoe UI',system-ui,sans-serif";

export const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;
export const toHex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export function mix(a: number, b: number, t: number): number {
  const [ar, ag, ab] = rgb(a);
  const [br, bg, bb] = rgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}
export const lighten = (c: number, t: number) => mix(c, 0xffffff, t);
export const darken = (c: number, t: number) => mix(c, 0x000000, t);

/** Cor ao longo do gradiente de assinatura (0 = azul, 0.55 = violeta, 1 = fúcsia). */
export function brandAt(t: number): number {
  t = Math.max(0, Math.min(1, t));
  return t < 0.55 ? mix(UI.g1, UI.g2, t / 0.55) : mix(UI.g2, UI.g3, (t - 0.55) / 0.45);
}

/** Paleta de um mundo (derivada de 4 cores base, para cada mundo ter personalidade). */
export interface Pal {
  bgTop: number;
  bgBot: number;
  floorA: number;
  floorB: number;
  wallDark: number;
  wall: number;
  wallLight: number;
  voidC: number;
  leafA: number;
  leafB: number;
  dyn: number;
  accent: number;
}
export function mkPal(bg: number, floor: number, wall: number, accent: number): Pal {
  return {
    bgTop: lighten(bg, 0.08),
    bgBot: darken(bg, 0.45),
    floorA: floor,
    floorB: mix(floor, wall, 0.14),
    wallDark: darken(wall, 0.5),
    wall,
    wallLight: lighten(wall, 0.32),
    voidC: mix(darken(bg, 0.2), wall, 0.22),
    leafA: lighten(wall, 0.18),
    leafB: darken(wall, 0.18),
    dyn: mix(wall, accent, 0.5),
    accent,
  };
}
