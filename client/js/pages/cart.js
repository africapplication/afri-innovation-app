import { head, empty } from '../components/page.js';
import { esc } from '../ui.js';
import { sb } from '../supabase.js';
import { user, userErr } from '../auth.js';
import { fcfa, q } from '../data.js';
import { addressFormHtml, bindAddressForm } from '../address-form.js';
import { getCart, setCartQuantity, clearCart } from '../cart-store.js';

export default () => head('Mon panier') +
  '<div id="cart-list" aria-live="polite"></div><p id="cart-status" role="status"></p><form id="checkout" class="fm" hidden>' +
  '<h2>Finaliser la commande</h2><label>Réception<select name="mode"><option value="pickup">Retrait en boutique</option><option value="delivery">Livraison à domicile</option></select></label>' +
  '<label>Paiement<select name="payment_method" id="payment-method"><option value="cash_on_delivery">Paiement à la réception</option><option value="cash_pickup">Paiement au retrait en boutique</option></select></label>' +
  '<div id="mobile-payment-info" class="card" hidden aria-live="polite"></div>' +
  '<label id="payment-reference-wrap" hidden>Référence de transaction<input name="payment_reference" type="text" maxlength="120" autocomplete="off"></label>' +
  '<label id="address-wrap" hidden>Adresse de livraison<select name="address_id"><option value="">Choisissez une adresse</option></select></label>' +
  '<label>Code promo<input name="promo_code" type="text" maxlength="30" autocomplete="off"></label>' +
  '<label>Note<textarea name="notes" rows="2" maxlength="1000"></textarea></label>' +
  '<p class="er" role="alert" hidden></p><p class="ok" role="status" hidden></p>' +
  '<button class="pill g" type="submit">Confirmer la commande</button></form>' +
  '<details id="addr-new" class="sx-group px-faq" hidden><summary>Ajouter une adresse de livraison</summary>' + addressFormHtml('af') + '</details>';

const escAttr = v => esc(String(v ?? ''));
export async function mount() {
  const list = document.getElementById('cart-list'), form = document.getElementById('checkout'), status = document.getElementById('cart-status');
  const addressWrap = form.querySelector('#address-wrap'), addressSelect = form.elements.address_id, addrNew = document.getElementById('addr-new');
  const paymentSelect = form.elements.payment_method;
  const mobileInfo = form.querySelector('#mobile-payment-info');
  let mobileMethods = [];
  const refreshPaymentInfo = () => {
    const method = mobileMethods.find(x => x.id === paymentSelect.value);
    const referenceWrap = form.querySelector('#payment-reference-wrap');
    if (!method) { mobileInfo.hidden = true; referenceWrap.hidden = true; return; }
    referenceWrap.hidden = false;
    const cfg = JSON.parse(mobileInfo.dataset.info || '{}');
    mobileInfo.hidden = false;
    mobileInfo.innerHTML = `<b>${esc(method.label || method.id)}</b>${(method.instructions || cfg.instructions) ? `<p>${esc(method.instructions || cfg.instructions)}</p>` : ''}${cfg.phone ? `<p><b>Numéro marchand :</b> ${esc(cfg.phone)}</p>` : ''}<small>Paiement vérifié par notre équipe.</small>`;
  };
  const loadPaymentOptions = async () => {
    try {
      const settings = await q(sb.from('settings').select('key,value').in('key',['payment_methods','mobile_payment_instructions','checkout_options']));
      const cfg = Object.fromEntries(settings.map(x => [x.key,x.value]));
      const opts = cfg.checkout_options || {};
      form.elements.mode.querySelector('option[value="delivery"]').disabled = opts.delivery_enabled === false;
      form.elements.mode.querySelector('option[value="pickup"]').disabled = opts.pickup_enabled === false;
      paymentSelect.querySelector('option[value="cash_on_delivery"]').disabled = form.elements.mode.value === 'pickup';
      paymentSelect.querySelector('option[value="cash_pickup"]').disabled = form.elements.mode.value === 'delivery';
      mobileMethods = Array.isArray(cfg.payment_methods) ? cfg.payment_methods.filter(x => x && x.id && x.id !== 'cash' && x.enabled !== false) : [];
      const old = paymentSelect.value;
      paymentSelect.innerHTML = '<option value="cash_on_delivery">Paiement à la réception</option><option value="cash_pickup">Paiement au retrait en boutique</option>' +
        mobileMethods.map(x => `<option value="${esc(x.id)}">${esc(x.label || x.id)}</option>`).join('');
      paymentSelect.value = mobileMethods.some(x => x.id === old) ? old :
        (form.elements.mode.value === 'pickup' ? 'cash_pickup' : 'cash_on_delivery');
      mobileInfo.dataset.info = JSON.stringify(cfg.mobile_payment_instructions || {});
      refreshPaymentInfo();
    } catch (e) { console.warn('Configuration paiement indisponible',e); }
  };
  paymentSelect.addEventListener('change',refreshPaymentInfo);
  const loadAddresses = async () => {
    form.querySelector('.er').hidden = true;
    addrNew.hidden = form.hidden || form.elements.mode.value !== 'delivery' || !user();
    if (form.elements.mode.value !== 'delivery') { addressWrap.hidden = true; return; }
    addressWrap.hidden = false; addressSelect.innerHTML = '<option value="">Chargement…</option>';
    try {
      const rows = await q(sb.from('addresses').select('id,label,recipient,phone,city,neighborhood,details,is_default').order('is_default', { ascending:false }).order('created_at', { ascending:false }));
      addressSelect.innerHTML = rows.length ? rows.map(a => `<option value="${esc(a.id)}">${esc([a.label, a.recipient, a.neighborhood, a.city, a.details].filter(Boolean).join(' · '))}</option>`).join('') : '<option value="">Aucune adresse</option>';
      if (!rows.length) {
        erMsg('Ajoutez une adresse ci-dessous.'); addrNew.open = true;
      } else {
        const preferred = rows.find(a => a.is_default) || rows[0]; addressSelect.value = preferred.id;
      }
    } catch { addressSelect.innerHTML = '<option value="">Adresses indisponibles</option>'; }
  };
  const erMsg = message => { const er = form.querySelector('.er'); er.textContent = message; er.hidden = false; };
  form.elements.mode.addEventListener('change', () => {
    loadAddresses();
    paymentSelect.querySelector('option[value="cash_on_delivery"]').disabled = form.elements.mode.value === 'pickup';
    paymentSelect.querySelector('option[value="cash_pickup"]').disabled = form.elements.mode.value === 'delivery';
    if (paymentSelect.value === 'cash_on_delivery' || paymentSelect.value === 'cash_pickup') {
      paymentSelect.value = form.elements.mode.value === 'pickup' ? 'cash_pickup' : 'cash_on_delivery';
    }
  });
  const render = () => {
    const rows = getCart();
    if (!rows.length) { list.innerHTML = empty({ ic:'cart', title:'Votre panier est vide', href:'#/shop', label:'La boutique' }); form.hidden = true; addrNew.hidden = true; return; }
    list.innerHTML = '<div class="list">' + rows.map(x => `<div class="it"><div style="flex:1;min-width:0"><b>${esc(x.name)}</b><small>${x.price == null ? 'Sur devis' : fcfa(x.price*x.quantity)}</small>${x.note ? `<small class="cart-item-note">${esc(x.note)}</small>` : ''}<div class="row" style="margin-top:8px"><button class="pill n" type="button" data-dec="${escAttr(x.type)}|${escAttr(x.id)}|${escAttr(x.variant_id || '')}" aria-label="Diminuer">−</button><b>${x.quantity}</b><button class="pill n" type="button" data-inc="${escAttr(x.type)}|${escAttr(x.id)}|${escAttr(x.variant_id || '')}" aria-label="Augmenter">+</button><button class="pill" type="button" data-del="${escAttr(x.type)}|${escAttr(x.id)}|${escAttr(x.variant_id || '')}">Retirer</button></div></div></div>`).join('') + '</div>';
    const known = rows.every(x => x.price != null);
    const total = rows.reduce((n,x) => n + (x.price == null ? 0 : x.price*x.quantity), 0);
    list.insertAdjacentHTML('beforeend', `<div class="card"><div class="sw"><b>Total</b><b>${known ? fcfa(total) : 'Sur devis'}</b></div></div>`);
    form.hidden = false;
  };
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-inc],[data-dec],[data-del]'); if (!b) return;
    const raw = b.dataset.inc || b.dataset.dec || b.dataset.del, [type,id,variantId] = raw.split('|');
    const item = getCart().find(x => x.type === type && x.id === id && (x.variant_id || '') === (variantId || '')); if (!item) return;
    if (b.dataset.inc) setCartQuantity(type,id,item.quantity+1,variantId || null);
    else if (b.dataset.dec) setCartQuantity(type,id,item.quantity-1,variantId || null);
    else setCartQuantity(type,id,0,variantId || null);
    render();
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const er = form.querySelector('.er'), btn = form.querySelector('button[type=submit]');
    er.hidden = true; status.textContent = '';
    if (!user()) { location.hash = '#/login'; return; }
    const rows = getCart(); if (!rows.length) { render(); return; }
    if (form.elements.mode.value === 'delivery' && !addressSelect.value) {
      erMsg('Sélectionnez une adresse de livraison.');
      btn.disabled = false; return;
    }
    btn.disabled = true;
    try {
      const items = rows.map(x => ({ type:x.type, id:x.id, quantity:x.quantity, ...(x.variant_id ? {variant_id:x.variant_id} : {}), ...(x.note ? {note:x.note} : {}) }));
      const key = crypto.randomUUID();
      const result = await q(sb.rpc('create_order_v106', {
        p_items: items,
        p_delivery_mode: form.elements.mode.value,
        p_address_id: form.elements.mode.value === 'delivery' ? addressSelect.value : null,
        p_notes: form.elements.notes.value.trim() || null,
        p_promo_code: form.elements.promo_code.value.trim().toUpperCase() || null,
        p_idempotency_key: key,
        p_payment_method: paymentSelect.value,
        p_payment_reference: form.elements.payment_reference.value.trim() || null
      }));
      clearCart(); render();
      import('../cache.js').then(m => m.invalidate());   // stock et listes à jour au retour sur la boutique
      status.textContent = paymentSelect.value.startsWith('cash_')
        ? 'Commande enregistrée.'
        : 'Commande enregistrée. Paiement en cours de vérification.';
      status.insertAdjacentHTML('beforeend', ' <a href="#/orders">Suivre</a>');
    } catch (x) {
      er.textContent = x?.message?.includes('stock') ? 'Stock insuffisant pour un article.' : (x?.message || 'Envoi impossible. Vérifiez votre connexion.');
      er.hidden = false;
    } finally { btn.disabled = false; }
  });
  bindAddressForm('af', loadAddresses);
  render();
  await loadPaymentOptions();
  if (form.elements.mode.value === 'delivery') await loadAddresses();
}
