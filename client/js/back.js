// Bouton retour : en-tête, balayage depuis le bord gauche, transition.
export const ARROW = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
export function initBack() {
  let cur = history.state?.i || 0; history.replaceState({ i: cur }, '');
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'ib back'; btn.setAttribute('aria-label', 'Retour'); btn.innerHTML = ARROW;
  document.querySelector('#top > div').prepend(btn);
  const home = () => /^(#\/?(home)?)?$/.test(location.hash);
  const go = () => { navigator.vibrate?.(10); if (cur > 0) history.back(); else location.hash = '#/home'; };
  const tab = () => /^#\/(home|shop|services|gallery|orders|tracking)?\/?$/.test(location.hash) || !location.hash;
  const sync = () => { btn.hidden = tab(); };
  btn.onclick = go;
  addEventListener('hashchange', () => { const i = history.state?.i; let back = false; if (i == null) history.replaceState({ i: ++cur }, ''); else { back = i < cur; cur = i; } sync();
    /* transition de page : lancée par le routeur APRÈS l'affichage (africFx.pageIn) */
    });
  sync();
  const tip = document.createElement('i'); tip.className = 'swipe-back'; tip.innerHTML = ARROW; document.body.append(tip);
  let x = null, y = 0, dx = 0;
  const reset = () => { x = null; dx = 0; tip.removeAttribute('style'); tip.classList.remove('ok'); };
  addEventListener('touchstart', e => { const t = e.touches[0]; x = !home() && t.clientX < 40 && !document.querySelector('dialog[open],.dr.open') ? t.clientX : null; y = t.clientY; dx = 0; }, { passive: true });
  addEventListener('touchmove', e => {
    if (x === null) return; const t = e.touches[0]; dx = t.clientX - x;
    if (Math.abs(t.clientY - y) > 60) return reset();
    tip.style.opacity = Math.min(1, dx / 40); tip.style.width = Math.max(0, Math.min(dx * .6, 56)) + 'px'; tip.classList.toggle('ok', dx > 80);
  }, { passive: true });
  addEventListener('touchend', () => { if (x !== null && dx > 80) go(); reset(); });
  addEventListener('touchcancel', reset);
}
