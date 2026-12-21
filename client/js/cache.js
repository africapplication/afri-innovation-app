// Cache mémoire (60 s) des listes publiques : un retour sur la page s'affiche aussitôt, sans nouvelle requête.
// Vidé après une action qui change les données (commande, devis…) et par « tirer pour actualiser ».
const TTL = 60000, mem = new Map();
export function cached(key, load, ttl = TTL) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.p;
  const entry = { at: Date.now(), p: Promise.resolve().then(load) };
  mem.set(key, entry);
  entry.p.catch(() => { if (mem.get(key) === entry) mem.delete(key); });   // un échec (réseau) n'est jamais gardé
  return entry.p;
}
// invalidate('products') vide les listes de produits ; sans argument, tout est vidé.
export function invalidate(prefix = '') { for (const k of [...mem.keys()]) if (k.startsWith(prefix)) mem.delete(k); }
if (typeof window !== 'undefined') window.africData = { invalidate };
