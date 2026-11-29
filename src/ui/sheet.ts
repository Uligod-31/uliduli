// Folhas de texto por cima do jogo (HTML a sério, para se poder escrever, colar e copiar no telemóvel).
import type Phaser from 'phaser';
import { sfx } from '../core/audio';

const CSS = `
.folha { position: fixed; inset: 0; z-index: 22; overflow-y: auto; touch-action: pan-y; overscroll-behavior: contain; background: rgba(9,10,14,.93); color: #eceef3;
  font: 15px/1.5 'Trebuchet MS', system-ui, sans-serif; display: flex; padding: max(16px, env(safe-area-inset-top, 0px)) 16px calc(16px + env(safe-area-inset-bottom, 0px)); }
.folha * { box-sizing: border-box; }
.folha .col { width: 100%; max-width: 460px; margin: auto; background: #1e2025; border: 1px solid #373a43; border-radius: 16px; padding: 18px; }
.folha h2 { margin: 0 0 12px; padding-bottom: 10px; font: 700 26px/1.15 Oswald, 'Trebuchet MS', sans-serif; text-transform: uppercase; border-bottom: 3px solid; border-image: linear-gradient(135deg, #3b74f2, #8a4bea 55%, #e02bc0) 1; }
.folha p { margin: 0 0 10px; color: #a3a8b6; }
.folha p.warn { color: #ffd45a; min-height: 1.5em; margin: 6px 0; }
.folha input, .folha textarea { width: 100%; font: inherit; color: #eceef3; background: #15161a; border: 1px solid #373a43; border-radius: 10px; padding: 11px 12px; user-select: text; -webkit-user-select: text; }
.folha textarea { resize: none; font: 13px/1.45 ui-monospace, Consolas, monospace; word-break: break-all; }
.folha input:focus-visible, .folha textarea:focus-visible, .folha button:focus-visible { outline: 3px solid #5b92ff; outline-offset: 2px; }
.folha .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.folha button { flex: 1; min-width: 110px; min-height: 44px; font: inherit; color: inherit; cursor: pointer; background: #2a2c33; border: 1px solid #373a43; border-radius: 10px; padding: 8px 12px; }
.folha button.go { background: linear-gradient(135deg, #3b74f2, #8a4bea 55%, #e02bc0); border-color: transparent; font-weight: 700; }
.folha button.danger { color: #ff8a8a; }
.folha ul { list-style: none; margin: 0 0 6px; padding: 0; display: grid; gap: 8px; }
.folha li { background: #15161a; border: 1px solid #373a43; border-radius: 12px; padding: 10px 12px; }
.folha li strong { display: block; overflow-wrap: anywhere; }
.folha li span { display: block; color: #a3a8b6; font-size: 13px; }
.folha li .row { margin-top: 8px; }
.folha li button { min-width: 72px; min-height: 40px; }
`;

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export const action = (text: string, run: () => void, cls = '') => {
  const b = el('button', cls, text); b.type = 'button';
  b.addEventListener('click', () => { sfx.unlock(); sfx.ui(); run(); });
  return b;
};
export const row = (...items: HTMLElement[]) => { const r = el('div', 'row'); r.append(...items); return r; };

export interface Sheet { body: HTMLDivElement; close(): void }

/** Abre uma folha; enquanto está aberta o jogo por baixo não recebe toques. */
export function openSheet(scene: Phaser.Scene, title: string): Sheet {
  document.querySelector('.folha')?.dispatchEvent(new CustomEvent('fechar'));
  if (!document.getElementById('folha-css')) { const s = el('style'); s.id = 'folha-css'; s.textContent = CSS; document.head.appendChild(s); }
  scene.input.enabled = false;
  const root = el('div', 'folha'), body = el('div', 'col');
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', title);
  for (const t of ['pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'wheel', 'keydown', 'keyup']) root.addEventListener(t, (e) => { if (t.endsWith('up') || t === 'touchend') sfx.unlock(); e.stopPropagation(); });
  // enquanto se escreve, as teclas do jogo (WASD, espaço…) não podem engolir as letras
  const keys = scene.input.keyboard;
  keys?.disableGlobalCapture();
  const close = () => {
    if (!root.isConnected) return;
    root.remove();
    scene.events.off('shutdown', close);
    keys?.enableGlobalCapture();
    window.setTimeout(() => { scene.input.enabled = true; }, 60);
  };
  root.addEventListener('fechar', close);
  scene.events.once('shutdown', close);
  body.append(el('h2', '', title));
  root.append(body); document.body.appendChild(root);
  return { body, close };
}

/** Copia texto; se o navegador não deixar, o texto fica selecionado para se copiar à mão. */
export async function copyText(text: string, field?: HTMLTextAreaElement | HTMLInputElement): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    if (field) { field.focus(); field.select(); try { return document.execCommand('copy'); } catch { /* fica selecionado */ } }
    return false;
  }
}
