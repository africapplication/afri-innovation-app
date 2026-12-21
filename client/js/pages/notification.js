import { empty } from '../components/page.js';
import { sb } from '../supabase.js';
import { esc, detailHtml, wireDetail, nIcon, UUID, validNotif } from '../notif-kit.js';
export default () => `<div class="nt-dhead"><h1>Détail de la notification</h1><button type="button" class="nt-trash" id="ntDel" aria-label="Supprimer" hidden>${nIcon('trash')}</button></div><div id="nd" aria-busy="true"><div class="px-skel"></div><div class="px-skel"></div></div>`;
export async function mount() {
  let id = ''; try { id = decodeURIComponent(location.hash.replace(/^#\/?/, '').split('/')[1] || '').trim(); } catch (e) { /* adresse mal formée : traitée comme sans identifiant */ }
  const el = document.getElementById('nd'); if (!el) return;
  const missing = text => { el.removeAttribute('aria-busy'); el.innerHTML = empty({ ic: 'bell', title: 'Notification introuvable', text, href: '#/notifications', label: 'Retour aux notifications' }); };
  if (!UUID.test(id)) return missing('Aucune notification n’est sélectionnée.');   // sans identifiant valide : aucune requête, état vide
  let n = null;
  try { const r = await sb.from('notifications').select('id,title,body,kind,link,read_at,created_at').eq('id', id).maybeSingle(); n = r.data; } catch (e) { /* hors ligne */ }
  if (!el.isConnected) return;
  if (!validNotif(n)) return missing('Elle a peut-être été supprimée.');
  n._wasRead = !!n.read_at; el.innerHTML = detailHtml(n);
  if (!n.read_at) sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id).then(() => dispatchEvent(new Event('notif-change')), () => {});
  const del = document.getElementById('ntDel'); del.hidden = false;
  wireDetail(document.getElementById('view'), n, { remove: async () => { const { error } = await sb.from('notifications').delete().eq('id', n.id); if (!error) dispatchEvent(new Event('notif-change')); return !error; }, onDone: () => { location.hash = '#/notifications'; } });
}
