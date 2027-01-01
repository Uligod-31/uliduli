// Provas fotográficas (em desenvolvimento): `await import('/tools/fotografia.js')` e depois
//   __foto(nome, ids, {level, look, w})  folha de contacto em 3D com medidas de luz (envia para http://127.0.0.1:5199 se houver recetor)
//   __medidas                            por mundo: luz média, % de negro, % queimado, contraste e cor
await import('/tools/ensaio.js');
const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const start = async (data, steps) => {
  document.getElementById('splash')?.classList.add('hide');
  const a = __game.scene.getScenes(true)[0];
  if (a) a.scene.start('Game', data); else __game.scene.start('Game', data);
  for (let i = 0; i < steps; i++) { __run(1); if (i % 4 === 0) await breathe(); }
};
window.__medidas = {};
const measure = (c) => {
  const s = document.createElement('canvas'); s.width = 90; s.height = 160;
  const g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 90, 160);
  const d = g.getImageData(0, 0, 90, 160).data; let n = 0, sum = 0, sq = 0, blk = 0, hot = 0, sat = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, l = 0.299 * r + 0.587 * gg + 0.114 * b, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    n++; sum += l; sq += l * l; if (l < 0.06) blk++; if (l > 0.94) hot++; sat += mx > 0 ? (mx - mn) / mx : 0;
  }
  const m = sum / n; const f = (x) => +x.toFixed(2);
  return { luz: f(m), contraste: f(Math.sqrt(sq / n - m * m)), negro: f(blk / n), queimado: f(hot / n), cor: f(sat / n) };
};
window.__foto = async (name, ids, o = {}) => {
  const W = o.w ?? 520, H = Math.round(W * 16 / 9), cols = Math.min(3, ids.length), rows = Math.ceil(ids.length / cols);
  const sheet = document.createElement('canvas'); sheet.width = W * cols; sheet.height = H * rows; const g = sheet.getContext('2d');
  for (let k = 0; k < ids.length; k++) {
    await start({ world: ids[k], level: o.level ?? 2, skipIntro: true }, o.steps ?? 70);
    const st = __stage; st.introT = 1; st.renderer.setPixelRatio(o.dpr ?? 2); st.composer.setPixelRatio(o.dpr ?? 2); st.sync(true);
    o.look?.(st, ids[k]);
    for (let i = 0; i < 30; i++) st.step(0.05);
    st.render();
    g.drawImage(st.el, (k % cols) * W, ((k / cols) | 0) * H, W, H);
    __medidas[ids[k]] = measure(st.el);
    g.fillStyle = '#fff'; g.font = '20px sans-serif'; g.fillText(ids[k], (k % cols) * W + 8, ((k / cols) | 0) * H + 24);
  }
  await fetch('http://127.0.0.1:5199/' + name + '.jpg', { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.9) }).catch(() => 0);
  return __medidas;
};
/** ecrãs completos (3D + interface): lista de [nome, cena, dados] */
window.__ecras = async (name, list, o = {}) => {
  const gc = document.querySelector('#game canvas'), W = o.w ?? 520, H = Math.round(W * gc.height / gc.width), cols = Math.min(o.cols ?? 3, list.length), sheet = document.createElement('canvas');
  sheet.width = W * cols; sheet.height = H * Math.ceil(list.length / cols); const g = sheet.getContext('2d');
  for (let k = 0; k < list.length; k++) {
    const [id, key, data, n, dpr = 2, after] = list[k];
    document.getElementById('splash')?.classList.add('hide');
    const a = __game.scene.getScenes(true)[0]; if (a) a.scene.start(key, data); else __game.scene.start(key, data);
    for (let i = 0; i < (n ?? 90); i++) { __run(1); if (i % 4 === 0) await breathe(); }
    const st = __stage, x = (k % cols) * W, y = ((k / cols) | 0) * H; g.fillStyle = '#000'; g.fillRect(x, y, W, H);
    if (st.mode !== 'off') { after?.(st, __game.scene.getScene(key)); st.renderer.setPixelRatio(dpr); st.composer.setPixelRatio(dpr); st.sync(true); st.step(0.016); st.render(); g.drawImage(st.el, x, y, W, H); }
    window.__t += 16; __game.loop.step(window.__t); g.drawImage(document.querySelector('#game canvas'), x, y, W, H);
    g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(id, x + 6, y + H - 8);
  }
  await fetch('http://127.0.0.1:5199/' + name + '.jpg', { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.9) }).catch(() => 0);
};
/** tempo da placa gráfica por imagem (ms), à resolução de telemóvel; funciona também com versões antigas */
window.__custo = async (id, level = 2, n = 40) => {
  await start({ world: id, level, skipIntro: true }, 40);
  const st = __stage, gl = st.renderer.getContext(), px = new Uint8Array(4); st.introT = 1; st.renderer.setPixelRatio(2); st.composer.setPixelRatio(2); st.sync(true);
  const draw = () => { st.step(0.016); (st.render ? st.render() : st.composer.render()); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  for (let i = 0; i < 12; i++) draw();
  const t = performance.now(); for (let i = 0; i < n; i++) draw(); return +((performance.now() - t) / n).toFixed(2);
};
/** o Uli montado em cada animal, visto de perto; e os retratos dos diálogos */
window.__montado = async (name, kinds, portraits = []) => {
  const { snap } = await import('/src/three/snap.ts'), W = 420, H = 520, sheet = document.createElement('canvas'); sheet.width = W * (kinds.length + portraits.length); sheet.height = H; const g = sheet.getContext('2d');
  await start({ world: 'animal', level: 1, skipIntro: true }, 30); const st = __stage; st.introT = 1; let x = 0;
  for (const k of kinds) { st.setMount(k); st.vw.zoom = 0.55; st.vw.pitch = -0.35; for (let i = 0; i < 40; i++) st.step(0.05); st.render(); const c = st.el, s = c.width * 0.62; g.drawImage(c, c.width * 0.19, c.height * 0.2, s, s * H / W, x, 0, W, H); x += W; }
  for (const k of portraits) { g.drawImage(snap.portrait(k, W, H), x, 0); x += W; }
  await fetch('http://127.0.0.1:5199/' + name + '.jpg', { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.92) }).catch(() => 0);
};
/** luz do caminho: brilho no ecrã de cada casa do labirinto, vista de cima (média, 10% mais escuras, % de casas abaixo de 0.12) */
window.__chao = async (id, level = 2, alvo) => {
  await start({ world: id, level, skipIntro: true }, 30);
  const st = __stage; st.introT = 1; st.renderer.setPixelRatio(1.5); st.composer.setPixelRatio(1.5); st.sync(true);
  st.vw.zoom = 1.6; st.vw.pitch = 0.35;
  for (let i = 0; i < 30; i++) st.step(0.05);
  const read = () => {
  st.step(0.001); st.render();
  const c = document.createElement('canvas'); c.width = st.el.width; c.height = st.el.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(st.el, 0, 0);
  const m = st.maze, L = [];
  for (let i = 0; i < m.cols * m.rows; i++) {
    if (m.solid[i]) continue;
    for (const [ox, oz] of [[0, 0], [0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]]) {
      const p = st.island.cellPos(i); p.x += ox; p.z += oz; p.y = 0; p.project(st.camera);
      const x = Math.round((p.x * 0.5 + 0.5) * c.width), y = Math.round((0.5 - p.y * 0.5) * c.height);
      if (x < 1 || y < 1 || x > c.width - 2 || y > c.height - 2) continue;
      const d = g.getImageData(x - 1, y - 1, 3, 3).data; let s = 0; for (let k = 0; k < 36; k += 4) s += 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]; L.push(s / 9 / 255);
    }
  }
  L.sort((a, b) => a - b); const f = (x) => +x.toFixed(3);
  return { n: L.length, media: f(L.reduce((a, b) => a + b, 0) / L.length), p10: f(L[Math.floor(L.length * 0.1)]), escuras: f(L.filter((x) => x < 0.12).length / L.length) };
  };
  let r = read(); if (!alvo) return r;
  // afina o sol e a luz de enchimento até o caminho ficar tão claro como o alvo { media, p10 }
  const f0 = st.spot.fill, g0 = st.spot.gain; let k = 0;
  while (k < 1.2 && (r.media < alvo.media || r.p10 < alvo.p10 * 0.97)) { k += 0.06; st.spot.gain = +(g0 + k * 0.6).toFixed(2); st.spot.fill = +(f0 + k * 0.9).toFixed(2); r = read(); }
  return { ...r, gain: st.spot.gain, fill: st.spot.fill };
};
/** água, tinta, lava e neve em ação, vistas de perto: [mundo, nível, passo da regra] */
window.__salpicos = async (name, list) => {
  const W = 480, H = 640, sheet = document.createElement('canvas'); sheet.width = W * list.length; sheet.height = H; const g = sheet.getContext('2d');
  for (let k = 0; k < list.length; k++) {
    const [w, level, moves, zoom = 0.8, pitch = 0] = list[k];
    await start({ world: w, level, skipIntro: true }, 50);
    const st = __stage; st.introT = 1; st.renderer.setPixelRatio(2); st.composer.setPixelRatio(2); st.sync(true); st.vw.zoom = zoom; st.vw.pitch = pitch;
    { // aponta a câmara à casa molhada mais ao centro
      const m = st.maze, wet = m.water ?? (m.haz ? [...m.haz.group.keys()].filter((c) => m.haz.group[c]) : [...m.solid.keys()].filter((c) => !m.solid[c]));
      const best = wet.map((c) => ({ c, p: st.island.cellPos(c, st.uli.position.clone()) })).sort((a, b) => Math.hypot(a.p.x, a.p.z) - Math.hypot(b.p.x, b.p.z))[0].p;
      st.vw.px = best.x - st.uli.position.x; st.vw.pz = best.z - st.uli.position.z;
    }
    st.setHazard(moves); if (st.maze.lava) st.island.lava.set(moves);
    for (let i = 0; i < 24; i++) st.step(0.05); st.render();
    const c = st.el, s = c.width; g.drawImage(c, 0, (c.height - s * H / W) * 0.45, s, s * H / W, k * W, 0, W, H);
  }
  await fetch('http://127.0.0.1:5199/' + name + '.jpg', { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.92) }).catch(() => 0);
};
/** de perto, câmara baixa, a meio do labirinto: mostra repetições de textura, costuras e arestas. lista de [mundo, nível] */
window.__perto = async (name, list, o = {}) => {
  const W = 480, H = 560, cols = Math.min(3, list.length), sheet = document.createElement('canvas'); sheet.width = W * cols; sheet.height = H * Math.ceil(list.length / cols); const g = sheet.getContext('2d');
  for (let k = 0; k < list.length; k++) {
    const [w, level] = list[k];
    await start({ world: w, level, skipIntro: true }, 40);
    const st = __stage; st.introT = 1; st.renderer.setPixelRatio(2); st.composer.setPixelRatio(2); st.sync(true); st.vw.zoom = o.zoom ?? 0.72; st.vw.pitch = o.pitch ?? -0.12;
    st.vw.px = -st.uli.position.x * 0.8; st.vw.pz = -st.uli.position.z * 0.8;
    for (let i = 0; i < 26; i++) st.step(0.05); st.render();
    const c = st.el, s = c.width, x = (k % cols) * W, y = ((k / cols) | 0) * H; g.drawImage(c, 0, (c.height - s * H / W) * 0.45, s, s * H / W, x, y, W, H);
    g.fillStyle = '#fff'; g.font = '18px sans-serif'; g.fillText(w + ' ' + (level + 1), x + 8, y + 22);
  }
  await fetch('http://127.0.0.1:5199/' + name + '.jpg', { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.92) }).catch(() => 0);
};
/** todas as páginas do tutorial, ou o cabeçalho do jogo nos 17 mundos, em folhas pequenas */
window.__tutorial = async (name, from, to) => {
  const gc = document.querySelector('#game canvas'), W = 260, H = Math.round(W * gc.height / gc.width), n = to - from, cols = Math.min(6, n), sh = document.createElement('canvas'); sh.width = W * cols; sh.height = H * Math.ceil(n / cols); const g = sh.getContext('2d');
  const a = __game.scene.getScenes(true)[0]; if (a.scene.key !== 'Tutorial') { a.scene.start('Tutorial', {}); __run(10); await breathe(); }
  const S = __game.scene.getScene('Tutorial');
  for (let i = from; i < to; i++) { S.busy = false; S.show(i, 0); for (let k = 0; k < 40; k++) { __run(1); if (k % 8 === 0) await breathe(); } window.__t += 16; __game.loop.step(window.__t); const k = i - from; g.fillStyle = '#000'; g.fillRect((k % cols) * W, ((k / cols) | 0) * H, W, H); g.drawImage(gc, (k % cols) * W, ((k / cols) | 0) * H, W, H); }
  await fetch('http://127.0.0.1:5199/' + name + '.jpg', { method: 'POST', body: sh.toDataURL('image/jpeg', 0.9) }).catch(() => 0);
};
