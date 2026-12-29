import { sb } from '../supabase.js';
import { esc, icon } from '../ui.js';
import { fcfa, num, when, ST } from '../fmt.js';
import { ROW, NEW } from '../actions.js';
import { can } from '../state.js';
import { errMsg } from '../auth.js';
import { toast } from '../dialogs.js';
import { isShop, shopSteps, shopIndex, shortLabel, statusLabel } from '../order-flow.js';

const PAGE = 20, SEL = 'id,number,status,total,amount_paid,client_id,customer_name,customer_phone,delivery_mode,circuit,created_at,profiles(full_name,phone)';
const F = { status: '', from: '', to: '', q: '' };
const name = o => o.profiles?.full_name || o.customer_name || 'Client comptoir';
const PAY = { cash: 'Espèces', airtel_money: 'Airtel Money', flooz: 'Flooz', zcash: 'Z-Cash', cash_on_delivery: 'À la réception', cash_pickup: 'Au retrait en boutique' };
const PST = { pending: 'En vérification', validated: 'Validé', rejected: 'Refusé' };

const STEPS = ['pending', 'confirmed', 'in_production', 'ready', 'delivered'];
const MIC = { cash: 'coin', airtel_money: 'wallet', flooz: 'wallet', zcash: 'wallet', cash_on_delivery: 'truck', cash_pickup: 'store' };
const ini = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
// Dans la liste, libellé court pour la boutique (le libellé complet figure dans le détail).
const chip = (o, short) => `<span class="chip st-${esc(o.status)}"><i></i>${esc(short && isShop(o) && ['ready', 'shipping', 'delivered'].includes(o.status) ? shortLabel(o, o.status) : statusLabel(o, o.status, ST))}</span>`;
const addressText = a => !a || typeof a === 'string' ? a || '' : [a.recipient, a.phone, a.neighborhood, a.city, a.details].filter(Boolean).join(', ');
const paidPct = o => o.total > 0 ? Math.min(100, Math.round(o.amount_paid / o.total * 100)) : 100;
let rows = [], total = 0, seq = 0;

export const waLink = o => {
  let p = String(o.profiles?.phone || o.customer_phone || '').replace(/\D/g, '').replace(/^00/, '');
  if (p.length === 8) p = '227' + p;
  if (p.length < 10) return '';
  const msg = `Bonjour ${name(o)}, votre commande ${o.number} chez AFRIC Innovation est : ${statusLabel(o, o.status, ST)}. Total : ${fcfa(o.total)}. Reste à payer : ${fcfa(Math.max(0, o.total - o.amount_paid))}. Merci !`;
  return `https://wa.me/${p}?text=${encodeURIComponent(msg)}`;
};

export default () => {
  document.title = 'Commandes — Administration';
  const opts = [['', 'Tous les statuts'], ['todo', 'À traiter'], ['progress', 'En cours'], ...['pending', 'confirmed', 'in_production', 'ready', 'shipping', 'delivered', 'cancelled'].map(s => [s, s === 'delivered' ? 'Livrée / récupérée' : ST[s]])];
  const chips = [['', 'Toutes'], ['todo', 'À traiter'], ['progress', 'En cours'], ['delivered', 'Terminées']];
  return `<h1 class="t">Commandes</h1>
<nav class="order-quick" id="orderQuick" aria-label="Filtres rapides">${chips.map(([v, l], i) => `<button type="button" data-qfilter="${v}"${i ? '' : ' class="active"'}>${l}<em data-n="${v || 'all'}"></em></button>`).join('')}</nav>
<div class="of"><label class="sbar">${icon('search')}<input id="oq" type="search" placeholder="Numéro, client, téléphone" aria-label="Rechercher une commande" value="${esc(F.q)}" autocomplete="off"><button type="button" class="sbar-x" aria-label="Effacer la recherche">×</button></label>
<details class="of-more"${F.from || F.to ? ' open' : ''}><summary>Plus de filtres</summary><div class="of-grid"><select id="os" aria-label="Statut">${opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
<label>Du<input id="od1" type="date" value="${F.from}"></label><label>Au<input id="od2" type="date" value="${F.to}"></label></div></details></div>
<p class="sub" id="oc" aria-live="polite"></p><div class="list" id="ol"></div>
<button type="button" class="ghost" id="om" hidden>Charger plus</button>`;
};

async function query(offset) {
  let r = sb.from('orders').select(SEL, { count: 'exact' });
  if (F.status === 'todo') r = r.in('status', ['pending', 'confirmed']); else if (F.status === 'progress') r = r.in('status', ['in_production', 'ready', 'shipping']); else if (F.status === 'delivered') r = r.eq('status', 'delivered'); else if (F.status) r = r.eq('status', F.status);
  if (F.from) r = r.gte('created_at', F.from + 'T00:00:00+01:00');
  if (F.to) r = r.lte('created_at', F.to + 'T23:59:59.999+01:00');
  const s = F.q.replace(/[,()"'\\%*]/g, ' ').trim();
  if (s) {
    const { data: p } = await sb.from('profiles').select('id').or(`full_name.ilike.%${s}%,phone.ilike.%${s}%`).limit(50);
    const or = ['number', 'customer_name', 'customer_phone'].map(c => `${c}.ilike.%${s}%`);
    if (p?.length) or.push(`client_id.in.(${p.map(x => x.id).join(',')})`);
    r = r.or(or.join(','));
  }
  return r.order('created_at', { ascending: false }).order('id').range(offset, offset + PAGE - 1);
}

export async function mount() {
  const $ = id => document.getElementById(id), list = $('ol'), more = $('om');
  const refreshCounts = async () => {
    const q = f => { let r = sb.from('orders').select('id', { count: 'exact', head: true }); return f ? f(r) : r; };
    const res = await Promise.all([q(), q(r => r.in('status', ['pending', 'confirmed'])), q(r => r.in('status', ['in_production', 'ready', 'shipping'])), q(r => r.eq('status', 'delivered'))]);
    ['all', 'todo', 'progress', 'delivered'].forEach((k, i) => { const el = document.querySelector(`#orderQuick [data-n="${k}"]`); if (el) el.textContent = res[i].error ? '' : num(res[i].count || 0); });
  };
  if (location.hash === '#/orders/todo') { F.status = 'todo'; history.replaceState(history.state, '', '#/orders'); }
  $('os').value = F.status;
  const quick = document.getElementById('orderQuick');
  const syncQuick = () => quick?.querySelectorAll('[data-qfilter]').forEach(b => b.classList.toggle('active', b.dataset.qfilter === F.status));
  quick?.addEventListener('click', e => { const b=e.target.closest('[data-qfilter]'); if(!b) return; F.status=b.dataset.qfilter; $('os').value=F.status; syncQuick(); load(); });
  const load = async (append = false) => {
    const mine = ++seq; more.disabled = true;
    const { data, error, count } = await query(append ? rows.length : 0);
    if (mine !== seq || !list.isConnected) return;
    more.disabled = false;
    if (error) { console.error(error); $('oc').textContent = 'Commandes non chargées : ' + errMsg(error); return; }
    rows = append ? rows.concat(data) : data; total = count ?? rows.length;
    $('oc').textContent = total ? '' : 'Aucune commande ne correspond à ces filtres.';
    list.innerHTML = rows.map(o => { const pc = paidPct(o), due = Math.max(0, o.total - o.amount_paid);
      return `<button type="button" class="it or oc has-st st-${esc(o.status)}" data-id="${esc(o.id)}"><span class="oc-av">${esc(ini(name(o)))}</span>
<span class="oc-main"><span class="oc-top"><b>${esc(name(o))}</b></span><span class="oc-name">${esc(o.number)} · ${when(o.created_at)}</span>
<span class="oc-meter" aria-hidden="true"><i style="width:${pc}%"></i></span>
<small>${due ? `Reste ${fcfa(due)}` : 'Payée'}</small></span>
<span class="oc-amt"><b class="amt">${fcfa(o.total)}</b>${chip(o, true)}</span></button>`; }).join('');
    more.hidden = rows.length >= total;
    syncQuick();
  };
  let t;
  $('oq').oninput = e => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; load(); }, 350); };
  for (const [id, k] of [['os', 'status'], ['od1', 'from'], ['od2', 'to']]) $(id).onchange = e => { F[k] = e.target.value; load(); };
  more.onclick = () => load(true);
  list.onclick = e => { const b = e.target.closest('[data-id]'); if (b) detail(b.dataset.id, reloadAll); };
  const reloadAll = () => { load(); refreshCounts(); };
  if (NEW.orders && can('orders', 'write')) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pill mg-create'; b.innerHTML = icon('plus') + '<span>' + esc(NEW.orders[0]) + '</span>';
    b.onclick = async () => { try { await NEW.orders[1](reloadAll); } catch (e) { toast(errMsg(e)); } };
    $('orderQuick').before(b);
  }
  await Promise.all([load(), refreshCounts()]);
}

export const openOrder = (id, reload = () => {}) => detail(id, reload);

async function detail(id, reload) {
  const d = document.createElement('dialog'); d.className = 'od';
  const BACK = '<button type="button" class="od-back" data-close aria-label="Retour"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>';
  const bar = (t, extra = '') => `<header class="od-bar"><i class="grab"></i>${BACK}<div class="od-ttl"><small>Commande</small><h2>${t}</h2></div>${extra}</header>`;
  d.innerHTML = bar('Chargement…') + '<div class="od-body"><div class="od-sk"></div><div class="od-sk"></div><div class="od-sk s"></div></div>';
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
  d.onclick = e => { if (e.target.closest('[data-close]') || e.target === d) d.close(); };
  // Glisser l’en-tête vers le bas pour fermer (geste habituel des feuilles mobiles).
  let y0 = null, dy = 0;
  d.addEventListener('touchstart', e => { if (e.target.closest('.od-bar')) { y0 = e.touches[0].clientY; dy = 0; d.style.transition = 'none'; } }, { passive: true });
  d.addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); d.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const rel = () => { if (y0 === null) return; y0 = null; d.style.transition = ''; if (dy > 110) { navigator.vibrate?.(10); d.close(); } else d.style.transform = ''; };
  d.addEventListener('touchend', rel); d.addEventListener('touchcancel', rel);
  const draw = async () => {
    const res = await Promise.all([
      sb.from('orders').select(SEL + ',subtotal,discount,delivery_fee,delivery_address,requested_payment_method,notes').eq('id', id).single(),
      sb.from('order_items').select('label,quantity,unit_price,line_total,note').eq('order_id', id).order('created_at'),
      sb.from('payments').select('amount,method,status,reference,created_at').eq('order_id', id).order('created_at'),
      sb.from('deliveries').select('status,address,phone,courier_name,scheduled_at').eq('order_id', id),
      sb.from('order_status_history').select('to_status,changed_by,created_at').eq('order_id', id).order('created_at')
    ]);
    if (res[0].error) { d.innerHTML = bar('Erreur') + `<div class="od-body"><p role="alert" class="od-err">Commande non chargée : ${esc(errMsg(res[0].error))}</p></div>`; return; }
    const [o, items, pays, dels, hist] = res.map(r => r.data);
    const ids = [...new Set((hist || []).map(h => h.changed_by).filter(Boolean))];
    const who = ids.length ? (await sb.from('profiles').select('id,full_name,email').in('id', ids)).data || [] : [];
    // Une section refusée par le rôle le dit, au lieu de paraître vide.
    const sec = (ic, title, r, html, none, meta = '') => `<section class="od-card"><h3><i>${icon(ic)}</i>${title}${meta ? `<em>${meta}</em>` : ''}</h3>${r.error ? '<p class="od-none">Non accessible (droits ou connexion).</p>' : html || (none ? `<p class="od-none">${none}</p>` : '')}</section>`;
    const row = (a, b, cls = '') => `<div class="ol ${cls}"><span>${a}</span><b>${b}</b></div>`;
    const due = Math.max(0, o.total - o.amount_paid), pc = paidPct(o), wa = waLink(o), phone = o.profiles?.phone || o.customer_phone || '';
    const tel = String(phone).replace(/[^\d+]/g, '');
    const steps = isShop(o) ? shopSteps(o) : STEPS, idx = isShop(o) ? shopIndex(o) : STEPS.indexOf(o.status), cancelled = o.status === 'cancelled';
    const stepper = cancelled ? '<p class="od-cancel">Cette commande a été annulée.</p>' :
      `<ol class="od-steps" aria-label="Progression de la commande">${steps.map((k, n) => `<li class="${n < idx ? 'done' : ''}${n === idx ? ' now' : ''}"><i>${n < idx ? icon('check') : n + 1}</i><span>${esc(isShop(o) ? shortLabel(o, k) : ST[k])}</span></li>`).join('')}</ol>`;
    const acts = can('orders', 'write') ? ROW.orders.map((a, n) => `<button type="button" class="od-act" data-a="${n}">${esc(a[0])}</button>`).join('') : '';
    d.innerHTML = bar(esc(o.number), chip(o)) + `<div class="od-body">
<section class="od-hero"><div><small>Total de la commande</small><strong>${fcfa(o.total)}</strong><span>${when(o.created_at)}</span></div>
<div class="od-pay ${due ? 'due' : 'ok'}"><b>${due ? 'Reste ' + fcfa(due) : 'Entièrement payée'}</b><span class="od-meter"><i style="width:${pc}%"></i></span><small>${fcfa(o.amount_paid)} encaissé · ${pc} %</small></div></section>
${stepper}
<section class="od-card od-client"><span class="oc-av lg">${esc(ini(name(o)))}</span><div><b>${esc(name(o))}</b><small>${esc(phone || 'Téléphone non renseigné')}</small></div>
${tel.length >= 8 ? `<a class="od-round" href="tel:${esc(tel)}" aria-label="Appeler">${icon('user')}</a>` : ''}${wa ? `<a class="od-round wa" href="${wa}" target="_blank" rel="noopener" aria-label="Prévenir sur WhatsApp">${icon('bell')}</a>` : ''}</section>
${sec('bag', 'Articles', res[1], (items || []).map(x => `<div class="od-item"><span class="q">${num(x.quantity)}×</span><div><b>${esc(x.label)}</b><small>${fcfa(x.unit_price)} l’unité${x.note ? ' · ' + esc(x.note) : ''}</small></div><strong>${fcfa(x.line_total)}</strong></div>`).join(''), 'Aucun article.', (items || []).length ? String((items || []).length) : '')}
<section class="od-card od-sum">${row('Sous-total', fcfa(o.subtotal))}${o.discount ? row('Remise', '− ' + fcfa(o.discount), 'disc') : ''}${row('Livraison', o.delivery_fee ? fcfa(o.delivery_fee) : (o.delivery_mode === 'delivery' ? 'À fixer' : '—'))}${row('Total', fcfa(o.total), 'tot')}</section>
${sec('wallet', 'Paiements', res[2], (pays || []).map(p => `<div class="od-pm"><i>${icon(MIC[p.method] || 'wallet')}</i><div><b>${esc(PAY[p.method] || p.method)}</b><small>${esc(PST[p.status] || p.status)}${p.reference ? ' · Réf. ' + esc(p.reference) : ''}</small></div><strong>${fcfa(p.amount)}</strong></div>`).join(''), 'Aucun paiement.')}
${sec('truck', 'Livraison', res[3], `<div class="od-pm"><i>${icon(o.delivery_mode === 'delivery' ? 'truck' : 'store')}</i><div><b>${o.delivery_mode === 'delivery' ? 'Livraison à domicile' : 'Retrait en boutique'}</b>${o.delivery_mode === 'delivery' ? `<small>${esc(addressText(o.delivery_address) || 'Adresse non renseignée')}</small>` : ''}</div></div>` + (dels || []).map(x => `<div class="od-pm"><i>${icon('user')}</i><div><b>${esc(x.courier_name || 'Livreur à affecter')}</b><small>${esc(ST[x.status] || x.status)} ${esc(x.phone || '')}</small></div></div>`).join(''), '')}
${sec('doc', 'Historique', res[4], (hist || []).length ? `<ol class="od-tl">${hist.map((h, n) => { const a = who.find(w => w.id === h.changed_by); return `<li class="${n === hist.length - 1 ? 'last' : ''}"><i></i><div><b>${esc(statusLabel(o, h.to_status, ST))}</b><small>${esc([a?.full_name || a?.email, when(h.created_at)].filter(Boolean).join(' · '))}</small></div></li>`; }).reverse().join('')}</ol>` : '', 'Aucun historique.')}
${o.notes ? `<section class="od-card"><h3><i>${icon('edit')}</i>Instructions</h3><p class="od-note">${esc(o.notes)}</p></section>` : ''}
</div>
${acts || wa ? `<footer class="od-dock">${acts}${wa ? `<a class="od-act wa" href="${wa}" target="_blank" rel="noopener">${icon('bell')}WhatsApp</a>` : ''}</footer>` : ''}`;
    d.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      try { await ROW.orders[b.dataset.a][1](o, async () => { await draw(); reload(); }); }
      catch (e) { console.error(e); toast(errMsg(e)); }
    });
  };
  try { await draw(); } catch (e) { console.error(e); d.innerHTML = bar('Erreur') + `<div class="od-body"><p role="alert" class="od-err">${esc(errMsg(e))}</p></div>`; }
}
