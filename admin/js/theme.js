const r = document.documentElement;
export const isDark = () => r.dataset.theme === 'dark';
export function setTheme(t) { r.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) {} }
export const toggleTheme = () => setTheme(isDark() ? 'light' : 'dark');
