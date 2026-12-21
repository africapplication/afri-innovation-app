import { COMPANY as C } from '../config.js';
import { head } from '../components/page.js';
import { row, group } from '../components/rows.js';
import { esc, icon } from '../ui.js';
const quick = (ic, l, href) => `<a href="${esc(href)}"${href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${icon(ic)}<span>${l}</span></a>`;
const map = () => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(C.address);
const FAQ = [['Comment demander un devis ?', 'Ouvrez Services, choisissez une prestation puis touchez Devis.'], ['Comment suivre ma commande ?', 'Connectez-vous et ouvrez « Mes commandes ». Les changements de statut apparaissent aussi dans les notifications.'], ['J’ai oublié mon mot de passe', 'Sur l’écran de connexion, demandez un lien de réinitialisation par e-mail.']];
export default () => head('À propos')
  + `<div class="px-card"><img src="assets/img/logo.webp" alt=""><h2>${esc(C.name)}</h2><p>${esc(C.slogan)}</p></div>`
  + `<nav class="px-quick" aria-label="Contacter l’atelier">${quick('phone', 'Appeler', 'tel:+227' + C.phones[0].replace(/\s/g, ''))}${quick('chat', 'WhatsApp', C.whatsapp)}${quick('mail', 'E-mail', 'mailto:' + C.email)}${quick('pin', 'Itinéraire', map())}</nav>`
  + group('Questions fréquentes', FAQ.map(([a, b]) => `<details class="px-faq"><summary>${a}</summary><p>${b}</p></details>`).join(''))
  + group('Téléphones', C.phones.map(p => row('phone', p, 'Appeler', 'tel:+227' + p.replace(/\s/g, ''))).join('') + row('pin', 'Adresse', C.address, map(), 'target="_blank" rel="noopener"'))
  + group('Informations légales', `<dl class="sx-dl"><div><dt>RCCM</dt><dd>${esc(C.rccm)}</dd></div><div><dt>NIF</dt><dd>${esc(C.nif)}</dd></div></dl><p class="ai-legal"><b>Version 1.0.0</b><br>© 2026 AFRIC INNOVATION. Tous droits réservés.<br>Application et contenus protégés par le droit d’auteur.</p>`);
