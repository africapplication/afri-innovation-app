// Verrouillage par code PIN (propre à chaque appareil et à chaque compte). Le code n'est jamais enregistré en clair.
import { sb } from './supabase.js';
import { signOut } from './auth.js';

const DELAY = 60_000;   // verrouillage après 1 minute hors de l'application
const get = k => { try { return localStorage.getItem(k); } catch (_) { return null; } };
const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) { /* stockage indisponible */ } };
const hash = async (pin, salt) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pin))), b => b.toString(16).padStart(2, '0')).join('');

export async function initPin() {
  const { data: { session } } = await sb.auth.getSession(); if (!session) return;
  const KEY = 'afric-pin-' + session.user.id, SEEN = KEY + '-seen', TRIES = KEY + '-tries';
  let box = null;
  const logout = async () => { put(KEY, null); put(TRIES, null); put(SEEN, null); await signOut(); location.reload(); };
  const lock = () => {
    if (box) return;
    let first = null;
    const create = !get(KEY);
    box = document.createElement('dialog');
    box.className = 'pin';
    // Chiffres dessinés (SVG) : ils ne dépendent ni d'une police ni des couleurs du téléphone.
    const PATHS = ['M12 3c-4 0-6 3.5-6 9s2 9 6 9 6-3.5 6-9-2-9-6-9z', 'M8 7l5-4v18', 'M6 8c0-3 2.5-5 6-5s6 2 6 5c0 4-6 7-12 13h12', 'M6 5c1.5-1.4 3.5-2 6-2 3.500 0 5.500 1.800 5.500 4.500S15 12 11 12c4 0 7 1.500 7 4.500S15.500 21 12 21c-2.500 0-4.500-.700-6-2', 'M15 21V3L5 16h14', 'M17 3H8l-1 9c1.500-1.500 3-2 5-2 3.500 0 6 2.200 6 5.500S15.500 21 12 21c-2.500 0-4.500-.700-6-2', 'M16 3C10 5 6 10 6 15c0 3.500 2.500 6 6 6s6-2.500 6-5.500-2.500-5.500-6-5.500-5 2-6 4', 'M6 3h12L10 21', 'M12 3c-3 0-5 1.800-5 4.500S9 12 12 12s5-1.800 5-4.500S15 3 12 3zm0 9c-3.500 0-6 1.800-6 4.500S8.500 21 12 21s6-1.800 6-4.500S15.500 12 12 12z', 'M8 21c6-2 10-7 10-12 0-3.500-2.500-6-6-6S6 5.500 6 8.500s2.500 5.500 6 5.500 5-2 6-4'];
    box.innerHTML = `<style>
      dialog.pin{color-scheme:dark;position:fixed;inset:0;width:100%;height:100dvh;max-width:none;max-height:none;margin:0;border:0;padding:max(24px,env(safe-area-inset-top)) 24px max(20px,env(safe-area-inset-bottom));box-sizing:border-box;overflow:auto;color:#fff;text-align:center;background:radial-gradient(90% 55% at 85% 0,#31507f,transparent),radial-gradient(80% 50% at 0 100%,#4a3d25,transparent),#0b1428}
      .pin[open]{display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:20px}
      .pin img{width:64px;height:56px;object-fit:contain;background:#fff;border-radius:20px;padding:8px}
      .pin h2{margin:16px 0 6px;color:#fff;font-size:24px;letter-spacing:-.02em}
      .pin p{margin:0;color:#b9c4d8;font-size:14px;min-height:20px}
      .pin .dots{display:flex;gap:18px;justify-content:center;margin-top:24px}
      .pin .dots i{width:14px;height:14px;border-radius:50%;border:1.5px solid #c5a46d;transition:.15s}
      .pin .dots i.on{background:#ecd197;box-shadow:0 0 14px #ecd197;scale:1.15}
      .pin .dots.bad{animation:pin-no .35s}@keyframes pin-no{25%{translate:-10px}75%{translate:10px}}
      .pin .pad{display:grid;grid-template-columns:repeat(3,76px);gap:14px 22px}
      .pin .pad button{width:76px;height:76px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.12);color:#fff!important;-webkit-text-fill-color:#fff;padding:0;font-family:inherit;font-weight:500;font-size:28px;line-height:1;touch-action:manipulation;backdrop-filter:blur(12px)}
      .pin .pad button:active{background:#c5a46d;color:#101D35!important;-webkit-text-fill-color:#101D35;scale:.94}
      .pin .pad .del{background:none;border:0;font-size:24px}
      .pin .out{background:none;border:0;color:#ecd197;font-size:14px;padding:10px}
      @media(max-height:640px){.pin .pad{grid-template-columns:repeat(3,62px);gap:10px 20px}.pin .pad button{width:62px;height:62px;font-size:23px}}
    </style>
    <div><img src="assets/img/logo.webp" alt=""><h2>${create ? 'Créez votre code PIN' : 'Application verrouillée'}</h2>
      <p role="status">${create ? 'Choisissez 4 chiffres' : 'Saisissez votre code PIN'}</p><div class="dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>
    <canvas class="keys" role="img" aria-label="Clavier numérique" style="width:272px;height:362px;flex:none;touch-action:manipulation"></canvas>
    <button type="button" class="out">${create ? 'Se déconnecter' : 'Code oublié ? Se reconnecter'}</button>`;
    document.body.append(box); box.showModal();
    const msg = box.querySelector('[role=status]'), dots = box.querySelector('.dots');
    const unlock = () => { const x = box; box = null; put(TRIES, null); put(SEEN, null); x.close(); x.remove(); };
    let typed = '', busy = false;
    const paint = () => dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < typed.length));
    const fail = text => { msg.textContent = text; dots.classList.remove('bad'); void dots.offsetWidth; dots.classList.add('bad'); navigator.vibrate?.(80); };
    const submit = async pin => {
      if (create) {
        if (!first) { first = pin; msg.textContent = 'Confirmez le code'; return; }
        if (pin !== first) { first = null; return fail('Codes différents. Recommencez.'); }
        const salt = crypto.randomUUID(); put(KEY, salt + ':' + await hash(pin, salt)); return unlock();
      }
      const [salt, saved] = get(KEY).split(':');
      if (await hash(pin, salt) === saved) return unlock();
      const n = Number(get(TRIES) || 0) + 1; put(TRIES, String(n));
      if (n >= 5) return logout();
      fail(`Code incorrect. ${5 - n} essai(s) restant(s).`);
    };
    const press = async k => {
      if (busy) return;
      if (k === 'del') { typed = typed.slice(0, -1); return paint(); }
      typed += k; paint();
      if (typed.length < 4) return;
      busy = true;
      await new Promise(r => setTimeout(r, 120));
      const pin = typed; typed = '';
      await submit(pin); paint(); busy = false;
    };
    // Clavier peint sur une seule image : ni police, ni bouton, ni icône qu'un style ou un réglage puisse remplacer.
    const cv = box.querySelector('.keys'), g = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
    const DEL = 'M9 5h12v14H9l-7-7zM12 9l6 6M18 9l-6 6';
    const KEYS = [1,2,3,4,5,6,7,8,9,null,0,'del'].map((k, i) => ({ k, x: 38 + (i % 3) * 98, y: 38 + Math.floor(i / 3) * 95 })).filter(c => c.k !== null);
    const draw = on => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, 272, 362);
      for (const c of KEYS) {
        if (c.k !== 'del') {
          g.beginPath(); g.arc(c.x, c.y, 37, 0, 7);
          g.fillStyle = on === c.k ? '#c5a46d' : 'rgba(255,255,255,.12)'; g.fill();
          g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.2)'; g.stroke();
        }
        g.save(); g.translate(c.x - 17, c.y - 17); g.scale(34 / 24, 34 / 24);
        g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff';
        g.stroke(new Path2D(c.k === 'del' ? DEL : PATHS[c.k])); g.restore();
      }
    };
    cv.width = 272 * dpr; cv.height = 362 * dpr; draw();
    cv.onclick = e => {
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * 272 / r.width, y = (e.clientY - r.top) * 362 / r.height;
      const c = KEYS.find(c => Math.hypot(c.x - x, c.y - y) <= 44); if (!c) return;
      draw(c.k); setTimeout(() => draw(), 120); navigator.vibrate?.(10); press(String(c.k));
    };
    box.addEventListener('keydown', e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); });
    box.querySelector('.out').onclick = logout;
    box.addEventListener('cancel', e => e.preventDefault());
    box.addEventListener('close', () => { if (box) box.showModal(); });   // le bouton retour ne contourne pas le verrou
  };
  const leave = () => { if (!box && !get(SEEN)) put(SEEN, String(Date.now())); };
  const back = () => {
    const t = Number(get(SEEN) || 0);
    if (t && Date.now() - t >= DELAY) lock(); else if (!box) put(SEEN, null);
  };
  document.addEventListener('visibilitychange', () => document.hidden ? leave() : back());
  addEventListener('pagehide', leave);
  // Au démarrage : on demande le code si l'application est restée fermée assez longtemps.
  const seen = Number(get(SEEN) || 0);
  if (!get(KEY) || (seen && Date.now() - seen >= DELAY)) lock(); else put(SEEN, null);
}
