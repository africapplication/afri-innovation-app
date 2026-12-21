import { setActive, setWhatsApp, paintCart } from './components/chrome.js';
import { empty } from './components/page.js';
const ROUTES = ['home', 'services', 'shop', 'product', 'gallery', 'cart', 'orders', 'tracking', 'quote', 'notifications', 'notification', 'notifsettings', 'profile', 'addresses', 'contact', 'settings', 'about', 'partners', 'login', 'register', 'forgot', 'reset'];
// La page s'affiche tout de suite. Ces pages dépendent du compte / des réglages publics : elles sont mises à jour dès que la réponse arrive.
const NEED_AUTH = new Set(['orders', 'tracking', 'quote', 'notifications', 'notification', 'notifsettings', 'profile', 'addresses', 'cart', 'settings', 'login', 'register', 'forgot', 'reset']);
const NEED_SETTINGS = new Set(['about', 'contact', 'settings']);
const view = () => document.getElementById('view');
let seq = 0, auth = null, settings = null, settingsAt = 0;
// Cadres A4 déjà connus (mémoire posée par preview.js) : appliqués dès l'insertion des cartes, avant l'affichage,
// pour que la grille ne « saute » plus quand les photos arrivent (les cartes paysage passent sur toute la largeur).
const A4_CARDS = '.store-card-2027,.service-tile,.home-service-card';
new MutationObserver(list => {
  let memo = null;
  for (const r of list) for (const n of r.addedNodes) {
    if (n.nodeType !== 1) continue;
    for (const c of n.matches?.(A4_CARDS) ? [n] : n.querySelectorAll?.(A4_CARDS) || []) {
      if (c.dataset.a4) continue;
      if (!memo) { try { memo = JSON.parse(localStorage.getItem('a4memo') || '{}'); } catch (e) { memo = {}; } }
      const o = memo[c.querySelector('img')?.getAttribute('src')]; if (o) c.dataset.a4 = o;
    }
  }
}).observe(view(), { childList: true, subtree: true });

import('./auth.js').then(m => { auth = m; }).catch(() => {});
// Réglages publics : une seule requête par minute, même si l'on change de page plusieurs fois.
const loadSettings = () => (settings && Date.now() - settingsAt < 60000) ? settings
  : (settingsAt = Date.now(), settings = import('./public-settings.js').then(m => m.loadPublicSettings()).catch(() => { settingsAt = 0; }));

function paint(route, mod, first) {
  const v = view();
  if (first) { v.style.animation = 'none'; v.offsetHeight; v.style.animation = ''; v.className = route; }
  const html = mod.default();
  v.innerHTML = html;
  v.querySelectorAll('img:not([loading])').forEach(i => { if (!i.hasAttribute('fetchpriority')) i.loading = 'lazy'; i.decoding = 'async'; });
  setWhatsApp(route === 'services' || route === 'quote' ? 'Bonjour AFRIC INNOVATION, je souhaite un devis.' : undefined); paintCart();
  if (mod.mount) mod.mount();
  return html;
}
// Mise à jour quand le compte / les réglages arrivent : seulement si la page change, sans toucher à ce que la personne est en train de faire.
function refresh(id, route, mod, html0, uid0) {
  if (id !== seq) return;                                   // on a déjà changé de page
  const a = document.activeElement;
  if ((a && view().contains(a) && a.matches('input,textarea,select')) || document.querySelector('dialog[open]')) return;
  const changed = (auth?.user()?.id ?? null) !== uid0;
  let html; try { html = mod.default(); } catch (e) { return; }
  if (html === html0 && !changed) return;
  const y = scrollY; paint(route, mod, false); scrollTo({ top: y, left: 0, behavior: 'instant' });
}
async function render() {
  const id = ++seq;
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const name = parts[0] || 'home';
  if (name === 'product') window.__aiProductId = decodeURIComponent(parts[1] || '');
  const route = ROUTES.includes(name) ? name : 'home';
  try {
    const mod = await import(`./pages/${route}.js`);
    if (id !== seq) return;
    const uid0 = auth?.user()?.id ?? null;
    window.africFx?.pageTop();                              // retour en haut AVANT d'afficher la page : pas de défilement visible
    const html0 = paint(route, mod, true);
    const wait = [];
    if (NEED_AUTH.has(route)) wait.push(import('./auth.js').then(m => m.ready).catch(() => {}));
    if (NEED_SETTINGS.has(route)) wait.push(loadSettings());
    if (wait.length) Promise.all(wait).then(() => refresh(id, route, mod, html0, uid0));
  } catch (e) {
    console.error(e);
    view().innerHTML = empty({ ic: 'bell', title: 'Chargement impossible', text: 'Vérifiez votre connexion.', href: '#/home', label: 'Accueil' });
  }
  setActive(route); window.africFx?.pageTop(); view().focus({ preventScroll: true }); window.africFx?.pageIn();
}
export const startRouter = () => { addEventListener('hashchange', render); return render(); };
