// Guide de bienvenue administration : cartes à faire glisser (une seule fois, à revoir depuis le menu Plus).
import { icon } from './ui.js';
import { can } from './state.js';
export function showGuide(force) {
  try { if (!force && (localStorage.getItem('admin-guide-v18-done'))) return; } catch (e) { return; }
  if (document.querySelector('dialog.gd')) return;
  // Seuls les modules autorisés pour le compte connecté sont présentés.
  const only = list => list.filter(p => !p[2] || can(p[2])).map(p => p.slice(0, 2));
  const JOIN = '';
  const S = [
    ['layers', 'Bienvenue dans l’administration', 'Voici l’essentiel pour bien démarrer.', [['layers', 'Le tableau de bord résume l’activité'], ['search', 'La loupe retrouve un module ou un client'], ['menu', 'Le bouton Plus ouvre les autres modules']]],
    ['cart', 'Traitez les demandes', 'Vos tâches de chaque jour.', only([['cart', 'Les commandes et leur statut', 'orders'], ['doc', 'Les devis à chiffrer', 'quotes'], ['box', 'Les livraisons', 'deliveries']])],
    ['bag', 'Tenez le catalogue à jour', 'Ce que voient vos clients.', only([['bag', 'Les produits et leurs prix', 'products'], ['grid', 'Les services proposés', 'services'], ['img', 'Les réalisations publiées', 'achievements']])],
    ['chart', 'Pilotez l’activité', 'Gardez un œil sur l’ensemble.', only([['chart', 'Les rapports', 'reports'], ['bell', 'Les notifications', 'notifications'], ['check', 'Ce guide reste dans le menu Plus']])]
  ].filter(s => s[3].length);
  const d = document.createElement('dialog'); d.className = 'gd'; d.setAttribute('aria-label', 'Guide de bienvenue');
  d.innerHTML = `<header><img src="assets/img/logo.webp" alt="" width="40" height="35"><span class="count"></span><button type="button" class="skip">Passer</button></header>
  <div class="gd-track" tabindex="0" aria-live="polite">${S.map(([ic, title, text, pts], n) => `<section class="gd-slide" aria-label="Étape ${n + 1} sur ${S.length}">
    <div class="gd-hero"><span>${icon(ic)}</span></div><h2>${title}</h2><p>${text}</p>
    <ul>${pts.map(([pi, label]) => `<li><i>${icon(pi)}</i><span>${label}</span></li>`).join('')}</ul></section>`).join('')}</div>
  <footer><div class="gd-dots" aria-hidden="true">${S.map(() => '<b></b>').join('')}</div>
  <div class="acts"><button type="button" class="prev" aria-label="Étape précédente">${icon('chev')}</button><button type="button" class="next"></button></div>${JOIN}</footer>`;
  const $ = s => d.querySelector(s), track = $('.gd-track'), slides = [...d.querySelectorAll('.gd-slide')], last = S.length - 1;
  let k = -1, raf = 0;
  const paint = i => {
    if (i === k) return; k = i;
    slides.forEach((s, j) => s.classList.toggle('on', j === k));
    d.querySelectorAll('.gd-dots b').forEach((b, j) => { b.classList.toggle('on', j === k); b.classList.toggle('done', j < k); });
    $('.count').textContent = `${k + 1} / ${S.length}`;
    $('.prev').hidden = !k; $('.next').textContent = k === last ? 'Commencer' : 'Continuer';
  };
  const go = i => { i = Math.max(0, Math.min(last, i)); paint(i); track.scrollTo({ left: i * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };
  // Le glissement du doigt est natif (défilement par pages) : on suit simplement la page affichée.
  track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint(Math.round(track.scrollLeft / (track.clientWidth || 1)))); }, { passive: true });
  track.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(k + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(k - 1); } });
  $('.next').onclick = () => k === last ? d.close() : go(k + 1);
  $('.prev').onclick = () => go(k - 1);
  d.querySelectorAll('.skip,.join').forEach(el => { el.onclick = () => d.close(); });
  d.onclose = () => { try { localStorage.setItem('admin-guide-v18-done', '1'); } catch (e) {} d.remove(); };
  document.body.append(d); d.showModal(); paint(0); track.focus({ preventScroll: true });
}
