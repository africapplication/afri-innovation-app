import { empty } from '../components/page.js';
import { esc } from '../ui.js';
import { sb } from '../supabase.js';
import { q, fcfa, mediaUrl } from '../data.js';
import { addCartItem } from '../cart-store.js';
import { setWhatsApp, toast } from '../components/chrome.js';

export default () => '<div id="product-detail" aria-live="polite"></div>';

export async function mount() {
  const el = document.getElementById('product-detail');
  const id = window.__aiProductId;
  if (!el || !id) { if (el) el.innerHTML = empty({ic:'box',title:'Article introuvable',href:'#/shop',label:'La boutique'}); return; }
  try {
    const p = await q(sb.from('products').select('id,name,description,sku,sale_price,promo_price,compare_at_price,unit,track_stock,stock_qty,image_path,images,category_id,customizable,created_at').eq('id',id).eq('active',true).single());
    if (!el.isConnected) return;
    setWhatsApp(`Bonjour AFRIC INNOVATION, je souhaite commander : ${p.name}`);
    let variants = [];
    try { variants = await q(sb.from('product_variants').select('id,sku,label,attributes,sale_price,stock_qty,low_stock_threshold,active').eq('product_id',p.id).eq('active',true).order('sort_order')); } catch {}
    if (!variants.length && p.track_stock && Math.floor(Number(p.stock_qty)) < 1) throw new Error('Cet article n’est plus disponible.');
    const gallery = [...new Set([...(Array.isArray(p.images) ? p.images : []), p.image_path].filter(Boolean))];
    const img = mediaUrl(gallery[0]);
    const initialPrice = p.promo_price != null && Number(p.promo_price) < Number(p.sale_price) ? p.promo_price : p.sale_price;
    const initialVariant = variants.find(v => Number(v.stock_qty) > 0) || variants[0] || null;
    let category = null, related = [];
    if (p.category_id) {
      try {
        const [cats, others] = await Promise.all([
          q(sb.from('categories').select('id,name').eq('id',p.category_id).limit(1)),
          q(sb.from('products').select('id,name,sale_price,image_path,images,unit,track_stock,stock_qty').eq('active',true).eq('category_id',p.category_id).neq('id',p.id).limit(4))
        ]);
        category = cats[0] || null;
        related = others.filter(x => !x.track_stock || Math.floor(Number(x.stock_qty)) >= 1);
      } catch {}
    }
    if (!el.isConnected) return;
    el.innerHTML = `<article class="product-detail-card">
        <div class="product-detail-gallery"><div class="product-detail-image" id="product-main-image">${img ? `<img src="${esc(img)}" alt="${esc(p.name)}">` : '<div class="product-placeholder">AFRIC<br>INNOVATION</div>'}</div>${gallery.length>1?`<div class="product-thumbnails" aria-label="Photos du produit">${gallery.map((path,i)=>`<button type="button" data-gallery="${i}" aria-label="Afficher la photo ${i+1}" class="${i===0?'on':''}"><img src="${esc(mediaUrl(path))}" alt="${esc(p.name)} — photo ${i+1}" loading="lazy"></button>`).join('')}</div>`:''}</div>
        <div class="product-detail-content">
          ${category ? `<p class="eyebrow">${esc(category.name)}</p>` : ''}
          <h1>${esc(p.name)}</h1>
          <div class="product-price-line"><p class="product-detail-price" id="product-live-price">${fcfa(initialVariant?.sale_price ?? initialPrice)}</p><button type="button" class="pill n" id="product-share">Partager</button></div>
          ${p.compare_at_price && Number(p.compare_at_price) > Number(initialPrice) && !initialVariant?.sale_price ? `<p class="sub"><s>${fcfa(p.compare_at_price)}</s> · Promotion</p>` : ''}
          ${variants.length ? `<label for="product-variant">Option</label><select id="product-variant" name="variant_id" required>${variants.map(v=>`<option value="${esc(v.id)}" ${v.id===initialVariant?.id?'selected':''} ${Number(v.stock_qty)<=0?'disabled':''}>${esc(v.label)}${Number(v.stock_qty)>0?'':' — Épuisé'}</option>`).join('')}</select>` : ''}
          <p class="product-availability" id="product-live-stock"><span></span> ${variants.length ? (initialVariant && Number(initialVariant.stock_qty)>0 ? 'En stock' : 'Indisponible') : 'En stock'}</p>
          ${p.description ? `<section class="product-description"><p>${esc(p.description).replace(/\n/g,'<br>')}</p></section>` : ''}
          ${p.sku || p.customizable ? `<dl class="product-specs">${p.sku ? `<div><dt>Référence</dt><dd>${esc(p.sku)}</dd></div>` : ''}${p.customizable ? '<div><dt>Personnalisation</dt><dd>Disponible</dd></div>' : ''}</dl>` : ''}
          <form id="product-add-form" class="product-add-form">
            <label for="product-quantity">Quantité</label><div class="product-quantity"><button type="button" data-qty="-1" aria-label="Diminuer">−</button><input id="product-quantity" name="quantity" type="number" min="1" max="${variants.length ? Math.max(1,Math.floor(Number(initialVariant?.stock_qty || 0))) : (p.track_stock ? Math.max(1,Math.floor(Number(p.stock_qty))) : 999)}" value="1" inputmode="numeric" required><button type="button" data-qty="1" aria-label="Augmenter">+</button></div>
            ${p.customizable ? '<label for="product-note">Personnalisation</label><textarea id="product-note" name="note" rows="2" maxlength="500" placeholder="Couleur, texte, format…"></textarea>' : ''}
            <button class="pill g" type="submit">Ajouter au panier</button><p id="product-feedback" role="status"></p>
          </form>
        </div>
      </article>
      <div class="pbar" id="pbar" hidden><div><small>Prix</small><strong id="pbar-price"></strong></div><button type="button" class="pill g" id="pbar-add">Ajouter au panier</button></div>
      ${related.length ? `<section class="related-products"><h2>Vous aimerez aussi</h2><div class="store-grid">${related.map(x=>`<a class="store-card" href="#/product/${encodeURIComponent(x.id)}"><div class="store-photo">${mediaUrl((Array.isArray(x.images)&&x.images[0])||x.image_path)?`<img src="${esc(mediaUrl((Array.isArray(x.images)&&x.images[0])||x.image_path))}" alt="${esc(x.name)}" loading="lazy">`:'<div class="product-placeholder">AFRIC<br>INNOVATION</div>'}</div><div class="store-info"><h3>${esc(x.name)}</h3><strong>${fcfa(x.sale_price)}</strong></div></a>`).join('')}</div></section>` : ''}`;
    const form = el.querySelector('#product-add-form'), qty = form.elements.quantity;
    const variantSelect = el.querySelector('#product-variant');
    const updateVariant = () => { if (!variantSelect) return; const v = variants.find(x=>x.id===variantSelect.value); const price = v?.sale_price ?? initialPrice; el.querySelector('#product-live-price').textContent = fcfa(price); el.querySelector('#product-live-stock').lastChild.textContent = v && Number(v.stock_qty)>0 ? ' En stock' : ' Indisponible'; qty.max = String(Math.max(1, Math.floor(Number(v?.stock_qty || 0)))); qty.value = '1'; form.querySelector('button[type=submit]').disabled = !v || Number(v.stock_qty)<=0; };
    variantSelect?.addEventListener('change', updateVariant); updateVariant();
    // Barre d'achat fixe : visible tant que le bouton « Ajouter au panier » du formulaire est hors écran.
    const bar = el.querySelector('#pbar'), submitBtn = form.querySelector('button[type=submit]');
    const syncBar = () => { el.querySelector('#pbar-price').textContent = el.querySelector('#product-live-price').textContent; el.querySelector('#pbar-add').disabled = submitBtn.disabled; };
    variantSelect?.addEventListener('change', syncBar); syncBar();
    el.querySelector('#pbar-add').addEventListener('click', () => form.requestSubmit());
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { bar.hidden = en.isIntersecting; }).observe(submitBtn);
    el.querySelector('#product-share').addEventListener('click', async () => {
      const url = `${location.origin}${location.pathname}#/product/${encodeURIComponent(p.id)}`;
      try { if (navigator.share) await navigator.share({ title: p.name, url }); else { await navigator.clipboard.writeText(url); toast('<b>Lien copié</b>'); } } catch (err) { if (err.name !== 'AbortError') toast('<b>Partage indisponible</b>'); }
    });
    el.querySelectorAll('[data-gallery]').forEach(b=>b.addEventListener('click',()=>{const path=gallery[Number(b.dataset.gallery)];const main=el.querySelector('#product-main-image');main.innerHTML=`<img src="${esc(mediaUrl(path))}" alt="${esc(p.name)}">`;el.querySelectorAll('[data-gallery]').forEach(x=>x.classList.toggle('on',x===b));}));
    form.querySelectorAll('[data-qty]').forEach(b => b.addEventListener('click', () => {
      const max = Number(qty.max || 999), next = Number(qty.value || 1) + Number(b.dataset.qty);
      qty.value = String(Math.max(1, Math.min(max, next)));
    }));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const quantity = Number(qty.value), max = Number(qty.max || 999), feedback = form.querySelector('#product-feedback');
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) { feedback.textContent = `Choisissez une quantité entre 1 et ${max}.`; return; }
      try {
        const selectedVariant = variantSelect ? variants.find(v=>v.id===variantSelect.value) : null;
        if (variantSelect && (!selectedVariant || Number(selectedVariant.stock_qty) < quantity)) { feedback.textContent = 'Quantité indisponible.'; return; }
        const price = selectedVariant?.sale_price ?? initialPrice;
        const count = addCartItem({type:'product',id:p.id,variant_id:selectedVariant?.id,name:selectedVariant ? `${p.name} — ${selectedVariant.label}` : p.name,price,quantity,note:form.elements.note?.value.trim()});
        feedback.textContent = '';
      } catch { feedback.textContent = 'Ajout impossible.'; }
    });
  } catch (err) {
    el.innerHTML = empty({ic:'box',title:'Article indisponible',text:'',href:'#/shop',label:'La boutique'});
  }
}
