import './native-feel.js';
import './anim-pro.js';
import { initPerformance } from './performance.js';
import { initPrefs } from './prefs.js';
import { initBack } from './back.js';
import { showGuide } from './guide.js';
import { renderChrome } from './components/chrome.js';
import { initDrawer } from './components/drawer.js';
import { startRouter } from './router.js';
initPrefs();
initPerformance();

// Photo introuvable : image de remplacement (une seule tentative par image). Posé avant le premier rendu.
addEventListener('error', e => {
  const i = e.target;
  if (i?.tagName !== 'IMG' || i.dataset.fallback === i.src) return;
  i.src = new URL('assets/img/placeholder.svg', document.baseURI).href; i.dataset.fallback = i.src;
}, true);
renderChrome();
initDrawer();
initBack();

// L'accueil s'affiche tout de suite : session, réglages et aperçus se chargent ensuite, sans bloquer l'écran.
startRouter().finally(() => {
  africFx.splashOut(showGuide);
  import('./preview.js');
  import('./notify.js').then(m => m.initNotify());
  import('./auth.js');
  import('./public-settings.js').then(m => m.loadPublicSettings());
});
if ('serviceWorker' in navigator && !window.Capacitor) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.error));

// La barre d'onglets reste en bas de l'écran quand le clavier s'ouvre.
let fullH = innerHeight, fullW = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== fullW) { fullW = innerWidth; fullH = innerHeight; }
  fullH = Math.max(fullH, innerHeight);
  const typing = document.activeElement?.matches('input,textarea'), gap = fullH - innerHeight;
  document.querySelectorAll('#nav,#tabs').forEach(n => { n.style.marginBottom = typing && gap > 120 ? `-${gap}px` : ''; });
});

// Préchargement des onglets principaux au repos, pour qu'ils s'ouvrent sans attendre.
setTimeout(() => ['home', 'services', 'shop', 'gallery', 'cart', 'orders', 'profile', 'product'].forEach(p => import(`./pages/${p}.js`).catch(() => {})), 1500);
