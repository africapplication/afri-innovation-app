import { authPage, afield, msgs, submit, enhanceAuth, showSent } from '../components/authui.js';
import { bindForm } from '../components/forms.js';
import { resetPassword, flash } from '../auth.js';
import { esc } from '../ui.js';
export default () => { const m = flash.msg; flash.msg = '';
  return authPage({
    title: 'Mot de passe oublié ?', sub: 'Pas de souci : entrez votre e-mail, nous vous envoyons un lien pour en choisir un nouveau.', back: '#/login',
    body: (m ? `<p class="er" role="alert">${esc(m)}</p>` : '') + `<form class="af-form" id="f" novalidate>${afield('Adresse e-mail', 'email', 'email', 'autocomplete="email" inputmode="email" required', 'mail')}${msgs}${submit('Envoyer le lien')}</form>`,
    foot: 'Vous vous en souvenez ? <a href="#/login">Retour à la connexion</a>' }); };
export const mount = () => {
  enhanceAuth(document.getElementById('f'));
  bindForm('f', async d => {
    const email = d.email.trim(); const { error } = await resetPassword(email); if (error) throw error;
    showSent(document.querySelector('.auth-card'), { title: 'Lien envoyé', text: 'Si un compte existe, un lien de réinitialisation vient d’être envoyé à', email,
      again: () => resetPassword(email), back: { href: '#/login', label: 'Retour à la connexion' } });
  });
};
