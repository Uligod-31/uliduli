// Ajudas para ensaiar no painel do navegador (colar no javascript_tool ou importar em desenvolvimento).
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
/** desenha o 3D e a interface numa só imagem, para fotografar mesmo com o painel escondido */
window.__shot = async () => {
  const g0 = window.__game, st = window.__stage;
  const c = document.createElement('canvas'); c.width = 720; c.height = 1280;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 720, 1280);
  if (st.mode !== 'off') { st.sync(true); st.step(0.016); st.composer.render(); g.drawImage(st.el, 0, 0, 720, 1280); }
  window.__t = Math.max(window.__t || 0, performance.now()) + 16; g0.loop.step(window.__t);
  g.drawImage(document.querySelector('#game canvas'), 0, 0, 720, 1280);
  let o = document.getElementById('__o');
  if (!o) { o = document.createElement('img'); o.id = '__o'; o.style.cssText = 'position:fixed;left:0;top:0;width:100vw;z-index:99999;pointer-events:none'; document.body.appendChild(o); }
  await new Promise((r) => { o.onload = r; o.src = c.toDataURL('image/jpeg', 0.92); });
  return 'ok';
};
/** avança o jogo n imagens */
window.__run = (n = 60) => { for (let i = 0; i < n; i++) { window.__t = Math.max(window.__t || 0, performance.now()) + 33; window.__game.loop.step(window.__t); if (window.__stage.mode !== 'off') window.__stage.step(0.033); } };
/** muda de ecrã a partir de qualquer sítio, como faria o próprio jogo */
window.__go = async (key, data) => {
  document.getElementById('__o')?.remove(); document.getElementById('splash')?.classList.add('hide');
  const active = window.__game.scene.getScenes(true)[0];
  if (active) active.scene.start(key, data); else window.__game.scene.start(key, data);
  for (let i = 0; i < 5; i++) { window.__run(8); await nap(60); }
  window.__run(60);
  return window.__game.scene.getScenes(true).map((s) => s.scene.key);
};
/** marca como vistos os cartões de explicação */
window.__skipCards = () => {
  const k = ['viva', 'camhint', ...['heras', 'gelo', 'runa', 'gas'].map((x) => 'sopro_' + x), ...'ice lava rings planet holes tide beat page clouds sun size echo roots ink glitch stars mounts'.split(' ').map((x) => 'mech_' + x)];
  for (const x of k) localStorage.setItem('uliduli_' + x, '1');
};
