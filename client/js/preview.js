// Aperçu en feuille : services, réalisations et articles (y compris depuis l'accueil).
import { esc, icon } from './ui.js';
import { bar, swipeClose } from './sheet.js';
import { sb } from './supabase.js';
import { q, fcfa, mediaUrl } from './data.js';
import { addCartItem } from './cart-store.js';

const CARDS = '.store-card,.service-tile,.home-service-card,.work-card,.home-work-card,.promo-slide';
const url = p => !p ? '' : p.startsWith('assets/') ? p : mediaUrl(p);
const pics = r => (Array.isArray(r.images) && r.images.length ? r.images : [r.image_path]).filter(Boolean).map(url);
const txt = (el, s) => el.querySelector(s)?.textContent.trim() || '';
let dlg, run = 0;

function sheet() {
  if (dlg) return dlg;
  dlg = document.createElement('dialog');
  dlg.className = 'pv';
  document.body.append(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close],a')) dlg.close(); });
  dlg.addEventListener('scroll', e => {
    const g = e.target; if (!g.classList?.contains('pv-gallery')) return;
    const n = dlg.querySelector('.pv-count');
    if (n) n.textContent = `${Math.round(g.scrollLeft / g.clientWidth) + 1} / ${g.children.length}`;
  }, true);
  swipeClose(dlg);
  dlg.addEventListener('close', () => { dlg.style.transform = ''; });
  addEventListener('hashchange', () => dlg.close());
  return dlg;
}

function draw(d) {
  const imgs = d.images.filter(Boolean);
  const work = d.kind === 'Réalisation';   // les réalisations gardent leur présentation
  sheet().classList.toggle('pv-work', work);
  sheet().classList.toggle('pv-work', d.kind === 'Réalisation');
  const rows = d.rows.filter(r => r[1]);
  // Si toutes les prestations sont « Sur devis », on le dit une seule fois.
  const allQuote = rows.length > 1 && rows.every(r => r[1] === 'Sur devis');
  if (allQuote) d.price = 'Tarif sur devis';
  const details = !rows.length ? '' : allQuote
    ? `<ul class="pv-chips">${rows.map(([k]) => `<li>${esc(k)}</li>`).join('')}</ul>`
    : `<dl>${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  sheet().innerHTML = bar(d.kind) + `
  ${imgs.length ? `<div class="pv-media"><div class="pv-gallery">${imgs.map(s => work ? `<img src="${esc(s)}" alt="${esc(d.title)}">` : `<div class="pv-slide" style="--bgimg:url('${esc(new URL(s, document.baseURI).href)}')"><img src="${esc(s)}" alt="${esc(d.title)}"></div>`).join('')}</div>${imgs.length > 1 ? `<span class="pv-count">1 / ${imgs.length}</span>` : ''}</div>` : ''}
  <div class="pv-body"><h2>${esc(d.title)}</h2>
  ${d.price ? `<strong>${esc(d.price)}</strong>` : ''}
  ${d.text ? `<p>${esc(d.text)}</p>` : ''}
  ${details}</div>
  ${d.order ? `<button type="button" class="pv-go pv-order">${icon('cart')} Commander cette prestation</button>` : ''}
  <a class="pv-go${d.order ? ' pv-alt' : ''}" href="${esc(d.href)}">${esc(d.cta)}</a>`;
  // Boutique, services, promotions : cadre A4, portrait ou paysage selon la photo.
  const first = !work && dlg.querySelector('.pv-slide img');
  if (first) {
    const set = () => { const m = dlg.querySelector('.pv-media'); if (m && first.naturalWidth) m.dataset.orient = first.naturalWidth > first.naturalHeight ? 'landscape' : 'portrait'; };
    first.complete ? set() : first.addEventListener('load', set, { once: true });
  }
  const ob = dlg.querySelector('.pv-order');
  if (ob) ob.onclick = () => {
    try { addCartItem({ type: 'service', ...d.order }); ob.disabled = true; ob.textContent = 'Ajoutée au panier ✓'; setTimeout(() => { location.hash = '#/cart'; }, 450); }
    catch (err) { console.error(err); ob.textContent = 'Ajout impossible, réessayez'; }
  };
}

async function open(card) {
  const mine = ++run;
  const title = txt(card, 'h3') || txt(card, '.promo-copy h3') || txt(card, '.work-info b'), img = card.querySelector('img')?.getAttribute('src');
  const quote = `#/quote/${encodeURIComponent(title)}`;
  const d = { title, images: [img], text: '', price: '', rows: [], kind: 'Service', href: quote, cta: 'Demander un devis' };
  let load = null;

  if (card.matches('.promo-slide')) {
    const id = card.dataset.promoId;
    Object.assign(d, { kind: 'Promotion', href: `#/quote/${encodeURIComponent(title)}`, cta: 'Profiter de cette offre', text: '' });
    load = async () => {
      const r = await q(sb.from('achievements').select('*').eq('id', id).single());
      if (pics(r).length) d.images = pics(r);
      d.title = r.title; d.text = r.description || '';
      d.rows = [['Valable jusqu’au', r.promo_ends_at ? new Date(r.promo_ends_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Niamey' }) : ''], ['Informations', r.promo_details]];
    };
  } else if (card.matches('.store-card')) {
    const href = card.querySelector('a[href^="#/product/"]').getAttribute('href');
    const id = decodeURIComponent(href.split('/')[2]);
    Object.assign(d, { kind: 'Article', price: txt(card, 'strong'), href, cta: 'Choisir et commander' });
    load = async () => {
      const p = await q(sb.from('products').select('*,product_variants(*)').eq('id', id).single());
      const options = (p.product_variants || []).filter(v => v.active).map(v => v.label || v.name).filter(Boolean);
      if (pics(p).length) d.images = pics(p);
      d.text = p.description;
      d.rows = [['Référence', p.sku], ['Unité', p.unit], ['Options', options.join(', ')],
        ['Stock', p.track_stock && Number(p.stock_qty) > 0 ? `${Number(p.stock_qty)} disponible(s)` : 'Disponible'],
        ['Personnalisation', p.customizable ? 'Possible' : '']];
    };
  } else if (card.matches('.work-card,.home-work-card')) {
    const id = card.id.replace('work-', '') || decodeURIComponent((card.getAttribute('href') || '').split('/')[2] || '');
    Object.assign(d, { kind: 'Réalisation', href: '#/quote', cta: 'Demander un projet similaire',
      text: txt(card, '.home-work-copy p') || txt(card, '.work-info p') || txt(card, '.work-description') });
    if (id && !id.startsWith('local-')) load = async () => {
      const r = await q(sb.from('achievements').select('*').eq('id', id).single());
      if (pics(r).length) d.images = pics(r);
      d.text = r.description;
      d.rows = [['Catégorie', r.category]];
    };
  } else if (card.matches('.service-tile')) {
    const id = card.querySelector('[data-service-id]')?.dataset.serviceId;
    d.price = txt(card, '.service-tile-copy small');
    // Prestation avec un prix fixe : on peut la commander directement. Sans prix, seul le devis est possible.
    const add = card.querySelector('[data-service-id]');
    if (add?.dataset.serviceId && add.dataset.servicePrice !== '') d.order = { id: add.dataset.serviceId, name: add.dataset.serviceName, price: Number(add.dataset.servicePrice) };
    if (id) load = async () => {
      const s = await q(sb.from('services').select('*').eq('id', id).single());
      if (pics(s).length) d.images = pics(s);
      d.text = s.description;
      d.rows = [['Unité', s.price_unit]];
    };
  } else {
    // Catégorie de services de l'accueil : liste les prestations correspondantes.
    d.text = /impression/i.test(title) ? 'Impression, photocopie, saisie et reproduction de vos documents.' : /infographie/i.test(title) ? 'Conception graphique pour vos supports de communication.' : /textile/i.test(title) ? 'Personnalisation de T-shirts et de textiles à votre image.' : 'Bols, porte-clés et objets personnalisés.';
    const words = /impression/i.test(title) ? /impression (de|num)|photocop|saisie|reprod/i : /infographie/i.test(title) ? /graph|design|logo/i : /textile/i.test(title) ? /textile|shirt|s[ée]rig|maillot/i : /objet|bol|porte|gadget/i;
    Object.assign(d, { href: '#/services', cta: 'Voir tous les services' });
    load = async () => {
      const all = await q(sb.from('services').select('*').eq('active', true).order('sort_order'));
      const list = all.filter(s => words.test(s.name));
      d.rows = list.map(s => [s.name, s.base_price != null ? `Dès ${fcfa(s.base_price)}` : 'Sur devis']);
      d.text = list.map(s => s.description).find(Boolean) || d.text;
    };
  }

  draw(d);
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  if (!load) return;
  try { await load(); if (mine === run && dlg.open) draw(d); }
  catch (e) { console.error(e); }
}

addEventListener('click', e => {
  const card = e.target.closest(CARDS);
  // Les boutons Devis, panier et partage gardent leur action.
  if (!card || e.target.closest('button:not(.work-open),.service-quote')) return;
  e.preventDefault(); e.stopPropagation();
  open(card);
}, true);

// Cartes de la boutique et des services (accueil comprise) : cadre A4, portrait ou paysage selon la photo.
const A4_CARDS = '.store-card-2027,.service-tile,.home-service-card';
const a4 = img => {
  if (img.tagName !== 'IMG' || !img.naturalWidth || /placeholder/.test(img.currentSrc || img.src)) return;   // image de secours : on garde la vignette par défaut
  const card = img.closest(A4_CARDS);
  if (!card) return;
  const o = img.naturalWidth > img.naturalHeight ? 'landscape' : 'portrait';
  card.dataset.a4 = o;
  // Mémoire des formats : au prochain affichage, la carte a tout de suite le bon cadre (la grille ne « saute » plus quand les photos arrivent).
  try {
    const k = img.getAttribute('src'), m = JSON.parse(localStorage.getItem('a4memo') || '{}');
    if (k && m[k] !== o) { delete m[k]; m[k] = o; const ks = Object.keys(m); ks.slice(0, Math.max(0, ks.length - 250)).forEach(x => delete m[x]); localStorage.setItem('a4memo', JSON.stringify(m)); }
  } catch (e) {}
};
document.addEventListener('load', e => a4(e.target), true);
// Ce module se charge après le premier affichage : on traite aussi les photos déjà chargées.
document.querySelectorAll(A4_CARDS.split(',').map(c => c + ' img').join(',')).forEach(i => { if (i.complete) a4(i); });
