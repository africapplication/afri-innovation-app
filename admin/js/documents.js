import { sb } from './supabase.js';
import { esc } from './ui.js';
import { PUBLIC_SITE_URL } from './env.js';
import { isNativeApp, saveOrShare, renderPdf, isCancel } from './file-save.js';

const ok = ({ data, error }) => { if (error) throw error; return data; };
const money = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' FCFA';
const day = d => new Date(d).toLocaleDateString('fr-FR', { timeZone: 'Africa/Niamey' });
const METHOD = { cash: 'Espèces', airtel_money: 'Airtel Money', flooz: 'Flooz', zcash: 'Z-Cash' };
const STATE = { issued: 'Émise', paid: 'Payée', cancelled: 'ANNULÉE', void: 'ANNULÉ' };
const NAVY = [105, 24, 48]; // Bordeaux AFRIC INNOVATION
const GOLD = [190, 145, 65];

async function logo() {
  const img = new Image(); img.src = 'assets/img/logo.webp'; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  return { data: c.toDataURL('image/png'), ratio: img.height / img.width };
}

async function load(kind, id) {
  const row = ok(await sb.from(kind).select('*').eq('id', id).single());
  const s = ok(await sb.from('settings').select('value').eq('key', 'company').maybeSingle());
  const d = { kind, row, co: s?.value || { name: 'AFRIC INNOVATION' }, date: day(row.issue_date || row.issued_at) };
  if (kind === 'quotes') {
    const items = ok(await sb.from('quote_items').select('label,description,quantity,unit_price,line_total').eq('quote_id', id).order('created_at'));
    const profile = row.client_id ? (await sb.from('profiles').select('full_name,phone').eq('id', row.client_id).maybeSingle()).data : null;
    Object.assign(d, { title: 'DEVIS', client: profile?.full_name || row.customer_name || 'Client', phone: profile?.phone || row.customer_phone, lines: items || [], total: row.total || 0, notes: row.description || '', dueDate: row.valid_until ? day(row.valid_until) : '', extra: [['Sous-total', money(row.subtotal)], ['Remise', money(row.discount)], ['Livraison', money(row.delivery_fee)]] });
  } else if (kind === 'invoices') {
    const order = row.order_id ? ok(await sb.from('orders').select('number,total,amount_paid,customer_name,customer_phone').eq('id', row.order_id).single()) : null;
    const paid = Math.max(0, Number(order?.amount_paid || 0));
    Object.assign(d, { title: 'FACTURE', client: row.client_snapshot?.name || order?.customer_name, phone: row.client_snapshot?.phone || order?.customer_phone,
      email: row.client_snapshot?.email, address: row.client_snapshot?.address, lines: row.lines || [], total: row.total, paid,
      dueDate: row.due_date ? day(row.due_date) : '', notes: row.notes || '', orderNumber: order?.number || '',
      extra: [['Sous-total', money(row.subtotal)], ['Remise', money(row.discount)], ['Livraison', money(row.delivery_fee)], ['Déjà réglé', money(paid)], ['Reste à payer', money(Math.max(0, Number(row.total || 0) - paid))]] });
  } else {
    const p = ok(await sb.from('payments').select('method,reference').eq('id', row.payment_id).single());
    const o = ok(await sb.from('orders').select('number,total,amount_paid,customer_name,customer_phone').eq('id', row.order_id).single());
    Object.assign(d, { title: 'REÇU DE PAIEMENT', client: o.customer_name, phone: o.customer_phone, total: row.amount,
      lines: [{ label: `Paiement commande ${o.number}`, quantity: 1, unit_price: row.amount, line_total: row.amount }],
      extra: [['Mode', METHOD[p.method] || p.method], ...(p.reference ? [['Référence', p.reference]] : []), ['Reste à payer à ce jour', money(Math.max(0, o.total - o.amount_paid))]] });
  }
  return d;
}

// width : 210 (A4) ou 58 / 80 (rouleau thermique)
async function build(d, width) {
  const { jsPDF } = await import('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm');
  const QR = (await import('https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm')).default;
  const verifyUrl = PUBLIC_SITE_URL ? `${PUBLIC_SITE_URL.replace(/\/$/, '')}/verifier.html?c=${encodeURIComponent(d.row.verify_code || '')}` : '';
  const verifyPayload = verifyUrl || `AFRIC INNOVATION | ${d.title} ${d.row.number} | CODE ${d.row.verify_code || 'NON DISPONIBLE'}`;
  const qr = await QR.toDataURL(verifyPayload, { margin: 1, width: 320 });
  const lg = await logo(), a4 = width === 210, m = a4 ? 16 : 3, right = width - m, W = right - m;
  const draw = (pdf, H) => {
    let y = m;
    const font = (size, bold) => { pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size); };
    const room = h => { if (a4 && y + h > H - 16) { pdf.addPage(); y = m; } };
    const text = (t, size = a4 ? 10 : 8, bold = false, align = 'left') => {
      font(size, bold);
      const parts = pdf.splitTextToSize(String(t), W), h = size * 0.42;
      for (const p of parts) { room(h); y += h; pdf.text(p, align === 'center' ? width / 2 : align === 'right' ? right : m, y, { align }); }
      y += 0.8;
    };
    const pair = (a, b, bold) => {
      font(a4 ? 10 : 8, bold); room(6);
      const l = pdf.splitTextToSize(String(a), W * 0.6);
      pdf.text(l, m, y + 4); pdf.text(String(b), right, y + 4, { align: 'right' }); y += 1 + l.length * 4.2;
    };
    const rule = () => { room(5); y += 2; pdf.setDrawColor(...GOLD); pdf.setLineWidth(0.55); pdf.line(m, y, right, y); y += 2; };
    const lw = a4 ? 34 : width * 0.45;
    pdf.addImage(lg.data, 'PNG', a4 ? m : (width - lw) / 2, y, lw, lw * lg.ratio); y += lw * lg.ratio + 3;
    const al = a4 ? 'left' : 'center';
    pdf.setTextColor(...NAVY); text(d.co.name, a4 ? 18 : 11, true, al); pdf.setTextColor(0);
    for (const t of [d.co.address, (d.co.phones || []).join(' / '), d.co.email, d.co.rccm && `RCCM ${d.co.rccm}`, d.co.nif && `NIF ${d.co.nif}`]) if (t) text(t, a4 ? 9 : 7, false, al);
    rule();
    pdf.setFillColor(...NAVY); pdf.roundedRect(m, y, W, a4 ? 12 : 8, 2, 2, 'F');
    pdf.setTextColor(255,255,255); font(a4 ? 15 : 9, true); pdf.text(`${d.title}  ${d.row.number}`, m + 4, y + (a4 ? 8 : 5.5)); y += a4 ? 16 : 11; pdf.setTextColor(0);
    text(`Date : ${d.date}    Statut : ${STATE[d.row.status] || d.row.status}`);
    text(`Client : ${d.client || 'Client comptoir'}${d.phone ? ' — ' + d.phone : ''}`);
    if (d.email) text(`E-mail : ${d.email}`);
    if (d.address) text(`Adresse : ${d.address}`);
    if (d.orderNumber) text(`Commande liée : ${d.orderNumber}`);
    if (d.dueDate) text(`Échéance : ${d.dueDate}`);
    rule();
    for (const l of d.lines) pair(`${l.label} (${+l.quantity} × ${money(l.unit_price)})`, money(l.line_total));
    rule();
    for (const [a, b] of d.extra) pair(a, b);
    y += 1; pdf.setFillColor(248,244,235); pdf.roundedRect(m, y, W, a4 ? 12 : 9, 2, 2, 'F'); y += 1; pair('TOTAL À PAYER', money(d.total), true); y += 2;
    const q = a4 ? 32 : Math.min(30, W * 0.6);
    room(q + 14); y += 5;
    pdf.addImage(qr, 'PNG', a4 ? m : (width - q) / 2, y, q, q); y += q + 1;
    text(verifyUrl ? 'Scannez pour vérifier ce document' : `Code de vérification : ${d.row.verify_code || 'Non disponible'}`, 7, false, al);
    if (d.notes) { y += 2; text(`Note : ${d.notes}`, 8, false); }
    text('Merci de votre confiance.', a4 ? 10 : 8, true, al);
    return y + 6;
  };
  const make = h => new jsPDF({ unit: 'mm', format: [width, h], orientation: h >= width ? 'p' : 'l' });
  const H = a4 ? 297 : Math.max(width + 1, draw(make(2000), 2000));
  const pdf = make(H); draw(pdf, H);
  return pdf.output('blob');
}

async function archive(d, blob) {
  const path = `${d.row.client_id || 'comptoir'}/${d.row.number}.pdf`;
  ok(await sb.storage.from('documents').upload(path, blob, { upsert: true, contentType: 'application/pdf' }));
  ok(await sb.from(d.kind).update({ pdf_path: path }).eq('id', d.row.id));
}

export async function openDocument(kind, id) {
  const titles = { invoices: 'Facture', receipts: 'Reçu de paiement', quotes: 'Devis' };
  const dlg = document.createElement('dialog');
  dlg.className = 'document-dialog';
  dlg.style.cssText = 'width:min(980px,96vw);max-height:94vh;border:0;border-radius:20px;padding:18px;background:#fff;color:#202638;box-shadow:0 24px 80px #1115';
  dlg.innerHTML = `<header style="display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #eee;padding-bottom:12px"><div><small style="color:#6b1830;font-weight:700;letter-spacing:.08em">AFRIC INNOVATION · DOCUMENTS</small><h2 style="margin:.25rem 0">Aperçu du ${titles[kind] || 'document'}</h2><p style="margin:0;color:#687386;font-size:13px">Vérifiez le document avant de l’imprimer, télécharger ou partager.</p></div><button type="button" id="x" aria-label="Fermer" style="border:0;border-radius:50%;width:40px;height:40px;font-size:20px">✕</button></header>
  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin:14px 0"><label style="display:grid;gap:5px;font-weight:600">Format<select id="f" style="padding:10px;border:1px solid #ddd;border-radius:10px"><option value="210">A4 professionnel</option><option value="80">Ticket thermique 80 mm</option><option value="58">Ticket thermique 58 mm</option></select></label><button class="pill" id="dl" disabled>Télécharger PDF</button><button class="pill" id="print" disabled>Imprimer</button><button class="pill" id="sh" disabled>Partager</button><button id="wa" disabled>WhatsApp</button></div>
  <p id="s" role="status" aria-live="polite" style="font-size:13px;color:#687386">Préparation de l’aperçu…</p><div style="height:min(68vh,720px);min-height:360px;background:#e9e9ec;border:1px solid #ddd;border-radius:14px;overflow:hidden" id="pbox"><iframe id="preview" title="Aperçu PDF du document" style="width:100%;height:100%;border:0;background:white"></iframe></div>`;
  document.body.append(dlg); dlg.showModal(); dlg.onclose = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); dlg.remove(); };
  const $ = s => dlg.querySelector(s); $('#x').onclick = () => dlg.close();
  let file, doc, run = 0, previewUrl = null;
  const errText = e => String(e?.message || e || 'Erreur inconnue').slice(0, 180);
  const prepare = async () => {
    const n = ++run; file = null; $('#sh').disabled = $('#dl').disabled = $('#wa').disabled = $('#print').disabled = true; $('#s').textContent = 'Génération de l’aperçu PDF…';
    try {
      const d = await load(kind, id), width = +$('#f').value, blob = await build(d, width);
      if (n !== run) return;
      file = new File([blob], `${d.row.number}${width === 210 ? '' : '-' + width + 'mm'}.pdf`, { type: 'application/pdf' });
      if (previewUrl) URL.revokeObjectURL(previewUrl); if (isNativeApp()) await renderPdf($('#pbox'), blob); else { previewUrl = URL.createObjectURL(blob); $('#preview').src = previewUrl; }
      $('#sh').disabled = $('#dl').disabled = $('#wa').disabled = $('#print').disabled = false; doc = d;
      $('#s').textContent = `${d.title} ${d.row.number} · ${d.client || 'Client comptoir'} · ${money(d.total)} — aperçu prêt.`;
      if (width === 210 && kind !== 'quotes') await archive(d, blob).then(() => $('#s').textContent += ' Copie archivée dans le cloud.').catch(() => $('#s').textContent += ' Archivage cloud indisponible.');
    } catch (e) { console.error(e); $('#s').textContent = `Préparation impossible : ${errText(e)}`; }
  };
  const download = () => { if (!file) return; saveOrShare(file, file.name).catch(e => { if (!isCancel(e)) { console.error(e); $('#s').textContent = `Enregistrement impossible : ${errText(e)}`; } }); };
  $('#dl').onclick = download;
  if (isNativeApp()) { $('#dl').textContent = 'Enregistrer / Ouvrir le PDF'; $('#print').style.display = 'none'; }
  $('#print').onclick = () => { if (isNativeApp()) return download(); const f = $('#preview'); if (f && f.contentWindow) f.contentWindow.print(); };
  $('#sh').onclick = async () => { if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: file.name }).catch(() => {}); else download(); };
  $('#wa').onclick = () => {
    let n = String(doc.phone || '').replace(/\D/g, '').replace(/^00/, ''); if (n.length === 8) n = '227' + n;
    if (n.length < 10) return $('#s').textContent = 'Numéro du client absent ou incomplet : utilisez « Partager le PDF ». ';
    const verification = PUBLIC_SITE_URL ? `${PUBLIC_SITE_URL.replace(/\/$/, '')}/verifier.html?c=${doc.row.verify_code}` : `Code de vérification : ${doc.row.verify_code || 'non disponible'}`;
    const msg = `Bonjour ${doc.client || ''}, voici votre ${doc.title.toLowerCase()} ${doc.row.number}, montant ${money(doc.total)} (${doc.co.name}). ${verification}`;
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  };
  $('#f').onchange = prepare; prepare();
}
