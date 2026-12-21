import { empty } from '../components/page.js';
import { sb } from '../supabase.js';
import { user } from '../auth.js';
import { q } from '../data.js';
import { esc, CATS, TONE, LABEL, catOf, nIcon, wanted, ago, dayLabel, longDate } from '../notif-kit.js';
let ch = null;
const stop = () => { if (ch) { sb.removeChannel(ch); ch = null; } };
export default () => user()
  ? `<section class="nt-hero"><div class="nt-hero-top"><span class="nt-bellbox">${nIcon('bell')}<b id="ntTotal" hidden></b></span><div><h1>Notifications</h1><p>Restez informé en temps réel !</p></div><a class="nt-gear" href="#/notifsettings" aria-label="Paramètres des notifications">${nIcon('gear')}</a></div>
    <button type="button" id="readall" class="nt-readall" hidden>${nIcon('check')}<span>Tout marquer comme lu</span></button></section>
    <nav class="nt-chips" id="ntChips" aria-label="Filtrer par catégorie"></nav>
    <div id="d" aria-busy="true"><div class="px-skel"></div><div class="px-skel"></div><div class="px-skel"></div></div>`
  : empty({ ic: 'bell', title: 'Connectez-vous', href: '#/login', label: 'Se connecter' });
export async function mount() {
  stop(); const u = user(), el = document.getElementById('d'); if (!u || !el) return;
  let rows = [], filter = 'all', limit = 60;
  const changed = () => dispatchEvent(new Event('notif-change'));
  const draw = () => {
    const vis = rows.filter(wanted), unread = vis.filter(n => !n.read_at).length;
    if (filter !== 'all' && !vis.some(n => catOf(n) === filter)) filter = 'all';
    const list = filter === 'all' ? vis : vis.filter(n => catOf(n) === filter);
    const tot = document.getElementById('ntTotal'); tot.textContent = unread > 99 ? '99+' : unread; tot.hidden = !unread;
    document.getElementById('readall').hidden = !unread;
    const cnt = {}; vis.forEach(n => { const c = catOf(n); cnt[c] = (cnt[c] || 0) + 1; });
    document.getElementById('ntChips').innerHTML = [['all', 'Toutes', vis.length], ...CATS.filter(c => cnt[c[0]]).map(c => [c[0], c[1], cnt[c[0]]])]
      .map(([id, l, n]) => `<button type="button" data-f="${id}" class="${id === filter ? 'on' : ''}">${nIcon(id)}<span>${l}</span><b>${n}</b></button>`).join('');
    el.innerHTML = list.length ? list.map((n, i) => { const c = catOf(n), same = i && dayLabel(list[i - 1].created_at) === dayLabel(n.created_at) && longDate(list[i - 1].created_at) === longDate(n.created_at);
      return `${same ? '' : `<p class="nt-day">${nIcon('cal')}<b>${dayLabel(n.created_at)}</b><span>${longDate(n.created_at)}</span></p>`}<a class="nt-card${n.read_at ? '' : ' unread'}" href="#/notification/${esc(n.id)}"><i class="nt-tile ${TONE[c]}">${nIcon(c)}</i><span class="nt-txt"><b>${esc(n.title)}${n.read_at ? '' : '<em class="nt-new">Nouveau</em>'}</b>${n.body ? `<span>${esc(n.body)}</span>` : ''}</span><small>${ago(n.created_at)}</small>${nIcon('chev')}</a>`; }).join('') + (rows.length >= limit ? '<button type="button" class="nt-more" id="ntMore">Afficher plus</button>' : '')
      : empty({ ic: 'bell', title: filter === 'all' ? 'Aucune notification' : `Aucune notification « ${LABEL[filter] || ''} »`, text: 'Les nouveautés de vos commandes apparaîtront ici.' });
  };
  const mark = async ids => {
    if (!ids.length) return;
    const at = new Date().toISOString();
    const { error } = await sb.from('notifications').update({ read_at: at }).in('id', ids);
    if (error) return console.error(error);
    rows.forEach(n => { if (ids.includes(n.id)) n.read_at = at; });
    changed(); if (el.isConnected) draw();
  };
  document.getElementById('ntChips').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; draw(); };
  document.getElementById('readall').onclick = () => mark(rows.filter(n => !n.read_at && wanted(n)).map(n => n.id));
  const load = async () => {
    try {
      rows = await q(sb.from('notifications').select('id,title,body,kind,link,read_at,created_at').order('created_at', { ascending: false }).limit(limit));
      if (!el.isConnected) return stop();
      draw();
    } catch (e) { if (el.isConnected) el.innerHTML = empty({ ic: 'bell', title: 'Notifications indisponibles', text: 'Vérifiez votre connexion.' }); }
    el.removeAttribute('aria-busy');
  };
  el.onclick = e => { if (e.target.closest('#ntMore')) { limit += 60; load(); } };
  await load();
  ch = sb.channel('notif-' + u.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + u.id }, payload => {
    load();
  }).subscribe();
  addEventListener('hashchange', stop, { once: true });
}
