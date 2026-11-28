// Service worker. A página vem sempre da rede, confirmada com o servidor (sem a cache de 10 minutos do navegador);
// os ficheiros com nome único (assets/) ficam guardados; sem rede, joga-se com o que estiver guardado.
const CACHE = 'uliduli-__VERSAO__';
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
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
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => keep(req, res))));
    return;
  }
  e.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((res) => keep(req, res))
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
