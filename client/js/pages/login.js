import { authPage, afield, tabs, msgs, submit, enhanceAuth, mem } from '../components/authui.js';
import { bindForm } from '../components/forms.js';
import { signIn } from '../auth.js';
const store = mem('afric-email');
export default () => authPage({
  title: 'Content de vous revoir', sub: 'Connectez-vous pour suivre vos commandes et vos devis.', back: '#/home',
  body: tabs('login') + `<form class="af-form" id="f" novalidate>${afield('Adresse e-mail', 'email', 'email', 'autocomplete="email" inputmode="email" required', 'mail')}${afield('Mot de passe', 'password', 'password', 'autocomplete="current-password" required minlength="6"', 'lock')}
<div class="af-row"><label class="af-chk"><input type="checkbox" name="remember" checked><span></span>Se souvenir de moi</label><a href="#/forgot">Mot de passe oublié ?</a></div>${msgs}${submit('Se connecter')}</form>`,
  foot: 'Pas encore de compte ? <a href="#/register">Créer un compte</a>'
});
export const mount = () => {
  const f = document.getElementById('f'); enhanceAuth(f);
  const e = store.get(); if (e && f) { f.email.value = e; f.password.focus(); }
  bindForm('f', async d => { const { error } = await signIn(d.email.trim(), d.password); if (error) throw error; store.set(d.remember ? d.email.trim() : ''); location.hash = '#/profile'; });
};
