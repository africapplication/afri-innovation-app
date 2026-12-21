import { head, empty } from '../components/page.js';
import { esc, icon } from '../ui.js';
import { sb } from '../supabase.js';
import { q } from '../data.js';
import { cached } from '../cache.js';
import { price, discounted, available, productCard, bindQuickAdd } from '../product-card.js';

const skeleton = Array.from({length: 6}, () => '<div class="store-skel" aria-hidden="true"><i></i><b></b><b></b></div>').join('');
export default () => `<h1 class="t">La boutique</h1>
<div class="store-searchline"><label class="sbar">${icon('search')}<input id="product-search" type="search" placeholder="Rechercher un article…" aria-label="Rechercher un article" autocomplete="off" enterkeyhint="search"><button id="store-search-clear" type="button" class="sbar-x" aria-label="Effacer la recherche">×</button></label><details class="filters-box store-filter-details"><summary>${icon('settings')}<span>Filtres</span></summary><div class="store-filters"><label><span>Prix minimum</span><input id="price-min" type="number" min="0" inputmode="numeric" placeholder="Min" aria-label="Prix minimum"></label><label><span>Prix maximum</span><input id="price-max" type="number" min="0" inputmode="numeric" placeholder="Max" aria-label="Prix maximum"></label><label class="store-sort-label"><span>Trier par</span><select id="shop-sort" aria-label="Trier"><option value="featured">Notre sélection</option><option value="new">Nouveautés</option><option value="asc">Prix croissant</option><option value="desc">Prix décroissant</option><option value="name">Nom (A à Z)</option></select></label><button type="button" id="store-reset-filters" class="store-reset" aria-label="Réinitialiser les filtres" title="Réinitialiser les filtres">↺</button></div></details></div>
<div class="store-toolbar-2027"><div id="store-categories" class="store-categories" aria-label="Catégories de produits"></div></div>
<section id="store-featured-wrap" class="store-featured-wrap" hidden><div class="store-section-heading"><div><h2>Notre sélection</h2></div></div><div id="store-featured" class="store-grid store-featured-grid"></div></section>
<div class="store-result-line store-result-2027" hidden><b id="store-result-count">Chargement du catalogue…</b><span id="store-promo-count"></span></div>
<div class="store-grid" id="d" aria-busy="true">${skeleton}</div>`;

export async function mount() {
  const el = document.getElementById('d'), search = document.getElementById('product-search');
  const cats = document.getElementById('store-categories');
  if (!el || !search || !cats) return;
  try { const pre = sessionStorage.getItem('shop-q'); if (pre) { search.value = pre; sessionStorage.removeItem('shop-q'); } } catch (e) { /* recherche venue du menu */ }
  let products = [], activeCategory = 'Tout';
  const min = document.getElementById('price-min'), max = document.getElementById('price-max'), sort = document.getElementById('shop-sort');
  const count = document.getElementById('store-result-count'), promoCount = document.getElementById('store-promo-count');
  const featuredWrap = document.getElementById('store-featured-wrap'), featuredEl = document.getElementById('store-featured');
  const clear = document.getElementById('store-search-clear');
  bindQuickAdd(el, () => products); bindQuickAdd(featuredEl, () => products);
  const SORT = {
    featured: (a,b) => Number(!!b.is_featured)-Number(!!a.is_featured) || String(b.created_at||'').localeCompare(String(a.created_at||'')),
    name: (a,b) => a.name.localeCompare(b.name,'fr'),
    asc: (a,b) => price(a)-price(b), desc: (a,b) => price(b)-price(a),
    new: (a,b) => String(b.created_at||'').localeCompare(String(a.created_at||''))
  };
  const filtered = () => {
    const term = search.value.trim().toLocaleLowerCase('fr');
    return products.filter(p => (activeCategory === 'Tout' || p.category_id === activeCategory) &&
      `${p.name} ${p.description||''} ${p.sku||''}`.toLocaleLowerCase('fr').includes(term) &&
      (!min.value || price(p) >= Number(min.value)) && (!max.value || price(p) <= Number(max.value)))
      .sort(SORT[sort.value] || SORT.featured);
  };
  const render = () => {
    const rows = filtered();
    clear.hidden = !search.value;
    count.textContent = `${rows.length} article${rows.length>1?'s':''}`;
    const promos = rows.filter(discounted).length;
    promoCount.textContent = promos ? `${promos} offre${promos>1?'s':''}` : '';
    const showFeatured = !search.value.trim() && activeCategory === 'Tout' && !min.value && !max.value && sort.value === 'featured';
    featuredWrap.hidden = !showFeatured || !products.some(p=>p.is_featured);
    if (!featuredWrap.hidden) featuredEl.innerHTML = products.filter(p=>p.is_featured).slice(0,4).map((p,i)=>productCard(p,i)).join('');
    const lead = featuredWrap.hidden ? 0 : Math.min(4, products.filter(p=>p.is_featured).length);
    el.innerHTML = rows.length ? rows.map((p,i)=>productCard(p,lead+i)).join('') : empty({ic:'search',title:products.length?'Aucun résultat':'Aucun article pour le moment',text:products.length?'Essayez une autre recherche ou réinitialisez les filtres.':'Les articles publiés apparaîtront ici.'});
  };
  const reset = () => { search.value=''; min.value=''; max.value=''; sort.value='featured'; activeCategory='Tout'; cats.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.category==='Tout')); render(); };
  for (const x of [search,min,max]) x.addEventListener('input',render);
  sort.addEventListener('change',render);
  clear.addEventListener('click',()=>{search.value='';render();search.focus();});
  document.getElementById('store-reset-filters').addEventListener('click',reset);
  cats.addEventListener('click',e=>{
    const b=e.target.closest('[data-category]'); if(!b)return;
    activeCategory=b.dataset.category;
    cats.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
    render();
  });
  try {
    const rows = await cached('products:shop', () => q(sb.from('products').select('id,name,description,sku,sale_price,promo_price,unit,track_stock,stock_qty,image_path,images,is_featured,category_id,customizable,created_at,product_variants(id,stock_qty,active)').eq('active',true).order('name')));
    products = rows.filter(available);
    let categories=[];
    try { categories=await cached('categories:product', () => q(sb.from('categories').select('id,name').eq('active',true).eq('kind','product').order('name'))); } catch {}
    if(!el.isConnected)return;
    const categoryCounts = new Map();
    products.forEach(p=>{if(p.category_id)categoryCounts.set(p.category_id,(categoryCounts.get(p.category_id)||0)+1);});
    const availableCategories=categories.filter(c=>categoryCounts.has(c.id));
    cats.innerHTML=['<button type="button" class="on" data-category="Tout">Tout <small>'+products.length+'</small></button>',
      ...availableCategories.map(c=>`<button type="button" data-category="${esc(c.id)}">${esc(c.name)} <small>${categoryCounts.get(c.id)}</small></button>`)].join('');
    render();
  } catch {
    if(el.isConnected){count.textContent='Catalogue indisponible';el.innerHTML=empty({ic:'wifi-off',title:'Boutique indisponible',text:'Vérifiez votre connexion puis réessayez.'});}
  }
  el.removeAttribute('aria-busy');
}
