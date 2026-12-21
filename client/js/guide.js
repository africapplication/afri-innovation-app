// Guide de bienvenue client : cartes à faire glisser (une seule fois, à revoir depuis les Paramètres).
import { icon } from './ui.js';
export function showGuide(force) {
  try { if (!force && (localStorage.getItem('guide-v18-done') || Object.keys(localStorage).some(k => k.endsWith('-auth-token')))) return; } catch (e) { return; }
  if (document.querySelector('dialog.gd')) return;
  const JOIN = '<a class="join" href="#/register">Créer un compte</a>';
  const S = [
    ['shirt', 'Bienvenue chez AFRIC INNOVATION', 'Votre partenaire pour tous vos besoins informatiques et de communication.', [['shirt', 'Textile et objets personnalisés'], ['doc', 'Impression et saisie de documents'], ['img', 'Infographie et communication']]],
    ['bag', 'Explorez le catalogue', 'Produits et réalisations, même avec une connexion lente.', [['bag', 'La boutique et ses articles'], ['img', 'Nos réalisations'], ['download', 'Consultables hors ligne après une première visite']]],
    ['cart', 'Commandez simplement', 'Panier, devis ou message WhatsApp : en quelques touches.', [['cart', 'Ajoutez vos articles au panier'], ['doc', 'Ou demandez un devis'], ['chat', 'Contactez-nous pour toute question']]],
    ['box', 'Suivez vos commandes', 'Chaque étape de la préparation à la livraison, en direct.', [['box', 'Le statut de chaque commande'], ['bell', 'Les notifications de changement'], ['info', 'Ce guide reste dans les Paramètres']]]];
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
  d.onclose = () => { try { localStorage.setItem('guide-v18-done', '1'); } catch (e) {} d.remove(); };
  document.body.append(d); d.showModal(); paint(0); track.focus({ preventScroll: true });
}
