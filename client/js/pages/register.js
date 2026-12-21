import { authPage, afield, tabs, msgs, meter, submit, enhanceAuth, showSent } from '../components/authui.js';
import { bindForm } from '../components/forms.js';
import { signUp, userErr } from '../auth.js';
import { sb } from '../supabase.js';
export default () => authPage({
  title: 'Créer votre compte', sub: 'Commandez, suivez vos livraisons et recevez vos alertes.', back: '#/home',
  body: tabs('register') + `<form class="af-form" id="f" novalidate>${afield('Nom complet', 'full_name', 'text', 'autocomplete="name" required minlength="2" maxlength="120"', 'user')}${afield('Téléphone (facultatif)', 'phone', 'tel', 'autocomplete="tel" inputmode="tel" pattern="[0-9 +]{6,20}"', 'phone')}${afield('Adresse e-mail', 'email', 'email', 'autocomplete="email" inputmode="email" required', 'mail')}${afield('Mot de passe', 'password', 'password', 'autocomplete="new-password" required minlength="6"', 'lock')}${meter}${afield('Confirmer le mot de passe', 'confirm', 'password', 'autocomplete="new-password" required minlength="6"', 'lock')}${msgs}${submit('Créer mon compte')}</form>`,
  foot: 'Déjà inscrit ? <a href="#/login">Se connecter</a><span class="sep">•</span><a href="#/forgot">Mot de passe oublié ?</a>'
});
export const mount = () => {
  enhanceAuth(document.getElementById('f'));
  bindForm('f', async (d, f) => {
    if (d.password !== d.confirm) throw userErr('Les mots de passe ne correspondent pas.');
    const email = d.email.trim();
    const { data, error } = await signUp({ email, password: d.password, full_name: d.full_name.trim(), phone: d.phone.trim() });
    if (error) throw error;
    if (data.user && data.user.identities && data.user.identities.length === 0) throw userErr('Un compte existe déjà avec cet e-mail.');
    if (data.session) { location.hash = '#/profile'; return; }
    showSent(document.querySelector('.auth-card'), { title: 'Vérifiez votre e-mail', text: 'Cliquez sur le lien de confirmation envoyé à', email,
      again: () => sb.auth.resend({ type: 'signup', email }), back: { href: '#/login', label: 'Aller à la connexion' } });
  });
};
