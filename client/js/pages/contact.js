import { COMPANY as C } from '../config.js';
import { head } from '../components/page.js';
import { icon, esc } from '../ui.js';
const tel = p => `<a class="pill n" href="tel:+227${p.replace(/\s/g, '')}">${esc(p)}</a>`;
export default () => head('Contact') +
`<a class="pill g" style="width:100%;margin-bottom:12px" href="${C.whatsapp}" target="_blank" rel="noopener">${icon('chat')}&nbsp;WhatsApp</a>
<div class="card"><b>Téléphone</b><div class="row" style="margin-top:10px">${C.phones.map(tel).join('')}</div></div>
<div class="card"><b>E-mail</b><a href="mailto:${C.email}"><small>${esc(C.email)}</small></a></div>
<div class="card"><b>Adresse</b><small>${esc(C.address)}</small></div>`;
