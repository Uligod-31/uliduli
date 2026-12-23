// As folhas da Oficina: dar nome, partilhar o código, abrir um código recebido e a lista dos teus labirintos.
import type Phaser from 'phaser';
import { Design, encode, decode, check, NAME_MAX } from '../core/workshop';
import { library } from '../core/mylevels';
import { getWorld } from '../worlds';
import { openSheet, el, action, row, copyText } from './sheet';
import { t } from '../core/i18n';

const shareLink = (code: string) => `${location.origin}${location.pathname}#m=${code}`;
const describe = (d: Design) => `${getWorld(d.world).name} · ${d.cols}×${d.rows}${d.guards.length ? t(' · guardas: {0}', d.guards.length) : ''}${d.concert ? t(' · concerto') : ''}${d.dark ? t(' · às escuras') : ''}`;

export function askName(scene: Phaser.Scene, current: string, done: (name: string) => void) {
  const s = openSheet(scene, t('Nome do labirinto')), input = el('input');
  input.maxLength = NAME_MAX; input.value = current; input.setAttribute('aria-label', t('Nome do labirinto'));
  const ok = () => { const v = input.value.trim(); s.close(); if (v) done(v); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
  s.body.append(input, row(action(t('Cancelar'), s.close), action(t('Guardar o nome'), ok, 'go')));
  window.setTimeout(() => { input.focus(); input.select(); }, 80);
}

export function shareDesign(scene: Phaser.Scene, d: Design) {
  const code = encode(d), link = shareLink(code);
  const s = openSheet(scene, t('Enviar o labirinto'));
  const field = el('textarea'); field.readOnly = true; field.rows = 4; field.value = code; field.setAttribute('aria-label', t('Código do labirinto'));
  const note = el('p', 'warn');
  const copy = async (text: string, done: string) => { field.value = text; note.textContent = t((await copyText(text, field)) ? done : t('Seleciona o texto e copia-o.')); };
  s.body.append(el('p', '', `«${d.name}» · ${describe(d)}`), field, note,
    row(action(t('Copiar o código'), () => void copy(code, t('Código copiado ✓'))), action(t('Copiar a ligação'), () => void copy(link, t('Endereço copiado ✓')))));
  const buttons = [action(t('Fechar'), s.close)];
  if (navigator.share) buttons.push(action(t('Partilhar…'), () => { void navigator.share({ title: 'ÜLidÜLi', text: t('Consegues sair do meu labirinto «{0}»? Código: {1}', d.name, code), url: link }).catch(() => {}); }, 'go'));
  s.body.append(row(...buttons), el('p', '', t('Quem receber abre a ligação, ou entra na Oficina, toca em «Os meus» e cola o código.')));
}

/** `from`: o código do labirinto da lista que se vai editar (ao guardar, é esse que se substitui). */
export interface OficinaActions { play(d: Design): void; edit(d: Design, from: string): void }

/** Um labirinto que chegou por código ou ligação. */
export function received(scene: Phaser.Scene, d: Design, to: OficinaActions) {
  const s = openSheet(scene, t('Recebeste um labirinto'));
  const ok = check(d);
  const name = el('strong', '', `«${d.name}»`);
  s.body.append(name, el('p', '', describe(d)));
  if (!ok.ok) s.body.append(el('p', 'warn', t('Este labirinto está incompleto: podes abri-lo para o acabar.')));
  const buttons = [action(t('Agora não'), s.close), action(t('Guardar e editar'), () => { const kept = library.add(d); s.close(); to.edit(d, kept ?? ''); })];
  if (ok.ok) buttons.push(action(t('Jogar'), () => { library.add(d); s.close(); to.play(d); }, 'go'));
  s.body.append(row(...buttons));
}

export function myMazes(scene: Phaser.Scene, to: OficinaActions) {
  const s = openSheet(scene, t('Os meus labirintos'));
  const paste = el('textarea'); paste.rows = 2; paste.placeholder = t('Cola aqui um código ULI1-…'); paste.setAttribute('aria-label', t('Código recebido'));
  const note = el('p', 'warn');
  const openCode = () => {
    const d = decode(paste.value);
    if (!d) { note.textContent = t('Esse código não serve. Confirma que veio inteiro.'); return; }
    s.close(); received(scene, d, to);
  };
  paste.addEventListener('input', () => { note.textContent = ''; });
  const list = el('ul');
  const paint = () => {
    list.textContent = '';
    const all = library.all();
    if (!all.length) { list.append(el('li', '', t('Ainda não guardaste nenhum. Desenha um e toca em «Guardar».'))); return; }
    for (const { code, design: d } of all) {
      const li = el('li'), best = library.best(code);
      li.append(el('strong', '', d.name), el('span', '', `${describe(d)}${best ? t(' · o teu melhor: {0} em {1} passos', '★'.repeat(best.stars), best.moves) : ''}`));
      const buttons = [action(t('Editar'), () => { s.close(); to.edit(d, code); })];
      if (check(d).ok) buttons.unshift(action(t('Jogar'), () => { s.close(); to.play(d); }, 'go'));
      let sure = false;
      const del = action(t('Apagar'), () => { if (!sure) { sure = true; del.textContent = t('Apagar mesmo?'); return; } library.remove(code); paint(); }, 'danger');
      buttons.push(del);
      li.append(row(...buttons)); list.append(li);
    }
  };
  paint();
  s.body.append(paste, note, row(action(t('Abrir o código'), openCode, 'go')), el('p', '', t('Guardados neste aparelho:')), list, row(action(t('Fechar'), s.close)));
}
