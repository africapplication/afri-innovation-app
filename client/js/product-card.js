import { esc, icon } from './ui.js';
import { fcfa, mediaUrl } from './data.js';
import { addCartItem, getCart } from './cart-store.js';
// Carte produit partagée (boutique et accueil).
export const price = p => Number(p.promo_price != null && Number(p.promo_price) < Number(p.sale_price) ? p.promo_price : p.sale_price);
export const discounted = p => p.promo_price != null && Number(p.promo_price) < Number(p.sale_price);
export const available = p => !p.track_stock || Math.floor(Number(p.stock_qty)) > 0 || (p.product_variants || []).some(v => v.active && Number(v.stock_qty) > 0);
const pct = p => Math.max(1, Math.round((1 - Number(p.promo_price) / Number(p.sale_price)) * 100));
const activeVariants = p => (p.product_variants || []).filter(v => v.active);
const lowStock = p => p.track_stock && !activeVariants(p).length && Math.floor(Number(p.stock_qty)) > 0 && Math.floor(Number(p.stock_qty)) <= 5;
// Ajout direct au panier possible : pas d'option à choisir ni de personnalisation.
const quick = p => !activeVariants(p).length && !p.customizable && available(p);
// 2e paramètre : rang de la carte à l'écran (map le fournit). Les 6 premières photos : chargement prioritaire.
const PRIORITY = 6;
export const productCard = (p, rank) => {
  const img = mediaUrl((Array.isArray(p.images) && p.images[0]) || p.image_path);
  const sale = discounted(p), out = p.track_stock && !available(p);
  const label = out ? 'Épuisé' : lowStock(p) ? `Plus que ${Math.floor(Number(p.stock_qty))}` : '';
  const add = quick(p)
    ? `<button class="store-add" type="button" data-quick="${esc(p.id)}" aria-label="Ajouter ${esc(p.name)} au panier">${icon('cart')}</button>`
    : `<a class="store-add" href="#/product/${encodeURIComponent(p.id)}" aria-label="Voir les options de ${esc(p.name)}">${icon('cart')}</a>`;
  return `<article class="store-card store-card-2027">
    <a class="store-photo" href="#/product/${encodeURIComponent(p.id)}" aria-label="Voir ${esc(p.name)}">
      ${img ? `<img src="${esc(img)}" alt="${esc(p.name)}" ${rank < PRIORITY ? 'fetchpriority="high" decoding="async"' : 'loading="lazy"'}>` : `<div class="product-placeholder">AFRIC<br>INNOVATION</div>`}
      ${sale ? `<span class="store-promo-tag">−${pct(p)} %</span>` : ''}
      ${label ? `<span class="store-stock ${out ? 'is-out' : 'is-low'}">${esc(label)}</span>` : ''}
    </a>
    <div class="store-info"><a href="#/product/${encodeURIComponent(p.id)}"><h3>${esc(p.name)}</h3></a>
      <div class="store-price-row"><div><strong>${fcfa(price(p))}</strong>${sale ? `<del>${fcfa(p.sale_price)}</del>` : ''}</div>${add}</div>
    </div>
  </article>`;
};
// Un seul écouteur par conteneur : le bouton panier d'une carte ajoute 1 article (sans dépasser le stock).
export function bindQuickAdd(box, list) {
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-quick]'); if (!b) return;
    const p = list().find(x => String(x.id) === b.dataset.quick); if (!p || !quick(p)) return;
    const inCart = getCart().find(x => x.type === 'product' && x.id === String(p.id) && !x.variant_id)?.quantity || 0;
    if (p.track_stock && inCart >= Math.floor(Number(p.stock_qty))) { b.classList.add('is-max'); b.setAttribute('aria-label', 'Quantité maximale atteinte'); return; }
    try { addCartItem({ type: 'product', id: p.id, name: p.name, price: price(p), quantity: 1 }); } catch (x) { console.error(x); }
  });
}
