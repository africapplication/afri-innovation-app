import { sb } from './supabase.js';
import { SUPABASE_URL } from './env.js';
let session = null; const subs = new Set();
// Session enregistrée sur le téléphone : connue dès le premier affichage. Supabase la revérifie ensuite (ready / onAuthStateChange).
try { const s = JSON.parse(localStorage.getItem('sb-' + new URL(SUPABASE_URL).hostname.split('.')[0] + '-auth-token')); if (s?.user?.id) session = s; } catch (_) { /* pas de session */ }
export const flash = { msg: '' };   // message à afficher sur la page suivante (ex. lien expiré)
export const user = () => session?.user ?? null;
export const onAuth = f => { subs.add(f); return () => subs.delete(f); };

// Lien de confirmation / réinitialisation invalide ou expiré : l'adresse contient #error=…
if (/error_code=|error_description=/.test(location.hash)) {
  flash.msg = /otp_expired|expired/.test(location.hash) ? 'Ce lien a expiré. Demandez-en un nouveau.' : 'Ce lien n’est plus valable. Demandez-en un nouveau.';
  history.replaceState(null, '', location.pathname);
  location.hash = '#/forgot';
}
sb.auth.onAuthStateChange((ev, s) => { session = s; if (ev === 'PASSWORD_RECOVERY') location.hash = '#/reset'; subs.forEach(f => f(ev, s)); });
export const ready = sb.auth.getSession().then(({ data }) => { session = data.session; }).catch(() => {});

export const userErr = msg => Object.assign(new Error(msg), { user: true });
export function errMsg(e) {
  if (e?.user) return e.message;
  const m = String(e?.message || e || '').toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('not confirmed')) return 'Confirmez d’abord votre e-mail avec le lien reçu.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Un compte existe déjà avec cet e-mail.';
  if (m.includes('at least') && m.includes('character')) return 'Mot de passe trop court (6 caractères minimum).';
  if (m.includes('same password') || m.includes('different from the old')) return 'Choisissez un mot de passe différent de l’ancien.';
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed')) return 'Connexion impossible. Vérifiez votre réseau puis réessayez.';
  if (m.includes('invalid email') || m.includes('email address')) return 'Adresse e-mail invalide.';
  return 'Une erreur est survenue. Réessayez.';
}
const here = () => location.origin + location.pathname;
export async function signIn(email, password) {
  const r = await sb.auth.signInWithPassword({ email, password });
  if (r.data?.session) session = r.data.session;
  return r;
}
export const signUp = ({ email, password, full_name, phone }) =>
  sb.auth.signUp({ email, password, options: { data: { full_name, phone: phone || null }, emailRedirectTo: here() } });
export const resetPassword = email => sb.auth.resetPasswordForEmail(email, { redirectTo: here() });
export const updatePassword = password => sb.auth.updateUser({ password });
export const signOut = async () => { try { await (await import('./notif-kit.js')).unregisterPush(); } catch (_) { /* sans push */ } await sb.auth.signOut(); session = null; };
