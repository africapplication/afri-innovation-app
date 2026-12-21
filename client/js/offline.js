// Mode hors ligne : lecture depuis le dernier chargement, file d'attente des saisies (administration).
import { SUPABASE_URL as URL0, SUPABASE_KEY as KEY } from './env.js';
const ADMIN = location.pathname.includes('/admin'), AUTH = 'sb-' + new URL(URL0).hostname.split('.')[0] + '-auth-token';
const stored = () => { try { return JSON.parse(localStorage.getItem(AUTH)); } catch (e) { return null; } };
const uid = () => stored()?.user?.id || 'anon';
// Hors ligne, la session enregistrée reste valable à l'écran (le serveur revérifie au retour du réseau).
export const storage = {
  getItem: k => { const v = localStorage.getItem(k); if (navigator.onLine || k !== AUTH || !v) return v; return JSON.stringify({ ...JSON.parse(v), expires_at: Math.floor(Date.now() / 1000) + 3600 }); },
  setItem: (k, v) => localStorage.setItem(k, v), removeItem: k => localStorage.removeItem(k)
};
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
const db = new Promise((ok, no) => { const r = indexedDB.open('afric-queue', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'n', autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, run) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction('q', mode), r = run(t.objectStore('q')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
const pending = async () => (await tx('readonly', s => s.getAll())).filter(x => x.uid === uid());

const snapKey = t => `${URL0}/__snap/${t}?u=${ADMIN ? uid() : 'public'}`;
async function fromSnapshot(u, one) {
  let t = u.pathname.split('/').pop(); const variants = t === 'product_variants';
  const hit = await (await caches.open('afric-data')).match(snapKey(variants ? 'products' : t)); if (!hit) return;
  let rows = await hit.json(); if (variants) rows = rows.flatMap(p => p.product_variants || []);
  for (const [k, v] of u.searchParams) {
    if (['select', 'order', 'limit', 'offset'].includes(k)) continue;
    const m = v.match(/^(eq|neq)\.(.*)$/); if (!m) return;
    rows = rows.filter(r => (String(r[k]) === m[2]) === (m[1] === 'eq'));
  }
  if (one) return rows[0] ? json(rows[0]) : undefined;
  return json(rows.slice(0, +u.searchParams.get('limit') || rows.length));
}
// Catalogue public affiché d'abord depuis la copie locale. Les PRODUITS et leurs variantes n'en font pas partie : un produit qui vient
// d'être publié (ou épuisé) doit apparaître tout de suite ; la copie locale ne sert qu'en cas de coupure réseau.
const PUBLIC = new Set(['services', 'categories', 'achievements', 'partners']);
export async function offlineFetch(input, init = {}) {
  const u = new URL(input.url || input), method = (init.method || 'GET').toUpperCase(), h = new Headers(init.headers);
  const rest = u.pathname.startsWith('/rest/v1/'), rpc = u.pathname.match(/\/rpc\/(\w+)/)?.[1];
  const one = (h.get('accept') || '').includes('pgrst.object');
  const read = rest && (rpc ? ['current_user_role', 'my_permissions', 'has_admin', 'admin_dashboard', 'admin_search'].includes(rpc) : method === 'GET' || method === 'HEAD');
  if (read) {
    const cache = await caches.open('afric-data'), k = new URL(u); k.searchParams.set('__k', [uid(), method, one, init.body || ''].join('|'));
    // Catalogue public (client) : affichage immédiat depuis la copie locale, mise à jour en arrière-plan.
    const table = u.pathname.split('/').pop();
    if (!ADMIN && !rpc && method === 'GET' && PUBLIC.has(table) && navigator.onLine) {
      const hit = await cache.match(k.href);
      if (hit) { fetch(input, init).then(async r => { if (r.ok) await cache.put(k.href, new Response(await r.text(), { headers: r.headers })); }).catch(() => {}); return hit; }
    }
    // Stale-while-revalidate : une copie existante s'affiche sans attendre le réseau.
    // La requête réseau actualise ensuite le cache pour la prochaine ouverture.
    const hit = await cache.match(k.href);
    if (hit && navigator.onLine && !rpc) {
      fetch(input, init).then(async r => {
        if (r.ok) {
          await cache.put(k.href, new Response(method === 'HEAD' ? null : await r.clone().text(), { headers: r.headers }));
          try { localStorage.setItem('last-sync', Date.now()); } catch (e) {}
        }
      }).catch(() => {});
      return hit;
    }
    if (navigator.onLine) try {
      const r = await fetch(input, init);
      if (r.ok) { await cache.put(k.href, new Response(method === 'HEAD' ? null : await r.clone().text(), { headers: r.headers })); try { localStorage.setItem('last-sync', Date.now()); } catch (e) {} }
      return r;
    } catch (e) { /* réseau coupé : on lit la copie */ }
    return (!rpc && hit) || (!rpc && await fromSnapshot(u, one)) || json({ message: 'Failed to fetch' }, 503);
  }
  const write = method !== 'GET' && method !== 'HEAD' && ((rest && !rpc) || (u.pathname.startsWith('/storage/v1/object/') && !/\/object\/(list|sign)/.test(u.pathname)));
  if (!write) return fetch(input, init);
  let body = init.body, rows;
  if (ADMIN && rest && method === 'POST' && typeof body === 'string' && !u.pathname.endsWith('/settings')) {
    const d = JSON.parse(body); rows = [].concat(d); rows.forEach(r => r.id ||= crypto.randomUUID()); body = JSON.stringify(d);
    const c = u.searchParams.get('columns'); if (c && !c.includes('"id"')) u.searchParams.set('columns', c + ',"id"');
  }
  if (navigator.onLine) try { return await fetch(u.href, { ...init, body }); } catch (e) { if (!ADMIN) throw e; }
  if (!ADMIN) return json({ message: 'Failed to fetch' }, 503);
  const form = body instanceof FormData ? [...body.entries()] : null;
  h.delete('authorization');
  await tx('readwrite', s => s.add({ uid: uid(), at: Date.now(), url: u.href, method, headers: [...h], body: form ? null : body, form }));
  paint();
  if (!rest) return json(method === 'DELETE' ? [] : { Key: u.pathname.split('/object/')[1], Id: crypto.randomUUID() });
  if (!(h.get('prefer') || '').includes('representation')) return new Response(null, { status: 204 });
  rows ||= [].concat(body ? JSON.parse(body) : []);
  return json(one ? rows[0] || {} : rows, method === 'POST' ? 201 : 200);
}

let sb, busy = false;
async function sync() {
  if (busy || !navigator.onLine) return; busy = true; let sent = 0;
  try {
    const { data: { session } } = await sb.auth.getSession(); if (!session) return;
    for (const x of await pending()) {
      const headers = new Headers(x.headers); headers.set('apikey', KEY); headers.set('authorization', 'Bearer ' + session.access_token);
      let body = x.body; if (x.form) { body = new FormData(); x.form.forEach(([k, v]) => body.append(k, v)); }
      const r = await fetch(x.url, { method: x.method, headers, body });
      if (r.status === 401 || r.status >= 500) break;
      const why = r.ok ? '' : await r.text();
      if (r.ok || /23505|Duplicate|already exists/.test(why)) { await tx('readwrite', s => s.delete(x.n)); sent++; }
      else await tx('readwrite', s => s.put({ ...x, error: why.slice(0, 160) }));
    }
  } catch (e) { console.error(e); } finally { busy = false; paint(); }
  if (sent) { note(`${sent} saisie(s) envoyée(s).`); dispatchEvent(new HashChangeEvent('hashchange')); }
}
function note(text) {
  const p = document.createElement('p'); p.className = 'net-note'; p.setAttribute('role', 'status'); p.textContent = text;
  document.body.append(p); setTimeout(() => p.remove(), 4000);
}
async function paint() {
  let b = document.getElementById('net'); if (!b) { b = document.createElement('button'); b.id = 'net'; b.type = 'button'; b.onclick = panel; document.body.append(b); }
  const n = ADMIN ? (await pending()).length : 0, last = +localStorage.getItem('last-sync');
  b.hidden = navigator.onLine && !n;
  b.textContent = (navigator.onLine ? '' : 'Hors ligne') + (!navigator.onLine && last ? ' · données du ' + new Date(last).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '') + (n ? ` · ${n} en attente` : '');
}
async function panel() {
  if (!ADMIN) return;
  const list = await pending(), d = document.createElement('dialog'); d.className = 'net-box';
  const names = { POST: 'Ajout', PATCH: 'Modification', DELETE: 'Suppression', PUT: 'Fichier' };
  d.innerHTML = '<h2>Saisies en attente</h2><ul></ul><button type="button" data-a="send">Envoyer maintenant</button><button type="button" data-a="drop">Abandonner les refusées</button><button type="button" data-a="x">Fermer</button>';
  for (const x of list) { const li = document.createElement('li'); li.textContent = `${names[x.method] || x.method} · ${x.url.includes('/storage/') ? 'image ou document' : new URL(x.url).pathname.split('/').pop()} · ${new Date(x.at).toLocaleString('fr-FR')}${x.error ? ' · refusée : ' + x.error : ''}`; d.querySelector('ul').append(li); }
  d.onclick = async e => {
    const a = e.target.dataset.a; if (!a) return;
    if (a === 'drop') for (const x of list.filter(x => x.error)) await tx('readwrite', s => s.delete(x.n));
    d.close(); d.remove(); paint(); if (a === 'send') sync();
  };
  document.body.append(d); d.showModal();
}
// Copie le catalogue et ses images pour la consultation hors ligne.
async function warm() {
  if (!navigator.onLine) return;
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  // Ne pas consommer le forfait ni saturer une connexion 2G/3G lente avec une précharge massive.
  if (connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType)) return;
  const tables = { products: '*,product_variants(*)', services: '*', achievements: '*', categories: '*', ...(ADMIN ? { suppliers: '*' } : { partners: '*' }) };
  const data = await caches.open('afric-data'), img = await caches.open('afric-img');
  const token = (await sb.auth.getSession()).data.session?.access_token || KEY, paths = new Set();
  for (const [t, sel] of Object.entries(tables)) try {
    const r = await fetch(`${URL0}/rest/v1/${t}?select=${sel}${!ADMIN && t === 'achievements' ? '&published=eq.true' : ''}${!ADMIN && t === 'products' ? '&active=eq.true' : ''}`, { headers: { apikey: KEY, authorization: 'Bearer ' + token } });
    if (!r.ok) continue;
    const rows = await r.clone().json(); await data.put(snapKey(t), r);
    rows.forEach(x => [x.image_path, x.logo_path, ...(Array.isArray(x.images) ? x.images : [])].forEach(p => p && !p.startsWith('assets/') && paths.add(p)));
  } catch (e) { /* prochaine connexion */ }
  for (const p of [...paths].slice(0, 60)) { const src = sb.storage.from('public-media').getPublicUrl(p).data.publicUrl; if (/^https?:/.test(p)) continue; if (!await img.match(src)) await img.add(src).catch(() => {}); }
}
export function initOffline(client) {
  sb = client;
  addEventListener('online', () => { paint(); sync().then(warm); });
  addEventListener('offline', paint);
  if (!ADMIN) addEventListener('submit', e => { if (!navigator.onLine) { e.preventDefault(); e.stopImmediatePropagation(); note('Connectez-vous à Internet pour commander, demander un devis ou enregistrer.'); } }, true);
  setTimeout(() => {
    paint();
    sync().then(() => {
      const run = () => warm().catch(() => {});
      if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 8000 });
      else setTimeout(run, 2500);
    });
  }, 1500);
}
