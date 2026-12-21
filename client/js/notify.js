// Alertes client : pastille sur la cloche, message à l'écran et notification de l'appareil, quelle que soit la page ouverte.
import { sb } from './supabase.js';
import { user, onAuth, ready } from './auth.js';
import { toast } from './components/chrome.js';
import { esc, wanted, systemNotify, bindNativeTap, setPush, initPush } from './notif-kit.js';

let ch = null, uid = null;
const paint = n => {
  const b = document.querySelector('#top a.ib[href="#/notifications"]'); if (!b) return;
  if (n > 0) b.dataset.n = n > 99 ? '99+' : n; else delete b.dataset.n;
  b.setAttribute('aria-label', n ? `Notifications : ${n} non lue${n > 1 ? 's' : ''}` : 'Notifications');
};
// Nombre de notifications non lues parmi les catégories que le client a choisi de recevoir (même règle partout).
export async function unreadCount() {
  if (!user()) return 0;
  const { data, error } = await sb.from('notifications').select('id,title,kind,link').is('read_at', null).limit(200);
  return error ? null : (data || []).filter(wanted).length;
}
const refresh = async () => { const n = await unreadCount(); if (n !== null) paint(n); };
const stop = () => { if (ch) { sb.removeChannel(ch); ch = null; } };
function start() {
  const u = user();
  if (!u) { stop(); uid = null; paint(0); return; }
  if (uid === u.id && ch) return;
  stop(); uid = u.id; refresh(); initPush();
  ch = sb.channel('notif-global-' + u.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + u.id }, p => {
    const n = p.new || {};
    if (wanted(n)) {
      if (document.visibilityState === 'visible') { if (!location.hash.startsWith('#/notifications')) toast(`<b>${esc(n.title)}</b>${n.body ? ' · ' + esc(n.body) : ''}`); }
      else systemNotify(n, 'afric-client');
      navigator.vibrate?.(150);
    }
    refresh();
  }).subscribe();
}
export function initNotify() {
  bindNativeTap(); setPush(sb, 'client');
  onAuth(start); ready.then(start);
  addEventListener('notif-change', refresh); addEventListener('online', refresh);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
}
