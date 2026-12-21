// Notifications : catégories, icônes et formats communs à la liste, au détail et aux réglages.
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const CATS = [
  ['order', 'Commandes', 'Nouvelle commande, statut…'],
  ['payment', 'Paiements', 'Confirmation, remboursement…'],
  ['message', 'Messages', 'Nouveaux messages…'],
  ['promo', 'Promotions', 'Offres spéciales, réductions…'],
  ['system', 'Système', 'Mises à jour, maintenance…'],
  ['stock', 'Stock', 'Stock faible, réapprovisionnement…'],
  ['quote', 'Devis', 'Demandes et réponses…']
];
// Noms de classes écrits en entier (l'outil de nettoyage du CSS ne voit pas les noms construits).
export const TONE = { order: 'nt-c-order', payment: 'nt-c-payment', message: 'nt-c-message', promo: 'nt-c-promo', system: 'nt-c-system', stock: 'nt-c-stock', quote: 'nt-c-quote' };
export const LABEL = Object.fromEntries(CATS.map(c => [c[0], c[1]]));
const ACTION = { order: ['Voir la commande', '#/orders'], payment: ['Voir le paiement', '#/orders'], message: ['Ouvrir le message', '#/notifications'], promo: ['Voir l’offre', '#/shop'], system: ['Ouvrir', '#/home'], stock: ['Voir la commande', '#/orders'], quote: ['Voir le devis', '#/orders'] };
export const actionOf = n => { const [label, to] = ACTION[catOf(n)]; return { label, href: safeLink(n.link) || to }; };
export const catOf = n => {
  const k = String(n.kind || '').toLowerCase(), t = `${n.title || ''} ${n.link || ''}`;
  if (TONE[k]) return k;
  if (k === 'creative') return 'quote';
  if (/paiement|payment|rembours/i.test(t)) return 'payment';
  if (/devis|quote/i.test(t)) return 'quote';
  if (/commande|order|livr/i.test(t)) return 'order';
  if (/message|r[ée]ponse/i.test(t)) return 'message';
  if (/offre|promo|r[ée]duction/i.test(t)) return 'promo';
  if (/stock/i.test(t)) return 'stock';
  return 'system';
};
// Icônes : calque plein + trait.
const IC = {
  all: ['M5 4h5.2a1 1 0 011 1v5.2a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM14.8 4H19a1 1 0 011 1v5.2a1 1 0 01-1 1h-4.2a1 1 0 01-1-1V5a1 1 0 011-1zM14.8 12.8H19a1 1 0 011 1V19a1 1 0 01-1 1h-4.2a1 1 0 01-1-1v-5.2a1 1 0 011-1zM5 12.8h5.2a1 1 0 011 1V19a1 1 0 01-1 1H5a1 1 0 01-1-1v-5.2a1 1 0 011-1z', 'M5 4h5.2a1 1 0 011 1v5.2a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM14.8 4H19a1 1 0 011 1v5.2a1 1 0 01-1 1h-4.2a1 1 0 01-1-1V5a1 1 0 011-1zM14.8 12.8H19a1 1 0 011 1V19a1 1 0 01-1 1h-4.2a1 1 0 01-1-1v-5.2a1 1 0 011-1zM5 12.8h5.2a1 1 0 011 1V19a1 1 0 01-1 1H5a1 1 0 01-1-1v-5.2a1 1 0 011-1z'],
  order: ['M6.2 7h13.3l-1.7 7.2a1 1 0 01-1 .8H8.2a1 1 0 01-1-.8L6.2 7z', 'M3 4h2.2l2 10.2a1 1 0 001 .8h8.6a1 1 0 001-.8L19.5 7H6.2M9.5 19.5h.01M17 19.5h.01'],
  payment: ['M4 6h16a1.5 1.5 0 011.5 1.5v9A1.5 1.5 0 0120 18H4a1.5 1.5 0 01-1.5-1.5v-9A1.5 1.5 0 014 6z', 'M4 6h16a1.5 1.5 0 011.5 1.5v9A1.5 1.5 0 0120 18H4a1.5 1.5 0 01-1.5-1.5v-9A1.5 1.5 0 014 6zM2.5 10.5h19M6.5 15h3'],
  message: ['M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-4.5 3.5V17H5a2 2 0 01-2-2V7a2 2 0 012-2z', 'M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2h-7l-4.5 3.5V17H5a2 2 0 01-2-2V7a2 2 0 012-2zM8.5 11h.01M12 11h.01M15.5 11h.01'],
  promo: ['M4 10v4a1 1 0 001 1h2l7 4V5L7 9H5a1 1 0 00-1 1z', 'M4 10v4a1 1 0 001 1h2l7 4V5L7 9H5a1 1 0 00-1 1zM17.5 9.5a4 4 0 010 5M7 15l1 5h2.5l-1-4.5'],
  system: ['M12 9a3 3 0 100 6 3 3 0 000-6z', 'M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2zM12 9a3 3 0 100 6 3 3 0 000-6z'],
  stock: ['M12 3.2l7.8 3.9v9.8L12 20.8l-7.8-3.9V7.1L12 3.2z', 'M12 3.2l7.8 3.9v9.8L12 20.8l-7.8-3.9V7.1L12 3.2zM4.2 7.1L12 11l7.8-3.9M12 11v9.8'],
  quote: ['M6 3h8l4 4v13a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z', 'M6 3h8l4 4v13a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1zM14 3v4h4M8.5 12h7M8.5 16h5'],
  bell: ['M6 17V11a6 6 0 1112 0v6l2 2H4l2-2z', 'M6 17V11a6 6 0 1112 0v6l2 2H4l2-2zM10 21h4'],
  gear: ['', 'M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2zM12 9a3 3 0 100 6 3 3 0 000-6z'],
  cal: ['M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z', 'M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM4 10h16M8 3v4M16 3v4M8.5 14h.01M12 14h.01M15.5 14h.01'],
  clock: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7.5V12l3 2'],
  trash: ['M6 7l1 13h10l1-13H6z', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5'],
  share: ['', 'M12 15V3M8 7l4-4 4 4M5 12v8a1 1 0 001 1h12a1 1 0 001-1v-8'],
  check: ['', 'M5 12.5l4.5 4.5L19 7'],
  chev: ['', 'M9 6l6 6-6 6'],
  bag: ['M5.4 8.6h13.2l-.9 10.2a1.4 1.4 0 01-1.4 1.3H7.7a1.4 1.4 0 01-1.4-1.3L5.4 8.6z', 'M5.4 8.6h13.2l-.9 10.2a1.4 1.4 0 01-1.4 1.3H7.7a1.4 1.4 0 01-1.4-1.3L5.4 8.6zM8.8 8.6V7.2a3.2 3.2 0 016.4 0v1.4M9.4 14l1.9 1.9 3.4-3.6']
};
export const nIcon = (n, c = '') => { const [f, s] = IC[n] || IC.system; return `<svg class="nt-i ${c}" viewBox="0 0 24 24" aria-hidden="true">${f ? `<path class="f" d="${f}"/>` : ''}<path class="s" d="${s}"/></svg>`; };
// Préférences : catégories désactivées (enregistrées sur cet appareil).
const KEY = 'pref-notif-off-client';
export const offCats = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
export const saveOff = a => { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } };
export const wanted = n => !offCats().includes(catOf(n));
// Dates (heure du Niger)
const TZ = 'Africa/Niamey', day = d => new Date(d).toLocaleDateString('fr-CA', { timeZone: TZ });
const hm = d => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
export const longDate = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });
export const dayLabel = d => day(d) === day(Date.now()) ? 'Aujourd’hui' : day(d) === day(Date.now() - 864e5) ? 'Hier' : new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: TZ }).replace(/^./, c => c.toUpperCase());
export const ago = (d, long) => {
  const m = Math.floor((Date.now() - new Date(d)) / 6e4), s = x => long ? x : '';
  if (day(d) === day(Date.now() - 864e5)) return `Hier à ${hm(d)}`;
  if (m < 1) return 'À l’instant';
  if (m < 60) return long ? `Il y a ${m} minute${m > 1 ? 's' : ''}` : `Il y a ${m} min`;
  if (m < 1440) { const h = Math.floor(m / 60); return long ? `Il y a ${h} heure${h > 1 ? 's' : ''}` : `Il y a ${h} h`; }
  return `${new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: TZ })} à ${hm(d)}`;
};
const KNOWN = new Set(['home','services','shop','product','gallery','cart','orders','tracking','quote','notifications','notification','notifsettings','profile','addresses','contact','settings','about','partners']);
export const safeLink = l => { const t = String(l || ''); return KNOWN.has(t.replace(/^#?\/?/, '').split('/')[0]) ? t : null; };
// Une notification affichable : un objet (pas un tableau vide ni un objet vide) avec un identifiant et une date lisible.
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const validNotif = n => !!n && typeof n === 'object' && !Array.isArray(n) && !!n.id && !!n.created_at && !isNaN(new Date(n.created_at));
// Fiche détaillée (page côté client, panneau côté admin) : mêmes pièces, mêmes styles.
export const detailHtml = n => { const c = catOf(n), a = actionOf(n), fresh = !n._wasRead;
  return `<div class="nt-art ${TONE[c]}"><span class="nt-disc"></span><i class="nt-big">${nIcon(c)}<b>${nIcon('check')}</b></i><svg class="nt-rays" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 10l9 3M12 3l5 8M3 20l8 1"/></svg></div>
  <div class="nt-dtitle"><h2>${esc(n.title)}</h2>${fresh ? '<em class="nt-new">Nouveau</em>' : ''}</div>
  ${n.body ? `<p class="nt-dbody">${esc(n.body)}</p>` : ''}
  ${!n.created_at || isNaN(new Date(n.created_at)) ? '' : `<div class="nt-when"><p>${nIcon('cal')}<span>${longDate(n.created_at)}</span></p><p>${nIcon('clock')}<span>${ago(n.created_at, true)}</span></p></div>`}
  <h3 class="nt-sub">Actions rapides</h3>
  <a class="nt-act" id="ntGo" href="${esc(a.href)}">${nIcon(c)}<span>${esc(a.label)}</span>${nIcon('chev')}</a>
  <button type="button" class="nt-act alt" id="ntShare">${nIcon('share')}<span>Partager</span></button>
  <p class="nt-msg" id="ntMsg" role="status"></p>`; };
export function wireDetail(root, n, { remove, onDone }) {
  const msg = t => { const m = root.querySelector('#ntMsg'); if (m) m.textContent = t; };
  root.querySelector('#ntShare').onclick = async () => {
    const text = `${n.title}${n.body ? ' — ' + n.body : ''}`;
    try { if (navigator.share) await navigator.share({ title: n.title, text }); else { await navigator.clipboard.writeText(text); msg('Texte copié.'); } } catch (e) { /* partage annulé */ }
  };
  const del = root.querySelector('#ntDel'); let armed = 0;
  if (del) del.onclick = async () => {
    if (!armed) { armed = 1; del.classList.add('armed'); del.setAttribute('aria-label', 'Confirmer la suppression'); msg('Touchez encore la corbeille pour supprimer.'); setTimeout(() => { armed = 0; del.classList.remove('armed'); del.setAttribute('aria-label', 'Supprimer'); }, 4000); return; }
    del.disabled = true; const ok = await remove(); if (ok) onDone(); else { del.disabled = false; msg('Suppression impossible pour le moment.'); }
  };
}
export const settingsHtml = () => { const off = offCats();
  return `<div class="nt-sys"><span><b>Alertes sur l’appareil</b><small id="ntSysTxt">Vérification…</small></span><button type="button" id="ntSysBtn" hidden>Activer</button></div><p class="nt-lead">Choisissez ce que vous souhaitez recevoir</p><div class="nt-prefs">${CATS.map(([id, l, d]) => `<label class="nt-pref"><i class="nt-tile ${TONE[id]}">${nIcon(id)}</i><span><b>${l}</b><small>${d}</small></span><input type="checkbox" class="nt-switch" name="${id}" ${off.includes(id) ? '' : 'checked'}></label>`).join('')}</div>
  <button type="button" class="nt-save" id="ntSave">${nIcon('check')}<span>Enregistrer</span></button><p class="nt-msg" id="ntMsg" role="status"></p>`; };
export function wireSettings(root, onSaved) {
  const txt = root.querySelector('#ntSysTxt'), btn = root.querySelector('#ntSysBtn');
  const paintSys = async () => {
    const s = await systemState();
    const T = { granted: 'Activées : vous êtes prévenu même quand l’application est en arrière-plan.', default: 'Recevez une alerte sur votre téléphone à chaque nouvelle notification.', denied: 'Bloquées : autorisez-les dans les réglages de l’appareil.', unsupported: 'Non disponibles sur cet appareil.' };
    if (txt) txt.textContent = T[s] || T.unsupported; if (btn) btn.hidden = s !== 'default';
  };
  if (btn) btn.onclick = async () => { btn.disabled = true; await enableSystem(); btn.disabled = false; paintSys(); };
  paintSys();
  root.querySelector('#ntSave').onclick = () => {
    const off = [...root.querySelectorAll('.nt-switch')].filter(i => !i.checked).map(i => i.name);
    const m = root.querySelector('#ntMsg'); m.textContent = saveOff(off) ? 'Préférences enregistrées.' : 'Enregistrement impossible sur cet appareil.';
    syncPush();
    if (onSaved) onSaved();
  };
}

// Notifications de l'appareil : navigateur (Notification / service worker) ou application Android (plugin Capacitor LocalNotifications).
const isNative = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (_) { return false; } };
const LN = () => { try { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications; } catch (_) { return null; } };
const PN = () => { try { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications; } catch (_) { return null; } };
// Notifications push (Firebase) : l'appareil s'enregistre dans la base ; le serveur envoie même application fermée.
let _sb = null, _app = 'client', _token = '', pushOn = false, hooked = false;
export const setPush = (sb, app) => { _sb = sb; _app = app; };
export const syncPush = async () => { try { if (_token && _sb) await _sb.rpc('register_device_token', { p_token: _token, p_app: _app, p_off: offCats() }); } catch (_) { /* nouvelle tentative au prochain démarrage */ } };
export const unregisterPush = async () => { try { if (_token && _sb) await _sb.rpc('unregister_device_token', { p_token: _token }); } catch (_) { /* déconnexion quand même */ } pushOn = false; };
export const initPush = async () => {
  const p = PN(); if (!isNative() || !p || !_sb) return false;
  try {
    const st = await p.checkPermissions(); if (st.receive !== 'granted') return false;
    if (!hooked) {
      hooked = true;
      p.addListener('registration', async t => { _token = t.value; try { const { error } = await _sb.rpc('register_device_token', { p_token: _token, p_app: _app, p_off: offCats() }); pushOn = !error; } catch (_) { pushOn = false; } });
      p.addListener('registrationError', () => { pushOn = false; });
      p.addListener('pushNotificationActionPerformed', ev => openLink(ev && ev.notification && ev.notification.data && ev.notification.data.link));
    }
    await p.register(); return true;
  } catch (_) { return false; }
};
export const systemState = async () => {
  try {
    if (isNative()) { const pn = PN(); if (pn) { const r = await pn.checkPermissions(); return r.receive === 'granted' ? 'granted' : r.receive === 'denied' ? 'denied' : 'default'; } const p = LN(); if (!p) return 'unsupported'; const r = await p.checkPermissions(); return r.display === 'granted' ? 'granted' : r.display === 'denied' ? 'denied' : 'default'; }
    return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  } catch (_) { return 'unsupported'; }
};
let perm = 'default';
export const refreshSystem = async () => { perm = await systemState(); return perm; };
export const enableSystem = async () => {
  try {
    if (isNative()) {
      if (PN()) { const r = await PN().requestPermissions(); perm = r.receive === 'granted' ? 'granted' : 'denied'; if (perm === 'granted') await initPush(); }
      else { const r = await LN().requestPermissions(); perm = r.display === 'granted' ? 'granted' : 'denied'; }
    }
    else perm = await Notification.requestPermission();
  } catch (_) { perm = 'unsupported'; }
  return perm;
};
refreshSystem();
// Ouvre le lien d'une notification touchée (navigateur ou application).
export const openLink = l => { const k = safeLink(l); if (k) location.hash = k.startsWith('#') ? k : '#' + k; };
export const bindNativeTap = () => {
  try { LN()?.addListener('localNotificationActionPerformed', ev => openLink(ev?.notification?.extra?.link)); } catch (_) { /* hors application */ }
  try { navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'notif-open') openLink(e.data.link); }); } catch (_) { /* sans service worker */ }
};
// Alerte système : seulement si l'autorisation est accordée et que l'application n'est pas à l'écran.
export const systemNotify = (n, tag = 'afric-notification') => {
  try {
    if (perm !== 'granted' || document.visibilityState === 'visible') return false;
    const title = String(n.title || 'AFRIC INNOVATION'), body = String(n.body || '');
    if (isNative()) { if (pushOn || !LN()) return false; LN().schedule({ notifications: [{ id: Math.floor(Date.now() % 2147483000), title, body, extra: { link: n.link || '' } }] }).catch(() => {}); return true; }
    const opts = { body, icon: './assets/img/logo.webp', badge: './assets/img/logo.webp', tag: `${tag}-${n.id || n.created_at || Date.now()}`, data: { link: n.link || '' } };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) { navigator.serviceWorker.ready.then(r => r.showNotification(title, opts)).catch(() => {}); return true; }
    const item = new Notification(title, opts);
    item.onclick = () => { try { window.focus(); openLink(n.link); } finally { item.close(); } };
    return true;
  } catch (_) { return false; }
};
