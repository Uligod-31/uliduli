// O botão (ou gesto) «voltar» do telemóvel: sobe um ecrã no jogo, em vez de fechar a app a meio de um labirinto.
// O navegador só respeita as entradas do histórico criadas por um toque: cada toque deixa uma, até DEPTH, e cada
// «voltar» gasta uma. No ecrã inicial o primeiro avisa e o segundo sai da app.
import Phaser from 'phaser';
import { t } from './i18n';

const DEPTH = 8, AGAIN = 2600;
const UP: Record<string, string> = { Worlds: 'Title', Gallery: 'Title', Workshop: 'Title', Levels: 'Worlds' };

/** o que um ecrã com regras próprias sabe fazer quando se volta atrás */
export interface Returns { goBack(): void; /** sair agora perdia o que se jogou? */ risky?(): boolean }

let note: HTMLDivElement | undefined, gone = 0;
function say(text: string) {
  note?.remove(); clearTimeout(gone);
  const d = note = document.createElement('div');
  d.id = 'back-note'; d.setAttribute('role', 'status'); d.textContent = text;
  d.style.cssText = 'position:fixed;left:0;right:0;top:25%;margin:0 auto;width:max-content;box-sizing:border-box;z-index:31;max-width:88vw;padding:11px 18px;border-radius:999px;pointer-events:none;'
    + 'border:1px solid #8a4bea;color:#eceef3;text-align:center;font:700 14px system-ui,sans-serif;background:rgba(30,32,37,.95);box-shadow:0 4px 18px rgba(0,0,0,.5)';
  document.body.appendChild(d);
  gone = window.setTimeout(() => { d.remove(); if (note === d) note = undefined; }, AGAIN);
}

export function initBack(game: Phaser.Game) {
  const depth = () => Number((history.state as { uli?: number } | null)?.uli) || 0;
  let at = depth(), asked = 0, askedBy = '';
  const arm = () => {
    if (at >= DEPTH || navigator.userActivation?.isActive === false) return;
    try { history.pushState({ uli: at + 1 }, ''); at++; } catch { /* o navegador limitou: tenta-se no próximo toque */ }
  };
  for (const e of ['pointerup', 'touchend', 'keydown']) window.addEventListener(e, arm, { capture: true, passive: true });

  window.addEventListener('popstate', () => {
    const to = depth(), back = to < at && !location.hash.startsWith('#m=');
    at = to;
    if (!back) return;
    const sheet = document.querySelector('.folha'), disco = document.getElementById('disco');
    if (sheet) { sheet.dispatchEvent(new CustomEvent('fechar')); return; }
    if (disco) { disco.querySelector<HTMLButtonElement>('.close')?.click(); return; }
    const on = game.scene.getScenes(true)[0]; if (!on) return;
    const key = on.scene.key, own = on as unknown as Partial<Returns>, now = performance.now();
    const sure = askedBy === key && now - asked < AGAIN;
    if (key === 'Title') {
      if (sure && at === 0) return;
      asked = now; askedBy = key; say(t('Volta atrás outra vez para sair do jogo'));
      if (at > 0) { const n = at; at = 0; history.go(-n); }   // já não há ecrãs por cima: o próximo «voltar» sai mesmo
      return;
    }
    if (own.risky?.() && !sure) { asked = now; askedBy = key; say(t('Volta atrás outra vez para sair do nível')); return; }
    note?.remove(); askedBy = '';
    if (at === 0) { try { history.pushState({ uli: 1 }, ''); at = 1; } catch { /* fica para o próximo toque */ } }   // ainda há ecrãs por cima
    if (own.goBack) own.goBack(); else if (UP[key]) on.scene.start(UP[key]);
  });
}
