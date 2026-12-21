export const state = { role: null, perms: {}, email: '' };
// Droit « read | write | delete » sur un module (le super administrateur a tous les droits).
export const can = (m, a = 'read') => {
  if (state.role === 'super_admin') return true;
  if (m === 'publications') m = 'achievements';
  if (m === 'media') return ['achievements','services','products'].some(k => !!(state.perms[k] && state.perms[k][a]));
  return !!(state.perms[m] && state.perms[m][a]);
};
