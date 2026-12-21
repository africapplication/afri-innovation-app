import { ALL } from '../config.js';
import { esc, empty, icon } from '../ui.js';
import { sb } from '../supabase.js';
import { MODS } from '../modules.js';
import { ST } from '../fmt.js';
import { NEW, ROW } from '../actions.js';
import { can } from '../state.js';
import { errMsg } from '../auth.js';
import { productCard, openGallery, settingCard, settingName } from '../components/cards.js';
import { toast } from '../dialogs.js';
import { publicUrl } from '../images.js';
import { FICHE_KINDS, openFiche } from '../fiches.js';

const idOf = r => String(r.id ?? r.key);
const CARD = { products: productCard, settings: settingCard };

export default route => {
  const m = ALL.find(x => x[0] === route), t = m ? m[1] : route;
  const heading = t;
  document.title = t + ' — Administration';
  const cls = CARD[route] ? `mg-list mg-cards mg-${route}` : 'list mg-list';
  return `<section class="mg-head"><div><h1 class="t">${esc(heading)}</h1></div></section>` +
    (MODS[route] ? `<section class="mg-tools" aria-label="Outils de recherche"><label class="mg-search sbar">${icon('search')}<input id="moduleSearch" type="search" placeholder="Rechercher…" autocomplete="off" aria-label="Rechercher dans les enregistrements"><button type="button" class="sbar-x" aria-label="Effacer la recherche">×</button></label></section><div class="${cls}" id="d" aria-busy="true"><div class="it mg-loading"><span class="mg-pulse"></span><small>Chargement des données…</small></div></div>`
    : empty({ ic: m ? m[2] : 'grid', title: 'Bientôt disponible', text: 'Ce module sera complété avec les rapports détaillés.', href: '#/dashboard', label: 'Retour au tableau de bord' }));
};

const PAGE = 50;
const thumb = (path, name) => { const u = path ? publicUrl(path) : ''; return `<span class="mg-thumb${u ? '' : ' none'}">${u ? `<img src="${esc(u)}" alt="${esc(name || '')}" loading="lazy" decoding="async">` : icon('photo')}</span>`; };
export async function mount(route) {
  const M = MODS[route], el = document.getElementById('d'); if (!M || !el) return;
  const countEl = document.getElementById('cnt') || {}, search = document.getElementById('moduleSearch');
  const safe = async fn => { try { await fn(); } catch (e) { console.error(e); toast(errMsg(e)); } };
  const done = () => dispatchEvent(new HashChangeEvent('hashchange'));
  const actions = ROW[route] || [], canWrite = can(route, 'write'), card = CARD[route];
  const size = route === 'settings' ? 100 : PAGE;
  let rows = [], count = 0, status = '', term = '', seq = 0, loading = false;
  const server = !!M.s;   // recherche côté base (tous les enregistrements) quand les colonnes sont connues
  // Filtres de statut (pastilles) et bouton « Charger plus ».
  if (M.f) {
    const nav = document.createElement('nav'); nav.className = 'order-quick'; nav.setAttribute('aria-label', 'Filtrer par statut');
    nav.innerHTML = `<button type="button" data-st="" class="active">Tous</button>` + M.fv.map(v => `<button type="button" data-st="${esc(v)}">${esc((M.lbl && M.lbl(v)) || ST[v] || v)}</button>`).join('');
    nav.onclick = e => { const b = e.target.closest('[data-st]'); if (!b) return; status = b.dataset.st; nav.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b)); load(true); };
    el.before(nav);
  }
  const more = document.createElement('button'); more.type = 'button'; more.className = 'pill mg-more'; more.textContent = 'Charger plus'; more.hidden = true;
  el.after(more);
  const clean = s => s.replace(/[,()%*\\"']/g, ' ').trim();
  async function load(reset) {
    if (loading && !reset) return;
    const id = ++seq; loading = true; more.disabled = true;
    if (reset) { rows = []; el.setAttribute('aria-busy', 'true'); }
    let req = sb.from(M.t).select(M.sel, { count: 'exact' }).order(M.o, { ascending: !!M.asc });
    if (M.f && status) req = req.eq(M.f, status);
    const t = clean(term);
    if (server && t) req = req.or(M.s.map(c => `${c}.ilike.%${t}%`).join(','));
    const { data, error, count: n } = await req.range(rows.length, rows.length + size - 1);
    if (id !== seq || !el.isConnected) return;
    loading = false; more.disabled = false; el.removeAttribute('aria-busy');
    if (error) {
      console.error(error);
      el.innerHTML = empty({ ic: 'bell', title: 'Chargement impossible', text: 'Vérifiez votre connexion ou vos droits d’accès.', href: '#/dashboard', label: 'Retour' });
      countEl.textContent = 'Données indisponibles'; more.hidden = true; return;
    }
    rows = rows.concat(data || []); count = n ?? rows.length; render();
  }
  const render = () => {
    const q = server ? '' : term.trim().toLocaleLowerCase('fr');
    const shown = rows.filter(r => !q || [M.title(r), ...(M.sub(r) || []), route === 'settings' ? settingName(r.key) : ''].filter(Boolean).join(' ').toLocaleLowerCase('fr').includes(q));
    const filtered = !!(term.trim() || status);
    countEl.textContent = server || !q ? `${rows.length} affiché${rows.length > 1 ? 's' : ''} sur ${count}${filtered ? ' (filtre actif)' : ''}` : `${shown.length} trouvé${shown.length > 1 ? 's' : ''} parmi les ${rows.length} chargés`;
    more.hidden = rows.length >= count;
    if (!shown.length) {
      el.innerHTML = empty({ ic: 'search', title: filtered ? 'Aucun résultat' : 'Aucun enregistrement', text: filtered ? 'Essayez un autre mot-clé ou un autre statut.' : 'Les données apparaîtront ici dès leur création.', href: '#/dashboard', label: 'Retour au tableau de bord' });
      return;
    }
    el.innerHTML = shown.map(r => {
      if (card) return card(r, canWrite);
      const subtitle = (M.sub(r) || []).filter(x => x != null && x !== '').map(esc);
      // Statut en pastille colorée, montant en gras à droite ; sans ces champs, le 1er élément de la ligne sert de pastille.
      const stKey = M.st ? M.st(r) : '', stLabel = M.st ? (M.label ? M.label(r) : ST[stKey] || stKey) : subtitle.shift() || '';
      const chip = stLabel ? (stKey ? `<span class="chip st-${esc(stKey)}"><i></i>${esc(stLabel)}</span>` : `<span class="mg-status ${/^(actif|publi|oui|disponible)/i.test(stLabel) ? 'on' : 'off'}">${esc(stLabel)}</span>`) : '';
      const tap = FICHE_KINDS.includes(route), buttons = canWrite ? actions.map((a, i) => `<button type="button" data-id="${esc(idOf(r))}" data-a="${i}">${esc(a[0])}</button>`).join('') : '';
      return `<article ${tap ? `data-open="${esc(idOf(r))}" role="button" tabindex="0" ` : ''}class="it mg-item${M.img ? ' mg-has-img' : ''}${tap ? ' mg-tap' : ''}${stKey ? ' has-st st-' + esc(stKey) : ''}">${M.img ? thumb(M.img(r), M.title(r)) : ''}<div class="mg-item-main"><div class="mg-item-top"><b>${esc(M.title(r))}</b>${M.amt ? `<strong class="mg-amt">${esc(M.amt(r))}</strong>` : chip}</div>${M.amt && chip ? `<div class="mg-item-st">${chip}</div>` : ''}<small>${subtitle.join(' <span aria-hidden="true">·</span> ')}</small>${buttons ? `<div class="acts mg-acts">${buttons}</div>` : ''}</div></article>`;
    }).join('');
  };
  let timer;
  search?.addEventListener('input', () => { term = search.value; if (!server) return render(); clearTimeout(timer); timer = setTimeout(() => load(true), 300); });
  more.onclick = () => load(false);
  el.onclick = e => {
    const o = e.target.closest('[data-open]');
    if (o && !e.target.closest('button:not([data-open]),a')) { safe(() => openFiche(route, o.dataset.open, done)); return; }
    const g = e.target.closest('[data-gallery]');
    if (g) { const row = rows.find(r => idOf(r) === g.dataset.gallery); if (row) openGallery(row); return; }
    const b = e.target.closest('[data-a]');
    if (b) { const row = rows.find(r => idOf(r) === b.dataset.id); if (row && actions[Number(b.dataset.a)]) safe(() => actions[Number(b.dataset.a)][1](row, done)); }
  };
  el.onkeydown = e => { const o = e.target.closest?.('[data-open]'); if (o && e.target === o && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); o.click(); } };
  el.parentElement.querySelectorAll('[data-module-create]').forEach(x => x.remove());
  if (NEW[route] && can(route, 'write')) {
    const b = document.createElement('button'); b.dataset.moduleCreate = route; b.className = 'pill mg-create'; b.innerHTML = icon('plus') + '<span>' + esc(NEW[route][0]) + '</span>';
    b.onclick = () => safe(() => NEW[route][1](done));
    el.before(b);
  }
  await load(true);
}
