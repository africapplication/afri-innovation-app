// Animation de chargement : barre en haut + roue sur le bouton + voile flou « verre » (enregistrer, envoyer, valider).
let n = 0, timer, bar, last, at = 0, busy, glass, gAt = 0, gSafe;
for (const type of ['click', 'submit']) document.addEventListener(type, e => { const b = e.submitter || e.target.closest?.('button'); if (b) { last = b; at = Date.now(); } }, true);
const LABELS = [[/enregistr|sauvegard|modifi|mettre à jour/i, 'Enregistrement…'], [/envoy|demand|devis|publi/i, 'Envoi en cours…'], [/command|valid|pay|confirm|régl/i, 'Validation en cours…'], [/connect/i, 'Connexion…'], [/cr[ée]er|inscri/i, 'Création du compte…'], [/supprim|retir/i, 'Suppression…']];
function glassOn(b) {
  if (!glass) {
    glass = document.createElement('div'); glass.className = 'glass'; glass.setAttribute('role', 'status'); glass.setAttribute('aria-live', 'polite');
    glass.innerHTML = '<div class="glass-card"><div class="glass-orb"><svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="gGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff4d2"/><stop offset=".55" stop-color="#ecd197"/><stop offset="1" stop-color="#C5A46D"/></linearGradient></defs><circle class="g-track" cx="32" cy="32" r="26"/><circle class="g-arc2" cx="32" cy="32" r="19"/><circle class="g-arc" cx="32" cy="32" r="26"/><circle class="g-core" cx="32" cy="32" r="4.5"/><path class="g-check" d="M21 33l8 8 15-17"/></svg></div><b></b></div>'; document.body.append(glass);
  }
  const t = b.dataset.busyLabel || (LABELS.find(([r]) => r.test(b.textContent || '')) || [])[1] || 'Un instant…';
  glass.querySelector('b').textContent = t; glass.classList.remove('done'); gAt = Date.now(); glass.classList.add('on');
  clearTimeout(gSafe); gSafe = setTimeout(() => glass.classList.remove('on', 'done'), 20000);
}
function glassOff() {
  if (!glass?.classList.contains('on')) return;
  setTimeout(() => {
    clearTimeout(gSafe);
    if (document.querySelector('.er:not(:empty)') || window.africFx?.celebrating?.()) return glass.classList.remove('on', 'done');
    glass.querySelector('b').textContent = 'Terminé'; glass.classList.add('done');
    setTimeout(() => glass.classList.remove('on', 'done'), 800);
  }, Math.max(0, 450 - (Date.now() - gAt)) + 120);
}
function start() {
  if (n++) return;
  timer = setTimeout(() => {
    if (!bar) { bar = document.createElement('div'); bar.className = 'req'; bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Chargement'); bar.innerHTML = '<i></i>'; document.body.append(bar); }
    bar.classList.add('on');
    if (Date.now() - at < 800 && last?.isConnected && !last.closest('#top,#nav,#tabs')) { busy = last; busy.classList.add('loading'); busy.setAttribute('aria-busy', 'true'); glassOn(busy); }
  }, 150);
}
function stop() {
  if (--n) return;
  clearTimeout(timer); bar?.classList.remove('on');
  if (busy) glassOff();
  busy?.classList.remove('loading'); busy?.removeAttribute('aria-busy'); busy = null;
}
export const track = run => async (...a) => { start(); try { return await run(...a); } finally { stop(); } };

// Barre de recherche : bouton « effacer » commun (vide le champ et prévient les écouteurs « input »).
document.addEventListener('click', e => { const x = e.target.closest?.('.sbar-x'); if (!x) return; const i = x.closest('.sbar')?.querySelector('input'); if (!i) return; i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); });
