import { SERVICES, servicePhoto } from '../config.js';
import { head, empty } from '../components/page.js';
import { esc, icon } from '../ui.js';
import { sb } from '../supabase.js';
import { q, fcfa, mediaUrl } from '../data.js';
import { addCartItem } from '../cart-store.js';

const categoryOf = name => /impress|photocop|reprod|scan|saisie|document|b[aâ]che|vinyle|carte/i.test(name) ? 'Impression' : /graph|photo|info|design|visuel/i.test(name) ? 'Création' : /s[ée]rig|shirt|textile|maillot|mug|bol|porte-cl/i.test(name) ? 'Personnalisation' : /fourniture|scolaire|papeterie/i.test(name) ? 'Fournitures' : 'Autres';
const pick = n => /impress|photocop|reprod|scan|saisie|document/i.test(n) ? 'doc' : /graph|photo|info|design/i.test(n) ? 'img' : /s[ée]rig|shirt|textile|maillot/i.test(n) ? 'shirt' : 'grid';
const row = s => {
 const src=s.image_path?mediaUrl(s.image_path):servicePhoto(s.name), price=s.base_price!=null?`<strong>${fcfa(s.base_price)}</strong><small>${esc(s.price_unit||'Prix indicatif')}</small>`:'<strong>Sur devis</strong><small>Tarif personnalisé</small>';
 return `<article class="service-tile service-pro-card"><div class="service-tile-image${src?'':' no-photo'}">${src?`<img src="${esc(src)}" alt="${esc(s.name)}" loading="lazy">`:''}<span>${icon(pick(s.name))}</span><em>${esc(categoryOf(s.name))}</em></div><div class="service-tile-copy"><h3>${esc(s.name)}</h3>${s.description?`<p class="service-desc">${esc(s.description)}</p>`:''}<div class="service-price${s.base_price==null?' is-quote':''}">${price}</div><div class="service-actions"><a class="service-quote" href="#/quote/${encodeURIComponent(s.name)}">Demander un devis <b>→</b></a><button class="service-add" type="button" data-service-id="${esc(s.id||'')}" data-service-name="${esc(s.name)}" data-service-price="${s.base_price==null?'':Number(s.base_price)}" ${s.id?'':'disabled'} aria-label="Ajouter ${esc(s.name)} au panier">${icon('cart')}</button></div></div></article>`;
};
export default () => head('Nos services') + `<div class="services-filters" id="service-filters" aria-label="Filtrer par catégorie"><button type="button" class="on" data-category="Toutes">Toutes</button><button type="button" data-category="Impression">Impression</button><button type="button" data-category="Création">Création</button><button type="button" data-category="Personnalisation">Personnalisation</button><button type="button" data-category="Fournitures">Fournitures</button><button type="button" data-category="Autres">Autres</button></div><div class="premium-grid service-grid" id="d" aria-busy="true"></div>`;
export async function mount(){
 const el=document.getElementById('d'),filters=document.getElementById('service-filters'); if(!el||!filters)return;
 let all=SERVICES.map(name=>({name})),category='Toutes';
 const render=()=>{const rows=all.filter(x=>category==='Toutes'||categoryOf(x.name)===category);el.innerHTML=rows.length?rows.map(row).join(''):empty({ic:'search',title:'Aucune prestation trouvée',text:'Essayez une autre recherche ou une autre catégorie.'});};
 render();filters.addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(!b)return;category=b.dataset.category;filters.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));render();});
 el.addEventListener('click',e=>{const b=e.target.closest('[data-service-id]');if(!b||!b.dataset.serviceId)return;try{addCartItem({type:'service',id:b.dataset.serviceId,name:b.dataset.serviceName,price:b.dataset.servicePrice===''?null:Number(b.dataset.servicePrice)});b.classList.add('added');b.disabled=true;b.setAttribute('aria-label','Prestation ajoutée au panier');}catch(err){console.error(err);}});
 try{const rows=await q(sb.from('services').select('id,name,description,base_price,price_unit,image_path').eq('active',true).order('sort_order').order('name'));if(rows.length)all=rows;}catch(err){console.warn('Services distants indisponibles, affichage du catalogue local.',err);}
 if(!el.isConnected)return;render();el.removeAttribute('aria-busy');
}
