// Interface et images gardées pour le hors ligne ; les données sont gérées par js/offline.js.
const V = 'afric-admin-v49', FILES = ["./", "./assets/css/admin-consolidated.css", "./assets/css/lot1-premium.css", "./assets/css/admin.css", "./assets/css/anim.css", "./assets/css/anim-pro.css", "./assets/css/lot2-ui.css", "./assets/css/auth.css", "./assets/css/lot5-menu.css", "./assets/css/notif-v2.css", "./assets/css/fixes-mobile.css", "./js/menu-icons.js", "./js/components/authui.js", "./assets/css/design.css", "./assets/css/fonts.css", "./assets/css/guide.css", "./assets/css/nova.css", "./assets/css/tokens.css", "./assets/css/ux.css", "./assets/css/v1.css", "./assets/css/compact.css", "./assets/css/produits.css", "./assets/css/v24.css", "./assets/css/v25.css", "./assets/css/v28.css", "./js/dialogs.js", "./assets/css/v20.css", "./assets/css/v23.css", "./assets/css/notif.css", "./assets/fonts/dmsans.woff", "./assets/fonts/poppins-Bold.woff", "./assets/img/assistante.webp", "./assets/img/logo.webp", "./assets/vendor/supabase.js", "./index.html", "./js/actions.js", "./js/anim-pro.js", "./js/auth.js", "./js/badges.js", "./js/back.js", "./js/components/cards.js", "./js/components/forms.js", "./js/components/lines.js", "./js/components/shell.js", "./js/config.js", "./js/documents.js", "./js/fiches.js", "./js/env.js", "./js/fmt.js", "./js/guide.js", "./js/images.js", "./js/main.js", "./js/performance.js", "./js/modules.js", "./js/notif-kit.js", "./js/notify.js", "./js/offline.js", "./js/order-flow.js", "./js/pin.js", "./js/pages/dashboard.js", "./js/pages/login.js", "./js/pages/media.js", "./js/pages/module.js", "./js/pages/notifications.js", "./js/pages/orders.js", "./js/pages/products.js", "./js/pages/publications.js", "./js/pages/reports.js", "./js/router.js", "./js/state.js", "./js/supabase.js", "./js/theme.js", "./js/ui.js", "./js/ux.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('afric-admin-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Photos Supabase Storage : cache dédié « afric-img » (distinct du cache de l'application), 150 entrées au plus.
// Les photos publiées ont un chemin unique et ne changent jamais : une photo déjà vue n'est plus jamais retéléchargée.
const IMG = 'afric-img', IMG_MAX = 150;
const isMedia = u => u.pathname.startsWith('/storage/v1/object/public/') || u.pathname.startsWith('/storage/v1/render/image/public/');
async function trimImages(cache) {
  const keys = await cache.keys(), extra = keys.length - IMG_MAX;   // les plus anciennes d'abord
  if (extra > 0) await Promise.all(keys.slice(0, extra).map(k => cache.delete(k)));
}
async function media(e, r) {
  const cache = await caches.open(IMG);
  const hit = await cache.match(r.url, { ignoreVary: true });
  if (hit) return hit;                                  // cache d'abord : aucune requête réseau, même hors ligne
  try {
    // Requête CORS : réponse lisible et de taille réelle (une réponse « opaque » compterait très lourd dans le quota).
    const res = await fetch(new Request(r.url, { mode: 'cors', credentials: 'omit' }));
    if (res.status === 200) { const copy = res.clone(); e.waitUntil(cache.put(r.url, copy).then(() => trimImages(cache)).catch(() => {})); }
    return res;
  } catch (_) {
    try { return await fetch(r); } catch (__) { return Response.error(); }   // hors ligne et photo jamais vue
  }
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (isMedia(u) && !r.headers.has('range')) return e.respondWith(media(e, r));
  if (!(u.origin === location.origin || u.host === 'cdn.jsdelivr.net')) return;
  e.respondWith(caches.match(r).then(hit => {
    // Coquille locale immédiate : les fichiers déjà chargés ne bloquent plus sur un réseau lent.
    const net = fetch(r).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)); }
      return res;
    });
    if (hit) { net.catch(() => {}); return hit; }
    return net.catch(() => r.mode === 'navigate' ? caches.match('./index.html') : Response.error());
  }));
});

// Notifications : affichage d'un message « push » et ouverture du lien au toucher.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'AFRIC INNOVATION', { body: d.body || '', icon: './assets/img/logo.webp', badge: './assets/img/logo.webp', tag: d.tag || 'afric-push', data: { link: d.link || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const link = (e.notification.data && e.notification.data.link) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(x => 'focus' in x);
    if (c) { c.postMessage({ type: 'notif-open', link }); return c.focus(); }
    return self.clients.openWindow('./' + (link ? (link.startsWith('#') ? link : '#' + link) : ''));
  }));
});
