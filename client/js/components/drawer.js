import { icon, esc, initials } from '../ui.js';
import { mico } from '../menu-icons.js';
import { isDark, toggleTheme } from '../theme.js';
import { COMPANY } from '../config.js';

// Barre latérale : en haut la marque et la recherche ; au milieu l'action principale puis des sections repliables ;
// en bas le compte (un appui ouvre le profil) et la déconnexion en deux appuis.
// Sections : « Mon espace » (profil, paramètres, préférences de notifications) puis « Entreprise » (contact, partenaires, à propos, aide WhatsApp).
// Le mode nuit est un interrupteur sous les sections. Les icônes viennent de menu-icons.js (style « duo »).
const SECTIONS = [
  ['space', 'Mon espace', [['profile', 'Mon profil', 'profile'], ['settings', 'Paramètres', 'settings'], ['notifsettings', 'Préférences de notifications', 'bell']]],
  ['company', 'Entreprise', [['contact', 'Contact', 'contact'], ['partners', 'Partenaires', 'partners'], ['about', 'À propos', 'about'], ['wa', 'Aide sur WhatsApp', 'whatsapp', COMPANY.whatsapp]]]
];
const ALIAS = { tracking: 'orders', product: 'shop', notification: 'notifications' };
const route = () => { const r = location.hash.replace(/^#\/?/, '').split('/')[0] || 'home'; return ALIAS[r] || r; };
const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* stockage indisponible */ } } };
let saved = []; try { const raw = store.get('dr-closed2'); if (raw !== null) saved = JSON.parse(raw); } catch (e) { /* valeur illisible : valeurs par défaut */ }
const shut0 = new Set(Array.isArray(saved) ? saved : []);   // sections repliées, retenues d'une fois sur l'autre

const row = ([r, l, i, ext, badge]) => ext
  ? `<a class="dr-i" href="${esc(ext)}" target="_blank" rel="noopener" data-q="${esc(plain(l))} whatsapp ecrire aide">${mico(i)}<span>${esc(l)}</span></a>`
  : `<a class="dr-i" href="#/${r}" data-r="${r}" data-q="${esc(plain(l))}">${mico(i)}<span>${esc(l)}</span>${badge ? `<em class="dr-n ${badge}" data-badge="${badge}" hidden></em>` : ''}</a>`;
const section = ([id, title, items]) => `<section class="dr-sec" data-sec="${id}" data-open="${!shut0.has(id)}">
  <button type="button" class="dr-h" aria-expanded="${!shut0.has(id)}" aria-controls="dr-s-${id}"><span>${esc(title)}</span>${icon('chevd')}</button>
  <div class="dr-l" id="dr-s-${id}"><div class="dr-li">${items.map(row).join('')}</div></div>
</section>`;

export function initDrawer() {
  const btn = document.getElementById('menuBtn'), scrim = document.createElement('div'), dr = document.createElement('aside');
  scrim.className = 'scrim'; dr.className = 'dr'; dr.id = 'drawer'; dr.setAttribute('aria-label', 'Menu'); dr.setAttribute('aria-hidden', 'true');
  dr.innerHTML = `<div class="dr-top"><a class="dr-brand" href="#/home"><img src="assets/img/logo.webp" alt=""><b>AFRIC INNOVATION</b></a><button type="button" class="x" aria-label="Fermer le menu">${icon('close')}</button></div>
  <label class="dr-search">${icon('search')}<input type="search" placeholder="Rechercher" aria-label="Rechercher dans le menu" autocomplete="off" enterkeyhint="go"></label>
  <div class="dr-scroll" role="navigation" aria-label="Menu principal">
    <a class="dr-new" href="#/quote" data-r="quote" data-q="devis demander un devis">${mico('quote')}<span>Demander un devis</span></a>
    ${SECTIONS.map(section).join('')}
    <button type="button" class="dr-i dr-theme" role="switch" aria-checked="false" data-act="theme" data-q="mode nuit clair theme sombre apparence"><span class="dr-ti"></span><span class="dr-tl"></span><u class="dr-sw" aria-hidden="true"></u></button>
    <div class="dr-none" hidden><p></p><button type="button" class="dr-shop">${icon('shop')}<span>Chercher dans la boutique</span></button></div>
  </div>
  <div class="dr-foot"></div>`;
  document.body.append(scrim, dr);

  const $ = s => dr.querySelector(s), close = $('.x'), search = $('.dr-search input'), foot = $('.dr-foot'), none = $('.dr-none');
  let signing = false, name = '';

  // ---- Page active
  const markActive = () => {
    const r = route();
    dr.querySelectorAll('[data-r]').forEach(a => { const on = a.dataset.r === r; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  };

  // ---- Compte (bas de la barre)
  const who = async () => {
    const a = await import('../auth.js'), u = a.user(); if (!u) return { a, u: null };
    return { a, u };
  };
  const loadName = async u => {
    name = u.user_metadata?.full_name || '';
    try {
      const { sb } = await import('../supabase.js');
      const { data } = await sb.from('profiles').select('full_name').eq('id', u.id).single();
      if (data?.full_name) name = data.full_name;
    } catch (e) { /* on garde le nom de l'inscription */ }
  };
  const paintTheme = () => {
    const t = $('.dr-theme'), d = isDark(); if (!t) return;
    t.querySelector('.dr-ti').innerHTML = mico(d ? 'sun' : 'moon'); t.querySelector('.dr-tl').textContent = d ? 'Mode clair' : 'Mode nuit';
    t.setAttribute('aria-checked', String(d)); t.dataset.on = d;
  };
  const paintFoot = async () => {
    paintTheme();
    const { u } = await who();
    if (!u) {
      foot.innerHTML = `<div class="dr-guest"><a class="dr-btn p" href="#/login">Se connecter</a><a class="dr-btn" href="#/register">Créer un compte</a></div>`;
      return;
    }
    const nm = name || u.user_metadata?.full_name || '', mail = u.email || '';
    foot.innerHTML = `<div class="dr-user"><a class="dr-acc" href="#/profile" aria-label="Ouvrir mon profil"><b class="dr-av">${esc(initials(nm, mail))}</b><span><b>${esc(nm || 'Mon compte')}</b><small>${esc(mail)}</small></span></a>
      <button type="button" class="dr-out" data-act="out" aria-label="Se déconnecter">${mico('logout')}<em>Confirmer</em></button></div>`;
  };

  // ---- Recherche dans le menu
  const filter = () => {
    const t = plain(search.value); dr.classList.toggle('searching', !!t);
    let shown = 0;
    dr.querySelectorAll('.dr-i,.dr-new').forEach(a => { const hit = !t || a.dataset.q.includes(t); a.hidden = !hit; if (hit) shown++; });
    dr.querySelectorAll('.dr-sec').forEach(s => { s.hidden = !!t && ![...s.querySelectorAll('.dr-i')].some(a => !a.hidden); });
    none.hidden = !t || shown > 0;
    if (!none.hidden) none.querySelector('p').textContent = `Aucun résultat pour « ${search.value.trim()} ».`;
  };
  const goShop = () => {
    const t = search.value.trim(); shut(false);
    const box = document.getElementById('product-search');
    if (box && /^#\/shop/.test(location.hash)) { box.value = t; box.dispatchEvent(new Event('input', { bubbles: true })); return; }   // déjà sur la boutique
    try { if (t) sessionStorage.setItem('shop-q', t); } catch (e) { /* sans recherche */ }
    location.hash = '#/shop';
  };
  search.addEventListener('input', filter);
  search.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return; e.preventDefault();
    const first = [...dr.querySelectorAll('.dr-new,.dr-i')].find(a => !a.hidden && a.getAttribute('href'));
    if (!search.value.trim()) return;
    first ? first.click() : goShop();
  });
  $('.dr-shop').addEventListener('click', goShop);
  const clearSearch = () => { if (search.value) { search.value = ''; filter(); } };

  // ---- Sections repliables (l'état est retenu), mode nuit, déconnexion
  dr.addEventListener('click', e => {
    if (!e.target.closest('a,button,input,label,.dr-none,.dr-acc')) return shut();   // zone vide : on ferme
    const h = e.target.closest('.dr-h');
    if (h) {
      const s = h.closest('.dr-sec'), open = s.dataset.open !== 'true';
      s.dataset.open = open; h.setAttribute('aria-expanded', open);
      open ? shut0.delete(s.dataset.sec) : shut0.add(s.dataset.sec); store.set('dr-closed2', JSON.stringify([...shut0]));
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'theme') { toggleTheme(); paintTheme(); return; }
    if (act === 'out') return signOutTap(e.target.closest('[data-act]'));
    const a = e.target.closest('a[href^="#/"]'); if (a && a.getAttribute('href') === location.hash) shut(false);   // déjà sur cette page : on referme quand même
  });
  // Déconnexion en deux appuis : le 1er demande confirmation (4 s), le 2e déconnecte.
  const signOutTap = async b => {
    if (signing) return;
    if (!b.dataset.sure) {
      b.dataset.sure = '1'; b.setAttribute('aria-label', 'Confirmer la déconnexion');
      setTimeout(() => { if (b.isConnected && b.dataset.sure) { delete b.dataset.sure; b.setAttribute('aria-label', 'Se déconnecter'); } }, 4000); return;
    }
    signing = true;
    try { const { a } = await who(); await a.signOut(); name = ''; shut(false); location.hash = '#/login'; } finally { signing = false; }
  };

  // ---- Ouverture / fermeture
  const open = () => {
    dr.classList.add('open'); scrim.classList.add('open'); dr.setAttribute('aria-hidden', 'false'); btn.setAttribute('aria-expanded', 'true'); document.body.style.overflow = 'hidden';
    wire(); markActive(); paintFoot();
    who().then(({ u }) => { if (u && !name) loadName(u).then(paintFoot); });
    close.focus({ preventScroll: true });
    requestAnimationFrame(() => dr.querySelector('.dr-i.on')?.scrollIntoView({ block: 'nearest' }));
  };
  const shut = (back = true) => {
    if (!dr.classList.contains('open')) return;
    clearSearch();
    dr.classList.remove('open'); scrim.classList.remove('open'); dr.setAttribute('aria-hidden', 'true'); btn.setAttribute('aria-expanded', 'false'); document.body.style.overflow = ''; if (back) btn.focus();
  };
  btn.addEventListener('click', open); close.addEventListener('click', () => shut()); scrim.addEventListener('click', () => shut());
  addEventListener('hashchange', () => { shut(false); markActive(); });
  addEventListener('profile-change', e => { name = e.detail?.name || ''; if (dr.classList.contains('open')) paintFoot(); });
  let wired = false;
  const wire = () => { if (wired) return; wired = true; import('../auth.js').then(a => a.onAuth(() => { name = ''; paintFoot(); })).catch(() => {}); };

  // ---- Clavier : Échap, piège à focus
  document.addEventListener('keydown', e => {
    if (!dr.classList.contains('open')) return;
    if (e.key === 'Escape') return shut();
    if (e.key !== 'Tab') return;
    const f = [...dr.querySelectorAll('a[href],button,input')].filter(x => !x.hidden && !x.closest('[hidden]') && !x.closest('.dr-sec[data-open="false"]') && !x.disabled);
    if (!f.length) return; const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });

  // ---- Balayage vers la gauche pour fermer (la barre suit le doigt)
  let sx = null, sy = 0, dx = 0, drag = false;
  dr.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; dx = 0; drag = false; }, { passive: true });
  dr.addEventListener('touchmove', e => {
    if (sx === null) return; const t = e.touches[0]; dx = t.clientX - sx;
    if (!drag && (Math.abs(t.clientY - sy) > Math.abs(dx) || dx > -8)) return;
    drag = true; dr.style.transition = 'none'; dr.style.transform = `translateX(${Math.min(0, dx)}px)`; scrim.style.opacity = Math.max(0, 1 + dx / dr.offsetWidth);
  }, { passive: true });
  const end = () => {
    if (sx === null) return; const was = drag; sx = null; drag = false;
    dr.style.transition = ''; dr.style.transform = ''; scrim.style.opacity = '';
    if (was && dx < -70) shut(false);
  };
  dr.addEventListener('touchend', end); dr.addEventListener('touchcancel', end);

  markActive(); paintTheme();
}
