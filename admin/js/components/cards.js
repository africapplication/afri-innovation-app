import { esc, icon } from '../ui.js';
import { fcfa, num, when } from '../fmt.js';
import { publicUrl } from '../images.js';
import { alertBox } from '../dialogs.js';

// ---------- Produits : carte boutique ----------
export const productImages = r => [...new Set([...(Array.isArray(r.images) ? r.images : []), r.image_path].filter(Boolean))];
const PRODUCT_ACTIONS = ['edit', 'layers', 'eye', 'photo'];            // même ordre que ROW.products
const PRODUCT_LABELS = ['Modifier', 'Variantes', 'Afficher / masquer', 'Photos'];
export function productCard(r, canWrite) {
  const imgs = productImages(r), cover = imgs[0] ? publicUrl(imgs[0]) : '';
  const promo = r.promo_price != null && r.promo_price < r.sale_price, price = promo ? r.promo_price : r.sale_price;
  const old = promo ? r.sale_price : (r.compare_at_price > r.sale_price ? r.compare_at_price : null);
  const qty = Number(r.stock_qty || 0), thr = Number(r.low_stock_threshold || 0);
  let stock;
  if (!r.active) stock = ['off', 'eyeoff', 'Masqué'];
  else if (!r.track_stock) stock = ['ok', 'check', 'Disponible'];
  else if (qty <= 0) stock = ['out', 'alert', 'Rupture de stock'];
  else if (qty <= thr) stock = ['low', 'alert', `Stock faible · ${num(qty)} restant${qty > 1 ? 's' : ''}`];
  else stock = ['ok', 'check', 'Disponible'];
  const acts = canWrite ? PRODUCT_ACTIONS.map((ic, i) => {
    const ico = i === 2 && !r.active ? 'eyeoff' : ic;
    return `<button type="button" class="ic-btn" data-a="${i}" data-id="${esc(r.id)}" aria-label="${PRODUCT_LABELS[i]}" title="${PRODUCT_LABELS[i]}">${icon(ico)}</button>`;
  }).join('') : '';
  return `<article class="pc">
    <button type="button" class="pc-media" data-gallery="${esc(r.id)}" aria-label="Voir la galerie de ${esc(r.name)}">
      ${cover ? `<img src="${esc(cover)}" alt="${esc(r.name)}" loading="lazy" decoding="async">` : `<span class="pc-noimg">${icon('photo')}<small>Aucune photo</small></span>`}
      ${r.is_featured ? `<span class="pc-tag">${icon('star')}À la une</span>` : ''}
      ${imgs.length > 1 ? `<span class="pc-count">${icon('gallery')}${imgs.length}</span>` : ''}
    </button>
    <div class="pc-body">
      <span class="pc-badge ${stock[0]}">${icon(stock[1])}${esc(stock[2])}</span>
      <h3>${esc(r.name)}</h3>
      ${r.description ? `<p class="pc-desc">${esc(r.description)}</p>` : '<p class="pc-desc muted">Aucune description.</p>'}
      <div class="pc-price"><b>${fcfa(price)}</b>${old != null ? `<s>${fcfa(old)}</s>` : ''}${promo ? '<em>Promo</em>' : ''}</div>
      <small class="pc-meta">${r.sku ? 'Réf. ' + esc(r.sku) + ' · ' : ''}${r.track_stock ? 'Stock : ' + num(qty) + (r.unit && !/^[\d\s.,]+$/.test(String(r.unit)) ? ' ' + esc(r.unit) : '') : 'Stock non suivi'}</small>
      ${acts ? `<div class="pc-acts">${acts}</div>` : ''}
    </div></article>`;
}
export function openGallery(r) {
  const imgs = productImages(r).map(publicUrl); if (!imgs.length) return alertBox('Ce produit n’a pas encore de photo.');
  const d = document.createElement('dialog'); d.className = 'gal';
  d.innerHTML = `<header class="dlg-head"><h2>${esc(r.name)}</h2><button type="button" class="dlg-x" aria-label="Fermer">${icon('close')}</button></header>
    <img class="gal-main" src="${esc(imgs[0])}" alt="${esc(r.name)}"><div class="gal-strip">${imgs.map((u, i) => `<button type="button" class="${i ? '' : 'on'}" data-i="${i}"><img src="${esc(u)}" alt="Photo ${i + 1}" loading="lazy"></button>`).join('')}</div>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove(); d.querySelector('.dlg-x').onclick = () => d.close();
  d.querySelector('.gal-strip').onclick = e => { const b = e.target.closest('button'); if (!b) return; d.querySelector('.gal-main').src = imgs[+b.dataset.i]; d.querySelectorAll('.gal-strip button').forEach(x => x.classList.toggle('on', x === b)); };
}

// ---------- Paramètres : noms lisibles ----------
export const SETTING_META = {
  company: ['Informations de l’entreprise', 'Nom, coordonnées, adresse et mentions légales affichés sur les documents.', 'building'],
  currency: ['Devise', 'Monnaie utilisée pour tous les prix de la boutique.', 'coin'],
  delivery_fee: ['Frais de livraison', 'Montant ajouté aux commandes avec livraison.', 'truck'],
  payment_methods: ['Modes de paiement', 'Moyens de paiement proposés aux clients à la commande.', 'wallet'],
  checkout_options: ['Options de commande', 'Choix proposés au client lors de la validation du panier.', 'cart'],
  mobile_payment_instructions: ['Instructions de paiement mobile', 'Numéro marchand et consignes affichés au client qui paie par mobile money.', 'wallet'],
  hero_photos: ['Images de couverture', 'Photos défilantes de la page d’accueil de l’application client.', 'img'],
  tile_images: ['Images des rubriques', 'Visuels des tuiles de l’accueil client.', 'grid']
};
export const settingName = k => (SETTING_META[k] || [String(k).replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())])[0];
export function settingSummary(r) {
  const v = r.value;
  switch (r.key) {
    case 'company': return [v?.name, (v?.phones || []).join(' · '), v?.email].filter(Boolean).join(' · ') || 'Non renseigné';
    case 'currency': return typeof v === 'string' ? v : 'Non renseignée';
    case 'delivery_fee': return v?.amount ? fcfa(v.amount) : 'Fixés commande par commande';
    case 'payment_methods': return Array.isArray(v) && v.length ? v.map(m => `${m.label || m.id}${m.enabled === false ? ' (désactivé)' : ''}`).join(' · ') : 'Aucun mode défini';
    case 'checkout_options': return [v?.delivery_enabled === false ? 'Livraison désactivée' : 'Livraison active', v?.pickup_enabled === false ? 'Retrait désactivé' : (v?.pickup_label || 'Retrait en boutique')].join(' · ');
    case 'mobile_payment_instructions': return [v?.merchant_name, v?.phone].filter(Boolean).join(' · ') || 'Non renseigné';
    case 'hero_photos': return Array.isArray(v) && v.length ? `${v.length} image${v.length > 1 ? 's' : ''}` : 'Aucune image';
    case 'tile_images': return v && Object.keys(v).length ? `${Object.keys(v).length} visuel${Object.keys(v).length > 1 ? 's' : ''}` : 'Aucun visuel';
    default: return v == null ? '—' : (typeof v === 'object' ? `${Array.isArray(v) ? v.length + ' élément(s)' : Object.keys(v).length + ' réglage(s)'}` : String(v));
  }
}
export function settingCard(r, canWrite) {
  const [name, desc, ic] = SETTING_META[r.key] || [settingName(r.key), 'Paramètre de configuration.', 'settings'];
  const thumbs = r.key === 'hero_photos' && Array.isArray(r.value) ? r.value.slice(0, 4).map(p => `<img src="${esc(publicUrl(typeof p === 'string' ? p : p?.path))}" alt="" loading="lazy">`).join('') : '';
  return `<article class="sc"><i class="sc-ic">${icon(ic)}</i><div class="sc-main"><div class="sc-top"><h3>${esc(name)}</h3><span class="sc-vis">${r.is_public ? 'Visible clients' : 'Interne'}</span></div>
    <p>${esc(desc)}</p><div class="sc-val">${esc(settingSummary(r))}</div>${thumbs ? `<div class="sc-thumbs">${thumbs}</div>` : ''}
    <div class="sc-foot"><small>Modifié ${when(r.updated_at)}</small>${canWrite ? `<button type="button" class="sc-edit" data-a="0" data-id="${esc(r.key)}">${icon('edit')}Modifier</button>` : ''}</div></div></article>`;
}
