import { icon, esc } from '../ui.js';
export const empty = ({ ic, title, text, href, label }) => `<div class="empty"><i>${icon(ic)}</i><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${href ? `<a class="pill n" href="${href}">${esc(label)}</a>` : ''}</div>`;
export const head = (t, s) => `<h1 class="t">${esc(t)}</h1>${s ? `<p class="sub">${esc(s)}</p>` : ''}`;
// Page « à connecter » : structure prête, données fournies par Supabase à l’étape 5.
// Barre de recherche unique (un seul cadre) : même composant partout dans l'application.
export const searchBar = ({ id, placeholder = 'Rechercher…', label = 'Rechercher', value = '' }) => `<label class="sbar">${icon('search')}<input id="${esc(id)}" type="search" placeholder="${esc(placeholder)}" aria-label="${esc(label)}" value="${esc(value)}" autocomplete="off" enterkeyhint="search"><button type="button" class="sbar-x" aria-label="Effacer la recherche">×</button></label>`;
export const stub = (t, s, e) => () => head(t, s) + empty(e);
