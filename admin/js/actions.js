import { sb } from './supabase.js';
import { esc, icon } from './ui.js';
import { uploadImages, publicUrl, warnIfPrivate, compressImage, pickImages, bindPicker, photoPreview } from './images.js';
import { loadCatalogue, linesEditor, wireLines, readLines, readExtras, checkPhone } from './components/lines.js';
import { field, msgs, bindForm } from './components/forms.js';
import { userErr, errMsg } from './auth.js';
import { state } from './state.js';
import { fcfa, ROLE } from './fmt.js';
import { openDocument } from './documents.js';
import { toast, alertBox, confirmBox } from './dialogs.js';
import { isShop, isDelivery, shopActions, statusLabel } from './order-flow.js';
const ok = ({ data, error }) => { if (error) throw error.code === 'P0001' ? userErr(error.message) : error; return data; };
// Upload direct des images produit depuis le formulaire d'administration.
async function uploadProductImages(productId, files) {
  const selected = [...(files || [])].filter(f => f && f.size).slice(0,8), paths = [];
  if (!selected.length) return [];
  try {
    for (const file of selected) {
      const blob=await compressImage(file);
      const path=`products/${productId}/${Date.now()}-${crypto.randomUUID()}.webp`;
      const up=await sb.storage.from('public-media').upload(path,blob,{contentType:'image/webp',cacheControl:'31536000',upsert:false});
      if(up.error) throw up.error; paths.push(path);
    }
    const current=ok(await sb.from('products').select('images').eq('id',productId).single());
    const images=[...(Array.isArray(current.images)?current.images:[]),...paths];
    ok(await sb.from('products').update({images,image_path:images[0]||null}).eq('id',productId));
    return paths;
  } catch(error) { if(paths.length) await sb.storage.from('public-media').remove(paths); throw error; }
}

const frame = (title, body) => `<header class="dlg-head"><h2>${title}</h2><button type="button" class="dlg-x" aria-label="Fermer">${icon('close')}</button></header><form class="fm" id="dlgform">${body}${msgs}<div class="dlg-foot"><button type="button" id="x" class="ghost">Annuler</button><button class="pill" type="submit">Enregistrer</button></div></form>`;
const select = (label, name, opts) => `<label>${label}<select name="${name}">${opts.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
function dialog(title, body, run, done, setup) {
  const d = document.createElement('dialog');
  d.innerHTML = frame(title, body);
  document.body.append(d); d.showModal(); d.querySelector('.dlg-x').onclick = () => d.close();
  const pickBtn=d.querySelector('#pickProductPhotos'), photoBox=d.querySelector('#productPreview');
  if(pickBtn&&photoBox){
    d._photos=[];
    bindPicker(pickBtn,Number(pickBtn.dataset.max)||8,t=>{photoBox.innerHTML=`<span>${t}</span>`;},async r=>{
      if(!r.files.length&&!r.rejected) return;
      d._photos=r.files;
      photoBox.innerHTML=(r.files.length?photoPreview(r.files):`<span>Aucune image reçue (${esc(r.errors.join(' ; '))}). Choisissez la photo dans la Galerie de l’appareil (pas dans « Récents » du cloud).</span>`)+(r.rejected&&r.files.length?`<small class="product-upload-hint">${esc(r.errors.join(' ; '))}</small>`:'');
    });
  }
  // Choix de la photo : galerie (une), plusieurs, ou appareil photo. Plusieurs max => les choix s'ajoutent ; un seul => remplace.
  const picks=[...d.querySelectorAll('[data-pick]')], pbox=d.querySelector('#productPreview');
  if(picks.length&&pbox){
    const max=Number(d.querySelector('[data-pmax]')?.dataset.pmax)||8; d._photos=[];
    const draw=extra=>{pbox.innerHTML=d._photos.length?photoPreview(d._photos)+`<button type="button" class="ghost" data-clear-photos>Tout effacer</button>`:'<span>Aucune image sélectionnée</span>';if(extra)pbox.insertAdjacentHTML('beforeend',`<small class="product-upload-hint">${esc(extra)}</small>`);};
    pbox.onclick=e=>{if(e.target.closest('[data-clear-photos]')){d._photos=[];draw();}};
    picks.forEach(b=>bindPicker(b,b.dataset.pick==='multi'?max:1,t=>{pbox.innerHTML=`<span>${t}</span>`;},async r=>{
      if(!r.files.length&&!r.rejected) return;
      if(r.files.length) d._photos=(max>1?[...d._photos,...r.files]:r.files).slice(0,max);
      draw(r.rejected?(r.errors.join(' ; ')+' — choisissez la photo dans la Galerie de l’appareil.'):'');
    }));
  }
  d.onclose = () => d.remove(); d.querySelector('#x').onclick = () => d.close();
  sheetUp(d);
  if (setup) setup(d);
  bindForm('dlgform', async (v, form) => { await run(v, form); d.close(); done(); });
}
const num = name => `min="1" step="1" required inputmode="numeric"`;
const client = () => field('Client', 'name', 'text', 'required maxlength="160"');
async function create(table, itemTable, key, v, lines, extra = {}) {
  const o = ok(await sb.from(table).insert({ customer_name: v.name.trim(), customer_phone: checkPhone(v.phone), ...extra }).select('id').single());
  const r = await sb.from(itemTable).insert(lines.map(l => ({ ...l, [key]: o.id })));
  if (r.error) { await sb.from(table).delete().eq('id', o.id); ok(r); }
  return o.id;
}
const phoneField = () => field('Téléphone (facultatif)', 'phone', 'tel', 'maxlength="20" inputmode="tel" autocomplete="off"');
// Ouvre le formulaire à lignes (catalogue chargé une fois) pour une commande ou un devis.
const openLines = async (title, head, run, done, initial = [], extras = {}) => {
  const cat = await loadCatalogue();
  dialog(title, head + linesEditor(cat, initial, extras), run, done, d => wireLines(d, cat));
};
export const NEW = {
  orders: ['Nouvelle commande', done => openLines('Commande comptoir', client() + phoneField(), async (v, f) => {
    const lines = readLines(f); await create('orders', 'order_items', 'order_id', v, lines, readExtras(f, lines));
  }, done)],
  quotes: ['Nouveau devis', done => openLines('Nouveau devis', client() + phoneField(), async (v, f) => {
    const lines = readLines(f), id = await create('quotes', 'quote_items', 'quote_id', v, lines, readExtras(f, lines));
    ok(await sb.from('quotes').update({ status: 'validated' }).eq('id', id));
  }, done)],
  products: ['Nouveau produit', done => dialog('Nouveau produit',
    field('Nom du produit','name','text','required minlength="2" maxlength="160"')+
    field('Référence / SKU','sku','text','maxlength="60"')+
    textarea('Description','description')+
    field('Prix de vente (FCFA)','price','number','min="0" step="1" required')+
    field('Ancien prix barré (FCFA, facultatif)','compare','number','min="0" step="1"')+
    field('Prix promotionnel (FCFA, facultatif)','promo','number','min="0" step="1"')+
    checkbox('Suivre le stock','track',true)+checkbox('Afficher dans la boutique','active',true)+checkbox('Mettre à la une','featured',false),
    async v=>ok(await sb.from('products').insert({name:v.name,sku:v.sku||null,description:v.description||null,sale_price:+v.price,compare_at_price:v.compare===''?null:+v.compare,promo_price:v.promo===''?null:+v.promo,track_stock:!!v.track,active:!!v.active,is_featured:!!v.featured})),done)],
  suppliers: ['Nouveau fournisseur', done => dialog('Nouveau fournisseur', field('Nom', 'name', 'text', 'required minlength="2"') + field('Téléphone', 'phone', 'tel'), async v =>
    ok(await sb.from('suppliers').insert({ name: v.name, phone: v.phone || null })), done)],
  purchases: ['Nouvel achat', async done => {
    const s = ok(await sb.from('suppliers').select('id,name').order('name')), p = ok(await sb.from('products').select('id,name').order('name'));
    if (!s.length || !p.length) throw userErr('Créez d’abord un fournisseur et un produit.');
    dialog('Nouvel achat', select('Fournisseur', 'sup', s.map(x => [x.id, x.name])) + select('Produit', 'prod', p.map(x => [x.id, x.name])) + field('Quantité', 'qty', 'number', num()) + field('Coût unitaire (FCFA)', 'cost', 'number', 'min="0" required'), async v => {
      const o = ok(await sb.from('purchases').insert({ supplier_id: v.sup }).select('id').single());
      const r = await sb.from('purchase_items').insert({ purchase_id: o.id, product_id: v.prod, quantity: +v.qty, unit_cost: +v.cost });
      if (r.error) { await sb.from('purchases').delete().eq('id', o.id); ok(r); }
    }, done);
  }],
  stock: ['Mouvement de stock', async done => {
    const p = ok(await sb.from('products').select('id,name').eq('track_stock', true).order('name'));
    dialog('Mouvement de stock', select('Produit', 'id', p.map(x => [x.id, x.name])) + select('Motif', 'reason', [['purchase', 'Entrée (achat)'], ['return', 'Retour client'], ['loss', 'Perte (sortie)']]) + field('Quantité', 'qty', 'number', num()), async v =>
      ok(await sb.from('stock_movements').insert({ product_id: v.id, reason: v.reason, delta: v.reason === 'loss' ? -v.qty : +v.qty })), done);
  }]
};
const STATUS = [['confirmed', 'Confirmée'], ['in_production', 'En production'], ['ready', 'Prête'], ['delivered', 'Livrée'], ['cancelled', 'Annulée']];
export const ROW = {
  quotes: [
    ['Chiffrer', async (r, done) => {
      const q = ok(await sb.from('quotes').select('description,discount,delivery_fee').eq('id', r.id).single());
      const items = ok(await sb.from('quote_items').select('id,product_id,service_id,label,quantity,unit_price').eq('quote_id', r.id).order('created_at'));
      const ask = q.description ? `<p class="hint"><b>Demande du client :</b> ${esc(q.description)}</p>` : '';
      await openLines(`Devis ${esc(r.number)}`, ask, async (v, f) => {
        const lines = readLines(f), extra = readExtras(f, lines), old = ok(await sb.from('quote_items').select('id').eq('quote_id', r.id));
        ok(await sb.from('quote_items').insert(lines.map(l => ({ ...l, quote_id: r.id }))));
        if (old.length) ok(await sb.from('quote_items').delete().in('id', old.map(x => x.id)));
        ok(await sb.from('quotes').update({ ...extra, status: 'validated' }).eq('id', r.id));
      }, done, items, q);
    }],
    ['Convertir en commande', async (r, done) => { ok(await sb.rpc('convert_quote_to_order', { p_quote_id: r.id })); done(); }],
    ['Aperçu / PDF', r => openDocument('quotes', r.id)]
  ],
  purchases: [['Réceptionner', async (r, done) => { ok(await sb.rpc('receive_purchase', { p_purchase_id: r.id })); done(); }]],
  orders: [
    ['Statut', (r, done) => {
      // Boutique : seules les étapes suivantes du bon parcours sont proposées. Services : liste habituelle.
      const options = isShop(r) ? shopActions(r) : STATUS;
      if (!options.length) return toast('Cette commande est clôturée.');
      const info = isShop(r) ? `<p class="hint">Boutique · ${isDelivery(r) ? 'Livraison à domicile' : 'Retrait en boutique'} · Actuellement : <b>${esc(statusLabel(r, r.status))}</b></p>` : '';
      return dialog(`Statut ${esc(r.number)}`, info + select('Nouveau statut', 'status', options), async v =>
        ok(await sb.from('orders').update({ status: v.status }).eq('id', r.id)), done);
    }],
    ['Paiement', (r, done) => dialog(`Paiement ${esc(r.number)}`, `<p>Reste : ${fcfa(r.total - r.amount_paid)}</p>` + field('Montant reçu en espèces (FCFA)', 'amount', 'number', num()), async v =>
      ok(await sb.from('payments').insert({ order_id: r.id, amount: +v.amount, method: 'cash' })), done)],
    ['Devis / Facture', async (r, done) => {
      const o = ok(await sb.from('orders').select('circuit,quote_id,status').eq('id', r.id).single());
      // Service issu d'un devis, pas encore confirmé : on montre le devis. Sinon : la facture.
      if (o.circuit === 'service' && o.quote_id && o.status === 'pending') return openDocument('quotes', o.quote_id);
      const found = ok(await sb.from('invoices').select('id').eq('order_id', r.id).neq('status', 'cancelled').limit(1));
      const id = found[0]?.id || ok(await sb.rpc('create_invoice_from_order', { p_order_id: r.id }));
      done(); return openDocument('invoices', id);
    }],
    ['Livraison', (r, done) => dialog(`Réception ${esc(r.number)}`,
      select('Mode', 'mode', [['delivery', 'Livraison (payante)'], ['pickup', 'Retrait en boutique']]) + field('Frais de livraison (FCFA)', 'fee', 'number', 'min="0" step="1"'),
      async v => {
        const fee = v.mode === 'delivery' ? Math.round(+v.fee || 0) : 0;
        if (v.mode === 'delivery' && fee <= 0) throw userErr('La livraison est payante : indiquez un montant.');
        ok(await sb.from('orders').update({ delivery_mode: v.mode, delivery_fee: fee }).eq('id', r.id));
        ok(await sb.from('deliveries').update({ fee }).eq('order_id', r.id));
      }, done)]
  ],
  payments: [
    ['Valider le paiement', (r, done) => dialog('Vérifier le paiement',
      `<p>Montant : ${fcfa(r.amount)}</p><p>Mode : ${esc(r.method)}</p><p>Référence : ${esc(r.reference || 'Non renseignée')}</p><p>Confirmez uniquement après rapprochement effectif du transfert.</p>`,
      async () => ok(await sb.from('payments').update({status:'validated'}).eq('id',r.id).eq('status','pending')), done)],
    ['Rejeter', (r, done) => dialog('Rejeter le paiement',
      '<p>Le paiement reste dans l’historique et la commande ne sera pas marquée comme payée.</p>',
      async () => ok(await sb.from('payments').update({status:'rejected'}).eq('id',r.id).eq('status','pending')), done)]
  ],
  deliveries: [
    ['Mettre à jour', (r, done) => dialog('Suivi de livraison',
      select('État','status',[['to_prepare','À préparer'],['in_transit','En cours de livraison'],['delivered','Livrée'],['failed','Incident']]) +
      field('Livreur','courier','text','maxlength="120"') + field('Téléphone du livreur','phone','tel','maxlength="20"') +
      field('Date prévue','scheduled','datetime-local') + textarea('Notes','notes',500),
      async v => ok(await sb.from('deliveries').update({status:v.status,courier_name:v.courier||null,phone:v.phone||null,
        scheduled_at:v.scheduled||null,delivered_at:v.status==='delivered'?new Date().toISOString():null,notes:v.notes||null}).eq('id',r.id)), done)]
  ],
  invoices: [['PDF / Partager', r => openDocument('invoices', r.id)]],
  receipts: [['PDF / Partager', r => openDocument('receipts', r.id)]]
};

// CRUD catalogue et gestion courante — champs alignés sur database/schema.sql.
const slugify = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
const checkbox = (label, name, checked=true) => `<label class="row sw"><span>${label}</span><input type="checkbox" name="${name}" ${checked?'checked':''}></label>`;
const textarea = (label,name,max=2000) => `<label>${label}<textarea name="${name}" rows="3" maxlength="${max}"></textarea></label>`;
const toggle = async (table, id, fieldName, value) => ok(await sb.from(table).update({[fieldName]:value}).eq('id',id));
const editDialog = (title, body, initial, run, done) => {
  const d = document.createElement('dialog');
  d.innerHTML = frame(title, body);
  document.body.append(d); d.showModal(); d.onclose=()=>d.remove(); d.querySelector('#x').onclick=()=>d.close(); d.querySelector('.dlg-x').onclick=()=>d.close(); sheetUp(d);
  for (const [k,v] of Object.entries(initial||{})) { const f=d.querySelector(`[name="${k}"]`); if(f) { if(f.type==='checkbox') f.checked=!!v; else f.value=v??''; } }
  bindForm('dlgform',async v=>{await run(v,d.querySelector('form'));d.close();done();});
  return d;
};
const editButton = (title, body, initial, table, id, map, done) =>
  editDialog(title,body,initial,async v=>ok(await sb.from(table).update(map(v)).eq('id',id)),done);

// Bloc « photo » des formulaires de création (services, réalisations) : même sélecteur que pour les produits.
const photoBlock = (label, max) => {
  const opt = (mode, text, attrs = '', cls = '') => `<label class="photo-opt${cls}" data-pick="${mode}">${icon('photo')}<span>${text}</span><input type="file" accept="image/*" ${attrs}></label>`;
  return `<section class="product-upload" data-pmax="${max}"><div class="product-upload-head"><span class="product-upload-icon">${icon('photo')}</span><div><b>${label}</b><small>${max > 1 ? max + ' images maximum' : '1 image'} · facultatif</small></div></div><div class="photo-opts${max > 1 ? ' stack' : ''}">${opt('add', 'Ajouter une photo', '', ' primary')}${max > 1 ? opt('multi', 'Plusieurs photos', 'multiple') : ''}${opt('cam', 'Prendre une photo', 'capture="environment"')}</div><div class="product-preview" id="productPreview"><span>Aucune image sélectionnée</span></div></section>`;
};
// Envoie les photos choisies APRÈS la création : l'enregistrement est conservé même si l'envoi échoue.
async function attachPhotos(table, id, form, max, multi) {
  const picked = (form.closest('dialog')?._photos || []).slice(0, max); if (!picked.length) return;
  try {
    const paths = await uploadImages(`${table}/${id}`, picked, max);
    const patch = multi ? { images: paths, image_path: paths[0] || null } : { image_path: paths[0] || null };
    try { ok(await sb.from(table).update(patch).eq('id', id)); } catch (e) { await sb.storage.from('public-media').remove(paths); throw e; }
    if (paths.length) setTimeout(() => warnIfPrivate(paths[0]), 300);
  } catch (error) {
    console.error(error);
    setTimeout(() => alertBox('L’enregistrement a été créé, mais la photo n’a pas pu être envoyée : ' + errMsg(error) + '\n\nAjoutez-la ensuite depuis la Médiathèque.'), 300);
  }
}
NEW.services = ['Nouveau service', done => dialog('Nouveau service',
  photoBlock('Photo du service',1)+
  field('Nom','name','text','required minlength="2" maxlength="160"')+
  textarea('Description','description')+
  field('Prix de base (FCFA, vide = sur devis)','price','number','min="0"')+
  field('Unité de prix','unit','text','maxlength="40"')+
  checkbox('Publier immédiatement','active',true),
  async (v,form)=>{const row=ok(await sb.from('services').insert({name:v.name,slug:slugify(v.name),description:v.description||null,base_price:v.price===''?null:+v.price,price_unit:v.unit||null,active:!!v.active}).select('id').single());await attachPhotos('services',row.id,form,1,false);},done)];
NEW.achievements = ['Nouvelle réalisation', done => dialog('Nouvelle réalisation',
  photoBlock('Photos de la réalisation',8)+
  field('Titre','title','text','required minlength="2" maxlength="160"')+
  field('Catégorie','category','text','maxlength="80"')+
  textarea('Description','description')+
  checkbox('Publier','published',false),
  async (v,form)=>{const row=ok(await sb.from('achievements').insert({title:v.title,category:v.category||null,description:v.description||null,published:!!v.published}).select('id').single());await attachPhotos('achievements',row.id,form,8,true);},done)];
NEW.promotions = ['Nouvelle promotion', done => dialog('Nouvelle promotion',
  field('Code (ex. NOEL2026)','code','text','required minlength="3" maxlength="30" pattern="[A-Za-z0-9_-]+"')+
  field('Libellé','label','text','required minlength="2" maxlength="160"')+
  select('Type','kind',[['percent','Pourcentage'],['fixed','Montant fixe']])+
  field('Valeur','value','number','required min="1"')+
  field('Montant minimum de commande (FCFA)','minimum','number','min="0"')+
  checkbox('Promotion active','active',true),
  async v=>ok(await sb.from('promotions').insert({code:v.code.toUpperCase(),label:v.label,kind:v.kind,value:+v.value,min_order_amount:+(v.minimum||0),active:!!v.active})),done)];
NEW.expenses = ['Nouvelle dépense', done => dialog('Nouvelle dépense',
  field('Libellé','label','text','required minlength="2" maxlength="200"')+
  field('Catégorie','category','text','required minlength="2" maxlength="80"')+
  field('Montant (FCFA)','amount','number','required min="1" step="1"')+
  field('Date','date','date','required')+
  textarea('Notes','notes',1000),
  async v=>ok(await sb.from('expenses').insert({label:v.label,category:v.category,amount:+v.amount,expense_date:v.date,notes:v.notes||null})),done)];
// Fenêtre « feuille du bas » : coins arrondis en haut, poignée, glisser vers le bas pour fermer.
const sheetUp = d => {
  if (d.classList.contains('sheet')) return;
  d.classList.add('sheet');
  const g = document.createElement('i'); g.className = 'sheet-grab'; g.setAttribute('aria-hidden', 'true'); d.prepend(g);
  let y0 = null, dy = 0;
  const zone = d.querySelector('.dlg-head') || g, area = [g, zone];
  area.forEach(el => { el.style.touchAction = 'none';
    el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; d.style.transition = 'none'; el.setPointerCapture?.(e.pointerId); });
    el.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); d.style.transform = `translateY(${dy}px)`; });
    const end = () => { if (y0 == null) return; y0 = null; d.style.transition = ''; if (dy > 110) d.close(); else d.style.transform = ''; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  });
};
// Remplace la création produit/fournisseur par des formulaires alignés sur le schéma.
NEW.products = ['Nouveau produit', done => dialog('Nouveau produit',
  photoBlock('Photos du produit',8)+
  field('Nom du produit','name','text','required minlength="2" maxlength="160"')+
  field('Référence SKU','sku','text','maxlength="60"')+textarea('Description','description')+
  field('Prix de vente (FCFA)','price','number','min="0" required step="1"')+
  field('Ancien prix barré (FCFA)','compare','number','min="0" step="1"')+
  field('Prix promotionnel (FCFA)','promo','number','min="0" step="1"')+
  field('Unité','unit','text','maxlength="40"')+
  field('Seuil d’alerte stock','threshold','number','min="0" step="0.01"')+field('Stock initial (le produit n’apparaît dans la boutique que si le stock est supérieur à 0)','initial_stock','number','min="0" step="0.01" value="1"')+
  checkbox('Mettre à la une','featured',false)+checkbox('Suivre le stock','track_stock',true)+checkbox('Afficher dans la boutique','active',true),
  async (v,form)=>{const product=ok(await sb.from('products').insert({name:v.name,sku:v.sku||null,description:v.description||null,sale_price:+v.price,compare_at_price:v.compare===''?null:+v.compare,promo_price:v.promo===''?null:+v.promo,unit:v.unit||'unité',track_stock:!!v.track_stock,low_stock_threshold:+(v.threshold||5),is_featured:!!v.featured,active:!!v.active}).select('id').single());
    try { const qty=Number(v.initial_stock||0);
      if(qty>0){const movement=await sb.from('stock_movements').insert({product_id:product.id,delta:qty,reason:'initial',note:'Stock initial à la création'});if(movement.error)throw movement.error;}
    } catch(error){await sb.from('products').delete().eq('id',product.id);throw error;}
    // Le produit est conservé même si l'envoi des photos échoue : on ne perd pas la saisie.
    const picked=form.closest('dialog')?._photos||[], chosen=picked.length;
    if(!chosen) setTimeout(()=>alertBox('Le produit est créé SANS photo : il s’affichera avec un fond de remplacement. Utilisez le bouton Photos de sa carte pour en ajouter.'),300);
    if(v.track_stock&&!(Number(v.initial_stock||0)>0)) setTimeout(()=>alertBox('Attention : le stock est à 0 et « Suivre le stock » est activé. Le produit n’apparaîtra pas dans la boutique tant qu’il n’a pas de stock. Ajoutez du stock ou décochez « Suivre le stock ».'),600);
    try { const up=await uploadProductImages(product.id,picked); if(up.length) setTimeout(()=>warnIfPrivate(up[0]),300); }
    catch(error){ console.error(error); setTimeout(()=>alertBox('Le produit a été créé, mais les photos n’ont pas pu être envoyées : '+errMsg(error)+'\n\nUtilisez le bouton Photos de la carte du produit pour réessayer.'),300); }
  },done,sheetUp)];
NEW.suppliers = ['Nouveau fournisseur', done => dialog('Nouveau fournisseur',
  field('Nom','name','text','required minlength="2" maxlength="160"')+
  field('Personne à contacter','contact','text','maxlength="120"')+
  field('Téléphone','phone','tel','maxlength="20"')+
  field('E-mail','email','email','maxlength="254"')+
  field('Adresse','address','text','maxlength="300"')+
  textarea('Notes','notes',1000),
  async v=>ok(await sb.from('suppliers').insert({name:v.name,contact_name:v.contact||null,phone:v.phone||null,email:v.email||null,address:v.address||null,notes:v.notes||null})),done)];

ROW.services = [
  ['Modifier', (r,done)=>editButton('Modifier le service',
    field('Nom','name','text','required minlength="2" maxlength="160"')+textarea('Description','description')+
    field('Prix de base (FCFA)','price','number','min="0"')+field('Unité','unit','text','maxlength="40"'),
    {name:r.name,description:r.description,price:r.base_price,unit:r.price_unit},'services',r.id,
    v=>({name:v.name,slug:slugify(v.name),description:v.description||null,base_price:v.price===''?null:+v.price,price_unit:v.unit||null}),done)],
  ['Activer / désactiver',async(r,done)=>{await toggle('services',r.id,'active',!r.active);done();}],
  ['Ajouter / changer la photo',()=>{location.hash='#/media/services';}]
];

// Gestion des photos d'un produit : voir, retirer, ajouter (compression WebP automatique).
const managePhotos = (r, done) => {
  let chosen = [];
  const cur = [...new Set([...(Array.isArray(r.images) ? r.images : []), r.image_path].filter(Boolean))];
  const dlg = editDialog(`Photos · ${esc(r.name)}`,
    `<div class="keep-grid">${cur.map((p, i) => `<label class="keep"><img src="${esc(publicUrl(p))}" alt="Photo ${i + 1}"><span><input type="checkbox" name="keep_${i}" checked> ${i ? 'Conserver' : 'Principale'}</span></label>`).join('') || '<p class="hint">Aucune photo pour le moment.</p>'}</div>` +
    `<label class="product-file" id="pickNewPhotos">${icon('photo')} Ajouter des photos<input type="file" accept="image/*" multiple></label><div class="product-preview" id="newPreview"></div><p class="hint">8 photos maximum · la première est la photo principale.</p>`,
    {}, async (v, form) => {
      const files = chosen;
      const kept = cur.filter((p, i) => v['keep_' + i]), removed = cur.filter((p, i) => !v['keep_' + i]);
      if (!files.length && !removed.length) throw userErr('Choisissez au moins une photo à ajouter.');
      const added = await uploadImages(`products/${r.id}`, files, 8), images = [...kept, ...added];
      try { ok(await sb.from('products').update({ images, image_path: images[0] || null }).eq('id', r.id)); }
      catch (e) { if (added.length) await sb.storage.from('public-media').remove(added); throw e; }
      if (removed.length) { try { await sb.storage.from('public-media').remove(removed); } catch (e) { console.warn(e); } }
      if (added.length) setTimeout(() => warnIfPrivate(added[0]), 300);
    }, done);
  const btn = dlg?.querySelector('#pickNewPhotos'), pv = dlg?.querySelector('#newPreview');
  if (btn && pv) bindPicker(btn, 8, t => { pv.innerHTML = `<small>${t}</small>`; }, async r => { if (!r.files.length && !r.rejected) return; chosen = r.files; pv.innerHTML = r.files.length ? photoPreview(r.files) : `<small>Photo illisible (${esc(r.errors.join(' ; '))}) : choisissez-la dans la Galerie de l’appareil.</small>`; });
};
ROW.products = [
  ['Modifier le produit', (r,done)=>editButton('Modifier le produit',
    field('Nom','name','text','required minlength="2" maxlength="160"')+field('Référence SKU','sku','text','maxlength="60"')+
    textarea('Description','description')+field('Prix de vente (FCFA)','price','number','required min="0" step="1"')+
    field('Ancien prix barré (FCFA)','compare','number','min="0" step="1"')+field('Prix promotionnel (FCFA)','promo','number','min="0" step="1"')+
    field('Unité','unit','text','maxlength="40"')+field('Seuil d’alerte','threshold','number','min="0" step="0.01"')+
    checkbox('Produit visible dans la boutique','active',r.active)+checkbox('Mettre à la une','featured',r.is_featured)+checkbox('Suivre le stock','track',r.track_stock),
    {name:r.name,sku:r.sku,description:r.description,price:r.sale_price,compare:r.compare_at_price,promo:r.promo_price,unit:r.unit,threshold:r.low_stock_threshold,active:r.active,featured:r.is_featured,track:r.track_stock},'products',r.id,
    v=>({name:v.name,sku:v.sku||null,description:v.description||null,sale_price:+v.price,compare_at_price:v.compare===''?null:+v.compare,promo_price:v.promo===''?null:+v.promo,unit:v.unit||'unité',low_stock_threshold:+(v.threshold||0),active:!!v.active,is_featured:!!v.featured,track_stock:!!v.track}),done)],
  ['Gérer les variantes',async(r,done)=>{
    const load=async()=>ok(await sb.from('product_variants').select('id,label,sku,sale_price,stock_qty,active').eq('product_id',r.id).order('sort_order'));
    const d=document.createElement('dialog');d.className='pub-dialog';
    const draw=items=>`<h2>Variantes · ${esc(r.name)}</h2><p>Stock indépendant par taille, couleur ou modèle.</p><div class="variant-list">${items.map(v=>`<article class="it"><b>${esc(v.label)}</b><small>${esc(v.sku||'Sans SKU')} · ${fcfa(v.sale_price??r.sale_price)} · Stock : ${v.stock_qty}</small><button type="button" data-vtoggle="${v.id}">${v.active?'Désactiver':'Activer'}</button><button type="button" data-vdel="${v.id}">Supprimer</button></article>`).join('')||'<p>Aucune variante.</p>'}</div><form class="fm" id="variant-add"><label>Déclinaison<input name="label" required maxlength="120" placeholder="Ex. Rouge · XL"></label><label>SKU<input name="sku" maxlength="60"></label><label>Prix spécifique (FCFA)<input name="price" type="number" min="0"></label><label>Stock initial<input name="stock" type="number" min="0" step="0.01" value="0" required></label><button class="pill" type="submit">Ajouter la variante</button></form><button type="button" id="vclose">Fermer</button>`;
    const render=async()=>{d.innerHTML=draw(await load());d.querySelector('#vclose').onclick=()=>d.close();d.querySelector('#variant-add').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget),qty=Number(f.get('stock'));const v=ok(await sb.from('product_variants').insert({product_id:r.id,label:String(f.get('label')).trim(),sku:f.get('sku')||null,sale_price:f.get('price')===''?null:Number(f.get('price')),stock_qty:0}).select('id').single());if(qty>0)ok(await sb.from('product_variant_movements').insert({variant_id:v.id,delta:qty,reason:'initial',note:'Stock initial'}));await render();};
      d.querySelectorAll('[data-vtoggle]').forEach(b=>b.onclick=async()=>{const v=(await load()).find(x=>x.id===b.dataset.vtoggle);ok(await sb.from('product_variants').update({active:!v.active}).eq('id',v.id));await render();});
      d.querySelectorAll('[data-vdel]').forEach(b=>b.onclick=async()=>{if(await confirmBox('Supprimer cette variante ?')){ok(await sb.from('product_variants').delete().eq('id',b.dataset.vdel));await render();}});};
    document.body.append(d);await render();d.showModal();d.onclose=()=>{d.remove();done();};
  }],
  ['Activer / désactiver',async(r,done)=>{await toggle('products',r.id,'active',!r.active);done();}],
  ['Gérer les photos',(r,done)=>managePhotos(r,done)]
];
ROW.achievements = [
  ['Modifier', (r,done)=>editButton('Modifier la réalisation',
    field('Titre','title','text','required minlength="2" maxlength="160"')+
    field('Catégorie','category','text','maxlength="80"')+textarea('Description','description'),
    {title:r.title,category:r.category,description:r.description},'achievements',r.id,
    v=>({title:v.title,category:v.category||null,description:v.description||null}),done)],
  ['Publier / dépublier',async(r,done)=>{await toggle('achievements',r.id,'published',!r.published);done();}],
  ['Ajouter / gérer les photos',()=>{location.hash='#/media/achievements';}]
];
ROW.suppliers = [
  ['Modifier', (r,done)=>editButton('Modifier le fournisseur',
    field('Nom','name','text','required minlength="2" maxlength="160"')+
    field('Téléphone','phone','tel','maxlength="20"'),
    {name:r.name,phone:r.phone},'suppliers',r.id,
    v=>({name:v.name,phone:v.phone||null}),done)],
  ['Activer / désactiver',async(r,done)=>{await toggle('suppliers',r.id,'active',!r.active);done();}]
];
ROW.promotions = [
  ['Modifier la promotion',(r,done)=>editButton('Modifier la promotion',
    field('Code','code','text','required minlength="3" maxlength="30" pattern="[A-Za-z0-9_-]+"')+
    field('Libellé','label','text','required minlength="2" maxlength="160"')+
    select('Type','kind',[['percent','Pourcentage'],['fixed','Montant fixe']])+field('Valeur','value','number','required min="1"')+
    field('Montant minimum de commande (FCFA)','minimum','number','min="0"')+checkbox('Promotion active','active',r.active),
    {code:r.code,label:r.label,kind:r.kind,value:r.value,minimum:r.min_order_amount,active:r.active},'promotions',r.id,
    v=>({code:v.code.toUpperCase(),label:v.label,kind:v.kind,value:+v.value,min_order_amount:+(v.minimum||0),active:!!v.active}),done)],
  ['Activer / désactiver',async(r,done)=>{await toggle('promotions',r.id,'active',!r.active);done();}]
];

// ---------- Paramètres de l’entreprise : formulaires en français ----------
const list = v => String(v || '').split(/\r?\n|,/).map(x => x.trim()).filter(Boolean);
const saveSetting = async (key, value) => ok(await sb.from('settings').update({ value }).eq('key', key));
const SET = {
  company: (r, done) => editDialog('Informations de l’entreprise',
    field('Nom de l’entreprise', 'name', 'text', 'required maxlength="120"') + field('Slogan', 'slogan', 'text', 'maxlength="200"') +
    field('Téléphones (séparés par des virgules)', 'phones', 'text', 'maxlength="120"') + field('Lien WhatsApp', 'whatsapp', 'url', 'maxlength="200"') +
    field('E-mail', 'email', 'email', 'maxlength="254"') + field('Adresse', 'address', 'text', 'maxlength="300"') +
    field('RCCM', 'rccm', 'text', 'maxlength="60"') + field('NIF', 'nif', 'text', 'maxlength="60"') + field('Activités (séparées par des virgules)', 'activities', 'text', 'maxlength="300"'),
    { ...r.value, phones: (r.value?.phones || []).join(', '), activities: (r.value?.activities || []).join(', ') },
    v => saveSetting('company', { ...(r.value || {}), name: v.name.trim(), slogan: v.slogan.trim(), phones: list(v.phones), whatsapp: v.whatsapp.trim(), email: v.email.trim(), address: v.address.trim(), rccm: v.rccm.trim(), nif: v.nif.trim(), activities: list(v.activities) }), done),
  currency: (r, done) => editDialog('Devise', field('Devise affichée avec les prix', 'currency', 'text', 'required maxlength="10"'), { currency: typeof r.value === 'string' ? r.value : 'FCFA' },
    v => saveSetting('currency', v.currency.trim().toUpperCase()), done),
  delivery_fee: (r, done) => editDialog('Frais de livraison', field('Montant (FCFA, 0 = fixés à chaque commande)', 'amount', 'number', 'required min="0" step="1" inputmode="numeric"'), { amount: r.value?.amount ?? 0 },
    v => saveSetting('delivery_fee', { ...(r.value || {}), amount: Math.round(+v.amount) }), done),
  payment_methods: (r, done) => editDialog('Modes de paiement',
    '<label>Un mode par ligne : identifiant ; libellé ; actif ou inactif<textarea name="lines" rows="6" required placeholder="cash ; Espèces ; actif"></textarea></label><p class="hint">« cash » (Espèces) est toujours conservé. Identifiant : lettres minuscules, chiffres et _.</p>',
    { lines: (Array.isArray(r.value) ? r.value : []).map(m => `${m.id} ; ${m.label || m.id} ; ${m.enabled === false ? 'inactif' : 'actif'}`).join('\n') },
    v => {
      const old = new Map((Array.isArray(r.value) ? r.value : []).map(m => [m.id, m]));
      const out = v.lines.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const [id, label, st] = l.split(';').map(x => (x || '').trim());
        if (!/^[a-z0-9_]{2,30}$/.test(id || '') || !label) throw userErr('Ligne invalide : ' + l);
        return { ...(old.get(id) || {}), id, label, enabled: !/^inactif|non|0$/i.test(st || 'actif') };
      });
      if (!out.some(m => m.id === 'cash')) out.unshift({ id: 'cash', label: 'Espèces', enabled: true });
      return saveSetting('payment_methods', out);
    }, done),
  checkout_options: (r, done) => editDialog('Options de commande',
    checkbox('Proposer la livraison', 'delivery_enabled', true) + checkbox('Proposer le retrait en boutique', 'pickup_enabled', true) + field('Libellé du retrait', 'pickup_label', 'text', 'maxlength="80"'),
    { delivery_enabled: r.value?.delivery_enabled !== false, pickup_enabled: r.value?.pickup_enabled !== false, pickup_label: r.value?.pickup_label || 'Retrait en boutique' },
    v => saveSetting('checkout_options', { ...(r.value || {}), delivery_enabled: !!v.delivery_enabled, pickup_enabled: !!v.pickup_enabled, pickup_label: v.pickup_label.trim() || 'Retrait en boutique' }), done),
  mobile_payment_instructions: (r, done) => editDialog('Instructions de paiement mobile',
    field('Nom du commerçant', 'merchant_name', 'text', 'maxlength="120"') + field('Numéro de paiement', 'phone', 'tel', 'maxlength="30"') + textarea('Consignes affichées au client', 'instructions', 600),
    { merchant_name: r.value?.merchant_name, phone: r.value?.phone, instructions: r.value?.instructions },
    v => saveSetting('mobile_payment_instructions', { ...(r.value || {}), merchant_name: v.merchant_name.trim(), phone: v.phone.trim(), instructions: v.instructions.trim() }), done),
  hero_photos: (r, done) => {
    const cur = Array.isArray(r.value) ? r.value.filter(x => typeof x === 'string') : [];
    editDialog('Images de couverture',
      `<div class="keep-grid">${cur.map((p, i) => `<label class="keep"><img src="${esc(publicUrl(p))}" alt="Image ${i + 1}"><span><input type="checkbox" name="keep_${i}" checked> Conserver</span></label>`).join('') || '<p class="hint">Aucune image pour le moment.</p>'}</div>` +
      `<label class="product-file">${icon('photo')} Ajouter des images<input name="new_images" type="file" accept="image/*" multiple></label><p class="hint">10 images maximum.</p>`,
      {}, async (v, form) => {
        const kept = cur.filter((p, i) => v['keep_' + i]), added = await uploadImages('settings', form.querySelector('[name="new_images"]').files, 10);
        try { await saveSetting('hero_photos', [...kept, ...added]); } catch (e) { if (added.length) await sb.storage.from('public-media').remove(added); throw e; }
      }, done);
  },
  tile_images: (r, done) => {
    const cur = r.value && typeof r.value === 'object' ? r.value : {};
    const tiles = [['impression', 'Impression & photocopie'], ['infographie', 'Infographie & création'], ['textile', 'Textiles personnalisés'], ['objets', 'Objets publicitaires']];
    editDialog('Images des rubriques',
      tiles.map(([k, label]) => `<div class="tile-edit"><b>${esc(label)}</b>${cur[k] ? `<img src="${esc(publicUrl(cur[k]))}" alt="Image actuelle"><label><input type="checkbox" name="reset_${k}"> Remettre l’image d’origine</label>` : '<small>Image d’origine</small>'}<label class="product-file">${icon('photo')} Choisir une image<input name="file_${k}" type="file" accept="image/*"></label></div>`).join(''),
      {}, async (v, form) => {
        const out = { ...cur }, added = [];
        try {
          for (const [k] of tiles) {
            if (v['reset_' + k]) delete out[k];
            const up = await uploadImages('settings', form.querySelector(`[name="file_${k}"]`).files, 1);
            if (up.length) { out[k] = up[0]; added.push(up[0]); }
          }
          await saveSetting('tile_images', out);
        } catch (e) { if (added.length) await sb.storage.from('public-media').remove(added); throw e; }
        if (added.length) setTimeout(() => warnIfPrivate(added[0]), 300);
      }, done);
  }
};
ROW.settings = [['Modifier', (r, done) => (SET[r.key] || ((row, d) => editDialog('Modifier le paramètre',
  '<label>Valeur (format JSON)<textarea name="json" rows="8" spellcheck="false" required></textarea></label>',
  { json: JSON.stringify(row.value, null, 2) },
  v => { let x; try { x = JSON.parse(v.json); } catch { throw userErr('Le format de la valeur est invalide.'); } return saveSetting(row.key, x); }, d)))(r, done)]];

// ---- Équipe : ajout et gestion des employés (réservé au super administrateur ; la base le revérifie) ----
const ROLES = [['employee', 'Employé'], ['admin', 'Administrateur'], ['super_admin', 'Super administrateur']];
const isMe = r => !!state.email && String(r.email || '').toLowerCase() === String(state.email).toLowerCase();
const notMe = (r, what) => { if (isMe(r)) throw userErr('Vous ne pouvez pas ' + what + ' votre propre compte.'); };
NEW.admins = ['Ajouter un employé', done => dialog('Ajouter un employé',
  '<p class="hint">La personne doit d’abord <b>créer son compte</b> (même e-mail que celui saisi ici). Elle pourra ensuite se connecter à l’administration avec les droits du rôle choisi.</p>' +
  field('E-mail de l’employé', 'email', 'email', 'required maxlength="254" autocomplete="off" inputmode="email" autocapitalize="none"') +
  select('Rôle', 'role', ROLES.slice(0, 2)),
  async v => ok(await sb.rpc('promote_to_staff', { p_email: String(v.email).trim().toLowerCase(), p_role: v.role })), done)];
ROW.admins = [
  ['Changer le rôle', (r, done) => { notMe(r, 'modifier le rôle de'); editDialog('Rôle de ' + esc(r.full_name || r.email || 'ce membre'),
    select('Rôle', 'role', ROLES), { role: r.role },
    async v => ok(await sb.rpc('set_staff_role', { p_user: r.user_id, p_role: v.role })), done); }],
  ['Activer / désactiver', async (r, done) => {
    notMe(r, 'désactiver');
    if (r.active && !await confirmBox('Désactiver ' + (r.full_name || r.email || 'ce membre') + ' ? Son accès à l’administration est coupé immédiatement ; vous pourrez le réactiver.')) return;
    ok(await sb.rpc('set_staff_active', { p_user: r.user_id, p_active: !r.active })); toast(r.active ? 'Accès désactivé.' : 'Accès réactivé.'); done(); }],
  ['Retirer de l’équipe', async (r, done) => {
    notMe(r, 'retirer');
    if (!await confirmBox('Retirer ' + (r.full_name || r.email || 'ce membre') + ' de l’équipe ? Le compte est conservé : la personne redevient simple cliente.')) return;
    ok(await sb.rpc('remove_staff', { p_user: r.user_id })); toast('Membre retiré de l’équipe.'); done(); }]
];

// Suppression définitive ; un élément déjà utilisé est seulement retiré de la vente (l'historique reste intact).
export async function removeItem(table, column, row, done) {
  if (!await confirmBox(`Supprimer « ${row.name} » ?`)) return;
  const used = await sb.from('order_items').select('id', { count: 'exact', head: true }).eq(column, row.id);
  let r = used.count ? { error: true } : await sb.from(table).delete().eq('id', row.id).select('id');
  if (r.error) { ok(await sb.from(table).update({ active: false }).eq('id', row.id)); toast('Déjà utilisé : retiré de la vente.'); }
  else toast(r.data.length ? 'Supprimé.' : 'Suppression refusée : droits insuffisants.');
  done();
}
(ROW.services ||= []).push(['Supprimer', (r, done) => removeItem('services', 'service_id', r, done)]);
