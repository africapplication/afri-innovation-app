// Comportement « application » : pas de sélection de texte ni de menu au toucher prolongé, et une vibration à l'appui long.
// Actif seulement dans l'application installée (Android/iPhone) ou en mode « installée » ; les champs de saisie restent sélectionnables.
const cap = () => { try { return window.Capacitor; } catch (_) { return null; } };
const native = () => { try { return !!cap()?.isNativePlatform?.(); } catch (_) { return false; } };
const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (_) { return false; } };
const editable = el => !!(el && el.closest && el.closest('input,textarea,select,[contenteditable="true"],.allow-select'));
const buzz = () => { try { const H = cap()?.Plugins?.Haptics; if (H && H.impact) H.impact({ style: 'MEDIUM' }); else if (navigator.vibrate) navigator.vibrate(25); } catch (_) { /* pas de vibreur */ } };

if (native() || standalone()) {
  const st = document.createElement('style');
  st.textContent = '*{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}input,textarea,[contenteditable="true"],.allow-select,.allow-select *{-webkit-user-select:text;user-select:text}';
  document.head.append(st);
  addEventListener('selectstart', e => { if (!editable(e.target)) e.preventDefault(); }, true);
  addEventListener('contextmenu', e => { if (!editable(e.target)) e.preventDefault(); }, true);
  let timer = 0, x0 = 0, y0 = 0;
  const stop = () => { if (timer) clearTimeout(timer); timer = 0; };
  addEventListener('touchstart', e => {
    stop(); if (e.touches.length !== 1 || editable(e.target)) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    timer = setTimeout(() => { timer = 0; buzz(); }, 450);
  }, { passive: true, capture: true });
  addEventListener('touchmove', e => { const p = e.touches[0]; if (timer && p && Math.hypot(p.clientX - x0, p.clientY - y0) > 10) stop(); }, { passive: true, capture: true });
  ['touchend', 'touchcancel'].forEach(n => addEventListener(n, stop, { passive: true, capture: true }));
}
