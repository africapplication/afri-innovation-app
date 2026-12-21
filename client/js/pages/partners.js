import { head, empty } from '../components/page.js';
import { esc } from '../ui.js';
import { sb } from '../supabase.js';
import { q, mediaUrl } from '../data.js';
const item = p => { const logo = mediaUrl(p.logo_path), inner = `${logo ? `<img src="${esc(logo)}" alt="" width="40" height="40" style="object-fit:contain;border-radius:10px;background:#fff">` : ''}<div><b>${esc(p.name)}</b></div>`;
  return p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="it">${inner}</div>`; };
export default () => head('Partenaires') + '<div class="list" id="d" aria-busy="true"></div>';
export async function mount() {
  const el = document.getElementById('d');
  try {
    const rows = await q(sb.from('partners').select('id,name,logo_path,url').order('sort_order'));
    if (!el.isConnected) return;
    el.innerHTML = rows.length ? rows.map(item).join('') : empty({ ic: 'partners', title: 'Aucun partenaire' });
  } catch (e) { if (el.isConnected) el.innerHTML = empty({ ic: 'bell', title: 'Liste indisponible', text: 'Vérifiez votre connexion.' }); }
  el.removeAttribute('aria-busy');
}
