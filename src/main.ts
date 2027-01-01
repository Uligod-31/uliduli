import Phaser from 'phaser';
import { W, H, fitScreen } from './core/theme';
import { TitleScene } from './scenes/TitleScene';
import { WorldsScene } from './scenes/WorldsScene';
import { LevelsScene } from './scenes/LevelsScene';
import { GameScene } from './scenes/GameScene';
import { GalleryScene } from './scenes/GalleryScene';
import { TutorialScene } from './scenes/TutorialScene';
import { ConcertScene } from './scenes/palco';
import { WorkshopScene } from './scenes/WorkshopScene';
import { stage } from './three/Stage';
import { snap } from './three/snap';
import { sfx } from './core/audio';
import { music } from './audio/player';
import { check, initUpdates } from './core/update';
import { initBack } from './core/back';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  transparent: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, roundPixels: false },
  input: { activePointers: 2 },
  scene: [TitleScene, WorldsScene, LevelsScene, GameScene, GalleryScene, TutorialScene, ConcertScene, WorkshopScene],
});

// O ecrã pode mudar de altura (a barra do browser esconde-se, o telemóvel entra em ecrã inteiro): nos menus o jogo
// redesenha-se logo; a meio de um nível espera pelo ecrã seguinte. Com o teclado aberto não se mede nada.
const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '') || !!document.querySelector('.folha');
const refit = () => {
  if (typing()) return false;
  const grew = fitScreen();
  if (game.scale.getParentBounds() || grew) { if (grew) game.scale.setGameSize(W, H); game.scale.refresh(); }   // medir primeiro a janela, só depois encaixar
  return grew;
};
let settle = 0;
window.addEventListener('resize', () => {
  clearTimeout(settle);
  settle = window.setTimeout(() => {
    const on = game.scene.getScenes(true)[0], key = on?.scene.key;
    if (on && ['Title', 'Worlds', 'Levels', 'Tutorial'].includes(key) && refit()) on.scene.restart(on.sys.settings.data);
  }, 260);
});
game.events.once('poststep', () => { for (const s of game.scene.scenes) s.events.on('shutdown', refit); });

// útil para depuração no browser
(window as any).__game = game;
(window as any).__stage = stage;
(window as any).__snap = snap;
(window as any).__music = music;
(window as any).__update = check;

// o jogo atualiza-se sozinho, mas nunca a meio de um nível nem com a Discoteca aberta
initUpdates({ busy: () => game.scene.isActive('Game') || game.scene.isActive('Concert') || game.scene.isActive('Workshop') || game.scene.isActive('Tutorial') || !!document.querySelector('.folha') || !!document.getElementById('disco') });

// «voltar» do telemóvel sobe um ecrã; e, na app instalada, pede-se ao telemóvel que nunca apague as estrelas para ganhar espaço
initBack(game);
if (!matchMedia('(display-mode: browser)').matches) void navigator.storage?.persist?.().catch(() => false);

// uma ligação com um labirinto (#m=ULI1-…) abre a Oficina com ele
const arrived = () => {
  const code = /^#m=(ULI1-[A-Za-z0-9_-]+)/.exec(location.hash)?.[1];
  if (!code) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  pending = code;
  open();
};
let pending: string | undefined;
const open = () => {
  if (!pending) return;
  const active = game.scene.getScenes(true)[0];
  if (!active || active.scene.key === 'Game') { window.setTimeout(open, 600); return; } // nunca interrompe um nível
  document.querySelector('.folha')?.dispatchEvent(new CustomEvent('fechar'));
  document.getElementById('disco')?.querySelector<HTMLButtonElement>('.close')?.click();
  const code = pending; pending = undefined;
  active.scene.start('Workshop', { code });
};
window.addEventListener('hashchange', arrived);
game.events.once('ready', () => window.setTimeout(arrived, 300));

// os telemóveis só deixam haver som depois de um toque: qualquer toque serve
for (const t of ['pointerup', 'touchend', 'keydown']) window.addEventListener(t, () => sfx.unlock(), { capture: true, passive: true });
