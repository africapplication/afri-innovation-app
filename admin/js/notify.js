// Alertes de l'équipe : pastille sur la cloche et message à chaque nouvelle notification.
import { sb } from './supabase.js';
import { can } from './state.js';
import { wanted, systemNotify, bindNativeTap, setPush, initPush } from './notif-kit.js';

export function initNotify(toast) {
  if (!can('notifications')) return;
  bindNativeTap(); setPush(sb, 'admin'); initPush();
  const badge = async () => {
    const { count, error } = await sb.from('notifications').select('id', { count: 'exact', head: true }).eq('audience', 'staff').is('read_at', null);
    const bell = document.querySelector('a.ib[href="#/notifications"]');
    if (error || !bell) return;
    if (count) bell.dataset.n = count > 99 ? '99+' : count; else delete bell.dataset.n;
    bell.setAttribute('aria-label', count ? `Notifications : ${count} non lue(s)` : 'Notifications');
  };
  // Les notifications ne sont plus toutes marquées « lues » à l'ouverture de la page : chacune l'est à la lecture (ou via « Tout marquer comme lu »).
  const seen = () => badge();
  sb.channel('staff-notif').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, p => {
    if (p.new.audience !== 'staff') return;
    if (wanted(p.new)) {
      toast(`${p.new.title}${p.new.body ? ' · ' + p.new.body : ''}`);
      systemNotify(p.new, 'afric-staff');
      navigator.vibrate?.(200);
    }
    badge();
  }).subscribe();
  addEventListener('hashchange', seen);
  addEventListener('online', badge);
  addEventListener('notif-change', badge);
  seen();
}
