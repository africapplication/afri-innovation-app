const r = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)');
const get = () => { try { return localStorage.getItem('theme'); } catch (e) { return null; } };
let mode = get() || 'light';
const apply = () => { r.dataset.theme = mode === 'auto' ? (dark.matches ? 'dark' : 'light') : mode; };
export const isDark = () => r.dataset.theme === 'dark';
export const themeMode = () => mode;
export function setTheme(t) { mode = t; try { localStorage.setItem('theme', t); } catch (e) {} apply(); }
export const toggleTheme = () => setTheme(isDark() ? 'light' : 'dark');
dark.addEventListener?.('change', apply);
apply();
