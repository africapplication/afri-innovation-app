import { sb } from '../supabase.js';
import { bindForm, say } from '../components/forms.js';
import { authPage, afield, msgs, meter, submit, enhanceAuth, showSent, mem } from '../components/authui.js';
import { signIn, resetPassword, updatePassword, userErr, signUpFirst } from '../auth.js';
const store = mem('afric-admin-email');
// Écran d'accès : connexion, mot de passe oublié, nouveau mot de passe (lien de réinitialisation).
export function showAuth(mode = 'login', note = '') {
  document.body.classList.add('auth');
  const v = document.getElementById('view');
  const T = { login: ['Content de vous revoir', 'Accès réservé au personnel autorisé.', 'Se connecter'], forgot: ['Mot de passe oublié ?', 'Entrez votre e-mail : nous vous envoyons un lien de réinitialisation.', 'Envoyer le lien'], reset: ['Nouveau mot de passe', 'Choisissez un mot de passe solide, d’au moins 6 caractères.', 'Enregistrer'], first: ['Premier administrateur', 'Ce compte aura tous les droits.', 'Créer le compte'] }[mode];
  const mail = afield('Adresse e-mail', 'email', 'email', 'autocomplete="username" inputmode="email" required', 'mail');
  const body = mode === 'login' ? mail + afield('Mot de passe', 'password', 'password', 'autocomplete="current-password" required minlength="6"', 'lock') + '<div class="af-row"><label class="af-chk"><input type="checkbox" name="remember" checked><span></span>Se souvenir de moi</label><a href="#" id="fg">Mot de passe oublié ?</a></div>'
    : mode === 'first' ? mail + afield('Mot de passe', 'password', 'password', 'autocomplete="new-password" required minlength="6"', 'lock') + meter
    : mode === 'forgot' ? mail
    : afield('Nouveau mot de passe', 'password', 'password', 'autocomplete="new-password" required minlength="6"', 'lock') + meter + afield('Confirmer', 'confirm', 'password', 'autocomplete="new-password" required minlength="6"', 'lock');
  v.innerHTML = authPage({ title: T[0], sub: T[1], badge: 'Administration',
    body: (note ? `<p class="er" role="alert">${note}</p>` : '') + `<form class="af-form" id="f" novalidate>${body}${msgs}${submit(T[2])}</form>`,
    foot: mode === 'login' ? '<span id="first"></span>' : '<a href="#" id="bk">Retour à la connexion</a>' });
  const form = document.getElementById('f'); enhanceAuth(form);
  const fg = document.getElementById('fg'); if (fg) fg.onclick = e => { e.preventDefault(); showAuth('forgot'); };
  const bk = document.getElementById('bk'); if (bk) bk.onclick = e => { e.preventDefault(); showAuth('login'); };
  if (mode === 'login') {
    const e = store.get(); if (e) { form.email.value = e; form.password.focus(); }
    sb.rpc('has_admin').then(({ data }) => {
      if (data !== false) return;
      const s = document.getElementById('first'); if (!s) return;
      s.innerHTML = '<a href="#" id="mk">Créer le premier compte admin</a>'; s.querySelector('a').onclick = ev => { ev.preventDefault(); showAuth('first'); };
    });
  }
  bindForm('f', async (d, f) => {
    if (mode === 'login') { const { error } = await signIn(d.email.trim(), d.password); if (error) throw error; store.set(d.remember ? d.email.trim() : ''); location.reload(); }
    else if (mode === 'first') {
      const { data, error } = await signUpFirst(d.email.trim(), d.password); if (error) throw error;
      if (data.session) location.reload(); else say(f, 'Confirmez votre e-mail, puis connectez-vous.');
    }
    else if (mode === 'forgot') {
      const email = d.email.trim(); const { error } = await resetPassword(email); if (error) throw error;
      showSent(document.querySelector('.auth-card'), { title: 'Lien envoyé', text: 'Si ce compte existe, un lien de réinitialisation vient d’être envoyé à', email, again: () => resetPassword(email), back: { label: 'Retour à la connexion', onClick: () => showAuth('login') } });
    }
    else { if (d.password !== d.confirm) throw userErr('Les mots de passe ne correspondent pas.'); const { error } = await updatePassword(d.password); if (error) throw error; say(f, 'Mot de passe modifié.'); setTimeout(() => { history.replaceState(null, '', location.pathname); location.reload(); }, 800); }
  });
}
