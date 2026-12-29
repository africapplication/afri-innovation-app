import { GROUPS, ALL, TABS, tabsFor } from '../config.js';
import { icon, tabIcon } from '../ui.js';
import { isDark, toggleTheme } from '../theme.js';
import { state, can } from '../state.js';
import { sb } from '../supabase.js';
import { signOut } from '../auth.js';
import { ROLE } from '../fmt.js';
import { showGuide } from '../guide.js';
import { mico } from '../menu-icons.js';
const GSHORT = { 'Communication': 'Comm.', 'Configuration': 'Réglages' };
const PL_SEC = ['commerce', 'contenu', 'communication', 'configuration', 'administration'];
const TAB_ROUTES = TABS.map(t => t[0]);
const TABICON = { dashboard: 'dash', orders: 'orders', payments: 'pay', quotes: 'quotes', clients: 'clients', products: 'products' };
export function renderShell() {
  const groups = GROUPS.map(([t, items]) => [t, items.filter(m => can(m[0]))]).filter(g => g[1].length), tabs = tabsFor(can).filter(t => can(t[0]));
  document.getElementById('top').innerHTML = `<div><a class="lg" href="#/dashboard"><img src="assets/img/logo.webp" alt=""><span>AFRIC INNOVATION<small>Administration</small></span></a>
    <button class="ib" id="srch" type="button" aria-label="Rechercher un module">${icon('search')}</button>
    ${can('notifications') ? `<a class="ib" href="#/notifications" aria-label="Notifications">${icon('bell')}</a>` : ''}</div>`;
  document.getElementById('tabs').innerHTML = `<div style="--n:${tabs.length + 1};--idx:0">` + tabs.map(([r, l, i]) => `<a href="#/${r}" data-r="${r}" data-l="${l}">${tabIcon(TABICON[r] || i)}<span>${l}</span><em class="tb" hidden></em></a>`).join('') +
    `<button type="button" id="more" data-r="more" aria-haspopup="dialog" aria-expanded="false">${tabIcon('more')}<span>Plus</span></button></div>`;
  // Feuille « Plus » : tous les autres modules, classés par catégorie, alignés en grille, sans défilement.
  // Fond flou derrière ; un appui dans le vide (fond ou espace libre de la feuille) la referme.
  const SHORT = { reports: 'Rapports', settings: 'Paramètres', admins: 'Équipe', receipts: 'Reçus', purchases: 'Achats', expenses: 'Dépenses' };
  const grp = GROUPS.map(([t, items], k) => [t, items.filter(m => can(m[0]) && !tabs.some(x => x[0] === m[0])), k]).filter(g => g[1].length);
  let n = 0;
  const scrim = document.createElement('div'), sh = document.createElement('section');
  scrim.className = 'scrim'; sh.id = 'sheet'; sh.className = 'pl'; sh.tabIndex = -1; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', 'Tous les modules'); sh.setAttribute('aria-hidden', 'true');
  sh.innerHTML = `<div class="pl-head"><div><b>Navigation</b><small>${esc(state.email || '')}${ROLE[state.role] ? ' · ' + esc(ROLE[state.role]) : ''}</small></div><button type="button" class="pl-x" aria-label="Fermer le menu">${icon('close')}</button></div>
    <div class="pl-body">${grp.map(([t, items, k]) => { const c = Math.min(items.length, 4);
      return `<div class="pl-g" data-sec="${PL_SEC[k] || 'g' + k}" style="--n:${c}"><em>${esc(c < 2 ? (GSHORT[t] || t) : t)}</em>${items.map(([r, l]) => `<a class="pl-t" href="#/${r}" data-r="${r}" style="--i:${n++}">${mico(r)}<span>${esc(SHORT[r] || l)}</span></a>`).join('')}</div>`; }).join('')}</div>
    <div class="pl-foot"><button type="button" class="pl-b" data-delaccount><span>Supprimer mon compte</span></button><button type="button" class="pl-b" data-act="guide">${mico('guide')}<span>Guide</span></button><button type="button" class="pl-b" data-act="theme" role="switch" aria-checked="false"><i></i><span></span></button><button type="button" class="pl-b out" data-act="out" aria-label="Se déconnecter">${mico('logout')}<span>Quitter</span></button></div><small class="pl-copyright">Version 1.0.0 · © 2026 AFRIC INNOVATION. Tous droits réservés.</small>`;
  document.body.append(scrim, sh);
  const more = document.getElementById('more'), thb = sh.querySelector('[data-act="theme"]'), outb = sh.querySelector('.out');
  const route = () => location.hash.replace(/^#\/?/, '').split('/')[0] || 'dashboard';
  const set = o => {
    sh.classList.toggle('open', o); scrim.classList.toggle('open', o); sh.setAttribute('aria-hidden', String(!o)); more.setAttribute('aria-expanded', String(o)); document.body.style.overflow = o ? 'hidden' : '';
    if (o) { sh.querySelectorAll('.pl-t').forEach(a => a.classList.toggle('on', a.dataset.r === route())); sh.focus({ preventScroll: true }); }
    else if (outb.dataset.sure) { delete outb.dataset.sure; outb.querySelector('span').textContent = 'Quitter'; }
  };
  const sync = () => { const d = isDark(); thb.querySelector('i').innerHTML = mico(d ? 'sun' : 'moon'); thb.querySelector('span').textContent = d ? 'Clair' : 'Nuit'; thb.setAttribute('aria-checked', String(d)); };
  more.onclick = () => set(!sh.classList.contains('open')); scrim.onclick = () => set(false);
  sh.querySelector('.pl-x').onclick = () => set(false);
  sh.addEventListener('click', e => {
    if (!e.target.closest('a,button')) return set(false);                                   // espace vide : retour
    const a = e.target.closest('a.pl-t'); if (a && a.getAttribute('href') === location.hash) set(false);   // déjà sur cette page
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'guide') { set(false); showGuide(true); }
    else if (act === 'theme') { toggleTheme(); sync(); }
    else if (act === 'out') {                                                                // déconnexion : deux appuis
      if (!outb.dataset.sure) { outb.dataset.sure = '1'; outb.querySelector('span').textContent = 'Confirmer'; setTimeout(() => { if (outb.isConnected && outb.dataset.sure) { delete outb.dataset.sure; outb.querySelector('span').textContent = 'Quitter'; } }, 4000); }
      else signOut().then(() => location.reload());
    }
  });
  // Balayage vers le bas pour fermer
  let y0 = null; sh.addEventListener('touchstart', e => { y0 = sh.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  sh.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 70) set(false); y0 = null; }, { passive: true });
  addEventListener('hashchange', () => set(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  sync();
}
export function setActive(route) {
  const key = [...document.querySelectorAll('#tabs a[data-r]')].some(a => a.dataset.r === route) ? route : 'more';
  const items = [...document.querySelectorAll('#tabs [data-r]')]; let idx = 0;
  items.forEach((a, k) => { const on = a.dataset.r === key; if (on) idx = k; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const box = document.querySelector('#tabs > div'); if (box) box.style.setProperty('--idx', idx);
}
// Recherche globale : modules (instantané) + données (clients, commandes, devis, factures, produits, services) via admin_search().
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const LBL = { clients: 'Clients', orders: 'Commandes', quotes: 'Devis', invoices: 'Factures', products: 'Produits', services: 'Services' };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function initSearch() {
  const ov = document.createElement('div'); ov.className = 'pal';
  ov.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-label="Recherche"><div class="in">${icon('search')}<input type="search" placeholder="Rechercher (client, commande, produit…)" aria-label="Recherche globale" autocomplete="off"></div><div class="res"></div></div>`;
  document.body.append(ov);
  const input = ov.querySelector('input'), res = ov.querySelector('.res'); let mods = [], sel = 0, data = '', tok = 0, timer;
  const mark = () => res.querySelectorAll('a').forEach((a, k) => a.classList.toggle('on', k === sel));
  const draw = () => { mods = ALL.filter(m => can(m[0]) && norm(m[1]).includes(norm(input.value))); sel = 0;
    const m = mods.length ? `<p>Modules</p>` + mods.map(m => `<a href="#/${m[0]}">${icon(m[2])}${m[1]}</a>`).join('') : '';
    res.innerHTML = (m + data) || '<p>Aucun résultat.</p>'; mark(); };
  const find = async () => { const v = input.value.trim(), t = ++tok; data = '';
    if (v.length < 2) return draw();
    const { data: r, error } = await sb.rpc('admin_search', { p_q: v }); if (t !== tok || error || !r) return;
    data = Object.entries(r).filter(([, a]) => a.length).map(([k, a]) => `<p>${LBL[k] || k}</p>` + a.map(x => `<a href="#/${k}" data-k="${k}" data-id="${esc(x.id)}">${icon(ALL.find(m => m[0] === k)?.[2] || 'grid')}<span>${esc(x.label)}${x.sub ? `<small> · ${esc(x.sub)}</small>` : ''}</span></a>`).join('')).join('');
    draw(); };
  // Un résultat de commande, devis, facture ou client ouvre directement sa fiche (par-dessus la liste du module).
  const go = async a => {
    close(); const k = a.dataset.k, id = a.dataset.id; location.hash = a.getAttribute('href');
    if (!id) return;
    try {
      const refresh = () => dispatchEvent(new HashChangeEvent('hashchange'));
      if (k === 'orders') (await import('../pages/orders.js')).openOrder(id, refresh);
      else { const m = await import('../fiches.js'); if (m.FICHE_KINDS.includes(k)) m.openFiche(k, id, refresh); }
    } catch (e) { console.error(e); }
  };
  const open = () => { ov.classList.add('open'); input.value = ''; data = ''; draw(); input.focus(); };
  const close = () => ov.classList.remove('open');
  document.getElementById('srch').onclick = open;
  input.addEventListener('input', () => { draw(); clearTimeout(timer); timer = setTimeout(find, 250); });
  input.addEventListener('keydown', e => {
    const n = res.querySelectorAll('a').length;
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, n - 1); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); mark(); }
    else if (e.key === 'Enter') { const a = res.querySelectorAll('a')[sel]; if (a) go(a); }
  });
  ov.addEventListener('click', e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); go(a); } else if (e.target === ov) close(); });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); }
    else if (e.key === 'Escape') close();
  });
}

document.addEventListener('click', async e => {
  if (!e.target.closest('[data-delaccount]')) return;
  if (prompt('Action irréversible. Saisissez SUPPRIMER :') !== 'SUPPRIMER') return;
  const { error } = await sb.rpc('delete_my_account');
  if (error) return alert(error.message);
  await signOut().catch(() => {}); location.reload();
});
