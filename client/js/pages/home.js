import { COMPANY, WORKS, TILE_IMAGES } from '../config.js';
import { esc } from '../ui.js';
import { productCard, available, bindQuickAdd } from '../product-card.js';

const SERVICES_HOME = [
  {title:'Impression & photocopie',text:'',key:'impression',image:'assets/img/home/impression.webp',href:'#/services'},
  {title:'Infographie & création',text:'',key:'infographie',image:'assets/img/home/infographie.webp',href:'#/services'},
  {title:'Textiles personnalisés',text:'',key:'textile',image:'assets/img/home/textile.webp',href:'#/services'},
  {title:'Objets publicitaires',text:'',key:'objets',image:'assets/img/home/objets-personnalises.webp',href:'#/services'}
];
const serviceCard=s=>`<a class="home-service-card" href="${s.href}"><img src="${esc(TILE_IMAGES[s.key] || s.image)}" alt="${esc(s.title)}" loading="lazy"><div><h3>${esc(s.title)}</h3></div></a>`;
const paths=r=>Array.isArray(r.images)&&r.images.length?r.images:(r.image_path?[r.image_path]:[]);
let mediaUrl=p=>p;
const imageFor=p=>!p?'':p.startsWith('assets/')?p:mediaUrl(p);
const workCard=r=>{const pics=paths(r),src=imageFor(pics[0]);return `<a class="home-work-card" href="#/gallery/${encodeURIComponent(r.id)}">${src?`<img src="${esc(src)}" alt="${esc(r.title)}" loading="lazy">`:'<div class="home-work-placeholder">AFRIC INNOVATION</div>'}<div class="home-work-copy">${r.category?`<span>${esc(r.category)}</span>`:''}<h3>${esc(r.title)}</h3>${r.description?`<p>${esc(r.description)}</p>`:''}</div></a>`;};
const localWorks=()=>WORKS.slice(0,4).map(([f,title,description])=>({id:'local-'+f,title,description,category:'',image_path:`assets/img/album/${f}.webp`,images:[]}));
export default () => `<div class="home-top" id="home-top"><section class="home-hero">
  <img class="home-hero-image" src="assets/img/home/vitrine-services.webp" alt="AFRIC INNOVATION" fetchpriority="high">
  <div class="home-hero-overlay"></div>
  <div class="home-hero-content"><h1>Vos idées prennent forme.</h1><div class="home-hero-actions"><a class="pill g" href="#/services">Nos services</a><a class="home-hero-link" href="#/quote">Demander un devis <b>→</b></a></div></div>
</section><ul class="home-trust" aria-label="Nos engagements"><li>Livraison ou retrait</li><li>Suivi de commande</li><li>Devis sur demande</li></ul><section class="promo-banner" id="promo-banner" aria-label="Promotions" hidden></section></div>
<section class="home-section"><div class="home-section-heading"><div><h2>Nos services</h2></div><a href="#/services" class="home-see-all">Tout voir →</a></div><div class="home-services-grid">${SERVICES_HOME.map(serviceCard).join('')}</div></section>
<section class="home-section" id="home-shop" hidden><div class="home-section-heading"><div><h2>Boutique</h2></div><a href="#/shop" class="home-see-all">Tout voir →</a></div><div id="home-products" class="store-grid"></div></section>
<section class="home-section home-works-section"><div class="home-section-heading"><div><h2>Nos réalisations</h2></div><a href="#/gallery" class="home-see-all">Galerie →</a></div><div id="home-works-grid" class="home-works-grid"></div></section>`;

const dateFr=d=>new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long',timeZone:'Africa/Niamey'});
const promoSlides=list=>list.flatMap(r=>{const pics=paths(r).map(imageFor).filter(Boolean);return (pics.length?pics:['']).map((src,i,all)=>({r,src,i,n:all.length}));});
const promoSub=({r})=>r.promo_ends_at?`Jusqu’au ${dateFr(r.promo_ends_at)}`:(r.description||'Offre à découvrir');
const promoHtml=list=>{
  const slides=promoSlides(list),f=slides[0],cnt=({i,n})=>n>1?`${i+1}/${n}`:'';
  // Les images défilent ; le titre, la date et le bouton restent fixes (leur texte suit la promotion affichée).
  return `<span class="promo-ribbon">PROMOTION</span><div class="promo-track" id="promo-track">${slides.map(sl=>{const {r,src}=sl;return `<article class="promo-slide" data-promo-id="${esc(r.id)}" data-title="${esc(r.title)}" data-sub="${esc(promoSub(sl))}" data-n="${esc(cnt(sl))}" tabindex="0" role="button" aria-label="Voir la promotion ${esc(r.title)}">${src?`<div class="promo-bg" style="--bgimg:url('${esc(new URL(src,document.baseURI).href)}')"></div><img src="${esc(src)}" alt="${esc(r.title)}" ${sl.i?'loading="lazy"':''}>`:'<div class="promo-noimg">AFRIC INNOVATION</div>'}<h3 class="promo-sr">${esc(r.title)}</h3></article>`;}).join('')}</div><div class="promo-fixed"><div class="promo-shade"></div><div class="promo-copy"><h3 id="promo-h">${esc(f.r.title)}</h3><p id="promo-p">${esc(promoSub(f))}</p><span class="promo-see">Voir l’offre <b>→</b></span></div><span class="promo-n" id="promo-n"${cnt(f)?'':' hidden'}>${esc(cnt(f))}</span></div>${slides.length>1?`<div class="promo-dots" id="promo-dots">${slides.map((_,k)=>`<i class="${k?'':'on'}"></i>`).join('')}</div>`:''}`;
};
function startPromo(box){
  const track=box.querySelector('#promo-track'),dots=[...box.querySelectorAll('#promo-dots i')];if(!track)return;
  const n=track.children.length;let k=0,timer;
  const go=i=>{k=(i+n)%n;track.scrollTo({left:k*track.clientWidth,behavior:'smooth'});};
  const h=box.querySelector('#promo-h'),sub=box.querySelector('#promo-p'),cnt=box.querySelector('#promo-n'),copy=box.querySelector('.promo-copy');
  let shown=0;
  const show=i=>{const sl=track.children[i];if(!sl||i===shown)return;shown=i;copy.classList.add('swap');setTimeout(()=>{h.textContent=sl.dataset.title;sub.textContent=sl.dataset.sub;cnt.textContent=sl.dataset.n;cnt.hidden=!sl.dataset.n;copy.classList.remove('swap');},120);};
  track.addEventListener('scroll',()=>{const i=Math.max(0,Math.min(n-1,Math.round(track.scrollLeft/track.clientWidth)));if(i!==k||dots.length){k=i;dots.forEach((d,j)=>d.classList.toggle('on',j===i));show(i);}},{passive:true});
  if(n<2||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const tick=()=>{if(!box.isConnected)return clearInterval(timer);if(!document.querySelector('dialog[open]'))go(k+1);};
  const run=()=>{clearInterval(timer);timer=setInterval(tick,4000);};run();
  track.addEventListener('touchstart',()=>clearInterval(timer),{passive:true});track.addEventListener('touchend',()=>setTimeout(run,6000),{passive:true});
}
async function loadPromos(){
  const box=document.getElementById('promo-banner'),top=document.getElementById('home-top');if(!box)return;
  try{
    const [{sb},d]=await Promise.all([import('../supabase.js'),import('../data.js')]);mediaUrl=d.mediaUrl;
    const {cached}=await import('../cache.js');
    const rows=await cached('achievements:promo',()=>d.q(sb.from('achievements').select('*').eq('published',true).eq('is_promotion',true).order('created_at',{ascending:false}).limit(6)));
    const now=new Date(),list=rows.filter(r=>(!r.scheduled_at||new Date(r.scheduled_at)<=now)&&(!r.promo_ends_at||new Date(r.promo_ends_at)>=now));
    if(!list.length||!box.isConnected)return;
    box.innerHTML=promoHtml(list);box.hidden=false;top?.classList.add('has-promo');startPromo(box);
  }catch(e){/* colonnes promotion absentes ou hors ligne : aucune promotion affichée */}
}

async function loadShop(){
 const sec=document.getElementById('home-shop'),box=document.getElementById('home-products');if(!sec||!box)return;
 try{
  const [{sb},d]=await Promise.all([import('../supabase.js'),import('../data.js')]);
  const {cached}=await import('../cache.js');
  const rows=await cached('products:home',()=>d.q(sb.from('products').select('id,name,sale_price,promo_price,track_stock,stock_qty,image_path,images,is_featured,customizable,created_at,product_variants(id,stock_qty,active)').eq('active',true).order('is_featured',{ascending:false}).order('created_at',{ascending:false}).limit(12)));
  const list=rows.filter(available).slice(0,4);
  if(!list.length||!box.isConnected)return;
  box.innerHTML=list.map(p=>productCard(p,99)).join('');bindQuickAdd(box,()=>list);sec.hidden=false;
 }catch(e){/* boutique indisponible ou hors ligne : section masquée */}
}
export async function mount(){
 const grid=document.getElementById('home-works-grid');
 loadPromos();loadShop();
 if(!grid)return;
 grid.innerHTML=localWorks().map(workCard).join('');
 try{
   const [{sb},d]=await Promise.all([import('../supabase.js'),import('../data.js')]);
   const {q}=d;mediaUrl=d.mediaUrl;
   const {cached}=await import('../cache.js');
   const rows=await cached('achievements:home',()=>q(sb.from('achievements').select('*').eq('published',true).order('is_featured',{ascending:false}).order('created_at',{ascending:false}).limit(12)));
   const visible=rows.filter(r=>!r.is_promotion&&(!r.scheduled_at||new Date(r.scheduled_at)<=new Date())).slice(0,4);
   const selected=visible.length?visible:localWorks();
   if(grid.isConnected)grid.innerHTML=selected.map(workCard).join('');
 }catch(e){if(grid.isConnected)grid.innerHTML=localWorks().map(workCard).join('');}
}
