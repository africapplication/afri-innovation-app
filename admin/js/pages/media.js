import { sb } from '../supabase.js';
import { esc, empty, icon } from '../ui.js';
import { can } from '../state.js';
import { errMsg } from '../auth.js';
import { compressImage } from '../images.js';
import { toast, alertBox, confirmBox } from '../dialogs.js';

const TABLES = [
  { key:'achievements', label:'Réalisations', folder:'achievements', table:'achievements', fields:'id,title,description,category,published,image_path,images,created_at' },
  { key:'services', label:'Services', folder:'services', table:'services', fields:'id,name,description,image_path,active' },
  { key:'products', label:'Produits', folder:'products', table:'products', fields:'id,name,description,image_path,images,active' }
];
const bucket='public-media';
const fileName = () => `${Date.now()}-${crypto.randomUUID()}.webp`;
const publicUrl = path => sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
const imgPath = row => (Array.isArray(row.images) && row.images[0]) || row.image_path || null;
const title = (row, key) => row.title || row.name || 'Sans titre';

function card(row, cfg) {
  const path=imgPath(row), url=path ? publicUrl(path) : '';
  const canWrite=can(cfg.key,'write'), canDelete=can(cfg.key,'delete');
  return `<article class="media-card">
    ${url ? `<img class="media-thumb" src="${esc(url)}" alt="${esc(title(row,cfg.key))}" loading="lazy">` : `<div class="media-thumb media-empty">Aucune photo</div>`}
    <div class="media-info"><div class="media-title-row"><b>${esc(title(row,cfg.key))}</b>${cfg.key==='achievements'?`<span class="media-state ${row.published?'is-live':'is-draft'}">${row.published?'Publié':'Brouillon'}</span>`:''}</div><small>${esc(cfg.label)} · ${cfg.key==='products'?(Array.isArray(row.images)?row.images.length:0)+' photo(s) dans la galerie':(path?'Photo synchronisée':'Sans photo')}</small>${cfg.key==='achievements'&&row.category?`<small class="media-category">${esc(row.category)}${row.is_featured?' · À la une':''}</small>`:''}
    <div class="media-actions">
      ${canWrite?`<label class="media-btn"> ${cfg.key==='products'?'Ajouter une photo':'Ajouter / remplacer une photo'} <input type="file" accept="image/*"  data-upload="${cfg.key}" data-id="${esc(row.id)}"></label>`:''}
      ${canWrite && cfg.key==='achievements'?`<button type="button" data-edit="${cfg.key}" data-id="${esc(row.id)}">Modifier</button>`:''}
      ${path && canDelete?`<button type="button" class="media-danger" data-remove="${cfg.key}" data-id="${esc(row.id)}">Supprimer la photo</button>`:''}
      ${canDelete && cfg.key==='achievements'?`<button type="button" class="media-danger" data-delete="${cfg.key}" data-id="${esc(row.id)}">Supprimer la réalisation</button>`:''}
    </div></div></article>`;
}
export default () => {
 document.title='Médiathèque — Administration';
 return `<section class="mg-head"><div><h1 class="t">Médiathèque</h1></div></section>
 <div class="media-toolbar"><label class="mg-search sbar">${icon('search')}<input id="mediaSearch" type="search" placeholder="Rechercher une photo ou un contenu…" aria-label="Rechercher une photo ou un contenu" autocomplete="off"><button type="button" class="sbar-x" aria-label="Effacer la recherche">×</button></label></div>
 <div class="media-tabs" role="group" aria-label="Filtrer la médiathèque"><button class="on" data-filter="all">Tout</button><button data-filter="achievements">Réalisations</button><button data-filter="services">Services</button><button data-filter="products">Produits</button></div>
 <div id="mediaGrid" class="media-grid" aria-live="polite"><p>Chargement des photos…</p></div>`;
};
export async function mount() {
 const grid=document.getElementById('mediaGrid'), count=document.getElementById('mediaCount')||{}, search=document.getElementById('mediaSearch');
 if(!grid)return;
 let records=[], filter=['all','achievements','services','products'].includes(location.hash.split('/')[2])?location.hash.split('/')[2]:'all';
 const notify=(msg)=>{const n=document.createElement('p');n.className='media-notice';n.textContent=msg;grid.before(n);setTimeout(()=>n.remove(),5000);};
 const reload=async()=>{
  grid.innerHTML='<p>Actualisation…</p>';
  try {
   const results=await Promise.all(TABLES.map(async cfg=>{
    if(!can(cfg.key,'read')) return {cfg,rows:[]};
    const {data,error}=await sb.from(cfg.table).select(cfg.fields).order('created_at',{ascending:false}).limit(100);
    if(error) throw error;
    return {cfg,rows:data||[]};
   }));
   records=results.flatMap(x=>x.rows.map(row=>({row,cfg:x.cfg})));
   render();
  } catch(e){grid.innerHTML=`<p class="er">${esc(errMsg(e))}</p>`;count.textContent='Erreur de chargement';}
 };
 const render=()=>{
  const q=(search.value||'').trim().toLocaleLowerCase('fr');
  const rows=records.filter(x=>(filter==='all'||x.cfg.key===filter)&&`${title(x.row,x.cfg.key)} ${x.row.description||''} ${x.row.category||''}`.toLocaleLowerCase('fr').includes(q));
  const ach=records.filter(x=>x.cfg.key==='achievements');
  count.textContent=`${rows.length} contenu${rows.length>1?'s':''} · ${ach.filter(x=>x.row.published).length} réalisation(s) publiée(s)`;
  grid.innerHTML=rows.length?rows.map(x=>card(x.row,x.cfg)).join(''): '<div class="empty"><h2>Aucun contenu trouvé</h2><p>Ajoutez une photo depuis un service, un produit ou une réalisation.</p></div>';
 };
 search.addEventListener('input',render);
 document.querySelectorAll('[data-filter]').forEach(b=>{b.classList.toggle('on',b.dataset.filter===filter);b.addEventListener('click',()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('on',x===b));render();});});
 grid.addEventListener('change',async e=>{
  const input=e.target.closest('[data-upload]'); if(!input||!input.files?.length)return;
  const cfg=TABLES.find(x=>x.key===input.dataset.upload), id=input.dataset.id, files=[...input.files];
  input.disabled=true; input.parentElement.textContent='Compression et envoi…';
  const uploaded=[];
  try{
   if(!can(cfg.key,'write'))throw new Error('Vous ne disposez pas du droit de modification pour ce contenu.');
   const old=records.find(x=>x.cfg.key===cfg.key&&String(x.row.id)===String(id));
   const newPaths=[];
   for(const file of files){const blob=await compressImage(file),path=`${cfg.folder}/${id}/${fileName()}`;const up=await sb.storage.from(bucket).upload(path,blob,{contentType:'image/webp',cacheControl:'31536000',upsert:false});if(up.error)throw up.error;newPaths.push(path);uploaded.push(path);}
   const previous=Array.isArray(old?.row.images)&&old.row.images.length?old.row.images:[old?.row.image_path].filter(Boolean);
   const patch=cfg.key==='products'||cfg.key==='achievements'?{images:[...previous,...newPaths],image_path:previous[0]||newPaths[0]}:{image_path:newPaths[0]};
   const updated=await sb.from(cfg.table).update(patch).eq('id',id);
   if(updated.error)throw updated.error;
   if(cfg.key==='services'){const oldPath=imgPath(old?.row);if(oldPath&&oldPath!==newPaths[0]){const removed=await sb.storage.from(bucket).remove([oldPath]);if(removed.error)console.warn('Ancienne image non supprimée',removed.error);}}
   notify(cfg.key==='products'?'Photos ajoutées à la galerie du produit.':'Photo téléversée et synchronisée avec Supabase.');
   await reload();
  }catch(err){if(uploaded.length)await sb.storage.from(bucket).remove(uploaded);alertBox('Échec du téléversement : '+errMsg(err)+'\n\nVérifiez aussi que le bucket public-media existe et que votre rôle possède le droit de modification sur '+cfg.label.toLowerCase()+'.');input.disabled=false;input.parentElement.innerHTML=`${cfg.key==='products'?'Ajouter une photo':'Ajouter / remplacer une photo'} <input type="file" accept="image/*"  data-upload="${cfg.key}" data-id="${esc(id)}">`;}
 });
 grid.addEventListener('click',async e=>{
  const b=e.target.closest('[data-remove],[data-delete],[data-edit]');if(!b)return;
  const cfg=TABLES.find(x=>x.key===b.dataset.remove||x.key===b.dataset.delete||x.key===b.dataset.edit);
  const item=records.find(x=>x.cfg.key===cfg.key&&String(x.row.id)===b.dataset.id);if(!item)return;
  try{
   if(b.dataset.remove){
    if(!can(cfg.key,'delete'))throw new Error('Droit de suppression insuffisant.');
    if(!await confirmBox('Supprimer définitivement cette photo ?'))return;
    const paths=Array.isArray(item.row.images)&&item.row.images.length?item.row.images:[imgPath(item.row)].filter(Boolean),path=paths[0]||null,remaining=paths.slice(1);
    const patch={image_path:remaining[0]||null};if(cfg.key==='achievements'||cfg.key==='products')patch.images=remaining;
    const r=await sb.from(cfg.table).update(patch).eq('id',item.row.id);if(r.error)throw r.error;
    if(path){const removed=await sb.storage.from(bucket).remove([path]);if(removed.error)throw removed.error;}
    notify('Photo supprimée. Le contenu est conservé.');
   }else if(b.dataset.delete){
    if(!can('achievements','delete'))throw new Error('Droit de suppression insuffisant.');
    if(!await confirmBox('Supprimer cette réalisation et sa photo ? Cette action est irréversible.'))return;
    const paths=Array.isArray(item.row.images)&&item.row.images.length?item.row.images:[imgPath(item.row)].filter(Boolean),r=await sb.from(cfg.table).delete().eq('id',item.row.id);if(r.error)throw r.error;
    if(paths.length){const removed=await sb.storage.from(bucket).remove(paths);if(removed.error)console.warn('Images non supprimées',removed.error);}notify('Réalisation supprimée.');
   }else if(b.dataset.edit){
    const d=document.createElement('dialog');d.innerHTML=`<form method="dialog" class="fm media-edit"><h2>Modifier la réalisation</h2><label>Titre<input name="title" required maxlength="160"></label><label>Catégorie<input name="category" maxlength="80"></label><label>Description<textarea name="description" rows="4" maxlength="2000"></textarea></label><label class="row"><input name="published" type="checkbox"> Publier</label><button class="pill" type="submit">Enregistrer</button><button type="button" id="closeEdit">Annuler</button></form>`;document.body.append(d);
    d.querySelector('[name=title]').value=item.row.title||'';d.querySelector('[name=category]').value=item.row.category||'';d.querySelector('[name=description]').value=item.row.description||'';d.querySelector('[name=published]').checked=!!item.row.published;
    d.querySelector('#closeEdit').onclick=()=>d.close();
    d.querySelector('form').onsubmit=async ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);const r=await sb.from('achievements').update({title:f.get('title'),category:f.get('category')||null,description:f.get('description')||null,published:f.has('published')}).eq('id',item.row.id);if(r.error){alertBox(errMsg(r.error));return;}d.close();await reload();};
    d.showModal();d.onclose=()=>d.remove();
   }
   await reload();
  }catch(err){toast(errMsg(err));}
 });
 await reload();
}
