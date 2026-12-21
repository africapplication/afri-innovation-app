import { head, empty } from '../components/page.js';
import { field, msgs, bindForm, say } from '../components/forms.js';
import { esc } from '../ui.js';
import { sb } from '../supabase.js';
import { user, userErr } from '../auth.js';

let key = null;
export default () => {
  let name = '';
  try { name = decodeURIComponent(location.hash.split('/')[2] || ''); } catch (e) {}
  const top = head('Demande de devis');
  if (!user()) return top + empty({ ic: 'user', title: 'Connectez-vous', href: '#/login', label: 'Se connecter' });
  return top + `<form id="qf" class="fm">${field('Service', 'label', 'text', `required maxlength="200" value="${esc(name)}"`)}
  ${field('Quantité', 'quantity', 'number', 'required min="1" max="100000" value="1"')}
  <label>Détails<textarea name="description" rows="5" maxlength="2000" required></textarea></label>
  ${msgs}<button type="submit" class="pill n">Envoyer la demande</button></form>`;
};
export function mount() {
  key = crypto.randomUUID?.() ?? String(Date.now());
  bindForm('qf', async (v, f) => {
    const { error } = await sb.rpc('request_quote', { p_description: v.description, p_items: [{ label: v.label, quantity: +v.quantity }], p_idempotency_key: key });
    if (error) throw error.code === 'P0001' ? userErr(error.message) : error;
    f.reset(); key = crypto.randomUUID?.() ?? String(Date.now());
    say(f, 'Demande envoyée.');
  });
}
