import { empty, searchBar } from '../components/page.js';
import { esc } from '../ui.js';
import { sb } from '../supabase.js';
import { user, errMsg } from '../auth.js';
import { q, fcfa, when } from '../data.js';
import { bar, swipeClose } from '../sheet.js';
import { printOrder } from '../order-pdf.js';
import { isCancel } from '../file-save.js';
import { isShop, isDelivery, shopSteps, shopIndex, shortLabel, statusLabel } from '../order-flow.js';

const ST = {
  pending:'En attente', confirmed:'Confirmée', in_production:'En préparation',
  ready:'Prête', shipping:'En cours de livraison', delivered:'Livrée', cancelled:'Annulée',
  requested:'En attente', validated:'Validé', rejected:'Refusé',
  converted:'Transformé en commande', expired:'Expiré'
};
const QST_HELP = {
  requested:'Notre équipe prépare votre tarif.', validated:'Votre devis est chiffré. Confirmez-le pour lancer la commande.',
  converted:'Devis accepté et transformé en commande.', rejected:'Ce devis n’a pas été retenu.', expired:'Ce devis a expiré.'
};
const STEPS = ['confirmed','in_production','ready','delivered'];
const STEP_LABELS = ['Commande confirmée','Préparation en cours','Prête à être expédiée','Commande livrée'];
const STATUS_HELP = {
  pending:'Votre commande attend sa confirmation.',
  confirmed:'Votre commande est confirmée et prise en charge.',
  in_production:'Votre commande est en cours de préparation.',
  ready:'Votre commande est prête pour le retrait ou l’expédition.',
  delivered:'Votre commande a été livrée. Merci pour votre confiance.',
  cancelled:'Cette commande a été annulée.'
};
// Textes d'accompagnement propres à la boutique (les services gardent STATUS_HELP).
const shopHelp = o => ({
  pending:'Commande reçue. Elle attend la confirmation de la boutique.',
  confirmed:'Votre commande est confirmée.',
  in_production:'La boutique prépare vos articles.',
  ready:isDelivery(o) ? 'Votre commande est préparée, elle sera bientôt expédiée.' : 'Votre commande est prête : vous pouvez venir la récupérer à la boutique.',
  shipping:'Votre commande est en cours de livraison.',
  delivered:isDelivery(o) ? 'Votre commande a été livrée. Merci pour votre confiance.' : 'Vous avez récupéré votre commande. Merci pour votre confiance.',
  cancelled:STATUS_HELP.cancelled
})[o.status];
const helpFor = o => (isShop(o) ? shopHelp(o) : STATUS_HELP[o.status]);
const money = n => fcfa(Number(n || 0));
const dateShort = value => {
  try { return new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value)); }
  catch { return when(value); }
};
const ACTIVE = ['pending','confirmed','in_production','ready','shipping'];
const isActive = o => ACTIVE.includes(o.status);
const ago = value => {
  const t = new Date(value).getTime(); if (!t) return '';
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 1) return 'à l’instant'; if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60); if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24); return d < 8 ? `il y a ${d} j` : `le ${dateShort(value)}`;
};
const SHORT = { converted:'Commandé', in_production:'En préparation' };
const badge = (status, order) => `<span class="ord-status ${esc(status)}"><i></i>${esc(isShop(order) ? statusLabel(order, status, ST) : SHORT[status] || ST[status] || status)}</span>`;
const TRK_ICON = {
  pending:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  confirmed:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/></svg>',
  shipping:'<svg viewBox="0 0 24 24"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/></svg>',
  in_production:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>',
  ready:'<svg viewBox="0 0 24 24"><path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/></svg>',
  delivered:'<svg viewBox="0 0 24 24"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/></svg>',
  cancelled:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg>',
  quote:'<svg viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/></svg>'
};
const QSTEPS = ['requested','validated','converted'];
const QSTEP_LABELS = ['Demande','Chiffré','Commande'];
const stepper = (labels, cur, done, closedNote) => {
  const i = Math.max(0, Math.min(cur, labels.length - 1));
  const next = done ? '' : labels[cur < 0 ? 0 : i + 1];
  return `<div class="stp" role="img" aria-label="${esc(closedNote)} : ${esc(labels[i])}, étape ${i + 1} sur ${labels.length}"><div class="stp-bar">${labels.map((l, n) => `<i class="${n < cur || (done && n === cur) ? 'on' : n === cur ? 'now' : ''}"></i>`).join('')}</div><div class="stp-text"><span>Étape ${i + 1} sur ${labels.length}</span><span>${next ? `Ensuite : ${esc(next)}` : 'Terminé'}</span></div></div>`;
};
const progress = o => {
  const status = o.status;
  if (status === 'cancelled') return `<div class="trk-closed">Commande annulée</div>`;
  if (isShop(o)) return stepper(shopSteps(o).map(s => shortLabel(o, s)), shopIndex(o), status === 'delivered', 'Progression de la commande');
  return stepper(['Confirmée','Préparation','Prête','Livrée'], status === 'pending' ? -1 : STEPS.indexOf(status), status === 'delivered', 'Progression de la commande');
};
const card = r => {
  const total = Number(r.total || 0), due = Math.max(0, Number(r.balance_due ?? (total - Number(r.amount_paid || 0))));
  const pay = r.status === 'cancelled' || total <= 0 ? '' : due <= 0 ? '<small class="trk-paid">Payée</small>' : `<small class="trk-due">Reste ${money(due)}</small>`;
  const label = isShop(r) ? statusLabel(r, r.status, ST) : SHORT[r.status] || ST[r.status] || r.status;
  return `<button type="button" class="trk-row st-${esc(r.status)}" data-order="${esc(r.id)}">
  <span class="trk-row-ico" aria-hidden="true">${TRK_ICON[r.status] || TRK_ICON.pending}</span>
  <span class="trk-row-main"><b>${esc(label)}</b><small>${esc(r.number)} · ${esc(dateShort(r.created_at))}</small></span>
  <span class="trk-row-side"><strong>${money(total)}</strong>${pay}</span>
  ${isActive(r) ? `<span class="trk-row-step">${progress(r)}</span>` : ''}
</button>`;
};
let trkView = 'orders', ch = null, timer, cur = null, lastOrders = [], allOrders = [], activeFilter = 'all', searchText = '', allQuotes = [], quoteFilter = 'all', quoteText = '';
const stop = () => { clearTimeout(timer); if (ch) { sb.removeChannel(ch); ch = null; } };
function watch() {
  if (ch) return;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      await Promise.all([loadOrders(), loadQuotes()]);
      if (cur?.d.isConnected) { cur.order = lastOrders.find(x => x.id === cur.order.id) || cur.order; fillDetail(cur); }
      paintList(); paintQuotes();
    }, 500);
  };
  ch = sb.channel('suivi-commandes-' + Date.now());
  for (const table of ['orders','order_status_history','deliveries','payments','quotes'])
    ch.on('postgres_changes',{event:'*',schema:'public',table},refresh);
  ch.subscribe();
  addEventListener('hashchange',stop,{once:true});
}
async function loadOrders() {
  const rows = await q(sb.from('orders').select('id,number,status,total,subtotal,discount,delivery_fee,amount_paid,balance_due,payment_status,delivery_mode,circuit,delivery_address,requested_payment_method,notes,created_at,updated_at').eq('client_id',user().id).order('created_at',{ascending:false}).limit(50));
  allOrders = (rows || []).map((o,i)=>[o,i]).sort((a,b)=>(isActive(a[0])?0:1)-(isActive(b[0])?0:1)||a[1]-b[1]).map(x=>x[0]); lastOrders = allOrders; return allOrders;
}
async function loadQuotes() {
  allQuotes = (await q(sb.from('quotes').select('id,number,status,total,created_at,converted_order_id').eq('client_id',user().id).order('created_at',{ascending:false}).limit(50))) || [];
  return allQuotes;
}
const QTABS = [['all','Tous'],['requested','En attente'],['validated','Validés'],['converted','Commandés']];
const quoteMatches = r => {
  const t = quoteText.trim().toLocaleLowerCase('fr');
  return (quoteFilter === 'all' || r.status === quoteFilter) && (!t || `${r.number} ${ST[r.status] || r.status}`.toLocaleLowerCase('fr').includes(t));
};
const quoteCard = r => {
  const amount = Number(r.total) > 0 ? `<strong>${money(r.total)}</strong>` : '<strong class="tbd">À chiffrer</strong>';
  const closed = r.status === 'rejected' || r.status === 'expired';
  const steps = closed ? `<div class="trk-closed">${r.status === 'rejected' ? 'Devis non retenu' : 'Devis expiré'}</div>` : stepper(QSTEP_LABELS, QSTEPS.indexOf(r.status), r.status === 'converted', 'Progression du devis');
  const link = r.status === 'converted' && r.converted_order_id && allOrders.some(o => o.id === r.converted_order_id)
    ? `<button type="button" class="trk-go" data-detail="${esc(r.converted_order_id)}">Suivre ${esc(allOrders.find(o => o.id === r.converted_order_id)?.number || 'la commande')} <span>→</span></button>` : '';
  const cta = r.status === 'validated' ? `<button type="button" class="qt-confirm" data-confirm-quote="${esc(r.id)}">Confirmer la commande</button><p class="qt-err" hidden></p>` : '';
  return `<article class="trk-card trk-quote st-${esc(r.status)}">
  <header class="trk-top"><span class="trk-ico" aria-hidden="true">${TRK_ICON.quote}</span><div class="trk-id"><b>${esc(r.number)}</b><small>${esc(dateShort(r.created_at))}</small></div>${badge(r.status)}</header>
  ${steps}
  <p class="trk-note">${esc(QST_HELP[r.status] || '')}</p>
  <footer class="trk-foot"><div class="trk-money"><small>Montant</small>${amount}</div>${link}</footer>${cta}
</article>`;
};
function paintQuoteList() {
  const box = document.getElementById('qt-list'); if (!box?.isConnected) return;
  const items = allQuotes.filter(quoteMatches);
  const cnt = document.getElementById('qt-count'); if (cnt) cnt.textContent = `${items.length} résultat${items.length > 1 ? 's' : ''}`;
  box.innerHTML = items.length ? items.map(quoteCard).join('') : `<div class="ord-empty"><b>Aucun devis trouvé</b><p>${quoteText ? 'Essayez un autre numéro ou effacez la recherche.' : 'Aucun devis dans cette catégorie.'}</p></div>`;
  box.querySelectorAll('[data-confirm-quote]').forEach(b => b.addEventListener('click', () => confirmQuote(b)));
}
async function confirmQuote(btn) {
  const err = btn.nextElementSibling;
  if (err) err.hidden = true;
  btn.disabled = true; btn.textContent = 'Confirmation…';
  try {
    await q(sb.rpc('convert_quote_to_order', { p_quote_id: btn.dataset.confirmQuote }));
    import('../cache.js').then(m => m.invalidate());
    await Promise.all([loadOrders(), loadQuotes()]);
    paintList(); paintQuotes();
  } catch (e) {
    btn.disabled = false; btn.textContent = 'Confirmer la commande';
    if (err) { err.textContent = errMsg(e); err.hidden = false; }
  }
}
function syncTrk() { document.getElementById('qt')?.toggleAttribute('hidden', trkView !== 'quotes'); }
function paintQuotes() {
  const host = document.getElementById('qt'); if (!host?.isConnected) return;
  syncTrk();
  if (!allQuotes.length) { host.innerHTML = `<div class="ord-empty"><span>⌑</span><b>Aucun devis pour le moment</b><p>Décrivez votre projet, nous vous envoyons un tarif.</p><a href="#/quote">Demander un devis →</a></div>`; return; }
  const count = f => allQuotes.filter(r => f(r)).length;
  host.innerHTML = `<div class="ord-list-head"><h2>Mes devis</h2><small id="qt-count"></small></div>
  ${allQuotes.length > 4 ? searchBar({id:'qt-search',placeholder:'Rechercher un devis…',label:'Rechercher un devis',value:quoteText}) : ''}
  <div class="ord-tabs" role="tablist" aria-label="Filtrer les devis">${QTABS.map(([k,l])=>`<button type="button" role="tab" aria-selected="${quoteFilter===k}" data-qfilter="${k}">${l}<small>${k==='all'?allQuotes.length:count(r=>r.status===k)}</small></button>`).join('')}</div>
  <div class="ord-list" id="qt-list"></div>`;
  host.querySelector('#qt-search')?.addEventListener('input',e=>{quoteText=e.target.value;paintQuoteList();});
  host.querySelectorAll('[data-qfilter]').forEach(b=>b.addEventListener('click',()=>{quoteFilter=b.dataset.qfilter;paintQuotes();}));
  host.onclick = e => { const b=e.target.closest('[data-detail]'); if(b) showDetail(allOrders.find(x=>x.id===b.dataset.detail)); };
  paintQuoteList();
}
function filtered() {
  return allOrders.filter(o => {
    const statusOK = activeFilter === 'all' || (activeFilter === 'active' ? isActive(o) : activeFilter === 'delivered' ? o.status === 'delivered' : o.status === 'cancelled');
    const qv = searchText.trim().toLocaleLowerCase('fr');
    return statusOK && (!qv || `${o.number} ${statusLabel(o, o.status, ST)}`.toLocaleLowerCase('fr').includes(qv));
  });
}
const trkSwitch = () => `<div class="trk-switch" role="tablist" aria-label="Commandes ou devis"><button type="button" role="tab" aria-selected="${trkView==='orders'}" data-trk="orders">Commandes<small>${allOrders.length}</small></button><button type="button" role="tab" aria-selected="${trkView==='quotes'}" data-trk="quotes">Devis<small>${allQuotes.length}</small></button></div>`;
const bindSwitch = el => el.querySelectorAll('[data-trk]').forEach(b => b.addEventListener('click', () => { trkView = b.dataset.trk; paintList(); paintQuotes(); }));
function paintList() {
  const el = document.getElementById('d'); if (!el?.isConnected) return;
  syncTrk();
  const head = `<section class="ord-heading trk-head"><h1>Suivi <span class="trk-live"><i></i>En direct</span></h1><p>Vos commandes et vos devis, étape par étape.</p>${trkSwitch()}</section>`;
  if (trkView !== 'orders') { el.innerHTML = head; bindSwitch(el); return; }
  const count = f => allOrders.filter(o => f(o)).length;
  const counts = {all:allOrders.length,active:count(isActive),delivered:count(o=>o.status==='delivered'),cancelled:count(o=>o.status==='cancelled')};
  const items = filtered();
  const tabs = [['all','Toutes'],['active','En cours'],['delivered','Terminées'],['cancelled','Annulées']];
  const due = allOrders.filter(o => o.status !== 'cancelled').reduce((t, o) => t + Math.max(0, Number(o.balance_due || 0)), 0);
  const stats = allOrders.length ? `<div class="ord-summary trk-stats"><div><span>En cours</span><b>${counts.active}</b></div><div><span>Terminées</span><b>${counts.delivered}</b></div><div class="${due ? 'due' : ''}"><span>Reste à payer</span><b>${money(due)}</b></div></div>` : '';
  el.innerHTML = `${head}
  ${stats}
  ${allOrders.length > 4 || searchText ? searchBar({id:'ord-search',placeholder:'Rechercher une commande…',label:'Rechercher par numéro de commande',value:searchText}) : ''}
  <div class="ord-tabs" role="tablist" aria-label="Filtrer les commandes">${tabs.map(([k,l])=>`<button type="button" role="tab" aria-selected="${activeFilter===k}" data-filter="${k}">${l}<small>${counts[k]}</small></button>`).join('')}</div>
  ${items.length ? (activeFilter === 'all'
    ? [['En cours', items.filter(isActive)], ['Historique', items.filter(o => !isActive(o))]]
    : [[tabs.find(x => x[0] === activeFilter)[1], items]]
  ).filter(g => g[1].length).map(([title, list]) => `<div class="ord-list-head"><h2>${title}</h2><small>${list.length}</small></div><div class="ord-list">${list.map(card).join('')}</div>`).join('')
  : `<div class="ord-empty"><b>Aucune commande trouvée</b><p>${searchText?'Essayez un autre numéro ou effacez la recherche.':'Vos commandes apparaîtront ici dès votre premier achat.'}</p>${!allOrders.length?'<a href="#/shop">Découvrir la boutique →</a>':''}</div>`}`;
  bindSwitch(el);
  const input = el.querySelector('#ord-search');
  input?.addEventListener('input',e=>{searchText=e.target.value;const pos=e.target.selectionStart;paintList();const next=document.getElementById('ord-search');next?.focus();next?.setSelectionRange(pos,pos);});
  el.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{activeFilter=b.dataset.filter;paintList();}));
  el.onclick = e => { const b=e.target.closest('[data-order]'); if(b) showDetail(allOrders.find(x=>String(x.id)===b.dataset.order)); };
}
function showDetail(order) {
  if (!order) return;
  const d=document.createElement('dialog'); d.className='od-sheet ord-detail-sheet';
  d.innerHTML=bar('Suivi de commande',order.number)+'<div class="od-body order-detail ord-detail-body"><div class="ord-loading">Chargement du suivi…</div></div>';
  document.body.append(d); d.showModal();
  d.onclose=()=>{if(cur?.d===d)cur=null;d.remove();};
  d.onclick=e=>{if(e.target.closest('[data-close]')||e.target===d)d.close();};
  addEventListener('hashchange',()=>d.close(),{once:true}); swipeClose(d);
  cur={d,order}; fillDetail(cur);
}
async function fillDetail(c) {
  const {d,order}=c, id=order.id, body=d.querySelector('.od-body');
  try {
    const [lines,history,delivery,payments]=await Promise.all([
      q(sb.from('order_items').select('id,label,quantity,unit_price,line_total,note').eq('order_id',id).order('created_at')),
      q(sb.from('order_status_history').select('from_status,to_status,created_at').eq('order_id',id).order('created_at')),
      q(sb.from('deliveries').select('status,address,phone,courier_name,scheduled_at,delivered_at,notes').eq('order_id',id).maybeSingle()),
      q(sb.from('payments').select('amount,method,status,reference,created_at').eq('order_id',id).order('created_at',{ascending:false}))
    ]);
    if(!body.isConnected)return;
    const cancelled=order.status==='cancelled';
    const historyRows=(history||[]).slice().sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
    const known=historyRows.map(x=>x.to_status);
    const rank=STEPS.indexOf(order.status), pickup=/pickup|retrait|boutique|magasin/i.test(order.delivery_mode||'');
    const labels=STEP_LABELS.map((l,i)=>i===2&&pickup?'Prête pour le retrait':l);
    // Boutique : parcours propre, selon retrait ou livraison.
    const shopStages=()=>{
      const at=shopIndex(order);
      return shopSteps(order).map((s,i)=>{
        const found=historyRows.find(x=>x.to_status===s), done=i<at||(i===at&&order.status==='delivered')||(s==='pending'&&order.status!=='pending'), active=!done&&i===at;
        const note=found?dateShort(found.created_at):done?'Terminée':active?(s==='pending'?'En attente de confirmation':'Étape actuelle'):'À venir';
        return `<li class="${done?'done':''}${active?' current':''}"><i>${done?'✓':i+1}</i><div><b>${esc(statusLabel(order,s,ST))}</b><small>${esc(note)}</small></div></li>`;
      }).join('');
    };
    const stages=isShop(order)?shopStages():STEPS.map((s,i)=>{
      // Terminée = l'historique l'atteste OU le statut actuel est plus avancé (étape sautée par l'équipe).
      const found=historyRows.find(x=>x.to_status===s);
      const done=known.includes(s)||i<rank||(i===rank&&order.status==='delivered');
      const active=!done&&(i===rank||(order.status==='pending'&&i===0));
      const note=found?dateShort(found.created_at):done?'Terminée':active?(order.status==='pending'?'En attente de confirmation':'Étape actuelle'):'À venir';
      return `<li class="${done?'done':''}${active?' current':''}"><i>${done?'✓':i+1}</i><div><b>${labels[i]}</b><small>${esc(note)}</small></div></li>`;
    }).join('');
    const paid=Number(order.amount_paid||0),due=Math.max(0,Number(order.balance_due ?? (order.total-paid)));
    body.innerHTML=`<section class="ord-detail-hero"><div class="ord-detail-ref"><small>COMMANDE</small><b>${esc(order.number)}</b>${badge(order.status,order)}</div><strong>${money(order.total)}</strong><small>Passée le ${esc(dateShort(order.created_at))}${order.updated_at ? ` · mise à jour ${esc(ago(order.updated_at))}` : ''}</small><p>${esc(helpFor(order)||'Suivez la progression de votre commande.')}</p></section>
    <section class="ord-detail-section"><h3><span>◉</span> Suivi de votre commande</h3>${cancelled?'<p class="ord-cancel-note">Cette commande a été annulée. Contactez notre équipe si vous avez besoin d’assistance.</p>':`<ol class="ord-timeline">${stages}</ol>`}${delivery?.status?`<div class="ord-delivery-note"><b>Livraison : ${esc(({to_prepare:'À préparer',in_transit:'En cours de livraison',delivered:'Livrée',failed:'Incident'})[delivery.status]||delivery.status)}</b>${delivery.courier_name?`<small>Livreur : ${esc(delivery.courier_name)}</small>`:''}${delivery.address?`<small>Adresse : ${esc(delivery.address)}</small>`:''}${delivery.scheduled_at?`<small>Prévue le : ${esc(dateShort(delivery.scheduled_at))}</small>`:''}</div>`:''}</section>
    <section class="ord-detail-section"><h3><span>▣</span> Articles commandés <small>${lines.length}</small></h3>${lines.length?lines.map(x=>`<div class="ord-line"><div class="ord-line-icon">▣</div><div><b>${esc(x.label)}</b><small>Quantité : ${Number(x.quantity)} · ${money(x.unit_price)} / unité</small>${x.note?`<small>${esc(x.note)}</small>`:''}</div><strong>${money(x.line_total)}</strong></div>`).join(''):'<p class="sub">Aucun article renseigné.</p>'}</section>
    <section class="ord-detail-section"><h3><span>▤</span> Récapitulatif</h3><div class="ord-total-row"><span>Sous-total</span><b>${money(order.subtotal ?? order.total)}</b></div>${order.discount?`<div class="ord-total-row"><span>Remise</span><b>− ${money(order.discount)}</b></div>`:''}<div class="ord-total-row"><span>Livraison</span><b>${Number(order.delivery_fee||0)?money(order.delivery_fee):order.delivery_mode==='delivery'?'À fixer':'—'}</b></div><div class="ord-total-row grand"><span>Total</span><b>${money(order.total)}</b></div><div class="ord-payment"><span>Déjà payé</span><b>${money(paid)}</b><span>Reste à payer</span><b>${money(due)}</b></div></section>
    <div id="pay-box"></div>
    <details class="ord-detail-section ord-history-box" open><summary>Historique des mises à jour</summary>${historyRows.length?`<ol class="ord-history">${historyRows.map(x=>`<li><b>${esc(statusLabel(order,x.to_status,ST))}</b><small>${esc(dateShort(x.created_at))}</small></li>`).reverse().join('')}</ol>`:'<p class="sub">L’historique détaillé sera disponible dès la première mise à jour.</p>'}</details>
    ${order.notes?`<section class="ord-detail-section"><h3>Note de commande</h3><p>${esc(order.notes)}</p></section>`:''}
    <div class="ord-detail-actions"><button type="button" data-print>Imprimer le récapitulatif</button><a href="https://wa.me/22790745158?text=${encodeURIComponent('Bonjour, je souhaite des nouvelles de ma commande ' + order.number)}" target="_blank" rel="noopener">Demander des nouvelles</a></div>`;
    paymentBox(body.querySelector('#pay-box'), order, paid).catch(e => console.warn(e));
    body.querySelector('[data-print]')?.addEventListener('click',async ev=>{
      const b=ev.currentTarget; b.disabled=true;
      try { await printOrder({order,lines,delivery,paid,due,money,dateShort,statusLabel:statusLabel(order,order.status,ST),history:historyRows.map(x=>({label:statusLabel(order,x.to_status,ST),at:dateShort(x.created_at)}))}); }
      catch(e){ if(!isCancel(e)) alert('Impression impossible : '+errMsg(e)); }
      b.disabled=false;
    });
  } catch(err) { body.innerHTML=`<p class="sub">${esc(errMsg(err))}</p>`; }
}
// Acompte, reste à payer et déclaration d'un paiement mobile (validé ensuite par la boutique).
async function paymentBox(box, o, paid) {
  if (!box || o.status === 'cancelled' || o.total <= paid) return;
  const [ord, pays, sets] = await Promise.all([
    q(sb.from('orders').select('circuit,delivery_mode,delivery_fee').eq('id', o.id).single()),
    q(sb.from('payments').select('amount,status').eq('order_id', o.id)),
    q(sb.from('settings').select('key,value').in('key', ['payment_methods', 'mobile_payment_instructions']))
  ]);
  const cfg = Object.fromEntries(sets.map(x => [x.key, x.value]));
  const methods = (cfg.payment_methods || []).filter(m => m.id && m.id !== 'cash' && m.enabled !== false);
  const due = o.total - paid;
  const waiting = pays.find(p => p.status === 'pending');
  const info = cfg.mobile_payment_instructions || {};
  const noFee = ord.delivery_mode === 'delivery' && !ord.delivery_fee;
  box.innerHTML = `<section class="ord-detail-section"><h3>Paiement</h3>
    <div class="ord-total-row"><span>Déjà payé</span><b>${money(paid)}</b></div>
    <div class="ord-total-row grand"><span>À payer maintenant</span><b>${money(due)}</b></div>
    ${waiting ? `<p>Paiement de ${money(waiting.amount)} en cours de vérification.</p>`
    : noFee ? '<p>Les frais de livraison seront fixés par la boutique avant le paiement.</p>'
    : !methods.length ? '<p>Réglez en espèces à la boutique.</p>'
    : `<form class="fm"><p>${esc([info.phone, info.instructions].filter(Boolean).join(' · '))}</p>
      <label>Moyen<select name="method">${methods.map(m => `<option value="${esc(m.id)}">${esc(m.label || m.id)}</option>`).join('')}</select></label>
      <label>Référence de la transaction<input name="ref" required minlength="4" maxlength="120"></label>
      <p role="alert"></p><button class="pill n" type="submit">J’ai payé ${money(due)}</button></form>`}</section>`;
  box.querySelector('form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.currentTarget, b = f.querySelector('button'); b.disabled = true;
    const { error } = await sb.rpc('declare_payment', { p_order_id: o.id, p_method: f.elements.method.value, p_reference: f.elements.ref.value.trim() });
    if (error) { f.querySelector('[role=alert]').textContent = errMsg(error); b.disabled = false; return; }
    f.innerHTML = '<p>Paiement déclaré. La boutique va le vérifier.</p>';
  });
}
export default () => '<div id="d" aria-live="polite"></div>';
export async function mount() {
  const el=document.getElementById('d');
  if(!user()){el.innerHTML=empty({ic:'user',title:'Connectez-vous',text:'Connectez-vous pour retrouver et suivre vos commandes.',href:'#/login',label:'Se connecter'});return;}
  try {
    await loadOrders();
    await loadQuotes();
    if(!el.isConnected)return;
    paintList();
    el.insertAdjacentHTML('afterend','<section id="qt" class="qt-section" aria-live="polite"></section>');
    paintQuotes();
    watch();
  } catch(e){console.error(e);el.textContent=errMsg(e);}
}
