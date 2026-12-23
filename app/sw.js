/* Aplicativo do advogado: guarda só a casca (nenhum dado de cliente) e mostra as notificações. */
const CASCA = 'casca-1', ARQ = ['./', 'app.js', 'app.css', 'config.js', 'manifest.webmanifest', 'icone-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CASCA).then(c => c.addAll(ARQ)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('casca-') && k !== CASCA).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL('./', self.location).pathname;
  const nome = u.pathname.slice(base.length) || './';
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(base) || !ARQ.includes(nome)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CASCA).then(x => x.put(nome, c)); }
    return r;
  }).catch(() => caches.match(nome)));
});
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch (_) { /* sem conteúdo */ }
  e.waitUntil(self.registration.showNotification(m.titulo || 'Aviso novo', {
    body: m.corpo || 'Abra o aplicativo para ver.', icon: 'icone-192.png', badge: 'icone-192.png', data: { abrir: m.abrir || '#avisos' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const tela = String(e.notification.data && e.notification.data.abrir || '').replace(/[^#a-z]/g, '');
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(js => {
    const j = js.find(x => x.url.startsWith(self.registration.scope));
    if (j) { j.postMessage({ abrir: tela }); return j.focus(); }
    return clients.openWindow('./' + tela);
  }));
});
