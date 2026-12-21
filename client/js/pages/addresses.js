import { head, empty } from '../components/page.js';
import { esc } from '../ui.js';
import { sb } from '../supabase.js';
import { user, errMsg } from '../auth.js';
import { q } from '../data.js';
import { addressFormHtml, bindAddressForm } from '../address-form.js';
export default () => head('Mes adresses') + (!user()
  ? empty({ ic: 'user', title: 'Connectez-vous', href: '#/login', label: 'Se connecter' })
  : '<div id="addr-list" aria-live="polite"></div><p class="er" id="addr-er" role="alert" hidden></p><h2 class="sx-t">Ajouter une adresse</h2>' + addressFormHtml('af'));
const card = a => `<article class="card addr-card"><b>${esc(a.label)}</b>${a.is_default ? '<span class="addr-tag">Par défaut</span>' : ''}<small>${esc([a.recipient, a.phone].filter(Boolean).join(' · '))}</small><small>${esc([a.neighborhood, a.city].filter(Boolean).join(', '))}</small><small>${esc(a.details)}</small><div class="addr-actions">${a.is_default ? '' : `<button type="button" class="pill n" data-def="${esc(a.id)}">Par défaut</button>`}<button type="button" class="pill" data-del="${esc(a.id)}">Supprimer</button></div></article>`;
export function mount() {
  if (!user()) return;
  const box = document.getElementById('addr-list'), er = document.getElementById('addr-er');
  const load = async () => {
    try {
      const rows = await q(sb.from('addresses').select('id,label,recipient,phone,city,neighborhood,details,is_default').order('is_default', { ascending: false }).order('created_at', { ascending: false }));
      if (box.isConnected) box.innerHTML = rows.length ? rows.map(card).join('') : '<p class="sub">Aucune adresse enregistrée.</p>';
    } catch (x) { er.textContent = errMsg(x); er.hidden = false; }
  };
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-def],[data-del]'); if (!b) return;
    er.hidden = true;
    if (b.dataset.del && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Confirmer'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Supprimer'; } }, 4000); return; }
    b.disabled = true;
    try {
      if (b.dataset.def) await q(sb.from('addresses').update({ is_default: true }).eq('id', b.dataset.def));
      else await q(sb.from('addresses').delete().eq('id', b.dataset.del));
      await load();
    } catch (x) { b.disabled = false; er.textContent = errMsg(x); er.hidden = false; }
  });
  bindAddressForm('af', load);
  load();
}
