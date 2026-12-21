import { sb } from '../supabase.js';
import { esc, icon } from '../ui.js';
import { can } from '../state.js';
import { errMsg } from '../auth.js';
import { compressImage, pickImages, bindPicker } from '../images.js';
import { toast, alertBox, confirmBox } from '../dialogs.js';

const bucket='public-media';
const url=p=>p ? sb.storage.from(bucket).getPublicUrl(p).data.publicUrl : '';
const fmt=d=>d?new Date(d).toLocaleString('fr-FR',{timeZone:'Africa/Niamey'}):'';
const status=r=>!r.published?'Brouillon':r.scheduled_at&&new Date(r.scheduled_at)>new Date()?'Programmée':'Publiée';
const images=r=>Array.isArray(r.images)&&r.images.length?r.images:(r.image_path?[r.image_path]:[]);
const escAttr=s=>esc(s).replace(/`/g,'&#96;');
function card(r){
 const pics=images(r), cover=url(pics[0]);
 return `<article class="pub-card">
  ${cover?`<img class="pub-cover" src="${escAttr(cover)}" alt="${escAttr(r.title)}" loading="lazy">`:'<div class="pub-cover pub-no-cover">AFRIC INNOVATION</div>'}
  <div class="pub-card-body"><div class="pub-meta"><span class="pub-status ${r.published?'live':''}">${status(r)}</span>${r.is_promotion?'<span class="pub-promo-tag">Promotion</span>':''}${r.is_featured?'<span class="pub-featured">À la une</span>':''}</div>
  <h3>${esc(r.title)}</h3><p>${esc(r.category||'Sans catégorie')} · ${pics.length} photo(s)</p>
  <small>${r.scheduled_at?`Date : ${fmt(r.scheduled_at)}`:`Créée : ${fmt(r.created_at)}`}</small>
  <div class="pub-actions"><button data-preview="${r.id}">Prévisualiser</button><button data-share="${r.id}">Partager</button>
  ${can('achievements','write')?`<button data-edit="${r.id}">Modifier</button><button data-toggle="${r.id}">${r.published?'Dépublier':'Publier'}</button>`:''}
  ${can('achievements','delete')?`<button class="media-danger" data-delete="${r.id}">Supprimer</button>`:''}</div></div></article>`;
}
function dialogForm(row={}){
 // Couche plein écran ordinaire (pas de <dialog> modal) : sur Android, le choix de photos ne fonctionne pas depuis la « top layer » d'un <dialog>.
 const d=document.createElement('div'), pics=images(row);
 d.className='pub-layer';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label',row.id?'Modifier la publication':'Nouvelle publication');
 d.innerHTML=`<div class="pub-sheet"><form class="pub-form"><header><div><h2>${row.id?'Modifier la publication':'Nouvelle publication'}</h2></div><button type="button" class="pub-x" aria-label="Fermer">×</button></header>
 <label>Titre *<input name="title" maxlength="160" required></label>
 <label>Catégorie personnalisée<input name="category" maxlength="80" list="pub-categories" placeholder="Ex. Impression, Textile, Infographie"><datalist id="pub-categories"></datalist></label>
 <label>Description<textarea name="description" rows="4" maxlength="2000" placeholder="Présentez cette réalisation…"></textarea></label>
 <div class="pub-pick-row"><label class="pill pub-pickbtn" id="pub-pick">Ajouter une photo<input type="file" accept="image/*"></label><label class="pill pub-pickbtn alt" id="pub-cam">Prendre une photo<input type="file" accept="image/*" capture="environment"></label></div>
 <small class="pub-hint">Appuyez plusieurs fois pour ajouter plusieurs photos (8 maximum).</small>
 <div class="pub-current" id="pub-current"></div>
 <div class="pub-current" id="pub-new" aria-live="polite"></div>
 <label class="pub-check pub-promo-check"><input name="promotion" type="checkbox"> Publication de promotion (affichée en haut de l’accueil, pas dans Réalisations)</label>
 <div class="pub-promo-box" id="pub-promo-box" hidden><label>Promotion valable jusqu’au (facultatif)<input name="promo_ends_at" type="datetime-local"></label>
 <label>Informations de la promotion<textarea name="promo_details" rows="3" maxlength="1000" placeholder="Prix, conditions, contact… (laissez vide si inutile)"></textarea></label></div>
 <label class="pub-check"><input name="featured" type="checkbox"> Mettre à la une dans Réalisations</label>
 <label class="pub-check"><input name="published" type="checkbox"> Publier cette réalisation</label>
 <label>Date et heure de publication <input name="scheduled_at" type="datetime-local"><small>Laissez vide pour publier immédiatement. Une date future programme la publication.</small></label>
 <footer><button type="button" class="pub-cancel">Annuler</button><button type="submit" class="pill">Enregistrer</button></footer></form></div>`;
 const f=d.querySelector('form'); f.elements.title.value=row.title||'';f.elements.category.value=row.category||'';f.elements.description.value=row.description||'';
 f.elements.featured.checked=!!row.is_featured;f.elements.promotion.checked=!!row.is_promotion;f.elements.promo_details.value=row.promo_details||'';
 const box=d.querySelector('#pub-promo-box'),sync=()=>{box.hidden=!f.elements.promotion.checked;};f.elements.promotion.onchange=sync;sync();
 if(row.promo_ends_at){const pe=new Date(row.promo_ends_at);f.elements.promo_ends_at.value=new Date(pe.getTime()-pe.getTimezoneOffset()*60000).toISOString().slice(0,16);}f.elements.published.checked=!!row.published;
 if(row.scheduled_at){const dt=new Date(row.scheduled_at);f.elements.scheduled_at.value=new Date(dt.getTime()-dt.getTimezoneOffset()*60000).toISOString().slice(0,16);}
 const renderPics=()=>{d.querySelector('#pub-current').innerHTML=pics.map((p,i)=>`<span class="pub-pic"><img src="${escAttr(url(p))}" alt=""><button type="button" data-remove-pic="${i}" aria-label="Retirer la photo">×</button></span>`).join('')||'<small>Aucune photo enregistrée pour l’instant.</small>';};
 renderPics();d.querySelector('#pub-current').addEventListener('click',e=>{const b=e.target.closest('[data-remove-pic]');if(b){pics.splice(+b.dataset.removePic,1);renderPics();}});
 const picked=[],box2=d.querySelector('#pub-new'),thumbs=new WeakMap(),MAXP=8;
 // Miniature fiable sur Android : petite image recalculée (data:), jamais d'URL blob ni de chargement différé.
 const thumbOf=async file=>{
  try{const bm=await createImageBitmap(file),k=Math.min(1,200/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bm.width*k));c.height=Math.max(1,Math.round(bm.height*k));c.getContext('2d').drawImage(bm,0,0,c.width,c.height);bm.close?.();return c.toDataURL('image/jpeg',.75);}catch(e){}
  try{return await new Promise((ok,ko)=>{const fr=new FileReader();fr.onload=()=>ok(fr.result);fr.onerror=ko;fr.readAsDataURL(file);});}catch(e){return '';}
 };
 const renderNew=(msg='')=>{box2.innerHTML=picked.map((x,i)=>`<span class="pub-pic">${thumbs.get(x)?`<img src="${escAttr(thumbs.get(x))}" alt="" loading="eager" data-perf-ready="1">`:`<i class="pub-pic-name">${esc(x.name||'photo')}</i>`}<button type="button" data-remove-new="${i}" aria-label="Retirer cette photo">×</button></span>`).join('')+(picked.length?`<small class="pub-count">${picked.length} nouvelle(s) photo(s) prête(s) : elles seront envoyées en appuyant sur Enregistrer.</small>`:'')+(msg?`<small>${msg}</small>`:'');};
 box2.addEventListener('click',e=>{const b=e.target.closest('[data-remove-new]');if(b){picked.splice(+b.dataset.removeNew,1);renderNew();}});
 const onPick=async r=>{
  if(!r.files.length&&!r.rejected)return;
  const free=Math.max(0,MAXP-pics.length-picked.length),take=r.files.slice(0,free);
  for(const x of take){thumbs.set(x,await thumbOf(x));picked.push(x);}
  const notes=[];if(r.rejected)notes.push(`${esc(r.errors.join(' ; '))} — choisissez-les dans la Galerie de l’appareil (pas dans les « Récents » du cloud).`);
  if(r.files.length>take.length)notes.push(`Maximum ${MAXP} photos par publication : ${r.files.length-take.length} photo(s) ignorée(s).`);
  renderNew(notes.join(' '));
 };
 for(const sel of ['#pub-pick','#pub-cam'])bindPicker(d.querySelector(sel),MAXP,t=>renderNew(esc(t)),onPick);
 const close=()=>d.close();d.querySelector('.pub-x').onclick=close;d.querySelector('.pub-cancel').onclick=close;
 {const sh=d.querySelector('.pub-sheet'),g=document.createElement('i');g.className='pub-grab';g.setAttribute('aria-hidden','true');sh.prepend(g);
  const zones=[g,d.querySelector('.pub-form header')].filter(Boolean);let y0=null,dy=0;
  zones.forEach(z=>{z.style.touchAction='none';
   z.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;y0=e.clientY;dy=0;sh.style.transition='none';z.setPointerCapture?.(e.pointerId);});
   z.addEventListener('pointermove',e=>{if(y0==null)return;dy=Math.max(0,e.clientY-y0);sh.style.transform='translateY('+dy+'px)';});
   const end=()=>{if(y0==null)return;y0=null;sh.style.transition='';if(dy>110)close();else sh.style.transform='';};
   z.addEventListener('pointerup',end);z.addEventListener('pointercancel',end);});}
 const onKey=e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))d.close();};
 let cw=null;d.close=()=>{if(!d.isConnected)return;try{cw&&cw.destroy();}catch(e){}cw=null;document.removeEventListener('keydown',onKey);document.documentElement.style.overflow=prevOverflow;d.remove();};
 const prevOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';
 document.addEventListener('keydown',onKey);document.body.append(d);
 try{if('CloseWatcher' in window){cw=new window.CloseWatcher();cw.onclose=()=>{cw=null;d.close();};}}catch(e){}
 return {d,f,pics,picked};
}
export default()=>`<section class="mg-head"><div><h1 class="t">Publications</h1></div></section>
<div class="pub-toolbar"><label class="sbar">${icon('search')}<input id="pub-search" type="search" placeholder="Rechercher une publication…" aria-label="Rechercher une publication" autocomplete="off"><button type="button" class="sbar-x" aria-label="Effacer la recherche">×</button></label><select id="pub-filter"><option value="all">Tous les statuts</option><option value="draft">Brouillons</option><option value="scheduled">Programmées</option><option value="published">Publiées</option></select>${can('achievements','write')?'<button id="pub-create" class="pill">Nouvelle publication</button>':''}</div>
<div class="pub-grid" id="pub-grid"><p>Chargement des publications…</p></div>`;
export async function mount(){
 const grid=document.getElementById('pub-grid'),search=document.getElementById('pub-search'),filter=document.getElementById('pub-filter'),summary=document.getElementById('pub-summary')||{};
 if(!grid)return;let rows=[];
 const load=async()=>{try{const {data,error}=await sb.from('achievements').select('*').order('sort_order').order('created_at',{ascending:false});if(error)throw error;rows=data||[];render();}catch(e){grid.innerHTML=`<p class="er">${esc(errMsg(e))}</p>`;}};
 const render=()=>{const q=search.value.trim().toLocaleLowerCase('fr'),now=Date.now();let list=rows.filter(r=>`${r.title} ${r.description||''} ${r.category||''}`.toLocaleLowerCase('fr').includes(q));list=list.filter(r=>filter.value==='all'||(filter.value==='draft'&&!r.published)||(filter.value==='scheduled'&&r.published&&r.scheduled_at&&new Date(r.scheduled_at).getTime()>now)||(filter.value==='published'&&r.published&&(!r.scheduled_at||new Date(r.scheduled_at).getTime()<=now)));summary.textContent=`${rows.length} publication(s) · ${rows.filter(r=>r.published&&(!r.scheduled_at||new Date(r.scheduled_at)<=new Date())).length} visible(s) · ${rows.filter(r=>r.published&&r.scheduled_at&&new Date(r.scheduled_at)>new Date()).length} programmée(s)`;grid.innerHTML=list.length?list.map(card).join(''):'<div class="empty"><h2>Aucune publication</h2><p>Créez votre première réalisation pour alimenter la vitrine.</p></div>';};
 search.oninput=render;filter.onchange=render;
 document.getElementById('pub-create')?.addEventListener('click',()=>openEditor());
 async function openEditor(row){if(!can('achievements','write'))return alertBox('Droit de modification insuffisant.');const {d,f,pics,picked}=dialogForm(row||{});f.onsubmit=async e=>{e.preventDefault();const btn=f.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Enregistrement…';let uploaded=[],created=false,id=row?.id;try{
  const title=f.elements.title.value.trim();if(title.length<2)throw new Error('Le titre doit contenir au moins 2 caractères.');
  const scheduled=f.elements.scheduled_at.value?new Date(f.elements.scheduled_at.value).toISOString():null;
  const patch={title,category:f.elements.category.value.trim()||null,description:f.elements.description.value.trim()||null,is_featured:f.elements.featured.checked,published:f.elements.published.checked,scheduled_at:scheduled,is_promotion:f.elements.promotion.checked,promo_ends_at:f.elements.promotion.checked&&f.elements.promo_ends_at.value?new Date(f.elements.promo_ends_at.value).toISOString():null,promo_details:f.elements.promotion.checked?(f.elements.promo_details.value.trim()||null):null};
  const blobs=[];for(const file of picked)blobs.push(await compressImage(file));
  if(id){const {error}=await sb.from('achievements').update(patch).eq('id',id);if(error)throw error;}
  else{const {data,error}=await sb.from('achievements').insert(patch).select('id').single();if(error)throw error;id=data.id;created=true;}
  for(const blob of blobs){const path=`achievements/${id}/${Date.now()}-${crypto.randomUUID()}.webp`;const up=await sb.storage.from(bucket).upload(path,blob,{contentType:'image/webp',cacheControl:'31536000',upsert:false});if(up.error)throw up.error;uploaded.push(path);pics.push(path);}
  const {error:imgErr}=await sb.from('achievements').update({images:pics,image_path:pics[0]||null}).eq('id',id);if(imgErr)throw imgErr;
  d.close();await load();
 }catch(err){if(uploaded.length){await sb.storage.from(bucket).remove(uploaded);pics.splice(Math.max(0,pics.length-uploaded.length));}if(typeof created!=='undefined'&&created&&id){try{await sb.from('achievements').delete().eq('id',id);}catch{}}alertBox(errMsg(err));btn.disabled=false;btn.textContent='Enregistrer';}};
 }
 grid.addEventListener('click',async e=>{const b=e.target.closest('[data-edit],[data-delete],[data-toggle],[data-preview],[data-share]');if(!b)return;const r=rows.find(x=>x.id===b.dataset.edit||x.id===b.dataset.delete||x.id===b.dataset.toggle||x.id===b.dataset.preview||x.id===b.dataset.share);if(!r)return;
 try{
 if(b.dataset.edit){openEditor(r);return;}
 if(b.dataset.preview){const d=document.createElement('dialog');d.className='pub-preview';d.innerHTML=`<button class="pub-x" aria-label="Fermer">×</button><div>${images(r).map(p=>`<img src="${escAttr(url(p))}" alt="">`).join('')}</div><h2>${esc(r.title)}</h2><p>${esc(r.description||'')}</p><small>${esc(r.category||'')}</small>${r.is_promotion&&r.promo_details?`<p><b>Infos :</b> ${esc(r.promo_details)}</p>`:''}`;document.body.append(d);d.querySelector('button').onclick=()=>d.close();d.showModal();d.onclose=()=>d.remove();return;}
 if(b.dataset.share){const link=`${location.origin}${location.pathname}#/gallery/${r.id}`;await navigator.clipboard.writeText(link);toast('Lien de la réalisation copié.');return;}
 if(b.dataset.toggle){if(!can('achievements','write'))throw new Error('Droit de modification insuffisant.');const publish=!r.published;const {error}=await sb.from('achievements').update({published:publish,scheduled_at:publish?r.scheduled_at:null}).eq('id',r.id);if(error)throw error;}
 if(b.dataset.delete){if(!can('achievements','delete'))throw new Error('Droit de suppression insuffisant.');if(!await confirmBox(`Supprimer définitivement « ${r.title} » et ses photos ?`))return;const {error}=await sb.from('achievements').delete().eq('id',r.id);if(error)throw error;const paths=images(r);if(paths.length)await sb.storage.from(bucket).remove(paths);}
 await load();
 }catch(err){toast(errMsg(err));}
 });
 await load();
}
