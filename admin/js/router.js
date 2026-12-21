import { ALL } from './config.js';
import { setActive } from './components/shell.js';
import { empty } from './ui.js';
import { can } from './state.js';
const view = () => document.getElementById('view');
async function render() {
  const n = location.hash.replace(/^#\/?/, '').split('/')[0] || 'dashboard';
  const route = ALL.some(m => m[0] === n) ? n : 'dashboard';
  if (!can(route)) { view().innerHTML = empty({ ic: 'shield', title: 'Accès non autorisé', text: 'Votre rôle ne permet pas d’ouvrir ce module.', href: '#/dashboard', label: 'Retour au tableau de bord' }); setActive(route); return; }
  try {
    const mod = await import(route === 'dashboard' ? './pages/dashboard.js' : route === 'media' ? './pages/media.js' : route === 'publications' ? './pages/publications.js' : route === 'reports' ? './pages/reports.js' : route === 'orders' ? './pages/orders.js' : route === 'products' ? './pages/products.js' : route === 'notifications' ? './pages/notifications.js' : './pages/module.js');
    window.africFx?.pageTop();                              // retour en haut AVANT d'afficher la page : pas de défilement visible
    view().innerHTML = mod.default(route);
    if (route === 'dashboard') document.title = 'Tableau de bord — Administration';
    if (mod.mount) Promise.resolve(mod.mount(route)).catch(e => { console.error(e); if (view().isConnected) view().insertAdjacentHTML('beforeend', '<p class="er" role="alert">Chargement incomplet. Vérifiez votre connexion puis actualisez la page.</p>'); });
  } catch (e) { console.error(e); view().innerHTML = empty({ ic: 'bell', title: 'Chargement impossible', text: 'Vérifiez votre connexion puis réessayez.', href: '#/dashboard', label: 'Retour' }); }
  setActive(route); window.africFx?.pageTop(); view().focus({ preventScroll: true }); window.africFx?.pageIn();
}
export const startRouter = () => { addEventListener('hashchange', render); return render(); };
