import { showGuide } from '../guide.js';
import { head } from '../components/page.js';
import { row, group } from '../components/rows.js';
import { icon } from '../ui.js';
import { themeMode, setTheme } from '../theme.js';
import { VERSION, canInstall, install, getPref, setPref } from '../prefs.js';
import { user, signOut } from '../auth.js';
import { COMPANY as C } from '../config.js';
const seg = (name, cur, opts) => `<div class="px-seg" role="radiogroup" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" role="radio" aria-checked="${v === cur}" data-v="${v}">${l}</button>`).join('')}</div>`;
const act = (id, ic, title, sub) => `<button type="button" class="sx-row" id="${id}"><i>${icon(ic)}</i><span><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${icon('chev')}</button>`;
export default () => head('Paramètres')
  + group('Affichage', `<div class="px-block"><b>Thème</b>${seg('theme', themeMode(), [['light', 'Clair'], ['dark', 'Sombre'], ['auto', 'Auto']])}</div><div class="px-block"><b>Taille d’affichage</b>${seg('text', getPref('text'), [['', 'Normale'], ['l', 'Grande']])}</div><label class="sx-row"><i>${icon('moon')}</i><span><b>Réduire les animations</b></span><input type="checkbox" role="switch" id="calm" class="sx-switch"${getPref('motion') ? ' checked' : ''}></label>`)
  + group('Compte', user()
    ? row('user', 'Mon profil', user().email, '#/profile') + row('lock', 'Sécurité', '', '#/profile') + row('bell', 'Notifications', '', '#/notifications') + row('settings', 'Préférences de notifications', '', '#/notifsettings')
    : row('user', 'Se connecter', '', '#/login'))
  + group('Application', (canInstall() ? act('inst', 'download', 'Installer l’application', '') : '') + act('guide', 'info', 'Revoir le guide', '') + act('share', 'share', 'Partager', '') + act('upd', 'refresh', 'Mettre à jour', ''))
  + group('Aide', row('chat', 'WhatsApp', '', C.whatsapp, 'target="_blank" rel="noopener"') + row('info', 'À propos', '', '#/about'))
  + (user() ? '<button type="button" class="sx-btn danger" id="out">Se déconnecter</button>' : '')
  + `<p class="sx-foot" id="sx-msg" role="status">v${VERSION}</p>`;
export function mount() {
  const $ = id => document.getElementById(id), msg = t => { $('sx-msg').textContent = t; };
  document.querySelectorAll('[data-seg]').forEach(s => s.onclick = e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    s.dataset.seg === 'theme' ? setTheme(b.dataset.v) : setPref('text', b.dataset.v);
    s.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b));
  });
  $('calm').onchange = e => setPref('motion', e.target.checked ? 'off' : '');
  if ($('inst')) $('inst').onclick = async () => { await install(); $('inst').remove(); };
  $('guide').onclick = () => showGuide(true);
  $('share').onclick = async () => {
    const url = location.origin + location.pathname;
    try { if (navigator.share) await navigator.share({ title: C.name, text: C.slogan, url }); else { await navigator.clipboard.writeText(url); msg('Lien copié'); } } catch (e) { /* annulé */ }
  };
  $('upd').onclick = async () => {
    if (!navigator.onLine) return msg('Hors ligne');
    try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch (e) {}
    location.reload();
  };
  if ($('out')) $('out').onclick = async () => { if (!confirmTap($('out'))) return; await signOut(); location.hash = '#/login'; };
}
const confirmTap = b => { if (b.dataset.sure) return true; b.dataset.sure = '1'; b.textContent = 'Confirmer la déconnexion'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Se déconnecter'; }, 4000); return false; };
