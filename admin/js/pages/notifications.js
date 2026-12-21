import { empty } from '../ui.js';
import { sb } from '../supabase.js';
import { can } from '../state.js';
import { esc, CATS, TONE, LABEL, catOf, nIcon, wanted, ago, dayLabel, longDate, detailHtml, wireDetail, settingsHtml, wireSettings } from '../notif-kit.js';
let ch = null;
const stop = () => { if (ch) { sb.removeChannel(ch); ch = null; } };
export default () => {
  document.title = 'Notifications — Administration';
  return `<section class="nt-hero"><div class="nt-hero-top"><span class="nt-bellbox">${nIcon('bell')}<b id="ntTotal" hidden></b></span><div><h1>Notifications</h1><p>Restez informé en temps réel !</p></div><button type="button" class="nt-gear" id="ntPrefs" aria-label="Paramètres des notifications">${nIcon('gear')}</button></div>
    <button type="button" id="readall" class="nt-readall" hidden>${nIcon('check')}<span>Tout marquer comme lu</span></button></section>
    <nav class="nt-chips" id="ntChips" aria-label="Filtrer par catégorie"></nav>
    <div id="d" aria-busy="true"><div class="nt-skel"></div><div class="nt-skel"></div><div class="nt-skel"></div></div>`;
};
export async function mount() {
  stop(); const el = document.getElementById('d'); if (!el) return;
  const write = can('notifications', 'write'), del = can('notifications', 'delete');
  let rows = [], filter = 'all';
  const changed = () => dispatchEvent(new Event('notif-change'));
  const draw = () => {
    const vis = rows.filter(wanted), unread = vis.filter(n => !n.read_at).length;
    if (filter !== 'all' && !vis.some(n => catOf(n) === filter)) filter = 'all';
    const list = filter === 'all' ? vis : vis.filter(n => catOf(n) === filter);
    const tot = document.getElementById('ntTotal'); if (!tot) return; tot.textContent = unread > 99 ? '99+' : unread; tot.hidden = !unread;
    document.getElementById('readall').hidden = !unread || !write;
    const cnt = {}; vis.forEach(n => { const c = catOf(n); cnt[c] = (cnt[c] || 0) + 1; });
    document.getElementById('ntChips').innerHTML = [['all', 'Toutes', vis.length], ...CATS.filter(c => cnt[c[0]]).map(c => [c[0], c[1], cnt[c[0]]])]
      .map(([id, l, n]) => `<button type="button" data-f="${id}" class="${id === filter ? 'on' : ''}">${nIcon(id)}<span>${l}</span><b>${n}</b></button>`).join('');
    el.innerHTML = list.length ? list.map((n, i) => { const c = catOf(n), same = i && dayLabel(list[i - 1].created_at) === dayLabel(n.created_at) && longDate(list[i - 1].created_at) === longDate(n.created_at);
      return `${same ? '' : `<p class="nt-day">${nIcon('cal')}<b>${dayLabel(n.created_at)}</b><span>${longDate(n.created_at)}</span></p>`}<button type="button" class="nt-card${n.read_at ? '' : ' unread'}" data-id="${esc(n.id)}"><i class="nt-tile ${TONE[c]}">${nIcon(c)}</i><span class="nt-txt"><b>${esc(n.title)}${n.read_at ? '' : '<em class="nt-new">Nouveau</em>'}</b>${n.body ? `<span>${esc(n.body)}</span>` : ''}</span><small>${ago(n.created_at)}</small>${nIcon('chev')}</button>`; }).join('')
      : empty({ ic: 'bell', title: filter === 'all' ? 'Aucune notification' : `Aucune notification « ${LABEL[filter] || ''} »`, text: 'Les nouvelles commandes, paiements et devis apparaîtront ici.' });
  };
  const mark = async ids => {
    if (!ids.length || !write) return;
    const at = new Date().toISOString();
    const { error } = await sb.from('notifications').update({ read_at: at }).in('id', ids);
    if (error) return console.error(error);
    rows.forEach(n => { if (ids.includes(n.id)) n.read_at = at; });
    if (el.isConnected) draw(); changed();
  };
  // Panneau plein écran : détail d'une notification ou réglages.
  const layer = (title, html, wire) => {
    const L = document.createElement('div'); L.className = 'nt-layer'; L.setAttribute('role', 'dialog'); L.setAttribute('aria-modal', 'true'); L.setAttribute('aria-label', title);
    L.innerHTML = `<div class="nt-lw"><div class="nt-dhead"><button type="button" class="nt-back" aria-label="Retour">${nIcon('chev')}</button><h1>${esc(title)}</h1>${wire && wire.trash && del ? `<button type="button" class="nt-trash" id="ntDel" aria-label="Supprimer">${nIcon('trash')}</button>` : ''}</div>${html}</div>`;
    document.body.append(L); document.body.style.overflow = 'hidden';
    const close = () => { L.remove(); document.body.style.overflow = ''; removeEventListener('hashchange', close); document.removeEventListener('keydown', esc2); };
    const esc2 = e => { if (e.key === 'Escape') close(); };
    L.querySelector('.nt-back').onclick = close; addEventListener('hashchange', close); document.addEventListener('keydown', esc2);
    return { L, close };
  };
  el.onclick = e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    const n = rows.find(x => String(x.id) === b.dataset.id); if (!n) return;
    n._wasRead = !!n.read_at;
    const { L, close } = layer('Détail de la notification', detailHtml(n), { trash: true });
    wireDetail(L, n, { remove: async () => { const { error } = await sb.from('notifications').delete().eq('id', n.id); return !error; }, onDone: () => { rows = rows.filter(x => x.id !== n.id); close(); draw(); changed(); } });
    const go = L.querySelector('#ntGo'); if (go) go.addEventListener('click', close);
    mark([n.id].filter(() => !n.read_at));
  };
  document.getElementById('ntPrefs').onclick = () => { const { L } = layer('Paramètres des notifications', settingsHtml(), {}); wireSettings(L, () => { if (el.isConnected) draw(); }); };
  document.getElementById('ntChips').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; draw(); };
  document.getElementById('readall').onclick = () => mark(rows.filter(n => !n.read_at && wanted(n)).map(n => n.id));
  const load = async () => {
    const { data, error } = await sb.from('notifications').select('id,title,body,kind,link,read_at,created_at').eq('audience', 'staff').order('created_at', { ascending: false }).limit(80);
    if (!el.isConnected) return stop();
    if (error) { console.error(error); el.innerHTML = empty({ ic: 'bell', title: 'Notifications indisponibles', text: 'Vérifiez votre connexion ou vos droits d’accès.' }); }
    else { rows = data || []; draw(); }
    el.removeAttribute('aria-busy');
  };
  await load();
  ch = sb.channel('staff-notif-page').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, load).subscribe();
  addEventListener('hashchange', stop, { once: true });
}
