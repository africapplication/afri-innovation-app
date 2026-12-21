import { esc } from '../ui.js';
import { errMsg } from '../auth.js';
export const field = (label, name, type = 'text', attrs = '') => `<label>${esc(label)}<input name="${name}" type="${type}" ${attrs}></label>`;
export const msgs = '<p class="er" role="alert" hidden></p><p class="ok" role="status" hidden></p>';
// Formulaire sûr : validation, bouton bloqué pendant l'envoi (pas de double envoi), erreurs lisibles.
export function bindForm(id, run) {
  const f = document.getElementById(id); if (!f) return;
  const er = f.querySelector('.er'), ok = f.querySelector('.ok'), btn = f.querySelector('button[type=submit]'); let busy = false;
  f.addEventListener('submit', async e => {
    e.preventDefault(); if (busy) return;
    if (!f.checkValidity()) { f.reportValidity(); return; }
    busy = true; btn.disabled = true; er.hidden = true; ok.hidden = true;
    try { await run(Object.fromEntries(new FormData(f)), f); }
    catch (x) { console.error(x); er.textContent = errMsg(x); er.hidden = false; }
    finally { busy = false; btn.disabled = false; }
  });
}
export const say = (f, text) => { const o = f.querySelector('.ok'); o.textContent = text; o.hidden = false; };
