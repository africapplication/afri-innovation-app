// Fiches détail (devis, factures, paiements, clients) : même feuille que le détail d'une commande.
import { sb } from './supabase.js';
import { esc, icon } from './ui.js';
import { fcfa, num, when, ST } from './fmt.js';
import { ROW } from './actions.js';
import { can } from './state.js';
import { errMsg } from './auth.js';
import { toast } from './dialogs.js';
import { openOrder } from './pages/orders.js';
import { statusLabel } from './order-flow.js';

export const FICHE_KINDS = ['quotes', 'invoices', 'payments', 'clients'];
const PAY = { cash: 'Espèces', airtel_money: 'Airtel Money', flooz: 'Flooz', zcash: 'Z-Cash', cash_on_delivery: 'À la réception', cash_pickup: 'Au retrait en boutique' };
const BACK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const chip = st => `<span class="chip st-${esc(st)}"><i></i>${esc(ST[st] || st)}</span>`;
const ini = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const tel = p => String(p || '').replace(/[^\d+]/g, '');
const row = (a, b, cls = '') => `<div class="ol ${cls}"><span>${a}</span><b>${b}</b></div>`;
const sec = (ic, title, r, html, none, meta = '') => `<section class="od-card"><h3><i>${icon(ic)}</i>${title}${meta ? `<em>${meta}</em>` : ''}</h3>${r && r.error ? '<p class="od-none">Non accessible (droits ou connexion).</p>' : html || (none ? `<p class="od-none">${none}</p>` : '')}</section>`;
const hero = (label, amount, date, extra = '') => `<section class="od-hero"><div><small>${label}</small><strong>${amount}</strong><span>${date}</span></div>${extra}</section>`;
const person = (name, phone, extra = '') => `<section class="od-card od-client"><span class="oc-av lg">${esc(ini(name))}</span><div><b>${esc(name)}</b><small>${esc(phone || 'Téléphone non renseigné')}</small></div>${tel(phone).length >= 8 ? `<a class="od-round" href="tel:${esc(tel(phone))}" aria-label="Appeler">${icon('user')}</a>` : ''}${extra}</section>`;
const must = r => { if (r.error) throw r.error; return r.data; };

const KINDS = {
  quotes: {
    kicker: 'Devis',
    async load(id) {
      const [q, it] = await Promise.all([sb.from('quotes').select('*').eq('id', id).single(), sb.from('quote_items').select('label,description,quantity,unit_price,line_total').eq('quote_id', id).order('created_at')]);
      const o = must(q), p = o.client_id ? (await sb.from('profiles').select('full_name,phone').eq('id', o.client_id).maybeSingle()).data : null;
      const name = p?.full_name || o.customer_name || 'Client', phone = p?.phone || o.customer_phone || '';
      const items = it.data || [];
      return { row: o, title: esc(o.number), chip: chip(o.status), body:
        hero('Total du devis', o.total ? fcfa(o.total) : 'À chiffrer', when(o.created_at)) + person(name, phone) +
        (o.description ? `<section class="od-card"><h3><i>${icon('edit')}</i>Demande du client</h3><p class="od-note">${esc(o.description)}</p></section>` : '') +
        sec('bag', 'Articles', it, items.map(x => `<div class="od-item"><span class="q">${num(x.quantity)}×</span><div><b>${esc(x.label)}</b><small>${fcfa(x.unit_price)} l’unité${x.description ? ' · ' + esc(x.description) : ''}</small></div><strong>${fcfa(x.line_total)}</strong></div>`).join(''), 'Aucun article : le devis reste à chiffrer.', items.length ? String(items.length) : '') +
        (items.length ? `<section class="od-card od-sum">${row('Sous-total', fcfa(o.subtotal))}${o.discount ? row('Remise', '− ' + fcfa(o.discount), 'disc') : ''}${row('Livraison', o.delivery_fee ? fcfa(o.delivery_fee) : 'Gratuite')}${row('Total', fcfa(o.total), 'tot')}</section>` : '') +
        (o.converted_order_id ? `<section class="od-card"><h3><i>${icon('box')}</i>Commande liée</h3><button type="button" class="od-act" data-order="${esc(o.converted_order_id)}">Ouvrir la commande</button></section>` : '') };
    },
    acts: r => ['requested', 'validated'].includes(r.status) ? ROW.quotes.filter((a, i) => i === 0 || r.status === 'validated') : []
  },
  invoices: {
    kicker: 'Facture',
    async load(id) {
      const o = must(await sb.from('invoices').select('*').eq('id', id).single()), c = o.client_snapshot || {}, lines = Array.isArray(o.lines) ? o.lines : [];
      const ord = o.order_id ? await sb.from('orders').select('number,amount_paid,total').eq('id', o.order_id).maybeSingle() : null, od = ord?.data;
      const due = od ? Math.max(0, od.total - od.amount_paid) : 0;
      return { row: o, title: esc(o.number), chip: chip(o.status), body:
        hero('Total de la facture', fcfa(o.total), when(o.issue_date ? o.issue_date + 'T12:00:00Z' : o.created_at), od ? `<div class="od-pay ${due ? 'due' : 'ok'}"><b>${due ? 'Reste ' + fcfa(due) : 'Entièrement payée'}</b><small>${fcfa(od.amount_paid)} encaissé</small></div>` : '') +
        person(c.name || 'Client comptoir', c.phone) +
        sec('bag', 'Lignes', null, lines.map(x => `<div class="od-item"><span class="q">${num(x.quantity)}×</span><div><b>${esc(x.label)}</b><small>${fcfa(x.unit_price)} l’unité</small></div><strong>${fcfa(x.line_total)}</strong></div>`).join(''), 'Aucune ligne.', lines.length ? String(lines.length) : '') +
        `<section class="od-card od-sum">${row('Sous-total', fcfa(o.subtotal))}${o.discount ? row('Remise', '− ' + fcfa(o.discount), 'disc') : ''}${row('Livraison', o.delivery_fee ? fcfa(o.delivery_fee) : 'Gratuite')}${row('Total', fcfa(o.total), 'tot')}</section>` +
        (od ? `<section class="od-card"><h3><i>${icon('box')}</i>Commande liée</h3><button type="button" class="od-act" data-order="${esc(o.order_id)}">Ouvrir ${esc(od.number)}</button></section>` : '') +
        (o.notes ? `<section class="od-card"><h3><i>${icon('edit')}</i>Notes</h3><p class="od-note">${esc(o.notes)}</p></section>` : '') };
    },
    acts: () => ROW.invoices, anyRole: true
  },
  payments: {
    kicker: 'Paiement',
    async load(id) {
      const o = must(await sb.from('payments').select('*').eq('id', id).single());
      const ord = (await sb.from('orders').select('number,total,amount_paid,customer_name,profiles(full_name)').eq('id', o.order_id).maybeSingle()).data;
      return { row: o, title: fcfa(o.amount), chip: chip(o.status), body:
        hero('Montant', fcfa(o.amount), when(o.paid_at)) +
        `<section class="od-card od-sum">${row('Mode', esc(PAY[o.method] || o.method))}${row('Référence', esc(o.reference || 'Non renseignée'))}${o.note ? row('Note', esc(o.note)) : ''}${ord ? row('Client', esc(ord.profiles?.full_name || ord.customer_name || 'Client comptoir')) : ''}</section>` +
        (ord ? `<section class="od-card"><h3><i>${icon('box')}</i>Commande</h3>${row('Numéro', esc(ord.number))}${row('Reste à payer', fcfa(Math.max(0, ord.total - ord.amount_paid)))}<button type="button" class="od-act" data-order="${esc(o.order_id)}">Ouvrir la commande</button></section>` : '') };
    },
    acts: r => r.status === 'pending' ? ROW.payments : []
  },
  clients: {
    kicker: 'Client',
    async load(id) {
      const [p, os, qs] = await Promise.all([sb.from('profiles').select('id,full_name,phone,email,created_at').eq('id', id).single(),
        sb.from('orders').select('id,number,status,total,amount_paid,created_at,circuit,delivery_mode', { count: 'exact' }).eq('client_id', id).order('created_at', { ascending: false }).limit(10),
        sb.from('quotes').select('id', { count: 'exact', head: true }).eq('client_id', id)]);
      const c = must(p), orders = os.data || [];
      const all = os.error ? null : await sb.from('orders').select('total,amount_paid,status').eq('client_id', id).neq('status', 'cancelled').limit(2000);
      const sum = all?.data ? all.data.reduce((a, x) => ({ t: a.t + Number(x.total || 0), p: a.p + Number(x.amount_paid || 0) }), { t: 0, p: 0 }) : null;
      return { row: c, title: esc(c.full_name || c.email || 'Sans nom'), chip: '', body:
        person(c.full_name || c.email || 'Sans nom', c.phone, c.email ? `<a class="od-round" href="mailto:${esc(c.email)}" aria-label="Écrire un e-mail">${icon('bell')}</a>` : '') +
        `<section class="od-card od-sum">${c.email ? row('E-mail', esc(c.email)) : ''}${row('Client depuis', when(c.created_at))}${row('Commandes', os.error ? '—' : num(os.count || 0))}${row('Devis', qs.error ? '—' : num(qs.count || 0))}${sum ? row('Total commandé', fcfa(sum.t)) + row('Total encaissé', fcfa(sum.p)) + row('Reste à payer', fcfa(Math.max(0, sum.t - sum.p)), 'tot') : ''}</section>` +
        sec('box', 'Dernières commandes', os, orders.map(x => `<button type="button" class="od-pm od-link" data-order="${esc(x.id)}"><i>${icon('box')}</i><div><b>${esc(x.number)}</b><small>${esc(statusLabel(x, x.status, ST))} · ${when(x.created_at)}</small></div><strong>${fcfa(x.total)}</strong></button>`).join(''), 'Aucune commande.', os.count > 10 ? `10 sur ${num(os.count)}` : '') };
    },
    acts: () => []
  }
};

export async function openFiche(kind, id, reload = () => {}) {
  const K = KINDS[kind]; if (!K || !id) return;
  const d = document.createElement('dialog'); d.className = 'od';
  const bar = (t, extra = '') => `<header class="od-bar"><i class="grab"></i><button type="button" class="od-back" data-close aria-label="Retour">${BACK}</button><div class="od-ttl"><small>${K.kicker}</small><h2>${t}</h2></div>${extra}</header>`;
  d.innerHTML = bar('Chargement…') + '<div class="od-body"><div class="od-sk"></div><div class="od-sk"></div><div class="od-sk s"></div></div>';
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  d.onclick = e => {
    if (e.target.closest('[data-close]') || e.target === d) return d.close();
    const o = e.target.closest('[data-order]'); if (o) { d.close(); openOrder(o.dataset.order, reload); }
  };
  const draw = async () => {
    const f = await K.load(id);
    const acts = (K.anyRole || can(kind, 'write')) ? K.acts(f.row) : [];
    d.innerHTML = bar(f.title, f.chip) + `<div class="od-body">${f.body}</div>` + (acts.length ? `<footer class="od-dock">${acts.map((a, n) => `<button type="button" class="od-act" data-a="${n}">${esc(a[0])}</button>`).join('')}</footer>` : '');
    d.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      try { await acts[b.dataset.a][1](f.row, async () => { await draw(); reload(); }); } catch (e) { console.error(e); toast(errMsg(e)); }
    });
  };
  try { await draw(); } catch (e) { console.error(e); d.innerHTML = bar('Erreur') + `<div class="od-body"><p role="alert" class="od-err">${esc(errMsg(e))}</p></div>`; }
}
