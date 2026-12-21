// Comportement « application » : pas de sélection de texte, pas de menu au toucher prolongé, pas d'effet d'étirement
// en fin de défilement. Actif seulement dans l'application installée (Android/iPhone) ou en mode « installée » ;
// les champs de saisie restent sélectionnables.
const native = () => { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch (_) { return false; } };
const standalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (_) { return false; } };
const editable = el => !!(el && el.closest && el.closest('input,textarea,select,[contenteditable="true"],.allow-select'));

if (native() || standalone()) {
  const st = document.createElement('style');
  st.textContent = '*{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overscroll-behavior-x:none}input,textarea,[contenteditable="true"],.allow-select,.allow-select *{-webkit-user-select:text;user-select:text}html,body{overscroll-behavior:none}.dr-scroll,.od-body,.pub-layer,dialog,dialog .fm{overscroll-behavior:none}';
  document.head.append(st);
  addEventListener('selectstart', e => { if (!editable(e.target)) e.preventDefault(); }, true);
  addEventListener('contextmenu', e => { if (!editable(e.target)) e.preventDefault(); }, true);
}
