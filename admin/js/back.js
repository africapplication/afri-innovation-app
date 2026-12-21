// Retour moderne : bouton dans l’en-tête, geste de balayage, bouton retour Android et transition.

export function initBack() {
  let cur = history.state?.i || 0;
  history.replaceState({ i: cur }, '');
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'ib back'; btn.setAttribute('aria-label', 'Retour'); btn.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  document.querySelector('#top > div').prepend(btn);
  const home = () => /^(#\/?(dashboard)?)?$/.test(location.hash);
  const go = () => { if (cur > 0) history.back(); else location.hash = '#/dashboard'; };
  const sync = () => { btn.hidden = home(); document.body.classList.toggle('sub-page', !home()); };
  btn.onclick = go;
  addEventListener('hashchange', () => {
    const i = history.state?.i; let back = false;
    if (i == null) history.replaceState({ i: ++cur }, ''); else { back = i < cur; cur = i; }
    sync();
    /* transition de page : lancée par le routeur APRÈS l'affichage (africFx.pageIn) */
  });
  sync();

  // Balayage depuis le bord gauche : une pastille indique que le retour va se déclencher.
  const tip = document.createElement('i'); tip.className = 'swipe-back'; tip.innerHTML = btn.innerHTML; document.body.append(tip);
  let x = null, y = 0, dx = 0;
  const end = () => { if (x !== null && dx > 80) { navigator.vibrate?.(15); go(); } x = null; dx = 0; tip.removeAttribute('style'); tip.classList.remove('ok'); };
  addEventListener('touchstart', e => { const t = e.touches[0]; x = !home() && t.clientX < 48 && !document.querySelector('dialog[open],#sheet.open,.pal.open') ? t.clientX : null; y = t.clientY; dx = 0; }, { passive: true });
  addEventListener('touchmove', e => {
    if (x === null) return;
    const t = e.touches[0]; dx = t.clientX - x;
    if (Math.abs(t.clientY - y) > 60) { dx = 0; return end(); }
    tip.style.opacity = Math.min(1, dx / 40); tip.style.width = Math.max(0, Math.min(dx * .6, 56)) + 'px'; tip.classList.toggle('ok', dx > 80);
  }, { passive: true });
  addEventListener('touchend', end); addEventListener('touchcancel', () => { dx = 0; end(); });

  // Retour Android : ferme d’abord le menu ou la recherche (les <dialog> le font déjà nativement).
  if (!('CloseWatcher' in window)) return;
  for (const [sel, close] of [['#sheet', el => (el.querySelector('.pl-x')||el.querySelector('.sheet-close')).click()], ['.pal', el => el.classList.remove('open')]]) {
    const el = document.querySelector(sel); if (!el) continue;
    let w = null;
    new MutationObserver(() => {
      const open = el.classList.contains('open');
      if (open && !w) { w = new window.CloseWatcher(); w.onclose = () => { w = null; close(el); }; }
      else if (!open && w) { w.destroy(); w = null; }
    }).observe(el, { attributes: true, attributeFilter: ['class'] });
  }
}
