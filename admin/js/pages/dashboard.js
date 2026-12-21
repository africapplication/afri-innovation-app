import { KPIS } from '../config.js';
import { icon, esc } from '../ui.js';
import { sb } from '../supabase.js';
import { fcfa, num } from '../fmt.js';
import { can } from '../state.js';
import { toast } from '../dialogs.js';
import { errMsg } from '../auth.js';
const ENT = { orders: 'Commande', quotes: 'Devis', invoices: 'Facture', payments: 'Paiement', products: 'Produit', services: 'Service', stock_movements: 'Stock', purchases: 'Achat', expenses: 'Dépense', deliveries: 'Livraison', promotions: 'Promotion', creative_projects: 'Création', admins: 'Équipe', settings: 'Paramètre' };
const ACT = { insert: 'créé', update: 'modifié', delete: 'supprimé' };
const KEY = { today: 'orders_today', pending: 'orders_pending', done: 'orders_done', clients: 'clients', products: 'products_available', low: 'low_stock' };
// Raccourcis : [module, libellé, icône, action]. « new » ouvre directement la fenêtre de création ; sinon un simple lien.
const SHORT = [['orders', 'Nouvelle commande', 'plus', 'new'], ['quotes', 'Nouveau devis', 'doc', 'new'], ['expenses', 'Nouvelle dépense', 'coin', 'new'], ['payments', 'Paiements à vérifier', 'wallet', 'link'], ['reports', 'Rapports', 'chart', 'link']];
const shortcuts = () => {
  const items = SHORT.filter(([m, , , k]) => can(m, k === 'new' ? 'write' : 'read'));
  return items.length ? `<nav class="quick" aria-label="Raccourcis">${items.map(([m, l, ic, k]) => k === 'new' ? `<button type="button" data-new="${m}">${icon(ic)}<span>${l}</span></button>` : `<a href="#/${m}">${icon(ic)}<span>${l}</span></a>`).join('')}</nav>` : '';
};
export default () => `<h1 class="t">Tableau de bord</h1>
<a class="hero" href="#/payments"><span>Chiffre d’affaires du mois</span><b id="rev">— FCFA</b><small id="revt"></small>${icon('chev')}</a>
${shortcuts()}
<div id="alerts"></div>
<div class="rail">${KPIS.filter(k => k[0] !== 'revenue').map(([id, l, ic, to]) => `<a class="kc" href="#/${to}"><i>${icon(ic)}</i><span>${l}<b data-k="${KEY[id]}">—</b></span></a>`).join('')}</div>
<p class="sec">Encaissements des 30 derniers jours</p><div id="bars"></div>
<p class="sec">Dernières activités</p><div id="act"></div>`;
const plur = (n, one, many) => `${num(n)} ${n > 1 ? many : one}`;
const alertsHtml = d => {
  const out = [], add = (to, title, text) => out.push(`<a class="al" href="#/${to}"><b>${esc(title)}</b><small>${esc(text)}</small></a>`);
  if (d.low_stock > 0) add('products', plur(d.low_stock, 'produit en stock faible', 'produits en stock faible'), (d.low_stock_items || []).map(p => `${p.name} (${num(p.qty)})`).join(', ') || 'Voir les produits');
  const w = d.payments_waiting;
  if (w && w.count > 0) add('payments', plur(w.count, 'paiement en attente', 'paiements en attente'), fcfa(w.total) + ' à vérifier');
  const todo = d.orders_todo ?? d.orders_pending;
  if (todo > 0) add('orders/todo', plur(todo, 'commande à traiter', 'commandes à traiter'), 'En attente ou confirmées');
  return out.length ? `<p class="sec">À traiter</p>${out.join('')}` : '';
};
const FEM = new Set(['orders', 'invoices', 'expenses', 'deliveries']);
const IC = { orders: 'box', quotes: 'doc', invoices: 'doc', payments: 'wallet', products: 'bag', stock_movements: 'box', purchases: 'bag', expenses: 'wallet', deliveries: 'truck' };
const fmtDay = d => new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Niamey' });
const hour = d => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Niamey' });
const actHtml = (x, i, all) => {
  const d = x.details || {}, qty = x.qty == null ? '' : x.entity === 'stock_movements' ? (x.qty > 0 ? '+' : '') + num(x.qty) : num(x.qty) + (x.qty > 1 ? ' articles' : ' article');
  const act = (ACT[x.action] || x.action) + (FEM.has(x.entity) && ACT[x.action] ? 'e' : '');
  // Sans le SQL du lot 2, seuls le libellé et l'heure s'affichent.
  const title = [`${ENT[x.entity] || x.entity} ${act}`, d.label || x.name].filter(Boolean).join(' · ');
  const info = [x.name !== d.label && d.label ? x.name : '', qty, x.amount > 0 ? fcfa(x.amount) : '', x.author].filter(Boolean).join(' · ');
  const day = fmtDay(x.created_at), head = i && fmtDay(all[i - 1].created_at) === day ? '' : `<p class="day">${esc(day)}</p>`;
  return `${head}<div class="ac"><i>${icon(IC[x.entity] || 'grid')}</i><div><b>${esc(title)}</b>${info ? `<small>${esc(info)}</small>` : ''}</div><time>${hour(x.created_at)}</time></div>`;
};
export async function mount() {
  document.querySelector('.quick')?.addEventListener('click', async e => {
    const b = e.target.closest('[data-new]'); if (!b) return;
    try { const { NEW } = await import('../actions.js'); await NEW[b.dataset.new][1](() => dispatchEvent(new HashChangeEvent('hashchange'))); }
    catch (err) { console.error(err); toast(errMsg(err)); }
  });
  const { data, error } = await sb.rpc('admin_dashboard');
  if (!document.getElementById('rev')) return;
  if (error || !data) { console.error(error); document.getElementById('revt').textContent = 'Indicateurs indisponibles. Vérifiez votre connexion.'; return; }
  document.getElementById('rev').textContent = data.revenue_month == null ? '—' : fcfa(data.revenue_month);
  document.getElementById('revt').textContent = data.revenue_total == null ? 'Paiements non accessibles avec votre rôle.' : 'Total encaissé depuis le début : ' + fcfa(data.revenue_total);
  document.querySelectorAll('[data-k]').forEach(b => { b.textContent = num(data[b.dataset.k]); });
  const byDay = new Map((data.sales_30d || []).map(x => [String(x.day).slice(0, 10), Number(x.total) || 0]));
  const s = Array.from({ length: 30 }, (_, i) => { const day = new Date(Date.now() - (29 - i) * 864e5).toLocaleDateString('en-CA', { timeZone: 'Africa/Niamey' }); return { day, total: byDay.get(day) || 0 }; });
  const max = Math.max(1, ...s.map(x => x.total)), sum = s.reduce((t, x) => t + x.total, 0);
  document.getElementById('bars').innerHTML = sum ? `<div class="chart"><b>${fcfa(sum)}</b><small>encaissés sur la période</small><div class="bars" role="img" aria-label="Encaissements par jour">${s.map(x => `<i style="height:${Math.round(x.total / max * 100)}%" title="${esc(x.day)} : ${fcfa(x.total)}"></i>`).join('')}</div><footer><span>Il y a 30 jours</span><span>Aujourd’hui</span></footer></div>` : '<p class="sub">Le graphique apparaîtra avec le premier encaissement.</p>';
  const a = data.recent_activity || [];
  document.getElementById('act').innerHTML = a.length ? a.map(actHtml).join('') : '<p class="sub">Aucune activité pour le moment.</p>';
  document.getElementById('alerts').innerHTML = alertsHtml(data);
}
