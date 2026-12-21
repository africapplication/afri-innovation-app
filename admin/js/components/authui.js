// Interface commune des écrans d'accès (client + administration) :
// en-tête animé, carte flottante, champs à étiquette flottante, œil, force du mot de passe, alerte Verr. Maj, écran « e-mail envoyé ».
import { esc } from '../ui.js';

const I = {
  mail: '<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M4 7.5l8 5.5 8-5.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="3"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.9-3.6 3.7-5.5 7.5-5.5s6.6 1.9 7.5 5.5"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="3"/><path d="M11 18.5h2"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 5.7A9.6 9.6 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 01-3 3.7M6.6 6.9A16 16 0 002.5 12S6 18.5 12 18.5c1.4 0 2.7-.3 3.8-.8"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.1 8.2-7.5 9.5-4.4-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  caps: '<path d="M12 4l7 8h-4v5H9v-5H5z"/><path d="M9 20h6"/>'
};
export const ic = (n, c = '') => `<svg class="ai ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>`;

// Champ à étiquette flottante (le nom, le type et les attributs restent ceux du formulaire d'origine).
export const afield = (label, name, type = 'text', attrs = '', icon = 'user') => {
  const pw = type === 'password';
  return `<label class="af${pw ? ' pw' : ''}"><span class="af-ic">${ic(icon)}</span><input name="${name}" type="${type}" placeholder=" " ${attrs}><span class="af-l">${esc(label)}</span>${pw ? `<button type="button" class="af-eye" aria-label="Afficher le mot de passe" tabindex="-1">${ic('eye')}</button>` : ''}</label>`;
};
export const meter = '<div class="af-meter" data-s="0" aria-live="polite"><i></i><i></i><i></i><i></i><span>Choisissez un mot de passe solide</span></div>';
export const msgs = `<p class="er" role="alert" hidden></p><p class="ok" role="status" hidden></p>`;
export const submit = label => `<button class="auth-btn" type="submit"><span>${esc(label)}</span>${ic('arrow')}</button>`;
export const tabs = on => `<nav class="auth-tabs" data-on="${on === 'register' ? 1 : 0}" aria-label="Accès"><a href="#/login"${on === 'login' ? ' class="on" aria-current="page"' : ''}>Connexion</a><a href="#/register"${on === 'register' ? ' class="on" aria-current="page"' : ''}>Inscription</a><i></i></nav>`;

// Page complète : en-tête (logo, halos) + carte flottante.
export const authPage = ({ title, sub, body, foot = '', back = '', badge = '' }) =>
  `<section class="auth-page"><div class="auth-hero"><i class="b1"></i><i class="b2"></i><i class="b3"></i>${back ? `<a class="auth-back" href="${back}" aria-label="Retour">${ic('back')}</a>` : ''}
<div class="auth-logo"><span></span><img src="assets/img/logo.webp" alt="" width="58" height="52"></div>${badge ? `<em class="auth-badge">${esc(badge)}</em>` : ''}<h1>${esc(title)}</h1><p>${esc(sub)}</p></div>
<div class="auth-card">${body}${foot ? `<div class="auth-foot">${foot}</div>` : ''}<p class="auth-sec">${ic('shield')}Connexion chiffrée et sécurisée</p></div></section>`;

export const mem = key => ({
  get() { try { return localStorage.getItem(key) || ''; } catch (_) { return ''; } },
  set(v) { try { v ? localStorage.setItem(key, v) : localStorage.removeItem(key); } catch (_) { /* stockage indisponible */ } }
});

const LEVELS = ['Trop court', 'Faible', 'Moyen', 'Bon', 'Excellent'];
export const score = p => {
  if (!p || p.length < 6) return 0;
  let s = 1; if (p.length >= 9) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 14) s++;
  return Math.min(s, 4);
};

// Active les comportements d'un formulaire d'accès.
export function enhanceAuth(f) {
  if (!f) return;
  f.querySelectorAll('.af-eye').forEach(b => {
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => {
      const i = b.parentElement.querySelector('input'), show = i.type === 'password';
      i.type = show ? 'text' : 'password'; b.innerHTML = ic(show ? 'eyeoff' : 'eye'); b.classList.toggle('on', show);
      b.setAttribute('aria-label', show ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    });
  });
  const pws = [...f.querySelectorAll('.af.pw input')];
  if (pws.length) {
    const note = document.createElement('p'); note.className = 'af-caps'; note.hidden = true; note.innerHTML = ic('caps') + 'Verrouillage majuscules activé';
    pws.at(-1).closest('.af').after(note);
    const caps = e => { note.hidden = !e.getModifierState?.('CapsLock'); };
    pws.forEach(i => { i.addEventListener('keydown', caps); i.addEventListener('keyup', caps); i.addEventListener('blur', () => { note.hidden = true; }); });
  }
  const m = f.querySelector('.af-meter'), p = f.querySelector('input[name=password]'), c = f.querySelector('input[name=confirm]');
  const sync = () => {
    if (m && p) { const s = score(p.value); m.dataset.s = p.value ? s : 0; m.querySelector('span').textContent = p.value ? LEVELS[s] : 'Choisissez un mot de passe solide'; }
    if (c) { const L = c.closest('.af'); L.classList.toggle('good', !!c.value && c.value === p.value); L.classList.toggle('bad', !!c.value && c.value !== p.value); }
  };
  p?.addEventListener('input', sync); c?.addEventListener('input', sync);
  // l'erreur disparaît dès que l'on retape
  f.addEventListener('input', () => { const er = f.querySelector('.er'); if (er && !er.hidden) er.hidden = true; });
  // Connexion : si l'identification échoue, on propose tout de suite de réinitialiser le mot de passe.
  const er = f.querySelector('.er');
  if (er && f.querySelector('input[autocomplete="current-password"]')) {
    const help = document.createElement('a'); help.className = 'af-help'; help.hidden = true; help.href = '#/forgot';
    help.innerHTML = ic('lock') + 'Mot de passe oublié ? Réinitialiser';
    help.addEventListener('click', e => { const fg = document.getElementById('fg'); if (fg) { e.preventDefault(); fg.click(); } });
    er.after(help);
    new MutationObserver(() => { help.hidden = er.hidden; }).observe(er, { attributes: true, attributeFilter: ['hidden'] });
  }
}

// Écran « e-mail envoyé » avec renvoi différé (compte à rebours).
export function showSent(card, { title, text, email, again, back }) {
  card.innerHTML = `<div class="auth-sent"><div class="sent-ic">${ic('mail')}<b>${ic('check')}</b></div><h2>${esc(title)}</h2><p>${esc(text)}<br><strong>${esc(email)}</strong></p>
<p class="er" role="alert" hidden></p><button class="auth-btn ghost" type="button" id="rs" disabled><span>Renvoyer dans <u>45</u> s</span></button>
<p class="auth-foot"><a href="${back.href || '#'}" id="sb">${esc(back.label)}</a></p><p class="auth-sec">${ic('shield')}Pensez à vérifier vos courriers indésirables</p></div>`;
  const rs = card.querySelector('#rs'), er = card.querySelector('.er');
  if (back.onClick) card.querySelector('#sb').onclick = e => { e.preventDefault(); back.onClick(); };
  let t, left = 45;
  const tick = () => {
    if (!rs.isConnected) return clearInterval(t);
    left--; if (left > 0) { rs.querySelector('u').textContent = left; return; }
    clearInterval(t); rs.disabled = false; rs.innerHTML = '<span>Renvoyer le lien</span>';
  };
  const arm = () => { left = 45; rs.disabled = true; rs.innerHTML = '<span>Renvoyer dans <u>45</u> s</span>'; clearInterval(t); t = setInterval(tick, 1000); };
  arm();
  rs.addEventListener('click', async () => {
    er.hidden = true; rs.disabled = true;
    try { const r = await again(); if (r?.error) throw r.error; arm(); }
    catch (x) { console.error(x); er.textContent = 'Envoi impossible pour le moment. Réessayez dans un instant.'; er.hidden = false; rs.disabled = false; }
  });
}
