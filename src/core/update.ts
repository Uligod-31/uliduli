// Atualização automática: o jogo instalado fica adormecido na memória do telemóvel e não volta a pedir a página.
// Por isso perguntamos nós se há versão nova (ao abrir, ao voltar à app e de poucos em poucos minutos) e,
// num momento seguro (fora de um nível), recarregamos sozinhos. As estrelas e os trilhos ficam no aparelho.

import { t } from './i18n';

const EVERY = 5 * 60_000;
const TRIED = 'uliduli_update';

export interface UpdateHost {
  /** há uma partida ou algo aberto que um recarregamento estragaria? */
  busy(): boolean;
}

let host: UpdateHost = { busy: () => false };
let found = '';
let applying = false;
let pill: HTMLButtonElement | undefined;
let timer: number | undefined;

/** a > b, em versões «2.11.0» */
export function newer(a: string, b: string): boolean {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

/** pergunta ao servidor qual é a versão publicada; devolve-a se for mais recente que a que está a correr */
export async function check(): Promise<string> {
  try {
    const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return '';
    const { version } = (await res.json()) as { version?: string };
    if (version && newer(version, __APP_VERSION__)) { found = version; offer(); return version; }
  } catch { /* sem rede, ou em desenvolvimento: fica como está */ }
  return '';
}

const tried = () => { try { return sessionStorage.getItem(TRIED) ?? ''; } catch { return ''; } };

/** há versão nova: aplica já se der; senão mostra o aviso e tenta outra vez quando o jogo estiver livre */
function offer() {
  if (applying || !found) return;
  const again = tried() === found; // já recarregámos para esta versão e não pegou: não insistir sozinho
  if (!host.busy() && !again) { void apply(); return; }
  showPill(again);
  if (!again && timer === undefined) timer = window.setInterval(() => { if (!host.busy()) void apply(); }, 700);
}

export async function apply() {
  if (applying || !found) return;
  applying = true;
  if (timer !== undefined) { clearInterval(timer); timer = undefined; }
  pill?.remove(); pill = undefined;
  curtain(found);
  try { sessionStorage.setItem(TRIED, found); } catch { /* segue */ }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
    if ('caches' in window) await Promise.all((await caches.keys()).filter((k) => k.startsWith('uliduli-') && k !== `uliduli-${found}`).map((k) => caches.delete(k)));
  } catch { /* mesmo assim recarrega */ }
  // um endereço novo obriga o telemóvel a pedir a página outra vez
  window.setTimeout(() => location.replace(`${location.pathname}?v=${encodeURIComponent(found)}`), 600);
}

function showPill(manual: boolean) {
  if (pill) return;
  pill = document.createElement('button');
  pill.type = 'button'; pill.id = 'update-pill';
  pill.textContent = manual ? t('Há a versão {0}. Tocar para atualizar', found) : t('Versão {0} pronta: entra no fim deste nível', found);
  pill.style.cssText = 'position:fixed;left:50%;bottom:calc(8px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:30;max-width:92vw;'
    + 'padding:9px 16px;border:0;border-radius:999px;color:#fff;font:700 13px system-ui,sans-serif;background:linear-gradient(135deg,#3b74f2,#8a4bea 55%,#e02bc0);box-shadow:0 4px 18px rgba(0,0,0,.5)';
  pill.addEventListener('click', () => void apply());
  document.body.appendChild(pill);
  // durante o jogo o aviso é passageiro, para não tapar os botões
  if (!manual) window.setTimeout(() => { if (pill) pill.style.display = 'none'; }, 4500);
}

function curtain(version: string) {
  const d = document.createElement('div');
  d.id = 'update-curtain'; d.setAttribute('role', 'status');
  d.style.cssText = 'position:fixed;inset:0;z-index:40;display:grid;place-content:center;gap:14px;text-align:center;background:#15161a;color:#eceef3;font:700 17px system-ui,sans-serif';
  d.innerHTML = '<div></div><div style="width:180px;height:3px;margin:0 auto;border-radius:2px;background:linear-gradient(135deg,#3b74f2,#8a4bea 55%,#e02bc0)"></div>';
  (d.firstChild as HTMLElement).textContent = t('A atualizar para a versão {0}…', version);
  document.body.appendChild(d);
}

export function initUpdates(h: UpdateHost) {
  host = h;
  const look = () => { if (!document.hidden) void check(); };
  document.addEventListener('visibilitychange', look);
  window.addEventListener('pageshow', look);
  window.addEventListener('online', look);
  window.setInterval(look, EVERY);
  window.setTimeout(look, 1200);
}
