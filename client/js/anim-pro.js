// Animations Afric Innovation (client + admin) : images, panier, pages, validation, suivi, chargement.
// Tout est ajouté « par-dessus » l'existant, sans modifier les pages. Respecte « réduire les animations ».
const root = document.documentElement;
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches || root.dataset.motion === 'off';
const $ = (s, r = document) => r.querySelector(s);
const view = () => $('#view');

// 1. Images : flou → net + skeleton tant que la photo charge
function prep(img) {
  if (img.dataset.ai || img.closest('#splash,.ib,.dh,.ai-ptr')) return; img.dataset.ai = '1';
  if (img.complete && img.naturalWidth) return;
  img.classList.add('ai-wait');
  const done = () => { img.classList.remove('ai-wait'); img.classList.add('ai-in'); setTimeout(() => img.classList.remove('ai-in'), 600); };
  img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true });
}

// 2. Panier : la vignette vole vers l'icône, le badge rebondit
const bump = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 600); };
function cartTarget() { const n = $('[data-cart-n]'); return { btn: n?.closest('a,button') || $('.cart-btn'), badge: n }; }
function fly(src) {
  const { btn, badge } = cartTarget(); if (!btn || reduced()) return;
  const done = () => { bump(btn, 'bump'); bump(badge, 'pop'); };
  const from = src?.getBoundingClientRect(); if (!from || !from.width) return done();
  const to = btn.getBoundingClientRect(), s = document.createElement('img');
  s.className = 'ai-fly'; s.src = src.currentSrc || src.src; s.alt = '';
  Object.assign(s.style, { left: from.left + 'px', top: from.top + 'px', width: Math.min(from.width, 120) + 'px', height: Math.min(from.height, 120) + 'px' });
  document.body.append(s);
  const dx = to.left + to.width / 2 - (from.left + Math.min(from.width, 120) / 2), dy = to.top + to.height / 2 - (from.top + Math.min(from.height, 120) / 2);
  s.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .2 - 40}px) scale(.6)`, opacity: .95, offset: .45 }, { transform: `translate(${dx}px,${dy}px) scale(.12)`, opacity: .25 }], { duration: 650, easing: 'cubic-bezier(.5,0,.75,.4)' }).finished.then(() => { s.remove(); done(); }, () => s.remove());
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-quick],.service-add,.product-add-form .pill,.pv-order'); if (!b) return;
  const host = b.closest('.store-card,.service-tile,.product-detail-card,dialog.pv,.home-service-card');
  fly(host?.querySelector('img:not(.ai-fly)'));
}, true);

// 3. Changement de page : la nouvelle page apparaît en fondu doux. L'animation est lancée par le routeur APRÈS l'affichage
//    (jamais sur l'ancienne page : c'était la cause du léger tremblement) et sans glissement latéral.
let routedAt = Date.now();
addEventListener('hashchange', () => { routedAt = Date.now(); });
const root_ = document.documentElement;
function pageTop() { root_.style.scrollBehavior = 'auto'; scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
function pageIn() {
  const v = view(); if (!v || reduced()) return;
  v.classList.remove('ai-fwd', 'ai-back'); void v.offsetWidth; v.classList.add('ai-fwd');
  setTimeout(() => v.classList.remove('ai-fwd', 'ai-back'), 260);
}

// 4. Validation : coche dessinée + confettis (aussi disponible : window.africFx.celebrate())
let lastCel = 0;
function celebrate() {
  if (reduced()) return; lastCel = Date.now();
  const l = document.createElement('div'); l.className = 'ai-ok-layer';
  l.innerHTML = '<div class="ai-ok-ball"><svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-18"/></svg></div>'; document.body.append(l);
  const cols = ['#C5A46D', '#ecd197', '#101D35', '#BE123C', '#17845a', '#fff'], cx = innerWidth / 2, cy = innerHeight / 2;
  for (let i = 0; i < 26; i++) {
    const c = document.createElement('i'); c.className = 'ai-conf'; c.style.background = cols[i % cols.length]; c.style.left = cx + 'px'; c.style.top = cy + 'px'; document.body.append(c);
    const a = Math.random() * Math.PI * 2, d = 110 + Math.random() * 170;
    c.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 90}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 400, easing: 'cubic-bezier(.2,.8,.3,1)', delay: 150 }).finished.then(() => c.remove(), () => c.remove());
  }
  setTimeout(() => l.remove(), 1600);
}
window.africFx = { pageIn, pageTop, celebrate, celebrating: () => Date.now() - lastCel < 2000, splashOut(cb) { const s = document.getElementById('splash'), first = !sessionStorage.getItem('afric-splash'), wait = s ? Math.max(0, (first ? 2800 : 1400) - performance.now()) : 0; try { sessionStorage.setItem('afric-splash', '1'); } catch (e) {} setTimeout(() => { if (s) { s.classList.add('out'); setTimeout(() => s.remove(), 480); } cb?.(); }, wait); }, fly, collapse(el) { if (!el) return Promise.resolve(); el.style.maxHeight = el.offsetHeight + 'px'; el.classList.add('ai-out'); return new Promise(r => setTimeout(r, 360)); } };

// 5. Formulaires : secousse sur erreur, coche sur le bouton qui vient de réussir
function onError(el) { const f = el.closest('form,.fm,dialog') || el.parentElement; f?.classList.remove('ai-shake'); void f?.offsetWidth; f?.classList.add('ai-shake'); setTimeout(() => f?.classList.remove('ai-shake'), 500); }

// 6. Compteurs : les chiffres défilent de 0 à leur valeur
function count(el) {
  if (el.dataset.aiC) return; el.dataset.aiC = '1';
  const t = el.textContent.trim(), m = t.match(/^([\d\s\u202f\u00a0]+)(\D*)$/); if (!m || el.children.length || reduced()) return;
  const end = parseInt(m[1].replace(/\D/g, ''), 10), tail = m[2]; if (!end || end > 1e9) return;
  const t0 = performance.now(), D = 800;
  const step = now => { const p = Math.min((now - t0) / D, 1), v = Math.round(end * (1 - Math.pow(1 - p, 3))); el.textContent = p < 1 ? v.toLocaleString('fr-FR') + tail : t; if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// Observateur unique : images, compteurs, erreurs/succès, nouvelles lignes (admin)
const NEW = '.ord-card,.it,.nt-card,.trk-card,tr,.card';
new MutationObserver(list => {
  let fresh = [];
  for (const m of list) {
    if (m.type === 'attributes') { // un bouton « chargement » vient de se terminer
      const b = m.target; if (m.attributeName === 'class' && b.tagName === 'BUTTON' && /\bloading\b/.test(m.oldValue || '') && !b.classList.contains('loading') && !b.closest('#top,#nav,#tabs') && !(b.closest('form,.fm,dialog')?.querySelector('.er:not(:empty)'))) { bump(b, 'ai-ok'); setTimeout(() => b.classList.remove('ai-ok'), 1100); }
      continue;
    }
    for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      (n.tagName === 'IMG' ? [n] : n.querySelectorAll?.('img') || []).forEach(prep);
      if (n.matches?.('.er') && n.textContent.trim()) onError(n);
      if (n.matches?.('.ok') && n.textContent.trim()) celebrate();
      n.querySelectorAll?.('.ord-summary b,.px-stats b,[data-count]').forEach(count); if (n.matches?.('.ord-summary b,.px-stats b,[data-count]')) count(n);
      if (n.matches?.(NEW)) fresh.push(n);
    }
  }
  if (fresh.length && fresh.length <= 3 && Date.now() - routedAt > 1500) fresh.forEach(n => { n.classList.add('ai-new'); setTimeout(() => n.classList.remove('ai-new'), 2700); });
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
document.querySelectorAll('img').forEach(prep); document.querySelectorAll('.ord-summary b,.px-stats b,[data-count]').forEach(count);

// 7. Tirer pour actualiser (en haut de page) : le logo tourne, puis la page se recharge
(() => {
  let y0 = null, pull = 0, ind;
  const make = () => { ind = document.createElement('div'); ind.className = 'ai-ptr'; const i = document.createElement('img'); i.alt = ''; i.src = $('#top img,.dh img')?.src || ''; ind.append(i); document.body.append(ind); };
  addEventListener('touchstart', e => { y0 = scrollY <= 0 && e.touches.length === 1 && !$('dialog[open]') && !e.target.closest?.('input,textarea,select,.promo-track,.gallery-categories,.store-categories') ? e.touches[0].clientY : null; pull = 0; }, { passive: true });
  addEventListener('touchmove', e => {
    if (y0 == null || reduced()) return; const d = e.touches[0].clientY - y0; if (d <= 0) { pull = 0; return; }
    pull = Math.min(d * .5, 84); if (!ind) make();
    ind.style.opacity = Math.min(pull / 50, 1); ind.style.transform = `translateY(${pull * .6}px) rotate(${pull * 4}deg)`;
  }, { passive: true });
  addEventListener('touchend', () => {
    if (!ind) return; const go = pull >= 60; y0 = null;
    if (go) { ind.classList.add('spin'); ind.style.transform = 'translateY(40px)'; setTimeout(() => { window.africData?.invalidate(); dispatchEvent(new HashChangeEvent('hashchange')); }, 250); setTimeout(() => { ind?.remove(); ind = null; }, 900); }
    else { ind.style.transition = 'opacity .2s,transform .2s'; ind.style.opacity = 0; ind.style.transform = 'translateY(0)'; setTimeout(() => { ind?.remove(); ind = null; }, 220); }
  }, { passive: true });
})();

// 8. Carrousel promotions : défilement automatique doux (pause au toucher)
let touched = 0; addEventListener('touchstart', e => { if (e.target.closest?.('.promo-track')) touched = Date.now(); }, { passive: true });
setInterval(() => {
  if (reduced() || document.hidden || Date.now() - touched < 8000) return;
  document.querySelectorAll('.promo-track').forEach(t => { if (t.children.length < 2) return; const end = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4; t.scrollTo({ left: end ? 0 : t.scrollLeft + t.clientWidth, behavior: 'smooth' }); });
}, 4500);
