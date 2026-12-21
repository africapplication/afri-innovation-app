import { sb } from './supabase.js';
export const userErr = msg => Object.assign(new Error(msg), { user: true });
export function errMsg(e) {
  if (e && e.user) return e.message;
  const raw = String((e && e.message) || e || ''), m = raw.toLowerCase(), code = String((e && (e.code || e.statusCode)) || '');
  // Erreur de notre propre code, déjà rédigée en français (ex. contrôle d'image).
  if (e instanceof Error && e.name === 'Error' && !code && !e.status && /[À-ÿ]/.test(raw)) return raw;
  if (/column .* does not exist|could not find the .* column|schema cache/.test(m)) return 'La base de données n’est pas à jour (colonne manquante). Exécutez database/CORRECTIF-PUBLICATION-BOUTIQUE.sql dans Supabase > SQL Editor, puis réessayez.';
  if (m.includes('bucket not found')) return 'Le dossier de photos « public-media » n’existe pas. Exécutez database/CORRECTIF-PUBLICATION-BOUTIQUE.sql dans Supabase.';
  if (m.includes('row-level security') || m.includes('violates row')) return 'Permission refusée par la base : ce compte n’a pas le droit d’écrire ici (rôle ou règles de sécurité).';
  if (m.includes('mime') && m.includes('not supported')) return 'Format de photo refusé. Utilisez JPG, PNG ou WebP.';
  if (m.includes('invalid login')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('not confirmed')) return 'Ce compte n’est pas encore confirmé.';
  if (m.includes('at least') && m.includes('character')) return 'Mot de passe trop court (6 caractères minimum).';
  if (m.includes('same password') || m.includes('different from the old')) return 'Choisissez un mot de passe différent de l’ancien.';
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed') || m.includes('networkerror')) return 'Connexion impossible. Vérifiez votre réseau puis réessayez.';
  if (m.includes('jwt') || m.includes('not authenticated') || code === 'PGRST301' || code === '401') return 'Votre session a expiré. Reconnectez-vous.';
  if (m.includes('bucket not found')) return 'Le dossier de stockage « public-media » est introuvable dans Supabase.';
  if (m.includes('mime type') || m.includes('not supported')) return 'Format d’image non accepté (JPG, PNG ou WebP uniquement).';
  if (m.includes('exceeded') || m.includes('too large') || m.includes('payload') || code === '413') return 'Le fichier est trop volumineux (3 Mo maximum après compression).';
  if (m.includes('row-level security') || m.includes('permission denied') || m.includes('not allowed') || code === '42501' || code === '403') return 'Droits insuffisants pour cette action. Vérifiez le rôle du compte.\n\n[Détail technique : ' + (code || 'sans code') + ' — ' + raw.slice(0, 220) + ']';
  if (code === '23505' || m.includes('duplicate key')) return 'Cet élément existe déjà (référence, code ou nom en double).';
  if (code === '23503') return 'Action impossible : cet élément est lié à d’autres données.';
  if (code === '23502') return 'Un champ obligatoire est vide.';
  if (code === '23514' || code === '22P02' || code === '22003') return 'Une valeur saisie n’est pas acceptée. Vérifiez les nombres et les champs.';
  if (code === 'PGRST116') return 'Élément introuvable. Actualisez la page.';
  if (m.includes('column') && m.includes('does not exist')) return 'La base de données n’est pas à jour : exécutez les fichiers SQL de la dernière version.';
  if (m.includes('function') && m.includes('does not exist')) return 'La base de données n’est pas à jour : exécutez les fichiers SQL de la dernière version.';
  return 'Une erreur est survenue. Réessayez.\n\n[Détail technique : ' + ((e && e.name) || 'Erreur') + ' / ' + (code || 'sans code') + ' — ' + raw.slice(0, 220) + ']';
}
const here = () => location.origin + location.pathname;
export const signIn = (email, password) => sb.auth.signInWithPassword({ email, password });
export const signUpFirst = (email, password) => sb.auth.signUp({ email, password, options: { data: { first_admin: true }, emailRedirectTo: here() } });
export const resetPassword = email => sb.auth.resetPasswordForEmail(email, { redirectTo: here() });
export const updatePassword = password => sb.auth.updateUser({ password });
export const signOut = async () => { try { await (await import('./notif-kit.js')).unregisterPush(); } catch (_) { /* sans push */ } return sb.auth.signOut(); };

// Le rôle est vérifié par la base (table « admins ») : un compte client est refusé ici,
// et de toute façon les politiques RLS bloquent ses requêtes.
export async function gate() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return { none: true };
  const { data: role, error } = await sb.rpc('current_user_role');
  if (error) throw error;
  if (role === 'client' && session.user.user_metadata?.first_admin) {
    const { data: exists } = await sb.rpc('has_admin');
    if (exists === false) { const { error: e0 } = await sb.rpc('claim_first_admin'); if (e0) throw e0; return gate(); }
  }
  if (role === 'client' || role === 'anon') { await sb.auth.signOut(); return { denied: true }; }
  const { data: perms, error: e2 } = await sb.rpc('my_permissions');
  if (e2) throw e2;
  return { role, perms: perms || {}, email: session.user.email };
}
