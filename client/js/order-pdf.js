// « Imprimer le récapitulatif » : navigateur = impression ; application Android/iPhone = PDF + feuille de partage
// (le téléphone peut ensuite l'imprimer, l'enregistrer ou l'envoyer), car window.print() ne fait rien dans l'application.
import { isNativeApp, saveOrShare } from './file-save.js';

const clean = s => String(s ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/\u2212/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[^\x09\x0a\x0d\x20-\x7e\u00a1-\u00ff]/g, '');
async function logo() {
  try {
    const img = new Image(); img.src = 'assets/img/logo.webp'; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
    return { data: c.toDataURL('image/png'), ratio: img.height / img.width };
  } catch (_) { return null; }
}

export async function printOrder(d) {
  if (!isNativeApp()) { window.print(); return; }
  if (!window.jspdf) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'assets/vendor/jspdf.umd.min.js'; s.onload = ok; s.onerror = () => ko(new Error('Module PDF introuvable')); document.head.append(s); });
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 16, R = W - M;
  const night = [16, 29, 53], gold = [197, 164, 109], mute = [104, 115, 134];
  let y = M;
  const font = (size, bold = false, color = night) => { pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size); pdf.setTextColor(...color); };
  const room = h => { if (y + h > 285) { pdf.addPage(); y = M; } };
  const line = (l, r, o = {}) => { room(7); font(o.size || 10, !!o.bold, o.color || night); pdf.text(clean(l), M, y); if (r != null) pdf.text(clean(r), R, y, { align: 'right' }); y += o.step || 6.5; };
  const rule = () => { pdf.setDrawColor(...gold); pdf.setLineWidth(0.4); pdf.line(M, y, R, y); y += 5; };
  const title = t => { y += 3; room(14); font(12, true); pdf.text(clean(t), M, y); y += 2; rule(); };

  const lg = await logo();
  if (lg) { const w = 26, h = w * lg.ratio; pdf.addImage(lg.data, 'PNG', M, y, w, h); }
  font(18, true); pdf.text('AFRIC INNOVATION', lg ? M + 32 : M, y + 9);
  font(10, false, mute); pdf.text('Recapitulatif de commande', lg ? M + 32 : M, y + 16);
  y += (lg ? Math.max(26 * lg.ratio, 18) : 16) + 8; rule();

  line('Commande', d.order.number, { bold: true, size: 12 });
  line('Date', d.dateShort(d.order.created_at));
  line('Statut', d.statusLabel);
  if (d.delivery?.address) line('Adresse de livraison', d.delivery.address);

  title('Articles commandes');
  if (!d.lines.length) line('Aucun article', null, { color: mute });
  for (const x of d.lines) {
    room(14); font(10, true); const parts = pdf.splitTextToSize(clean(x.label), R - M - 40);
    pdf.text(parts, M, y); font(10); pdf.text(clean(d.money(x.line_total)), R, y, { align: 'right' }); y += 5 * parts.length;
    font(9, false, mute); pdf.text(clean(`Quantite : ${Number(x.quantity)} x ${d.money(x.unit_price)}`), M, y); y += 6;
  }

  title('Recapitulatif');
  line('Sous-total', d.money(d.order.subtotal ?? d.order.total));
  if (d.order.discount) line('Remise', '- ' + d.money(d.order.discount));
  line('Livraison', Number(d.order.delivery_fee || 0) ? d.money(d.order.delivery_fee) : (d.order.delivery_mode === 'delivery' ? 'À fixer' : '—'));
  line('Total', d.money(d.order.total), { bold: true, size: 12, step: 8 });
  line('Deja paye', d.money(d.paid));
  line('Reste a payer', d.money(d.due), { bold: true });

  if (d.history.length) { title('Historique'); for (const h of d.history) line(h.label, h.at); }
  if (d.order.notes) { title('Note de commande'); font(10); const p = pdf.splitTextToSize(clean(d.order.notes), R - M); room(5 * p.length); pdf.text(p, M, y); y += 5 * p.length; }

  y = Math.max(y + 8, 278); room(8); font(8, false, mute); pdf.text('AFRIC INNOVATION - Merci de votre confiance.', W / 2, 288, { align: 'center' });
  const blob = pdf.output('blob');
  await saveOrShare(new File([blob], `recapitulatif-${String(d.order.number).replace(/[^\w-]/g, '')}.pdf`, { type: 'application/pdf' }), `Commande ${d.order.number}`);
}
