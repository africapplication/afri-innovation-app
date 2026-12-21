// Pastilles « à traiter » sur les onglets du bas : commandes à traiter, paiements à vérifier, devis demandés.
import { sb } from './supabase.js';
import { can } from './state.js';
const SOURCES = {
  orders: () => sb.from('orders').select('id', { count: 'exact', head: true }).in('status', ['pending', 'confirmed']),
  payments: () => sb.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
  quotes: () => sb.from('quotes').select('id', { count: 'exact', head: true }).eq('status', 'requested')
};
const WHAT = { orders: 'à traiter', payments: 'à vérifier', quotes: 'à chiffrer' };
let busy = false, last = 0;
export async function refreshBadges(force) {
  if (busy || (!force && Date.now() - last < 5000)) return;
  const tabs = [...document.querySelectorAll('#tabs a[data-r]')].filter(a => SOURCES[a.dataset.r] && can(a.dataset.r));
  if (!tabs.length) return;
  busy = true; last = Date.now();
  try {
    const res = await Promise.all(tabs.map(a => SOURCES[a.dataset.r]()));
    tabs.forEach((a, i) => {
      if (res[i].error) return;   // en cas d'erreur (hors ligne…), on garde la dernière valeur affichée
      const n = res[i].count || 0, b = a.querySelector('.tb');
      if (!b) return;
      b.hidden = n === 0; b.textContent = n > 99 ? '99+' : String(n);
      a.setAttribute('aria-label', n ? `${a.dataset.l}, ${n} ${WHAT[a.dataset.r]}` : a.dataset.l);
    });
  } catch (e) { console.error(e); } finally { busy = false; }
}
export function startBadges() {
  refreshBadges(true);
  addEventListener('hashchange', () => refreshBadges());
  addEventListener('online', () => refreshBadges(true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBadges(); });
  setInterval(() => { if (!document.hidden) refreshBadges(true); }, 90000);
}
