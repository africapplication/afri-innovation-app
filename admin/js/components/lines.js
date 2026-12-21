import { sb } from '../supabase.js';
import { esc, icon } from '../ui.js';
import { fcfa, num } from '../fmt.js';
import { userErr } from '../auth.js';

// Éditeur de lignes d'articles pour devis et commandes : choix catalogue, quantité, prix, totaux en direct.
export async function loadCatalogue() {
  const [p, s] = await Promise.all([
    sb.from('products').select('id,name,sale_price,promo_price,unit,track_stock,stock_qty').eq('active', true).order('name').limit(500),
    sb.from('services').select('id,name,base_price,price_unit').eq('active', true).order('name').limit(200)
  ]);
  // Un catalogue indisponible ne bloque pas la saisie : on reste en « article libre ».
  return { products: p.error ? [] : p.data || [], services: s.error ? [] : s.data || [] };
}
const unitPrice = p => (p.promo_price != null && Number(p.promo_price) < Number(p.sale_price) ? p.promo_price : p.sale_price);
const lineHtml = (cat, l = {}) => {
  const sel = l.product_id ? 'p:' + l.product_id : l.service_id ? 's:' + l.service_id : '';
  return `<div class="ln" data-ln>
  <select class="ln-pick" aria-label="Article du catalogue"><option value="">Article libre (saisie manuelle)</option>
    ${cat.products.length ? `<optgroup label="Produits">${cat.products.map(p => `<option value="p:${esc(p.id)}" ${sel === 'p:' + p.id ? 'selected' : ''}>${esc(p.name)} · ${fcfa(unitPrice(p))}</option>`).join('')}</optgroup>` : ''}
    ${cat.services.length ? `<optgroup label="Services">${cat.services.map(s => `<option value="s:${esc(s.id)}" ${sel === 's:' + s.id ? 'selected' : ''}>${esc(s.name)}${s.base_price != null ? ' · ' + fcfa(s.base_price) : ' · sur devis'}</option>`).join('')}</optgroup>` : ''}
  </select>
  <input class="ln-label" placeholder="Désignation" maxlength="200" required value="${esc(l.label || '')}" aria-label="Désignation">
  <div class="ln-row">
    <label>Quantité<input class="ln-q" type="number" min="0.01" step="any" inputmode="decimal" required value="${esc(l.quantity ?? 1)}"></label>
    <label>Prix unitaire (FCFA)<input class="ln-p" type="number" min="0" step="1" inputmode="numeric" required value="${esc(l.unit_price ?? '')}"></label>
    <output class="ln-t">0 FCFA</output>
    <button type="button" class="ln-x" aria-label="Supprimer cette ligne">${icon('close')}</button>
  </div>
  <small class="ln-warn" hidden></small></div>`;
};
export function linesEditor(cat, initial = [], extras = {}) {
  const rows = initial.length ? initial : [{}];
  return `<fieldset class="lines" data-lines><legend>Articles</legend><div class="ln-list">${rows.map(l => lineHtml(cat, l)).join('')}</div>
  <button type="button" class="ghost ln-add">${icon('plus')}<span>Ajouter une ligne</span></button>
  <div class="ln-extra"><label>Remise (FCFA)<input name="discount" type="number" min="0" step="1" inputmode="numeric" value="${esc(extras.discount || 0)}"></label>
  <label>Frais de livraison (FCFA)<input name="delivery_fee" type="number" min="0" step="1" inputmode="numeric" value="${esc(extras.delivery_fee || 0)}"></label></div>
  <dl class="ln-sum"><div><dt>Sous-total</dt><dd data-sub>0 FCFA</dd></div><div><dt>Remise</dt><dd data-disc>0 FCFA</dd></div><div><dt>Livraison</dt><dd data-fee>0 FCFA</dd></div><div class="tot"><dt>Total</dt><dd data-tot>0 FCFA</dd></div></dl></fieldset>`;
}
const val = el => { const n = Number(String(el.value).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export function wireLines(root, cat) {
  const box = root.querySelector('[data-lines]'), list = box.querySelector('.ln-list');
  const recalc = () => {
    let sub = 0;
    list.querySelectorAll('[data-ln]').forEach(ln => {
      const t = Math.round(val(ln.querySelector('.ln-q')) * val(ln.querySelector('.ln-p'))); sub += t;
      ln.querySelector('.ln-t').textContent = fcfa(t);
      const x = ln.querySelector('.ln-x'); x.disabled = list.children.length < 2;
      const pk = ln.querySelector('.ln-pick').value, w = ln.querySelector('.ln-warn');
      const pr = pk.startsWith('p:') ? cat.products.find(p => p.id === pk.slice(2)) : null;
      const over = pr && pr.track_stock && val(ln.querySelector('.ln-q')) > Number(pr.stock_qty);
      w.hidden = !over; w.textContent = over ? `Stock disponible : ${num(pr.stock_qty)} seulement.` : '';
    });
    const disc = Math.min(Math.max(0, Math.round(val(box.querySelector('[name=discount]')))), sub), fee = Math.max(0, Math.round(val(box.querySelector('[name=delivery_fee]'))));
    box.querySelector('[data-sub]').textContent = fcfa(sub); box.querySelector('[data-disc]').textContent = '− ' + fcfa(disc);
    box.querySelector('[data-fee]').textContent = fcfa(fee); box.querySelector('[data-tot]').textContent = fcfa(sub - disc + fee);
  };
  box.addEventListener('input', recalc);
  box.addEventListener('change', e => {
    if (!e.target.classList.contains('ln-pick')) return;
    const ln = e.target.closest('[data-ln]'), v = e.target.value; if (!v) return recalc();
    const item = v.startsWith('p:') ? cat.products.find(p => p.id === v.slice(2)) : cat.services.find(s => s.id === v.slice(2));
    if (!item) return;
    ln.querySelector('.ln-label').value = item.name;
    const price = v.startsWith('p:') ? unitPrice(item) : item.base_price;
    ln.querySelector('.ln-p').value = price != null ? price : '';
    if (price == null) ln.querySelector('.ln-p').focus();
    recalc();
  });
  box.addEventListener('click', e => {
    if (e.target.closest('.ln-add')) { list.insertAdjacentHTML('beforeend', lineHtml(cat)); recalc(); list.lastElementChild.querySelector('.ln-pick').focus(); }
    const x = e.target.closest('.ln-x'); if (x && list.children.length > 1) { x.closest('[data-ln]').remove(); recalc(); }
  });
  recalc();
}
// Lecture et contrôle des lignes ; messages précis en français.
export function readLines(form) {
  const out = [];
  form.querySelectorAll('[data-ln]').forEach((ln, i) => {
    const label = ln.querySelector('.ln-label').value.trim(), quantity = val(ln.querySelector('.ln-q')), price = ln.querySelector('.ln-p').value.trim(), unit_price = Number(price);
    const n = 'Ligne ' + (i + 1) + ' : ';
    if (!label) throw userErr(n + 'la désignation est vide.');
    if (!(quantity > 0)) throw userErr(n + 'la quantité doit être supérieure à 0.');
    if (price === '' || !Number.isInteger(unit_price) || unit_price < 0) throw userErr(n + 'le prix doit être un nombre entier en FCFA (sans virgule).');
    const pk = ln.querySelector('.ln-pick').value, row = { label, quantity, unit_price };
    if (pk.startsWith('p:')) row.product_id = pk.slice(2); else if (pk.startsWith('s:')) row.service_id = pk.slice(2);
    out.push(row);
  });
  if (!out.length) throw userErr('Ajoutez au moins une ligne.');
  return out;
}
export function readExtras(form, lines) {
  const sub = lines.reduce((a, l) => a + Math.round(l.quantity * l.unit_price), 0);
  const discount = Math.round(Number(form.querySelector('[name=discount]').value || 0)), delivery_fee = Math.round(Number(form.querySelector('[name=delivery_fee]').value || 0));
  if (discount < 0 || delivery_fee < 0) throw userErr('La remise et les frais de livraison ne peuvent pas être négatifs.');
  if (discount > sub) throw userErr('La remise ne peut pas dépasser le sous-total (' + fcfa(sub) + ').');
  return { discount, delivery_fee };
}
export const checkPhone = phone => { const p = String(phone || '').trim(); if (p && !/^[0-9+ ().-]{6,20}$/.test(p)) throw userErr('Numéro de téléphone invalide (6 à 20 chiffres, + ou espaces autorisés).'); return p || null; };
