// Ensaio geral no navegador (em desenvolvimento): `await import('/tools/ensaio-geral.js')` e depois
//   __fugas()          memória gráfica: abre cada mundo várias vezes e diz o que não foi libertado
//   __concertos([ids]) joga os Concertos do Guardião até ao fim pela melhor rota, à espera das muralhas
// Os resultados vão ficando em window.__res (acaba em 'FIM').
await import('/tools/ensaio.js');
window.__skipCards(); localStorage.setItem('uliduli_concerto', '1');
const mech = await import('/src/core/mech.ts'), rules = await import('/src/core/rules.ts'), { WORLDS } = await import('/src/worlds/index.ts');
const ready = WORLDS.filter((w) => w.ready);
window.__errs = []; addEventListener('error', (e) => __errs.push(e.message)); addEventListener('unhandledrejection', (e) => __errs.push('P ' + e.reason));
// com o separador escondido os temporizadores arrastam-se: cede-se a vez por mensagem
const breathe = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const go = async (key, data) => {
  document.getElementById('splash')?.classList.add('hide');
  const a = __game.scene.getScenes(true)[0];
  if (a) a.scene.start(key, data); else __game.scene.start(key, data);
  for (let i = 0; i < 40; i++) { __run(1); await breathe(); }
};

window.__fugas = async (times = 4, ids = ready.map((w) => w.id)) => {
  window.__res = [];
  const R = __stage.renderer, mem = () => [R.info.memory.textures, R.info.memory.geometries];
  for (const id of ids) {
    const seen = [];
    for (let i = 0; i < times; i++) { await go('Game', { world: id, level: 6, skipIntro: true }); __stage.render(); seen.push(mem()); }
    const [a, b] = [seen[1], seen[times - 1]];
    __res.push({ id, texturas: b[0] - a[0], geometrias: b[1] - a[1], total: b });
  }
  __res.push('FIM');
};

window.__concertos = async (ids = ready.map((w) => w.id)) => {
  window.__res = [];
  for (const id of ids) {
    const G = __game.scene.getScene('Game');
    await go('Game', { world: id, level: 6, skipIntro: true });
    let late = 0, beats = 0, n = 0, fail = '';
    const guards = G.beatGuards;
    G.meet = () => false; // os guardas andam mas não apanham: aqui prova-se que o nível se acaba
    G.beatGuards = function () { if (this.moving) late++; else beats++; return guards.call(this); };
    while (!G.done && n < 8000 && !fail) {
      if (G.m.mech !== 'roots') G.light = G.lightMax; // na Floresta Élfica as portas dependem da luz: gasta-se como no jogo
      if (!G.moving && !G.blocked) {
        const st = { cell: G.idx, flames: [...G.rosas], t: G.moves, phase: G.phase, gone: G.gone, w: rules.isRule(G.m.mech) ? G.ruleW : undefined };
        const s = (mech.solve(G.m, st) ?? mech.solve(G.m, st, { needAll: false }) ?? [])[0];
        if (!s) fail = 'sem solução'; else if (s.type === 'move') { if (s.glitch) G.armed = true; G.step(s.dir); } else G.action();
      }
      n++; window.__t = Math.max(window.__t || 0, performance.now()) + 33; __game.loop.step(window.__t);
      if (n % 30 === 0) { __stage.step(0.033); await breathe(); }
    }
    delete G.meet; delete G.beatGuards;
    __res.push([id, G.done ? 'acabado' : fail || 'NÃO ACABOU', `passos ${G.moves} (par ${G.m.par})`, `chamas ${G.collected}/${G.m.rosas.length}`, `${beats} vezes andaram os guardas, ${late} adiadas`].join(' · '));
  }
  __res.push('FIM');
};
