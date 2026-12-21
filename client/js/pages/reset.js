import { authPage, afield, msgs, meter, submit, enhanceAuth } from '../components/authui.js';
import { bindForm, say } from '../components/forms.js';
import { updatePassword, user, userErr } from '../auth.js';
export default () => authPage({
  title: 'Nouveau mot de passe', sub: user() ? 'Choisissez un mot de passe solide, d’au moins 6 caractères.' : 'Ce lien n’est plus valable.',
  body: user() ? `<form class="af-form" id="f" novalidate>${afield('Nouveau mot de passe', 'password', 'password', 'autocomplete="new-password" required minlength="6"', 'lock')}${meter}${afield('Confirmer', 'confirm', 'password', 'autocomplete="new-password" required minlength="6"', 'lock')}${msgs}${submit('Enregistrer')}</form>`
    : '<p class="er" role="alert">Lien invalide ou expiré.</p>',
  foot: user() ? '' : '<a href="#/forgot">Demander un nouveau lien</a>' });
export const mount = () => {
  enhanceAuth(document.getElementById('f'));
  bindForm('f', async (d, f) => {
    if (d.password !== d.confirm) throw userErr('Les mots de passe ne correspondent pas.');
    const { error } = await updatePassword(d.password); if (error) throw error;
    say(f, 'Mot de passe modifié.'); setTimeout(() => { location.hash = '#/profile'; }, 900);
  });
};
