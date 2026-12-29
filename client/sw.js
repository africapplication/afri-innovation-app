// Interface et modules client préchargés pour le hors ligne ; données gérées par js/offline.js.
const V = 'afric-v49';
// Indispensable au premier affichage : installé avant l'activation.
const CORE = ['./', './index.html', './manifest.webmanifest', './assets/css/bundle.css', './assets/css/boutique-2027.css', './assets/css/v24.css', './assets/css/anim-pro.css', './assets/css/lot2-ui.css', './assets/css/auth.css', './assets/css/lot4-menu-profil.css', './assets/css/lot5-menu.css', './assets/css/notif-v2.css', './assets/css/lot6-suivi.css', './js/menu-icons.js', './js/components/authui.js', './js/anim-pro.js', './js/main.js', './assets/vendor/supabase.js', './assets/fonts/poppins-Bold.woff', './assets/fonts/dmsans.woff', './assets/img/logo.webp', './assets/img/placeholder.svg', './assets/img/home/vitrine-services.webp', './js/cart-store.js', './js/cache.js', './assets/css/app-consolidated.css', './assets/css/lot1-premium.css', './js/ui.js', './js/public-settings.js', './js/performance.js', './js/router.js', './js/prefs.js', './js/data.js', './js/preview.js', './js/theme.js', './js/guide.js', './js/env.js', './js/order-flow.js', './js/config.js', './js/supabase.js', './js/back.js', './js/auth.js', './js/offline.js', './js/sheet.js', './js/ux.js', './js/notif-kit.js', './js/notify.js', './js/components/rows.js', './js/components/page.js', './js/components/chrome.js', './js/components/drawer.js', './js/components/forms.js', './js/pages/about.js', './js/product-card.js', './js/pages/addresses.js', './js/address-form.js', './js/pages/notifsettings.js', './js/pages/home.js', './js/pages/notification.js', './js/pages/reset.js', './js/pages/gallery.js', './js/pages/cart.js', './js/pages/notifications.js', './js/pages/profile.js', './js/pages/contact.js', './js/pages/orders.js', './js/pages/settings.js', './js/pages/quote.js', './js/pages/register.js', './js/pages/forgot.js', './js/pages/shop.js', './js/pages/tracking.js', './js/pages/partners.js', './js/pages/login.js', './js/pages/product.js', './js/pages/services.js'];
// Le reste est téléchargé ensuite, en arrière-plan, sans retarder l'application.
const LATER = (['home/gadgets-publicitaires', 'home/saisie-documents', 'home/impression', 'home/infographie', 'home/textile', 'home/objets-personnalises', 'album/banniere', 'album/impression', 'album/maillot-niger', 'album/maillot-rouge', 'album/objets', 'album/studio'].map(i => `./assets/img/${i}.webp`));
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(async c => {
  await c.addAll([...new Set(CORE)]);   // sans doublon : « Cache.addAll » refuse une adresse en double (./js/main.js l'était) et l'installation échouait
  self.skipWaiting();
  Promise.allSettled(LATER.map(u => c.add(u)));
})));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('afric-v') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const STATIC = /\.(webp|png|svg|woff2?|jpg|jpeg)$/;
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
  if (!(u.origin === location.origin)) return;
  e.respondWith(caches.match(r).then(hit => {
    // Images et polices : copie locale, sans nouvelle requête. Code et pages : copie locale puis mise à jour en arrière-plan.
    if (hit && STATIC.test(u.pathname)) return hit;
    const net = fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)); } return res; });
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
