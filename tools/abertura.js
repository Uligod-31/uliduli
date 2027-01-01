// Quanto demora a abrir cada nível, e onde: `await import('/tools/abertura.js')` e depois `__abertura(['egipto', …], nível)`.
// Também serve na versão compilada (colar o ficheiro). Resultado em window.__ab.
window.__abertura = async (ws, level = 3) => {
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
  for (const w of ws) {
    const t0 = performance.now(), G = __game.scene.getScene('Game'), st = __stage; let load = 0, first = 0, create = 0;
    const L = st.load, R = st.render, C = G.create;
    st.load = function (...a) { const t = performance.now(), r = L.apply(this, a); load = performance.now() - t; return r; };
    st.render = function () { const t = performance.now(); R.call(this); if (load && !first) first = performance.now() - t; };
    G.create = function (...a) { const t = performance.now(), r = C.apply(this, a); create = performance.now() - t; return r; };
    __game.scene.getScenes(true)[0].scene.start('Game', { world: w, level, skipIntro: true });
    while (!first || !create) await nap(4);
    const total = performance.now() - t0; delete st.load; delete st.render; delete G.create; await nap(300);
    out.push([w, 'total ' + Math.round(total), 'create ' + Math.round(create), '(load ' + Math.round(load) + ')', '1.ª imagem ' + Math.round(first)].join(' '));
    window.__ab = out;
  }
  return out;
};
