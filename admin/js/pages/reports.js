import { saveOrShare, isCancel } from '../file-save.js';
import { sb } from '../supabase.js';
import { fcfa, when } from '../fmt.js';
import { esc, empty } from '../ui.js';
import { errMsg } from '../auth.js';
import { toast } from '../dialogs.js';

const STEP = 1000, MAX = 10000;
const day = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Niamey' });
// Lit toutes les pages d'une requête (1 000 lignes par appel, 10 000 au plus) : plus de coupure silencieuse.
async function all(make) {
  let out = [];
  for (let from = 0; from < MAX; from += STEP) {
    const { data, error } = await make().range(from, from + STEP - 1);
    if (error) throw error;
    out = out.concat(data || []);
    if ((data || []).length < STEP) return { rows: out, cut: false };
  }
  return { rows: out, cut: true };
}
// Données facultatives (droits du rôle) : une erreur ne bloque pas le rapport.
const soft = async make => { try { return await all(make); } catch (e) { console.warn(e); return null; } };

export default () => `<section class="mg-head"><div><h1 class="t">Ventes et statistiques</h1></div></section>
<div class="pub-toolbar"><select id="report-period" aria-label="Période"><option value="7">7 derniers jours</option><option value="30" selected>30 derniers jours</option><option value="90">90 derniers jours</option><option value="365">12 derniers mois</option></select><button class="pill" id="report-refresh" type="button">Actualiser</button><button class="pill" id="report-csv" type="button" disabled>Exporter CSV</button></div>
<div id="report-kpis" class="report-kpis"><p>Chargement des statistiques…</p></div><p class="report-note" id="report-note" hidden></p>
<section class="report-panel"><h2>Encaissements par jour</h2><div id="report-chart"></div></section>
<section class="report-panel"><h2>Les plus vendus</h2><div id="report-top"></div></section>
<section class="report-panel"><h2>Derniers encaissements validés</h2><div id="report-list"></div></section>`;

export async function mount() {
  const $ = id => document.getElementById(id);
  const kpis = $('report-kpis'), chart = $('report-chart'), list = $('report-list'), top = $('report-top'), period = $('report-period'), note = $('report-note'), csv = $('report-csv');
  if (!kpis) return;
  let payments = [], seq = 0;
  const kpi = (l, v) => `<article class="report-kpi"><small>${l}</small><b>${v}</b></article>`;
  const load = async () => {
    const id = ++seq; kpis.innerHTML = '<p>Actualisation…</p>'; csv.disabled = true; note.hidden = true;
    try {
      const days = Number(period.value), from = new Date(Date.now() - days * 86400000).toISOString(), fromDay = day(from);
      const [pay, ord, exp, pur, items] = await Promise.all([
        all(() => sb.from('payments').select('id,amount,method,paid_at,orders(number)').eq('status', 'validated').gte('paid_at', from).order('paid_at', { ascending: false }).order('id')),
        all(() => sb.from('orders').select('id').neq('status', 'cancelled').gte('created_at', from).order('id')),
        soft(() => sb.from('expenses').select('id,amount').gte('expense_date', fromDay).order('id')),
        soft(() => sb.from('purchases').select('id,total').eq('status', 'received').gte('purchase_date', fromDay).order('id')),
        soft(() => sb.from('order_items').select('id,label,quantity,line_total,orders!inner(status)').neq('orders.status', 'cancelled').gte('created_at', from).order('id'))
      ]);
      if (id !== seq || !kpis.isConnected) return;
      payments = pay.rows;
      const sum = payments.reduce((a, p) => a + Number(p.amount || 0), 0);
      const spent = exp ? exp.rows.reduce((a, x) => a + Number(x.amount || 0), 0) : null;
      const bought = pur ? pur.rows.reduce((a, x) => a + Number(x.total || 0), 0) : null;
      const net = spent == null && bought == null ? null : sum - (spent || 0) - (bought || 0);
      kpis.innerHTML = kpi('Encaissements validés', fcfa(sum)) + kpi('Commandes créées', ord.rows.length) + kpi('Paiements validés', payments.length) + kpi('Paiement moyen', fcfa(payments.length ? Math.round(sum / payments.length) : 0))
        + (spent == null ? '' : kpi('Dépenses', fcfa(spent))) + (bought == null ? '' : kpi('Achats reçus', fcfa(bought))) + (net == null ? '' : kpi('Résultat estimé', fcfa(net)));
      const cut = [pay, ord, exp, pur, items].some(x => x && x.cut);
      note.textContent = cut ? 'Période très chargée : seuls les 10 000 premiers enregistrements de certaines listes sont comptés. Choisissez une période plus courte pour des chiffres exacts.' : (net == null ? '' : 'Résultat estimé = encaissements − dépenses − achats reçus sur la période.');
      note.hidden = !note.textContent;
      const map = {};
      for (let i = days - 1; i >= 0; i--) map[day(Date.now() - i * 86400000)] = 0;
      payments.forEach(p => { const k = day(p.paid_at); if (k in map) map[k] += Number(p.amount || 0); });
      const entries = Object.entries(map), max = Math.max(1, ...entries.map(x => x[1]));
      chart.innerHTML = `<div class="report-bars">${entries.map(([d, v]) => `<div class="report-bar-wrap" title="${esc(d)} : ${fcfa(v)}"><i style="height:${Math.max(2, Math.round(v / max * 100))}%"></i></div>`).join('')}</div><div class="report-chart-foot"><span>${esc(entries[0]?.[0] || '')}</span><span>${esc(entries.at(-1)?.[0] || '')}</span></div>`;
      if (items) {
        const g = new Map();
        items.rows.forEach(x => { const a = g.get(x.label) || { q: 0, t: 0 }; a.q += Number(x.quantity || 0); a.t += Number(x.line_total || 0); g.set(x.label, a); });
        const best = [...g].sort((a, b) => b[1].t - a[1].t).slice(0, 5);
        top.innerHTML = best.length ? best.map(([l, a]) => `<div class="report-top"><span>${esc(l)} <small>× ${Number(a.q.toFixed(2))}</small></span><b>${fcfa(a.t)}</b></div>`).join('') : '<p class="sub">Aucune vente sur cette période.</p>';
      } else top.innerHTML = '<p class="sub">Non disponible avec votre rôle.</p>';
      list.innerHTML = payments.length ? payments.slice(0, 30).map(p => `<article class="it report-payment"><b>${fcfa(p.amount)}</b><small>${esc(p.method || '—')} · ${esc(p.orders?.number || 'Commande')} · ${when(p.paid_at)}</small></article>`).join('') : '<p class="sub">Aucun encaissement validé sur cette période.</p>';
      csv.disabled = !payments.length;
    } catch (e) { if (id !== seq) return; kpis.innerHTML = empty({ ic: 'chart', title: 'Statistiques indisponibles', text: errMsg(e) }); chart.innerHTML = list.innerHTML = top.innerHTML = ''; }
  };
  csv.onclick = async () => {
    const q = c => `"${String(c ?? '').replace(/"/g, '""')}"`;
    const text = '\ufeff' + [['Date', 'Commande', 'Méthode', 'Montant (FCFA)'], ...payments.map(p => [day(p.paid_at), p.orders?.number || '', p.method || '', p.amount])].map(r => r.map(q).join(';')).join('\n');
    const file = new File([text], `encaissements-${day(Date.now())}.csv`, { type: 'text/csv' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await saveOrShare(file, file.name); toast('Fichier CSV préparé.'); } catch (e) { if (!isCancel(e)) toast('Enregistrement impossible.'); }
  };
  $('report-refresh').onclick = load; period.onchange = load;
  await load();
}
