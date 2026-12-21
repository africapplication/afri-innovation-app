import { icon, esc } from '../ui.js';
export const row = (ic, title, sub, href, extra = '') => `<a class="sx-row" href="${esc(href)}" ${extra}><i>${icon(ic)}</i><span><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${icon('chev')}</a>`;
export const group = (title, html) => `<h2 class="sx-t">${esc(title)}</h2><div class="sx-group">${html}</div>`;
