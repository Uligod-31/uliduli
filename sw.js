// Service worker. A página vem sempre da rede, confirmada com o servidor (sem a cache de 10 minutos do navegador);
// os ficheiros com nome único (assets/) ficam guardados; sem rede, joga-se com o que estiver guardado.
const CACHE = 'uliduli-2.20.2';
// a lista dos ficheiros do jogo é escrita aqui na publicação
const FILES = './|manifest.webmanifest|manifest-en.webmanifest|icon.svg|icons/icon-192.png|assets/index-44JoE1RO.js|assets/main-CEQCTTkb.js|assets/worker-VcuZ-pqN.js'.split('|');
self.addEventListener('install', (e) => {
  self.skipWaiting();
  // um ficheiro que falhe não impede a instalação: guarda-se quando for pedido
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(f).catch(() => {})))));
});
// só as versões antigas deste jogo: outras apps do mesmo endereço têm as suas caches
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('uliduli-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
// lê só da cache deste jogo, nunca das de outras apps do mesmo endereço
const mine = (req, how) => caches.open(CACHE).then((c) => c.match(req, how));
const keep = (req, res) => {
  if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
  return res;
};
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  const url = new URL(req.url);
  if (url.pathname.endsWith('/version.json')) return; // nunca se guarda: é o aviso de versão nova
  if (url.pathname.includes('/assets/')) {
    e.respondWith(mine(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => keep(req, res))));
    return;
  }
  e.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((res) => keep(req, res))
      .catch(() => mine(req, { ignoreSearch: true, ignoreVary: true }))
  );
});
