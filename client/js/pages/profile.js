import { head } from '../components/page.js';
import { field, msgs, bindForm, say } from '../components/forms.js';
import { sb } from '../supabase.js';
import { user, signOut, updatePassword, userErr } from '../auth.js';
import { q } from '../data.js';
import { row, group } from '../components/rows.js';
import { icon, esc, initials } from '../ui.js';
import { cartCount } from '../cart-store.js';
import { COMPANY as C } from '../config.js';

// Ordre de la page : 1) qui je suis  2) mon activité  3) mes informations  4) raccourcis du compte  5) sécurité  6) aide  7) sortie.
const guest = () => head('Profil')
  + `<section class="pf-hero pf-guest"><i class="pf-gi">${icon('user')}</i><h2>Bienvenue chez ${esc(C.name)}</h2><p>Connectez-vous ou créez un compte gratuit pour profiter de tout l’espace client.</p><div class="pf-cta"><a class="pill g" href="#/login">Se connecter</a><a class="pill ghost" href="#/register">Créer un compte</a></div></section>`
  + `<ul class="pf-perks">${[['box', 'Suivre vos commandes étape par étape'], ['pin', 'Enregistrer vos adresses de livraison'], ['bell', 'Être prévenu à chaque changement de statut']].map(([i, t]) => `<li><i>${icon(i)}</i><span>${t}</span></li>`).join('')}</ul>`;

const pw = (label, name, auto) => `<label>${label}<span class="pf-pw"><input name="${name}" type="password" autocomplete="${auto}" required minlength="6"><button type="button" class="pf-eye" aria-label="Afficher le mot de passe" aria-pressed="false">${icon('eye')}</button></span></label>`;
const card = (ic, title, sub) => `<i>${icon(ic)}</i><div><h3>${title}</h3><p>${sub}</p></div>`;

export default () => !user() ? guest()
  : head('Profil')
  // 1. Qui je suis
  + `<section class="pf-hero"><div class="pf-ring" id="ring" style="--p:33"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="46"/><circle class="fg" cx="50" cy="50" r="46" pathLength="100"/></svg><b class="pf-av" id="av">•</b></div><h2 id="pn">Mon compte</h2><p class="pf-mail" id="pm"></p><div class="pf-chips"><span class="pf-chip" id="since" hidden></span><button type="button" class="pf-chip pf-prog" id="prog"></button></div></section>`
  // 2. Mon activité
  + `<div class="pf-stats"><a href="#/orders">${icon('box')}<b id="so">–</b><span>Commandes</span></a><a href="#/notifications">${icon('bell')}<b id="sn">–</b><span>Non lues</span></a><a href="#/cart">${icon('bag')}<b id="sc">0</b><span>Panier</span></a></div>`
  // 3. Mes informations
  + `<section class="pf-card"><header class="pf-ch">${card('user', 'Informations personnelles', 'Utilisées pour vos commandes et vos livraisons.')}</header><form class="fm pf-form" id="pf" novalidate>${field('Nom complet', 'full_name', 'text', 'autocomplete="name" required minlength="2" maxlength="120" placeholder="Votre nom et prénom"')}${field('Téléphone', 'phone', 'tel', 'autocomplete="tel" inputmode="tel" pattern="[0-9 +]{6,20}" placeholder="Ex. 90 74 51 58"')}${field('E-mail', 'mail', 'email', 'readonly')}<p class="pf-note">${icon('lock')}<span>L’adresse e-mail est liée à votre compte : elle ne se modifie pas ici.</span></p>${msgs}<button class="pill g" type="submit" disabled>Enregistrer</button></form></section>`
  // 4. Raccourcis du compte
  + group('Mon compte', row('box', 'Mes commandes', '', '#/orders') + row('pin', 'Mes adresses', '', '#/addresses') + row('bell', 'Notifications', '', '#/notifications') + row('settings', 'Paramètres', 'Thème, taille, notifications', '#/settings'))
  // 5. Sécurité
  + `<details class="pf-card pf-sec"><summary class="pf-ch">${card('shield', 'Sécurité', 'Changer mon mot de passe')}${icon('chevd')}</summary><form class="fm pf-form" id="pw" novalidate>${pw('Nouveau mot de passe', 'p1', 'new-password')}<div class="pf-str" id="pf-str" data-s="0" aria-live="polite"><i></i><i></i><i></i><span></span></div>${pw('Confirmer le mot de passe', 'p2', 'new-password')}${msgs}<button class="pill n" type="submit">Mettre à jour</button></form></details>`
  // 6. Aide
  + group('Aide', row('chat', 'Écrire sur WhatsApp', '', C.whatsapp, 'target="_blank" rel="noopener"') + row('info', 'À propos', '', '#/about'))
  // 7. Sortie
  + '<button class="sx-btn danger pf-out" id="out" type="button">Se déconnecter</button>'
  + `<section class="pf-delete-zone" aria-labelledby="pf-delete-title"><div><h3 id="pf-delete-title">Suppression du compte</h3><p>Cette action est définitive. Vos données personnelles seront supprimées ou dissociées des documents qui doivent être conservés.</p></div><button class="pf-del" id="delete-account" type="button">${icon('trash')}<span>Supprimer mon compte</span></button></section>`;

const strength = v => {
  if (!v) return 0;
  let s = 0; if (v.length >= 8) s++; if (/[a-z]/i.test(v) && /\d/.test(v)) s++; if ((/[a-z]/.test(v) && /[A-Z]/.test(v)) || /[^\w\s]/.test(v) || v.length >= 12) s++;
  return Math.max(1, s);
};
const LABEL = ['', 'Faible', 'Correct', 'Fort'];

export function mount() {
  const u = user(); if (!u) return;
  const $ = id => document.getElementById(id), f = $('pf'), save = f.querySelector('button[type=submit]');
  let base = { name: '', phone: '' };
  const dirty = () => { save.disabled = f.full_name.value.trim() === base.name && f.phone.value.trim() === base.phone; };
  const show = (name, phone, announce) => {
    const n = 1 + !!name + !!phone, pct = Math.round(n / 3 * 100), done = n === 3;
    $('pn').textContent = name || 'Mon compte'; $('av').textContent = initials(name, u.email);
    $('ring').style.setProperty('--p', pct);
    const p = $('prog'); p.classList.toggle('ok', done); p.disabled = done;
    p.innerHTML = done ? `${icon('check')}<span>Profil complet</span>` : `<span>Profil à ${pct} %</span><u>Compléter</u>`;
    if (announce) dispatchEvent(new CustomEvent('profile-change', { detail: { name } }));   // met à jour le nom dans le menu latéral
  };
  f.mail.value = u.email || ''; $('pm').textContent = u.email || ''; $('sc').textContent = cartCount(); show('', '');
  if (u.created_at) { const s = $('since'); s.textContent = 'Membre depuis ' + new Date(u.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); s.hidden = false; }
  $('prog').onclick = () => {
    const t = !f.full_name.value.trim() ? f.full_name : f.phone, calm = document.documentElement.dataset.motion === 'off';
    t.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); setTimeout(() => t.focus({ preventScroll: true }), calm ? 0 : 350);
  };
  f.addEventListener('input', dirty);

  q(sb.from('profiles').select('full_name,phone').eq('id', u.id).single())
    .then(p => { f.full_name.value = p.full_name || ''; f.phone.value = p.phone || ''; base = { name: (p.full_name || '').trim(), phone: (p.phone || '').trim() }; show(p.full_name, p.phone, true); dirty(); })
    .catch(() => { const e = f.querySelector('.er'); e.textContent = 'Profil indisponible.'; e.hidden = false; });
  const count = (req, id) => req.then(({ count: n, error }) => { if (!error && $(id)) $(id).textContent = n ?? 0; });
  count(sb.from('orders').select('id', { count: 'exact', head: true }).eq('client_id', u.id), 'so');
  import('../notify.js').then(m => m.unreadCount()).then(n => { if (n !== null && $('sn')) $('sn').textContent = n; });

  bindForm('pf', async (d, form) => {
    const name = d.full_name.trim(), phone = d.phone.trim();
    await q(sb.from('profiles').update({ full_name: name, phone: phone || null }).eq('id', u.id));
    base = { name, phone }; show(name, phone, true); say(form, 'Modifications enregistrées.');
    setTimeout(dirty, 0);   // bindForm réactive le bouton à la fin : on le remet en attente tant que rien ne change
  });

  // Mot de passe : afficher / masquer, force indicative
  const pwf = $('pw');
  pwf.addEventListener('click', e => {
    const b = e.target.closest('.pf-eye'); if (!b) return;
    const i = b.previousElementSibling, on = i.type === 'password';
    i.type = on ? 'text' : 'password'; b.innerHTML = icon(on ? 'eyeoff' : 'eye'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
  });
  const paintStr = () => { const s = strength(pwf.p1.value), bar = $('pf-str'); bar.dataset.s = s; bar.querySelector('span').textContent = LABEL[s]; };
  pwf.p1.addEventListener('input', paintStr);
  bindForm('pw', async (d, form) => {
    if (d.p1 !== d.p2) throw userErr('Les deux mots de passe sont différents.');
    const { error } = await updatePassword(d.p1); if (error) throw error;
    form.reset(); paintStr(); form.querySelectorAll('.pf-eye').forEach(b => { b.previousElementSibling.type = 'password'; b.innerHTML = icon('eye'); b.setAttribute('aria-pressed', 'false'); });
    say(form, 'Mot de passe modifié.');
  });

  $('out').onclick = async () => {
    const b = $('out');
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Confirmer la déconnexion'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Se déconnecter'; } }, 4000); return; }
    await signOut(); location.hash = '#/login';
  };

  // Confirmation renforcée : dialogue accessible + saisie explicite du mot SUPPRIMER.
  const deleteButton = $('delete-account');
  const dialog = document.createElement('dialog');
  dialog.className = 'pf-delete-dialog';
  dialog.setAttribute('aria-labelledby', 'pf-delete-dialog-title');
  dialog.innerHTML = `
    <form method="dialog" class="pf-delete-panel" novalidate>
      <div class="pf-delete-symbol" aria-hidden="true">${icon('trash')}</div>
      <p class="pf-delete-kicker">Action irréversible</p>
      <h2 id="pf-delete-dialog-title">Supprimer votre compte ?</h2>
      <p class="pf-delete-copy">Votre compte AFRIC INNOVATION sera supprimé. Vous serez déconnecté et ne pourrez plus accéder à cet espace avec ce compte.</p>
      <label class="pf-delete-label" for="pf-delete-word">Pour confirmer, saisissez <strong>SUPPRIMER</strong>.</label>
      <input id="pf-delete-word" class="pf-delete-input" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" aria-describedby="pf-delete-hint">
      <p id="pf-delete-hint" class="pf-delete-hint" aria-live="polite">Aucune suppression ne sera lancée sans cette confirmation.</p>
      <div class="pf-delete-actions">
        <button class="pf-delete-cancel" type="button" data-delete-cancel>Annuler</button>
        <button class="pf-delete-confirm" type="button" data-delete-confirm disabled>${icon('trash')}<span>Supprimer définitivement</span></button>
      </div>
    </form>`;
  document.body.append(dialog);
  const word = dialog.querySelector('#pf-delete-word');
  const confirmDelete = dialog.querySelector('[data-delete-confirm]');
  const hint = dialog.querySelector('#pf-delete-hint');
  const closeDialog = () => { if (dialog.open) dialog.close(); word.value = ''; confirmDelete.disabled = true; hint.textContent = 'Aucune suppression ne sera lancée sans cette confirmation.'; };
  deleteButton.onclick = () => { dialog.showModal(); setTimeout(() => word.focus(), 0); };
  dialog.querySelector('[data-delete-cancel]').onclick = closeDialog;
  word.addEventListener('input', () => {
    const valid = word.value.trim().toLocaleUpperCase('fr-FR') === 'SUPPRIMER';
    confirmDelete.disabled = !valid;
    hint.textContent = valid ? 'Confirmation reconnue. Vérifiez une dernière fois votre décision.' : 'Saisissez exactement SUPPRIMER pour activer le bouton.';
  });
  dialog.addEventListener('click', e => { if (e.target === dialog) closeDialog(); });
  dialog.addEventListener('close', () => { word.value = ''; confirmDelete.disabled = true; });
  confirmDelete.onclick = async () => {
    if (word.value.trim().toLocaleUpperCase('fr-FR') !== 'SUPPRIMER' || confirmDelete.disabled) return;
    confirmDelete.disabled = true; word.disabled = true;
    confirmDelete.querySelector('span').textContent = 'Suppression en cours…';
    hint.textContent = 'Veuillez patienter. Ne fermez pas l’application.';
    try {
      const { error } = await sb.rpc('delete_my_account');
      if (error) throw error;
      dialog.close();
      await sb.auth.signOut({ scope: 'local' });
      location.hash = '#/home';
      alert('Votre compte a été supprimé.');
    } catch (e) {
      console.error('Suppression du compte impossible', e);
      word.disabled = false;
      confirmDelete.disabled = word.value.trim().toLocaleUpperCase('fr-FR') !== 'SUPPRIMER';
      confirmDelete.querySelector('span').textContent = 'Supprimer définitivement';
      hint.textContent = e?.message?.includes('staff') || e?.message?.includes('personnel')
        ? 'Les comptes du personnel doivent être gérés par le super administrateur.'
        : 'La suppression n’a pas abouti. Vérifiez votre connexion et réessayez, ou contactez AFRIC INNOVATION.';
    }
  };
}
