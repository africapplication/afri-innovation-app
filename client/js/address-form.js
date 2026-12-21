import { bindForm, say } from './components/forms.js';
import { sb } from './supabase.js';
import { user } from './auth.js';
import { q } from './data.js';
// Formulaire d'adresse partagé (page « Mes adresses » et panier). Table public.addresses, protégée par RLS (own_all).
export const addressFormHtml = id => `<form class="fm" id="${id}" novalidate>
<label>Nom de l’adresse<input name="label" maxlength="60" value="Domicile" required></label>
<label>Destinataire<input name="recipient" maxlength="120" autocomplete="name"></label>
<label>Téléphone<input name="phone" type="tel" inputmode="tel" pattern="[0-9 +]{6,20}" autocomplete="tel"></label>
<label>Quartier<input name="neighborhood" maxlength="120" placeholder="Ex. Dar Es Salam"></label>
<label>Ville<input name="city" maxlength="80" value="Niamey" required></label>
<label>Rue et repère<textarea name="details" rows="2" minlength="3" maxlength="300" required placeholder="Rue, repère, maison…"></textarea></label>
<label class="addr-chk"><input type="checkbox" name="is_default"> Adresse par défaut</label>
<p class="er" role="alert" hidden></p><p class="ok" role="status" hidden></p>
<button class="pill g" type="submit">Enregistrer l’adresse</button></form>`;
export function bindAddressForm(id, onSaved) {
  bindForm(id, async (d, f) => {
    if (!user()) { location.hash = '#/login'; return; }
    const t = s => (s || '').trim() || null;
    await q(sb.from('addresses').insert({ user_id: user().id, label: t(d.label) || 'Domicile', recipient: t(d.recipient), phone: t(d.phone), neighborhood: t(d.neighborhood), city: t(d.city) || 'Niamey', details: d.details.trim(), is_default: !!d.is_default }));
    f.reset(); say(f, 'Adresse enregistrée.');
    await onSaved?.();
  });
}
