import { initPin } from './pin.js';
import './native-feel.js';
import './anim-pro.js';
import { initPerformance } from './performance.js';
import { renderShell, initSearch } from './components/shell.js';
import { startRouter } from './router.js';
import { showAuth } from './pages/login.js';
import { gate } from './auth.js';
import { state } from './state.js';
import { sb } from './supabase.js';
import { initBack } from './back.js';
import { initNotify } from './notify.js';
import { showGuide } from './guide.js';
import { startBadges } from './badges.js';
initPerformance();
if ('serviceWorker' in navigator && !window.Capacitor) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.error));
try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
let recovery = false, booted = false;
sb.auth.onAuthStateChange(ev => {
  if (ev === 'PASSWORD_RECOVERY') { recovery = true; if (booted) location.reload(); }
  if (ev === 'SIGNED_OUT' && booted) location.reload();
});
(async () => {
  let g;
  try { g = await gate(); } catch (e) { console.error(e); africFx.splashOut(); return showAuth('login', 'Connexion impossible. Vérifiez votre réseau puis réessayez.'); }
  if (recovery) { africFx.splashOut(); return showAuth('reset'); }
  if (g.none) { africFx.splashOut(); return showAuth('login'); }
  if (g.denied) { africFx.splashOut(); return showAuth('login', 'Ce compte n’a pas accès à l’administration.'); }
  Object.assign(state, { role: g.role, perms: g.perms, email: g.email });
  booted = true; renderShell(); initSearch(); startRouter(); initBack(); initNotify(toast); africFx.splashOut(showGuide); startBadges();
  initPin().catch(console.error);
})();

// Filet de sécurité : une erreur inattendue n'écran blanc pas l'application, elle est signalée discrètement.
const toast = msg => { let t = document.getElementById('toast'); if (!t) { t = document.createElement('p'); t.id = 'toast'; t.setAttribute('role', 'alert'); document.body.append(t); } t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 5000); };
addEventListener('unhandledrejection', e => { console.error(e.reason); toast('Une action a échoué. Vérifiez votre connexion puis réessayez.'); });
addEventListener('offline', () => toast('Hors ligne : vos saisies seront envoyées au retour de la connexion.'));

// La barre d'onglets reste en bas de l'écran quand le clavier s'ouvre.
let fullH = innerHeight, fullW = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== fullW) { fullW = innerWidth; fullH = innerHeight; }
  fullH = Math.max(fullH, innerHeight);
  const typing = document.activeElement?.matches('input,textarea'), gap = fullH - innerHeight;
  document.querySelectorAll('#nav,#tabs').forEach(n => { n.style.marginBottom = typing && gap > 120 ? `-${gap}px` : ''; });
});
