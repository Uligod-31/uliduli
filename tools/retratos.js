// Estúdio de personagens (em desenvolvimento): `await import('/tools/retratos.js')`; __retratos(nome) envia uma folha com Uli, chama e os guardas todos.
const THREE = await import('three');
const N = await import('/src/three/nightmare.ts'), A = await import('/src/three/actors.ts');
const F = await import(/* @vite-ignore */ '/src/three/' + 'flame.ts').catch(() => null), L = await import('/src/three/firelight.ts');
window.__retratos = async (name, only) => {
  const list = [['uli', () => N.makeUli()], ['chama', () => A.makeFlame(0xffffff)], ...[0, 1, 2].map((v) => ['guarda ' + v, () => N.makeGuard(v, 0)]), ...Array.from({ length: 15 }, (_, s) => ['estilo ' + s, () => N.makeGuard(s % 3, s + 3)])].filter((x) => !only || only.some((o) => x[0] === o));
  const W = 260, H = 400, cols = Math.min(6, list.length), sheet = document.createElement('canvas'); sheet.width = W * cols; sheet.height = H * Math.ceil(list.length / cols); const g = sheet.getContext('2d');
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(2); r.setSize(W, H); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.5; r.shadowMap.enabled = true;
  const calls = {};
  L.clearFires();
  list.forEach(([id, make], k) => {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x23252c);
    s.add(new THREE.HemisphereLight(0xb8c4e0, 0x40302a, 0.9)); const sun = new THREE.DirectionalLight(0xffe2b8, 3.2); sun.position.set(-3, 4.5, 3); sun.castShadow = true; s.add(sun);
    const fl = new THREE.Mesh(new THREE.CircleGeometry(3, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4a4c55, roughness: 0.9 })); fl.receiveShadow = true; s.add(fl);
    const o = make(); s.add(o); if (id === 'uli') N.animateFlame(o.userData.head, 1.3, 0.2, 0, 0);
    if (F) { F.flameTime.value = 2.4; F.flamePx.value = H * 2; }
    const small = id === 'uli' || id === 'chama', c = new THREE.PerspectiveCamera(30, W / H, 0.1, 50); c.position.set(small ? 0.35 : 0.9, small ? 1.1 : 1.9, small ? 2.2 : 3.6); c.lookAt(0, small ? 0.5 : 0.82, 0); o.rotation.y = 0.15;
    r.render(s, c); calls[id] = r.info.render.calls; g.drawImage(r.domElement, (k % cols) * W, ((k / cols) | 0) * H, W, H); g.fillStyle = '#fff'; g.font = '15px sans-serif'; g.fillText(id, (k % cols) * W + 6, ((k / cols) | 0) * H + 18);
  });
  r.dispose(); r.forceContextLoss();
  await fetch('http://127.0.0.1:5199/' + name + '.jpg', { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.92) }); return calls;
};
const C = await import('/src/three/characters3d.ts'), B = await import('/src/three/animals.ts');
/** folha com os guardiões (luz de palco) e, em __montarias, os três animais; devolve chamadas de desenho e vértices */
const folha = async (name, items, W, H, cols) => {
  const sheet = document.createElement('canvas'); sheet.width = W * cols; sheet.height = H * Math.ceil(items.length / cols); const g = sheet.getContext('2d'), out = {};
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1.5); r.setSize(W, H); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.3; r.shadowMap.enabled = true; L.clearFires();
  items.forEach(([id, make], k) => {
    const t0 = performance.now(), { group, center, dist, fov = 30, ang = 0.09 } = make(), ms = Math.round(performance.now() - t0), s = new THREE.Scene(); s.background = new THREE.Color(0x1b1d24); s.add(group);
    s.add(new THREE.HemisphereLight(0xb8c4e0, 0x40302a, 0.8)); const sun = new THREE.DirectionalLight(0xffe9cc, 2.8); sun.position.set(-4, 7, 6); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 7, bottom: -2 }); s.add(sun); const b = new THREE.DirectionalLight(0x8a7bff, 1.6); b.position.set(5, 4, -5); s.add(b);
    const fl = new THREE.Mesh(new THREE.CircleGeometry(9, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3c45, roughness: 0.9 })); fl.receiveShadow = true; fl.position.y = -0.01; s.add(fl);
    const c = new THREE.PerspectiveCamera(fov, W / H, 0.05, 100); c.position.set(center.x + Math.sin(ang) * dist, center.y + dist * 0.06, center.z + Math.cos(ang) * dist); c.lookAt(center); r.render(s, c);
    let v = 0; group.traverse((n) => { if (n.isMesh) v += n.geometry.attributes.position.count; }); out[id] = [r.info.render.calls, v, ms];
    g.drawImage(r.domElement, (k % cols) * W, ((k / cols) | 0) * H, W, H); g.fillStyle = '#fff'; g.font = '15px sans-serif'; g.fillText(id, (k % cols) * W + 6, ((k / cols) | 0) * H + 18);
  });
  r.dispose(); r.forceContextLoss(); await fetch('http://127.0.0.1:5199/' + name + '.jpg', { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.92) }); return out;
};
const KINDS = ['raposa', 'rei', 'acendedor', 'pimpa', 'lagarta', 'sorriso', 'rainha', 'carcereiro', 'geada', 'relojoeiro', 'bibliotecario', 'dama', 'jarl', 'esfinge', 'mestra', 'polvo', 'glitch', 'comandante', 'cartografa', 'serafim', 'leao', 'lenda'];
window.__guardioes = (name, only = KINDS) => folha(name, only.map((k) => [k, () => C.buildPortrait(k)]), 300, 400, Math.min(6, only.length));
window.__montarias = (name) => folha(name, ['elephant', 'monkey', 'gazelle'].flatMap((k) => [0.6, 1.5].map((ang) => [k, () => { const a = B.makeAnimal(k); a.animate(1, 0.6); return { group: a.group, center: new THREE.Vector3(0, 0.34, 0), dist: 1.9, fov: 30, ang }; }])), 380, 400, 6);
