import { settingsHtml, wireSettings } from '../notif-kit.js';
export default () => `<div class="nt-dhead"><h1>Paramètres des notifications</h1></div>${settingsHtml()}`;
export function mount() { wireSettings(document.getElementById('view')); }
