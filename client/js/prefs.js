import './theme.js';
export const VERSION = '1';
let prompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });
export const canInstall = () => !!prompt;
export async function install() { if (!prompt) return; prompt.prompt(); await prompt.userChoice; prompt = null; }
export const getPref = k => { try { return localStorage.getItem('pref-' + k) || ''; } catch (e) { return ''; } };
export function setPref(k, v) { try { localStorage.setItem('pref-' + k, v); } catch (e) {} document.documentElement.dataset[k] = v; }
export function initPrefs() { for (const k of ['text', 'motion']) document.documentElement.dataset[k] = getPref(k); }
