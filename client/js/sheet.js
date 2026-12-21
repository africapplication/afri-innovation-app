// Feuille mobile : poignée, bouton retour en verre doré, titre, glisser vers le bas pour fermer.
import { esc } from './ui.js';
export const BACK = '<button type="button" class="od-back" data-close aria-label="Retour"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>';
export const bar = (kind, title = '') => `<header class="od-bar"><i class="grab"></i>${BACK}<div class="od-ttl"><small>${esc(kind)}</small>${title ? `<h2>${esc(title)}</h2>` : ''}</div></header>`;
export function swipeClose(d) {
  let y0 = null, dy = 0;
  d.addEventListener('touchstart', e => { if (e.target.closest('.od-bar')) { y0 = e.touches[0].clientY; dy = 0; d.style.transition = 'none'; } }, { passive: true });
  d.addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); d.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const rel = () => { if (y0 === null) return; y0 = null; d.style.transition = ''; if (dy > 110) { navigator.vibrate?.(10); d.close(); } else d.style.transform = ''; };
  d.addEventListener('touchend', rel); d.addEventListener('touchcancel', rel);
}
