import { head, empty } from '../components/page.js';
import { esc } from '../ui.js';
import { sb } from '../supabase.js';
import { q, mediaUrl } from '../data.js';
import { WORKS } from '../config.js';
import { toast } from '../components/chrome.js';

const local = () => WORKS.map(([f,t,d]) => ({ id:`local-${f}`, title:t, description:d, image_path:`assets/img/album/${f}.webp`, images:[], category:'Autres', is_featured:false, local:true }));
const visible = r => !r.is_promotion && r.published !== false && (!r.scheduled_at || new Date(r.scheduled_at) <= new Date());
const paths = r => Array.isArray(r.images) && r.images.length ? r.images : (r.image_path ? [r.image_path] : []);
const image = path => path ? (path.startsWith('assets/') ? path : mediaUrl(path)) : '';
const share = async (id,title) => {
  const link = `${location.origin}${location.pathname}#/gallery/${encodeURIComponent(id)}`;
  try { if (navigator.share) await navigator.share({title, text:'Découvrez cette réalisation AFRIC INNOVATION', url:link}); else { await navigator.clipboard.writeText(link); toast('<b>Lien copié</b>'); } }
  catch (err) { if (err.name !== 'AbortError') toast('<b>Partage indisponible</b>'); }
};
const card = (a, i) => {
  const pics=paths(a), src=image(pics[0]);
  return `<article class="work-card work-card-pro${a.is_featured&&i===0?' work-wide':''}" id="work-${esc(a.id)}">
    <button type="button" class="work-open" data-work-open="${esc(a.id)}" aria-label="Voir ${esc(a.title)}">
      <span class="work-image">${src?`<img src="${esc(src)}" alt="" loading="lazy">`:'<span class="work-placeholder">AFRIC INNOVATION</span>'}
      ${a.is_featured?'<span class="work-featured">À la une</span>':''}${pics.length>1?`<span class="work-photo-count">${pics.length} photos</span>`:''}</span>
      <span class="work-info">${a.category&&a.category!=='Autres'?`<span class="eyebrow">${esc(a.category)}</span>`:''}<b>${esc(a.title)}</b>${a.description?`<span class="work-description">${esc(a.description)}</span>`:''}</span>
    </button>
  </article>`;
};
export default () => head('Nos réalisations') + `<div id="work-categories" class="gallery-categories" aria-label="Catégories" hidden></div><div class="work-grid work-grid-pro" id="d" aria-busy="true"></div>`;
export async function mount() {
  const el=document.getElementById('d'), cats=document.getElementById('work-categories');
  let all=[], category='Tout';
  const filtered=()=>all.filter(a=>category==='Tout'||(a.category||'Autres')===category);
  const render=()=>{
    const list=filtered();
    el.innerHTML=list.length?list.map(card).join(''):empty({ic:'image',title:'Aucune réalisation trouvée'});
    cats.querySelectorAll('[data-cat]').forEach(b=>b.classList.toggle('on',b.dataset.cat===category));
    scan();
  };
  try {
    const {cached}=await import('../cache.js');
    const rows=await cached('achievements:gallery',()=>q(sb.from('achievements').select('*').eq('published',true).order('is_featured',{ascending:false}).order('sort_order').order('created_at',{ascending:false})));
    all=[...rows.filter(visible),...local()];
  } catch (e) { all=local(); }
  const categories=['Tout',...new Set(all.map(a=>a.category||'Autres'))];
  cats.hidden=categories.length<3;   // pas de filtre quand il n'y a qu'une seule catégorie
  cats.innerHTML=categories.map(c=>`<button type="button" data-cat="${esc(c)}" class="${c===category?'on':''}">${esc(c)}${c==='Tout'?` <small>${all.length}</small>`:` <small>${all.filter(a=>(a.category||'Autres')===c).length}</small>`}</button>`).join('');
  cats.addEventListener('click',e=>{const b=e.target.closest('[data-cat]');if(!b)return;category=b.dataset.cat;render();});
  el.addEventListener('click',async e=>{
    const open=e.target.closest('[data-work-open]');if(!open)return;
    const a=all.find(x=>String(x.id)===open.dataset.workOpen);if(!a)return;
    const pics=paths(a),src=image(pics[0]);
    const d=document.createElement('dialog');d.className='work-detail-dialog';
    d.innerHTML=`<button type="button" class="work-detail-close" aria-label="Fermer">×</button>${src?`<img class="work-detail-image" src="${esc(src)}" alt="${esc(a.title)}">`:'<div class="work-detail-image work-placeholder">AFRIC INNOVATION</div>'}<div class="work-detail-content">${a.category?`<span class="eyebrow">${esc(a.category)}</span>`:''}<h2>${esc(a.title)}</h2>${a.description?`<p>${esc(a.description)}</p>`:''}${pics.length>1?`<small>${pics.length} photos dans cette réalisation</small>`:''}<button type="button" class="work-detail-share">Partager cette réalisation</button></div>`;
    document.body.append(d);d.showModal();d.querySelector('.work-detail-close').onclick=()=>d.close();d.querySelector('.work-detail-share').onclick=()=>share(a.id,a.title);d.onclick=ev=>{if(ev.target===d)d.close();};d.onclose=()=>d.remove();
  });
  // Chaque vignette prend le format de sa photo : vertical (une colonne) ou horizontal (toute la largeur).
  const orient=img=>{const c=img.closest('.work-card-pro');if(!c||!img.naturalWidth)return;const r=img.naturalWidth/img.naturalHeight;c.style.setProperty('--ar',String(Math.min(2,Math.max(.8,r)).toFixed(3)));c.dataset.orient=r>1.15?'landscape':'portrait';};
  el.addEventListener('load',e=>{if(e.target.tagName==='IMG')orient(e.target);},true);
  const scan=()=>el.querySelectorAll('.work-image img').forEach(i=>{if(i.complete)orient(i);});
  render();el.removeAttribute('aria-busy');
  const id=decodeURIComponent(location.hash.split('/')[2]||'');if(id&&!id.startsWith('local-'))setTimeout(()=>document.getElementById(`work-${CSS.escape(id)}`)?.scrollIntoView({behavior:'smooth',block:'center'}),250);
}
