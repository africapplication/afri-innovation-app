// PRODUITS — page dédiée (liste + éditeur plein écran) reliée à la boutique.
//  #/products          → liste, publier / dépublier, diagnostic
//  #/products/new      → nouveau produit
//  #/products/<id>     → modifier un produit
// Règle de visibilité en boutique (identique à celle du client et de la fonction SQL product_is_visible) :
//   publié ET (stock non suivi OU stock >= 1 OU une variante active en stock)
import { sb } from '../supabase.js';
import { esc, icon } from '../ui.js';
import { can } from '../state.js';
import { errMsg, userErr } from '../auth.js';
import { fcfa, num } from '../fmt.js';
import { publicUrl, compressImage, explainUploadError } from '../images.js';
import { SUPABASE_URL, SUPABASE_KEY } from '../env.js';
import { ROW, NEW, removeItem } from '../actions.js';
import { confirmBox } from '../dialogs.js';

const BUCKET = 'public-media', MAX_PHOTOS = 8;
const gallery = r => [...new Set([...(Array.isArray(r.images) ? r.images : []), r.image_path].filter(Boolean))];
const stockOK = p => !p.track_stock || Math.floor(Number(p.stock_qty)) >= 1 || (p.product_variants || []).some(v => v.active && Number(v.stock_qty) >= 1);
const stateOf = r => !r.active
  ? { k: 'draft', t: 'Brouillon', d: 'Non visible dans la boutique.' }
  : !stockOK(r) ? { k: 'out', t: 'Publié · rupture', d: 'Publié, mais masqué en boutique tant que le stock est à 0.' }
  : { k: 'live', t: 'En ligne', d: 'Visible dans la boutique.' };
const missingFn = e => !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|function .* does not exist/i.test(e.message || ''));
const rpcErr = e => { if (e && e.code === 'P0001') return userErr(e.message); return e; };
const imageLoads = url => new Promise(res => { const i = new Image(), t = setTimeout(() => res(false), 12000); i.onload = () => { clearTimeout(t); res(true); }; i.onerror = () => { clearTimeout(t); res(false); }; i.src = url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(); });
const FLASH = 'pp-flash';
const setFlash = (kind, text) => { try { sessionStorage.setItem(FLASH, JSON.stringify({ kind, text })); } catch (e) { /* ignoré */ } };
const takeFlash = () => { try { const v = JSON.parse(sessionStorage.getItem(FLASH)); sessionStorage.removeItem(FLASH); return v; } catch (e) { return null; } };

// ---------- Contrôle « comme la boutique » : lecture anonyme du produit, sans la session de l'administrateur ----------
async function shopCheck(id) {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/products?select=id,name,active,track_stock,stock_qty,images,image_path,product_variants(id,stock_qty,active)&id=eq.${encodeURIComponent(id)}`,
      { headers: { apikey: SUPABASE_KEY, accept: 'application/json' }, cache: 'no-store' });
    if (!r.ok) return { ok: false, why: `La boutique n’arrive pas à lire les produits (erreur ${r.status}). Exécutez database/PRODUITS-REFONTE.sql dans Supabase.` };
    const rows = await r.json();
    if (!rows.length) return { ok: false, why: 'La boutique ne voit pas ce produit : il n’est pas publié.' };
    const p = rows[0];
    if (!stockOK(p)) return { ok: false, why: 'Le produit est publié mais en rupture : la boutique le masque tant que le stock est à 0.' };
    const path = gallery(p)[0];
    if (path && !(await imageLoads(publicUrl(path)))) return { ok: true, warn: 'visible, mais sa photo n’est pas lisible publiquement (dossier de photos non public : exécutez PRODUITS-REFONTE.sql).' };
    return { ok: true, noPhoto: !path };
  } catch (e) { return { ok: false, why: 'Vérification impossible pour le moment (réseau coupé ?).' }; }
}
const shopMsg = c => c.ok ? (c.warn ? 'Produit enregistré, ' + c.warn : c.noPhoto ? 'Produit visible dans la boutique (sans photo : un fond « AFRIC INNOVATION » s’affiche).' : 'Produit visible dans la boutique.') : c.why;

// ---------- Enregistrement : fonction SQL (tout ou rien) ; repli sur les tables si le SQL n'est pas encore exécuté ----------
async function saveProduct(pl) {
  const { data, error } = await sb.rpc('admin_save_product', { p: pl });
  if (!error) return data;
  if (!missingFn(error)) throw rpcErr(error);
  const base = { name: pl.name, sku: pl.sku, description: pl.description, category_id: pl.category_id, sale_price: pl.sale_price, compare_at_price: pl.compare_at_price, promo_price: pl.promo_price,
    unit: pl.unit || 'unité', track_stock: pl.track_stock, low_stock_threshold: pl.low_stock_threshold ?? 5, is_featured: pl.is_featured, active: pl.active, images: pl.images, image_path: pl.images[0] || null };
  const w = pl.id && !pl.isNew ? await sb.from('products').update(base).eq('id', pl.id) : await sb.from('products').insert({ id: pl.id, ...base });
  if (w.error) throw w.error;
  let warning = '';
  const qty = pl.isNew ? Number(pl.initial_stock || 0) : Number(pl.stock_delta || 0);
  if (qty) {
    const m = await sb.from('stock_movements').insert({ product_id: pl.id, delta: qty, reason: pl.isNew ? 'initial' : 'adjustment', note: pl.isNew ? 'Stock initial à la création' : 'Ajustement depuis la fiche produit' });
    if (m.error) warning = 'Produit enregistré, mais le stock n’a pas pu être ajouté : ' + errMsg(m.error);
  }
  return { id: pl.id, created: !!pl.isNew, warning };
}
async function setActive(row, active) {
  const { error } = await sb.rpc('admin_set_product_active', { p_id: row.id, p_active: active });
  if (!error) return;
  if (!missingFn(error)) throw rpcErr(error);
  const u = await sb.from('products').update({ active }).eq('id', row.id); if (u.error) throw u.error;
}
const loadAll = async () => {
  let r = await sb.from('products').select('*,product_variants(id,stock_qty,active)').order('created_at', { ascending: false }).limit(500);
  if (r.error) r = await sb.from('products').select('*').order('created_at', { ascending: false }).limit(500);
  if (r.error) throw r.error;
  return r.data || [];
};

// Unité affichée seulement si c'est un vrai mot (une unité « 10 » saisie par erreur est ignorée).
const unitOf = r => r.unit && !/^[\d\s.,]+$/.test(String(r.unit)) ? ' ' + esc(r.unit) : '';
// =====================================================================  LISTE
const card = (r, canW) => {
  const st = stateOf(r), imgs = gallery(r), cover = imgs[0] ? publicUrl(imgs[0]) : '';
  const promo = r.promo_price != null && Number(r.promo_price) < Number(r.sale_price), price = promo ? r.promo_price : r.sale_price;
  return `<article class="pp-card">
    <a class="pp-media" href="#/products/${esc(r.id)}" aria-label="Modifier ${esc(r.name)}">${cover ? `<img src="${esc(cover)}" alt="${esc(r.name)}" loading="lazy" decoding="async">` : `<span class="pp-noimg">${icon('photo')}<small>Aucune photo</small></span>`}${imgs.length > 1 ? `<span class="pp-count">${imgs.length} photos</span>` : ''}${r.is_featured ? `<span class="pp-star">${icon('star')}</span>` : ''}</a>
    <div class="pp-body"><span class="pp-badge ${st.k}">${esc(st.t)}</span><h3>${esc(r.name)}</h3>
      <p class="pp-price"><b>${fcfa(price)}</b>${promo ? `<s>${fcfa(r.sale_price)}</s>` : ''}</p>
      <small class="pp-meta ${!r.track_stock ? 'free' : Number(r.stock_qty) <= 0 ? 'out' : Number(r.stock_qty) <= Number(r.low_stock_threshold || 0) ? 'low' : 'ok'}">${r.track_stock ? 'Stock : ' + num(r.stock_qty) + unitOf(r) : 'Stock non suivi'}</small>
      <p class="pp-state">${esc(st.d)}</p>
      ${canW ? `<div class="pp-acts"><a class="pe-btn" href="#/products/${esc(r.id)}">Modifier</a><button type="button" class="pe-btn ${r.active ? '' : 'pri'}" data-toggle="${esc(r.id)}">${r.active ? 'Dépublier' : 'Publier'}</button><button type="button" class="pe-btn" data-variants="${esc(r.id)}">Variantes</button>${can('products', 'delete') ? `<button type="button" class="pe-btn" data-del="${esc(r.id)}">Supprimer</button>` : ''}</div>` : ''}
    </div></article>`;
};
const listShell = () => `<section class="mg-head"><div><h1 class="t">Produits</h1></div></section>
<div id="pp-flash" class="pp-flash" role="status" aria-live="polite" hidden></div>
<div class="pp-toolbar"><label class="sbar">${icon('search')}<input id="pp-search" type="search" placeholder="Rechercher un produit…" aria-label="Rechercher un produit" autocomplete="off"><button type="button" class="sbar-x" aria-label="Effacer la recherche">×</button></label>
<select id="pp-filter" aria-label="Filtrer"><option value="all">Tous</option><option value="live">En ligne</option><option value="draft">Brouillons</option><option value="out">En rupture</option></select></div>
<div class="pp-top">${can('products', 'write') ? `<button type="button" class="pe-btn pri" id="pp-new">${icon('plus')} Nouveau produit</button>` : ''}<button type="button" class="pe-btn" id="pp-diag">${icon('shield')} Diagnostic</button></div>
<div class="pp-grid" id="pp-grid"></div>`;

async function mountList() {
  const grid = document.getElementById('pp-grid'), summary = document.getElementById('pp-summary') || {}, search = document.getElementById('pp-search'), filter = document.getElementById('pp-filter'), flash = document.getElementById('pp-flash');
  if (!grid) return;
  const canW = can('products', 'write'); let rows = [];
  const say = (kind, text) => { flash.hidden = !text; flash.className = 'pp-flash ' + kind; flash.textContent = text || ''; };
  const f = takeFlash(); if (f) say(f.kind, f.text);
  const render = () => {
    const q = search.value.trim().toLocaleLowerCase('fr'), mode = filter.value;
    const list = rows.filter(r => `${r.name} ${r.sku || ''} ${r.description || ''}`.toLocaleLowerCase('fr').includes(q) && (mode === 'all' || stateOf(r).k === mode));
    const n = k => rows.filter(r => stateOf(r).k === k).length;
    summary.textContent = `${rows.length} produit(s) · ${n('live')} en ligne · ${n('draft')} brouillon(s) · ${n('out')} en rupture`;
    grid.innerHTML = list.length ? list.map(r => card(r, canW)).join('') : `<div class="empty"><h2>${rows.length ? 'Aucun résultat' : 'Aucun produit'}</h2><p>${rows.length ? 'Essayez un autre mot ou un autre filtre.' : 'Créez votre premier produit : il apparaîtra dans la boutique dès qu’il est publié.'}</p></div>`;
  };
  const load = async () => { try { rows = await loadAll(); render(); } catch (e) { console.error(e); summary.textContent = ''; grid.innerHTML = `<p class="er">${esc(errMsg(e))}</p>`; } };
  search.oninput = render; filter.onchange = render;
  document.getElementById('pp-diag').onclick = runDiagnostic;
  // « Nouveau produit » s'ouvre en fenêtre (feuille du bas), comme Nouveau service / Nouvelle réalisation ; la modification d'un produit garde la page dédiée.
  const pn = document.getElementById('pp-new'); if (pn) pn.onclick = () => NEW.products[1](load);
  grid.onclick = async e => {
    const del = e.target.closest('[data-del]');
    if (del) { const r = rows.find(x => x.id === del.dataset.del); if (r) removeItem('products', 'product_id', r, load).catch(x => alert(errMsg(x))); return; }
    const t = e.target.closest('[data-toggle]'), v = e.target.closest('[data-variants]');
    if (v) { const r = rows.find(x => x.id === v.dataset.variants); if (r) ROW.products[1][1](r, load); return; }
    if (!t) return;
    const r = rows.find(x => x.id === t.dataset.toggle); if (!r) return;
    if (!navigator.onLine) return say('bad', 'Vous êtes hors ligne : reconnectez-vous pour publier.');
    t.disabled = true; say('', '');
    try {
      const target = !r.active;
      await setActive(r, target); await load();
      if (target) { const c = await shopCheck(r.id); say(c.ok && !c.warn ? 'ok' : 'warn', shopMsg(c)); }
      else say('ok', 'Produit retiré de la boutique (brouillon).');
    } catch (err) { console.error(err); say('bad', errMsg(err)); t.disabled = false; }
  };
  await load();
}

// =====================================================================  ÉDITEUR
const editorShell = sub => `<section class="mg-head"><div><h1 class="t">${sub === 'new' ? 'Nouveau produit' : 'Modifier le produit'}</h1></div></section><div id="pe-root" class="pe"><p class="pp-summary">Chargement…</p></div>`;
const val = (form, n) => form.elements[n] ? form.elements[n].value : '';
const intOrNull = s => s === '' || s == null ? null : Math.round(Number(s));

async function mountEditor(sub) {
  const root = document.getElementById('pe-root'); if (!root) return;
  if (!can('products', 'write')) { root.innerHTML = '<p class="er">Votre rôle ne permet pas de modifier les produits.</p>'; return; }
  const isNew = sub === 'new'; let row = null, cats = [];
  try {
    const [c, p] = await Promise.all([
      sb.from('categories').select('id,name').eq('kind', 'product').eq('active', true).order('name'),
      isNew ? null : sb.from('products').select('*,product_variants(id,stock_qty,active)').eq('id', sub).maybeSingle()
    ]);
    cats = c.data || [];
    if (!isNew) {
      if (p.error) throw p.error;
      row = p.data;
      if (!row) { root.innerHTML = `<div class="empty"><h2>Produit introuvable</h2><p>Il a peut-être été supprimé.</p><a class="pill" href="#/products">Retour aux produits</a></div>`; return; }
    }
  } catch (e) { console.error(e); root.innerHTML = `<p class="er">${esc(errMsg(e))}</p><a class="pe-btn" href="#/products">Retour aux produits</a>`; return; }

  const S = { id: row ? row.id : crypto.randomUUID(), isNew };
  const originals = new Set(row ? gallery(row) : []);
  const T = row ? gallery(row).map(p => ({ k: crypto.randomUUID(), path: p, status: 'ok' })) : [];   // vignettes : { path, status: ok|up|err, msg, file, fresh }
  const variantsInStock = row ? (row.product_variants || []).some(v => v.active && Number(v.stock_qty) >= 1) : false;

  root.innerHTML = `<form id="pe-form" novalidate>
  <section class="pe-sec"><h2>Photos</h2><p class="pe-help">${MAX_PHOTOS} photos maximum. La première est la photo principale, affichée dans la boutique.</p>
    <div id="pe-photos" class="pe-photos"></div>
    <div class="pe-pick"><label class="pe-btn pri pe-file">${icon('photo')} Ajouter une photo<input id="pe-one" type="file" accept="image/*"></label><label class="pe-btn pe-file">${icon('photo')} Plusieurs photos<input id="pe-file" type="file" accept="image/*" multiple></label><label class="pe-btn pe-file">${icon('photo')} Prendre une photo<input id="pe-cam" type="file" accept="image/*" capture="environment"></label></div>
    <details class="pe-url"><summary>Ajouter une photo avec un lien (https)</summary><div class="pe-urlrow"><input id="pe-url" type="url" inputmode="url" placeholder="https://…/photo.jpg" autocomplete="off"><button type="button" id="pe-url-add" class="pe-btn">Ajouter</button></div></details>
    <p id="pe-photo-msg" class="pe-note" role="status" aria-live="polite"></p></section>
  <section class="pe-sec"><h2>Informations</h2><div class="fm">
    <label>Nom du produit *<input name="name" required minlength="2" maxlength="160" autocomplete="off"></label>
    <label>Catégorie<select name="category_id"><option value="">Aucune catégorie</option>${cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label>
    <label>Description<textarea name="description" rows="4" maxlength="2000"></textarea></label>
    <label>Référence (SKU)<input name="sku" maxlength="60" autocomplete="off"></label>
    <label>Unité<input name="unit" maxlength="40" placeholder="unité, pièce, lot…"></label></div></section>
  <section class="pe-sec"><h2>Prix</h2><div class="fm">
    <label>Prix de vente (FCFA) *<input name="sale_price" type="number" min="0" step="1" inputmode="numeric" required></label>
    <label>Ancien prix barré (facultatif)<input name="compare_at_price" type="number" min="0" step="1" inputmode="numeric"></label>
    <label>Prix promotionnel (facultatif)<input name="promo_price" type="number" min="0" step="1" inputmode="numeric"></label></div></section>
  <section class="pe-sec"><h2>Stock</h2><div class="fm">
    <label class="sw">Suivre le stock<input type="checkbox" name="track_stock"></label>
    ${isNew ? `<label id="pe-stock-new">Stock de départ<input name="initial_stock" type="number" min="0" step="1" inputmode="numeric" value="1"></label>`
      : `<p class="hint">Stock actuel : <b>${num(row.stock_qty)}</b> ${esc(row.unit || '')}</p><label id="pe-stock-edit">Ajouter ou retirer du stock (ex. 5 ou -2)<input name="stock_delta" type="number" step="1" inputmode="numeric" placeholder="0"></label>`}
    <label>Seuil d’alerte de stock<input name="low_stock_threshold" type="number" min="0" step="1" inputmode="numeric"></label></div></section>
  <section class="pe-sec"><h2>Publication</h2>
    <div class="pe-seg" role="radiogroup" aria-label="Publication"><label><input type="radio" name="active" value="0"><span><b>Brouillon</b><small>Non visible en boutique</small></span></label><label><input type="radio" name="active" value="1"><span><b>Publié</b><small>Visible en boutique</small></span></label></div>
    <div class="fm"><label class="sw">Mettre à la une dans la boutique<input type="checkbox" name="is_featured"></label></div>
    <div id="pe-check" class="pe-check" aria-live="polite"></div><div id="pe-preview" class="pe-preview"></div></section>
  <p id="pe-error" class="er" role="alert" hidden></p>
  <div class="pe-bar"><button type="button" id="pe-cancel" class="pe-btn">Annuler</button><button type="submit" id="pe-save" class="pe-btn pri">Enregistrer</button></div></form>`;

  const form = document.getElementById('pe-form'), photos = document.getElementById('pe-photos'), photoMsg = document.getElementById('pe-photo-msg'), errBox = document.getElementById('pe-error'), saveBtn = document.getElementById('pe-save');
  // Valeurs de départ
  const set = (n, v) => { if (form.elements[n]) form.elements[n].value = v == null ? '' : v; };
  if (row) { ['name', 'category_id', 'description', 'sku', 'unit', 'sale_price', 'compare_at_price', 'promo_price', 'low_stock_threshold'].forEach(n => set(n, row[n])); }
  else { set('unit', 'unité'); set('low_stock_threshold', 5); }
  form.elements.track_stock.checked = row ? !!row.track_stock : true;
  form.elements.is_featured.checked = !!(row && row.is_featured);
  form.elements.active.value = row && row.active ? '1' : '0';
  if (isNew) form.elements.active.value = '1';

  const okCount = () => T.filter(t => t.status === 'ok').length, uploading = () => T.some(t => t.status === 'up');
  const src = t => t.preview || publicUrl(t.path);
  const paint = () => {
    photos.innerHTML = T.map((t, i) => `<figure class="pe-tile ${t.status}">${t.status === 'ok' || t.preview ? `<img src="${esc(src(t))}" alt="Photo ${i + 1}">` : ''}
      ${i === 0 && t.status === 'ok' ? '<span class="pe-main">Principale</span>' : ''}
      ${t.status === 'up' ? `<span class="pe-over"><i class="pe-spin"></i>${esc(t.msg || 'Envoi…')}</span>` : ''}
      ${t.status === 'err' ? `<span class="pe-over bad">${esc(t.msg)}</span>` : ''}
      <figcaption>${t.status === 'ok' && i > 0 ? `<button type="button" data-a="main" data-k="${t.k}">Principale</button>` : ''}${t.status === 'err' ? `<button type="button" data-a="retry" data-k="${t.k}">Réessayer</button>` : ''}${t.status !== 'up' ? `<button type="button" data-a="remove" data-k="${t.k}" class="danger">Retirer</button>` : ''}</figcaption></figure>`).join('') || '<p class="pe-empty">Aucune photo pour le moment.</p>';
  };
  const note = t => { photoMsg.textContent = t || ''; };

  async function uploadTile(t) {
    t.status = 'up'; t.msg = 'Préparation…'; paint();
    try {
      if (!navigator.onLine) throw userErr('Vous êtes hors ligne : reconnectez-vous pour envoyer les photos.');
      let file = t.file;
      try { const buf = await file.arrayBuffer(); if (!buf.byteLength) throw new Error('vide'); file = new File([buf], file.name || 'photo.jpg', { type: file.type || 'image/jpeg' }); t.file = file; }
      catch (e) { throw userErr('Photo illisible (fichier vide ou stocké dans le cloud). Choisissez-la dans la Galerie de l’appareil.'); }
      t.msg = 'Compression…'; paint();
      const blob = await compressImage(file);
      t.msg = 'Envoi…'; paint();
      const path = `products/${S.id}/${Date.now()}-${crypto.randomUUID()}.${blob.type === 'image/jpeg' ? 'jpg' : 'webp'}`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
      if (error) throw error;
      t.path = path; t.fresh = true; t.status = 'ok'; t.msg = ''; t.file = null;
    } catch (e) { console.error(e); t.status = 'err'; t.msg = explainUploadError(e); }
    paint(); refresh();
  }
  async function addFiles(list) {
    const files = [...(list || [])].filter(f => f && f.size !== 0), room = MAX_PHOTOS - T.length;
    if (!files.length) return note('Aucune photo reçue : choisissez-la dans la Galerie de l’appareil (pas dans « Récents » du cloud).');
    note(files.length > room ? `${MAX_PHOTOS} photos maximum : ${files.length - Math.max(room, 0)} ignorée(s).` : '');
    for (const f of files.slice(0, Math.max(room, 0))) {
      const t = { k: crypto.randomUUID(), status: 'up', msg: 'Préparation…', preview: URL.createObjectURL(f), file: f }; T.push(t); paint();
      await uploadTile(t);
    }
  }
  for (const id of ['pe-one', 'pe-file', 'pe-cam']) { const inp = document.getElementById(id); inp.addEventListener('change', () => { const l = [...inp.files]; try { inp.value = ''; } catch (e) { /* ignoré */ } addFiles(l); }); }
  document.getElementById('pe-url-add').onclick = () => {
    const inp = document.getElementById('pe-url'), u = inp.value.trim();
    if (!/^https:\/\/\S+$/i.test(u)) return note('Entrez un lien complet commençant par https://');
    if (T.length >= MAX_PHOTOS) return note(`${MAX_PHOTOS} photos maximum.`);
    T.push({ k: crypto.randomUUID(), path: u, status: 'ok' }); inp.value = ''; note(''); paint(); refresh();
  };
  photos.onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const i = T.findIndex(t => t.k === b.dataset.k); if (i < 0) return;
    if (b.dataset.a === 'main') T.unshift(...T.splice(i, 1));
    else if (b.dataset.a === 'retry') return uploadTile(T[i]);
    else if (b.dataset.a === 'remove') { const [t] = T.splice(i, 1); if (t.fresh && t.path && !/^https?:/.test(t.path)) sb.storage.from(BUCKET).remove([t.path]).catch(() => {}); }
    paint(); refresh();
  };

  // Liste de contrôle + aperçu de la carte boutique, mis à jour pendant la saisie
  const read = () => ({ name: val(form, 'name').trim(), sale: val(form, 'sale_price'), promo: val(form, 'promo_price'), compare: val(form, 'compare_at_price'), track: form.elements.track_stock.checked,
    active: val(form, 'active') === '1', initial: Number(val(form, 'initial_stock') || 0), delta: Number(val(form, 'stock_delta') || 0) });
  function refresh() {
    const v = read(), total = isNew ? v.initial : Number(row.stock_qty) + v.delta;
    const stockFine = !v.track || total >= 1 || variantsInStock, infoFine = v.name.length >= 2 && v.sale !== '', photosFine = okCount() > 0;
    const li = (ok, text, warn) => `<li class="${ok ? 'ok' : warn ? 'warn' : 'bad'}">${icon(ok ? 'check' : 'alert')}<span>${esc(text)}</span></li>`;
    const visible = v.active && infoFine && stockFine;
    document.getElementById('pe-check').innerHTML = `<ul>${li(infoFine, 'Nom et prix renseignés')}${li(photosFine, photosFine ? 'Au moins une photo' : 'Aucune photo : la boutique affichera un fond « AFRIC INNOVATION »', true)}${li(stockFine, stockFine ? (v.track ? 'Stock disponible' : 'Stock non suivi') : 'Stock à 0 : le produit sera masqué en boutique', true)}</ul>
      <p class="pe-verdict ${visible ? 'ok' : 'warn'}">${visible ? 'Une fois enregistré, ce produit sera visible dans la boutique.' : !v.active ? 'Brouillon : ce produit ne sera pas visible dans la boutique.' : 'Publié, mais masqué en boutique tant que le nom, le prix et le stock ne sont pas valides.'}</p>`;
    const promo = v.promo !== '' && Number(v.promo) < Number(v.sale), price = promo ? v.promo : v.sale, first = T.find(t => t.status === 'ok'), img = first ? src(first) : '';
    document.getElementById('pe-preview').innerHTML = `<p class="pe-help">Aperçu dans la boutique</p><article class="pe-pcard"><div class="pe-pphoto">${img ? `<img src="${esc(img)}" alt="">` : '<span>AFRIC<br>INNOVATION</span>'}${promo ? '<em>Offre</em>' : ''}</div><div class="pe-pinfo"><h3>${esc(v.name || 'Nom du produit')}</h3><strong>${price !== '' ? fcfa(Number(price)) : '— FCFA'}</strong>${promo ? `<del>${fcfa(Number(v.sale))}</del>` : ''}</div></article>`;
    const sn = document.getElementById('pe-stock-new'), se = document.getElementById('pe-stock-edit'); if (sn) sn.hidden = !v.track; if (se) se.hidden = !v.track;
    saveBtn.textContent = v.active ? (isNew ? 'Enregistrer et publier' : 'Enregistrer (publié)') : 'Enregistrer le brouillon';
  }
  form.addEventListener('input', refresh); form.addEventListener('change', refresh);
  paint(); refresh();

  const showErr = t => { errBox.textContent = t; errBox.hidden = !t; if (t) errBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  document.getElementById('pe-cancel').onclick = () => {
    const fresh = T.filter(t => t.fresh && t.path && !/^https?:/.test(t.path)).map(t => t.path);
    if (fresh.length) sb.storage.from(BUCKET).remove(fresh).catch(() => {});
    location.hash = '#/products';
  };
  let busy = false;
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (busy) return; showErr('');
    if (uploading()) return showErr('Patientez : l’envoi des photos n’est pas terminé.');
    const v = read(), failed = T.filter(t => t.status === 'err').length;
    if (v.name.length < 2) return showErr('Le nom du produit doit contenir au moins 2 caractères.');
    if (v.sale === '' || Number(v.sale) < 0) return showErr('Indiquez le prix de vente.');
    if (v.promo !== '' && Number(v.promo) >= Number(v.sale)) return showErr('Le prix promotionnel doit être inférieur au prix de vente.');
    if (v.track && !isNew && Number(row.stock_qty) + v.delta < 0) return showErr('Le stock ne peut pas devenir négatif.');
    if (!navigator.onLine) return showErr('Vous êtes hors ligne : reconnectez-vous pour enregistrer le produit.');
    if (failed && !await confirmBox(`${failed} photo(s) n’ont pas pu être envoyées et seront ignorées. Enregistrer quand même ?`)) return;
    if (v.active && !okCount() && !await confirmBox('Ce produit n’a aucune photo. Le publier quand même ?')) return;
    const images = T.filter(t => t.status === 'ok').map(t => t.path);
    const pl = { id: S.id, isNew, name: v.name, sku: val(form, 'sku').trim() || null, description: val(form, 'description').trim() || null, category_id: val(form, 'category_id') || null,
      sale_price: Math.round(Number(v.sale)), compare_at_price: intOrNull(v.compare), promo_price: intOrNull(v.promo), unit: val(form, 'unit').trim() || 'unité',
      track_stock: v.track, low_stock_threshold: Number(val(form, 'low_stock_threshold') || 5), is_featured: form.elements.is_featured.checked, active: v.active, images,
      initial_stock: isNew && v.track ? v.initial : 0, stock_delta: !isNew && v.track ? v.delta : 0 };
    busy = true; saveBtn.disabled = true; saveBtn.textContent = 'Enregistrement…';
    try {
      const res = await saveProduct(pl) || {};
      const removed = [...originals].filter(p => !images.includes(p) && !/^https?:/.test(p));
      if (removed.length) sb.storage.from(BUCKET).remove(removed).catch(() => {});
      let text = `« ${pl.name} » enregistré. `, kind = 'ok';
      if (res.warning) { text = res.warning + ' '; kind = 'warn'; }
      if (pl.active) { const c = await shopCheck(S.id); text += shopMsg(c); if (!c.ok || c.warn) kind = 'warn'; } else text += 'Brouillon : non visible dans la boutique.';
      setFlash(kind, text.trim()); location.hash = '#/products';
    } catch (err) { console.error(err); showErr(errMsg(err)); busy = false; saveBtn.disabled = false; refresh(); }
  });
}

// =====================================================================  DIAGNOSTIC
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
async function pendingQueue() {
  try {
    return await new Promise((ok, no) => { const r = indexedDB.open('afric-queue', 1); r.onerror = () => no(r.error);
      r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'n', autoIncrement: true });
      r.onsuccess = () => { const c = r.result.transaction('q').objectStore('q').count(); c.onsuccess = () => ok(c.result); c.onerror = () => no(c.error); }; });
  } catch (e) { return null; }
}
async function runDiagnostic() {
  const d = document.createElement('dialog'); d.className = 'pe-diag';
  d.innerHTML = `<header class="dlg-head"><h2>Diagnostic produits</h2><button type="button" class="dlg-x" aria-label="Fermer">${icon('close')}</button></header><ul id="pd-list" class="pd-list"><li class="run"><span>Vérification en cours…</span></li></ul><p class="hint" id="pd-foot"></p>`;
  document.body.append(d); d.showModal(); d.onclose = () => d.remove(); d.querySelector('.dlg-x').onclick = () => d.close();
  const out = []; const add = (k, t, detail) => { out.push(`<li class="${k}">${icon(k === 'ok' ? 'check' : 'alert')}<span><b>${esc(t)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</span></li>`); d.querySelector('#pd-list').innerHTML = out.join(''); };
  const sess = (await sb.auth.getSession()).data.session;
  add(sess ? 'ok' : 'bad', sess ? 'Connexion à l’administration' : 'Session absente', sess ? sess.user.email : 'Reconnectez-vous.');
  add(navigator.onLine ? 'ok' : 'bad', navigator.onLine ? 'Réseau disponible' : 'Hors ligne', navigator.onLine ? '' : 'Les enregistrements et envois de photos exigent une connexion.');
  const q = await pendingQueue();
  if (q) add('warn', `${q} saisie(s) ou photo(s) en attente d’envoi`, 'Ces éléments sont restés sur le téléphone. Touchez la pastille « en attente » en bas de l’écran, puis « Envoyer maintenant ».');
  else if (q === 0) add('ok', 'Aucune saisie bloquée hors ligne');
  let need = false;
  const { data: dg, error: de } = await sb.rpc('admin_products_diagnostic');
  if (de) { if (missingFn(de)) { need = true; add('bad', 'Le fichier PRODUITS-REFONTE.sql n’a pas encore été exécuté', 'Supabase > SQL Editor > collez le contenu de database/PRODUITS-REFONTE.sql > Run. Sans cela, la sauvegarde utilise l’ancienne méthode.'); } else add('bad', 'Contrôle serveur impossible', errMsg(de)); }
  else {
    add(dg.can_write_products ? 'ok' : 'bad', dg.can_write_products ? 'Droit d’écriture sur les produits' : 'Ce compte ne peut pas modifier les produits', dg.can_write_products ? '' : 'Rôle ou permissions « products » à corriger (Équipe et employés).');
    add(dg.can_write_stock ? 'ok' : 'warn', dg.can_write_stock ? 'Droit sur le stock' : 'Pas de droit « stock »', dg.can_write_stock ? '' : 'Le stock de départ est géré par la fonction de sauvegarde ; seule la page Stock est limitée.');
    add(dg.bucket_exists && dg.bucket_public ? 'ok' : 'bad', dg.bucket_exists ? (dg.bucket_public ? 'Dossier de photos public' : 'Dossier de photos privé') : 'Dossier de photos « public-media » absent', dg.bucket_exists && dg.bucket_public ? `Limite ${Math.round((dg.bucket_limit_bytes || 0) / 1048576)} Mo` : 'La boutique ne pourrait pas afficher les photos.');
    const miss = ['images', 'compare_at_price', 'promo_price', 'is_featured', 'published_at', 'category_id'].filter(c => !(dg.columns_found || []).includes(c));
    add(miss.length ? 'bad' : 'ok', miss.length ? 'Colonnes produits manquantes' : 'Colonnes produits à jour', miss.join(', '));
    add(dg.anon_can_read_products ? 'ok' : 'bad', dg.anon_can_read_products ? 'La boutique peut lire les produits' : 'La boutique n’a pas le droit de lire les produits');
    add(dg.anon_can_read_variants ? 'ok' : 'warn', dg.anon_can_read_variants ? 'La boutique peut lire les variantes' : 'Variantes non lisibles par la boutique');
    add('ok', `${dg.products_total} produit(s) · ${dg.products_active} publié(s) · ${dg.products_visible} visible(s) en boutique`);
  }
  // Essai réel d'envoi d'une photo, lecture publique, puis suppression
  try {
    const bin = atob(TINY_PNG), bytes = Uint8Array.from(bin, c => c.charCodeAt(0)), path = `products/_diagnostic/${crypto.randomUUID()}.png`;
    const up = await sb.storage.from(BUCKET).upload(path, new Blob([bytes], { type: 'image/png' }), { contentType: 'image/png', upsert: false });
    if (up.error) add('bad', 'Envoi de photo refusé', explainUploadError(up.error));
    else {
      add('ok', 'Envoi de photo réussi');
      const r = await fetch(publicUrl(path) + '?v=' + Date.now(), { cache: 'no-store' }).catch(() => null);
      add(r && r.ok ? 'ok' : 'bad', r && r.ok ? 'Photo lisible publiquement' : 'Photo envoyée mais illisible publiquement', r && r.ok ? '' : 'Le dossier « public-media » doit être public (PRODUITS-REFONTE.sql).');
      sb.storage.from(BUCKET).remove([path]).catch(() => {});
    }
  } catch (e) { add('bad', 'Envoi de photo impossible', explainUploadError(e)); }
  // Lecture exactement comme la boutique (visiteur non connecté)
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/products?select=id,name,product_variants(id,stock_qty,active)&active=eq.true&limit=5`, { headers: { apikey: SUPABASE_KEY }, cache: 'no-store' });
    if (r.ok) { const rows = await r.json(); add('ok', 'Lecture boutique (visiteur) réussie', `${rows.length} produit(s) publié(s) retourné(s) pour cet essai.`); }
    else add('bad', `La boutique ne peut pas lire le catalogue (erreur ${r.status})`, 'Exécutez database/PRODUITS-REFONTE.sql dans Supabase.');
  } catch (e) { add('bad', 'Lecture boutique impossible', 'Réseau ou configuration Supabase.'); }
  d.querySelector('#pd-foot').textContent = need ? 'Exécutez d’abord PRODUITS-REFONTE.sql, puis relancez ce diagnostic.' : 'Si tout est vert et qu’un problème subsiste, notez le message rouge ci-dessus.';
}

// =====================================================================  POINT D'ENTRÉE (routeur)
const sub = () => location.hash.replace(/^#\/?/, '').split('/')[1] || '';
export default () => { document.title = 'Produits — Administration'; return sub() ? editorShell(sub()) : listShell(); };
export async function mount() { const s = sub(); return s ? mountEditor(s) : mountList(); }
