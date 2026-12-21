import { icon, tabIcon, esc } from '../ui.js';
import { COMPANY } from '../config.js';
import { cartCount } from '../cart-store.js';
const TABS = [
  ['home', 'Accueil', 'home'],
  ['shop', 'Boutique', 'shop'],
  ['services', 'Services', 'services'],
  ['gallery', 'Réalisations', 'gallery'],
  ['orders', 'Suivi', 'track']
];
export function renderChrome() {
  document.getElementById('top').innerHTML = `<div class="bar"><button class="ib" id="menuBtn" type="button" aria-label="Ouvrir le menu" aria-controls="drawer" aria-expanded="false">${icon('menu')}</button>
    <a class="lg" href="#/home"><img src="assets/img/logo.webp" alt="">AFRIC INNOVATION</a>
    <a class="ib cart-btn" href="#/cart" aria-label="Panier">${icon('bag')}<b data-cart-n hidden></b></a>
    <a class="ib" href="#/notifications" aria-label="Notifications">${icon('bell')}</a></div>`;
  if (!document.getElementById('wa')) document.getElementById('view').insertAdjacentHTML('afterend', `<a id="wa" class="wa" href="#" target="_blank" rel="noopener" aria-label="Écrire sur WhatsApp">${icon('wa')}</a><p id="toast" role="status" aria-live="polite" hidden></p>`);
  setWhatsApp(); paintCart();
  document.getElementById('nav').innerHTML = `<div style="--n:${TABS.length};--idx:-1" class="none">` + TABS.map(([r, l, i]) => `<a href="#/${r}" data-r="${r}">${tabIcon(i)}<span>${l}</span></a>`).join('') + '</div>';
}
export function setActive(route) {
  const key = route === 'tracking' ? 'orders' : route;
  const links = [...document.querySelectorAll('#nav a')]; let idx = -1;
  links.forEach((a, k) => { const on = a.dataset.r === key; if (on) idx = k; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  const box = document.querySelector('#nav > div'); if (box) { box.style.setProperty('--idx', Math.max(idx, 0)); box.classList.toggle('none', idx < 0); }
}

// Bouton WhatsApp fixe : commande ou devis en un geste (message adapté à la page).
const WA = 'Bonjour AFRIC INNOVATION, je souhaite passer commande ou demander un devis.';
export const setWhatsApp = (text = WA) => { const a = document.getElementById('wa'); if (a) a.href = `${COMPANY.whatsapp}?text=${encodeURIComponent(text)}`; };
// Nombre d'articles du panier, affiché sur chaque icône de panier.
export function paintCart() {
  const n = cartCount();
  document.querySelectorAll('[data-cart-n]').forEach(b => { b.textContent = n > 99 ? '99+' : n; b.hidden = !n; });
}
// Message « Ajouté au panier » bien visible, avec accès direct au panier.
let hideT;
export function toast(html) {
  const t = document.getElementById('toast'); if (!t) return;
  t.innerHTML = html; t.hidden = false; t.classList.remove('show'); t.offsetHeight; t.classList.add('show');
  clearTimeout(hideT); hideT = setTimeout(() => { t.classList.remove('show'); setTimeout(() => { t.hidden = true; }, 220); }, 3200);
}
addEventListener('cart-change', paintCart);
addEventListener('storage', paintCart);
addEventListener('cart-add', e => {
  document.querySelectorAll('.cart-btn').forEach(b => { b.classList.remove('bump'); b.offsetHeight; b.classList.add('bump'); });
  toast(`<span class="ck">✓</span><b>Ajouté au panier</b><a href="#/cart">Voir le panier</a>`);
});
