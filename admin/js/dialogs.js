// Remplace alert() / confirm() : messages et confirmations intégrés à l'application.
let t;
export function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('p'); el.id = 'toast'; el.setAttribute('role', 'alert'); document.body.append(el); }
  el.textContent = msg; el.classList.add('show'); clearTimeout(t); t = setTimeout(() => el.classList.remove('show'), 5000);
}
const box = (message, buttons) => new Promise(done => {
  const d = document.createElement('dialog'); d.className = 'dlg';
  const p = document.createElement('p'); p.textContent = message;
  const row = document.createElement('div'); row.className = 'dlg-btns';
  buttons.forEach(([label, value, cls]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pill ' + cls; b.textContent = label; b.onclick = () => { d.dataset.v = value; d.close(); }; row.append(b); });
  d.append(p, row); document.body.append(d);
  d.onclose = () => { const v = d.dataset.v === '1'; d.remove(); done(v); };
  d.showModal();
});
export const alertBox = message => box(String(message), [['OK', '1', '']]);
export const confirmBox = message => box(String(message), [['Annuler', '0', 'dlg-no'], ['Confirmer', '1', '']]);
