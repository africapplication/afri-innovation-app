import { sb } from './supabase.js';
import { userErr } from './auth.js';
import { alertBox } from './dialogs.js';
export const BUCKET = 'public-media';
export const publicUrl = path => path ? (/^https?:/.test(path) ? path : sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl) : '';
// Compression WebP côté appareil : 900 px max (largeur ou hauteur), qualité 80 %. Règle unique pour toute l'administration
// (produits, réalisations, services, publications) : photos légères pour la boutique et la galerie sur réseau mobile.
export const IMAGE_MAX_SIDE = 900, IMAGE_QUALITY = 0.8;
// Lit l'image même si createImageBitmap échoue (certains navigateurs mobiles) : repli par <img>.
async function decodeImage(file) {
  try { return await createImageBitmap(file); } catch (e) { /* repli */ }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight, draw: ctx => ctx, img, close() {} };
  } catch (e) {
    throw userErr('Cette photo ne peut pas être lue (format non pris en charge, par exemple HEIC). Choisissez une photo JPG ou PNG, ou réglez l’appareil photo sur « Le plus compatible ».');
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
export async function compressImage(file) {
  if (!file || !file.type.startsWith('image/')) throw userErr('Sélectionnez uniquement des fichiers image.');
  if (file.size > 15 * 1024 * 1024) throw userErr('Chaque image doit peser moins de 15 Mo avant compression.');
  const bitmap = await decodeImage(file), source = bitmap.img || bitmap, scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d', { alpha: false }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(source, 0, 0, canvas.width, canvas.height); bitmap.close?.();
  const encode = (type, q) => new Promise(res => canvas.toBlob(b => res(b), type, q));
  let blob = await encode('image/webp', IMAGE_QUALITY);
  // Safari / certaines vues web ne produisent pas de WebP : elles renvoient du PNG (lourd). On prend alors du JPEG.
  if (!blob || blob.type !== 'image/webp') blob = await encode('image/jpeg', 0.82);
  if (!blob) throw userErr('Compression image impossible.');
  if (blob.size > 3 * 1024 * 1024) throw userErr('Une image dépasse 3 Mo après compression.');
  return blob;
}
// Explique en français pourquoi un envoi de photo a échoué (utilisé par la page Produits).
export function explainUploadError(e) {
  if (e && e.user) return e.message;
  const raw = String((e && (e.message || e.error_description)) || e || ''), m = raw.toLowerCase(), code = String((e && (e.statusCode || e.status || e.code)) || '');
  if (m.includes('bucket not found')) return 'Le dossier de photos « public-media » n’existe pas. Exécutez database/PRODUITS-REFONTE.sql dans Supabase (SQL Editor).';
  if (m.includes('row-level security') || m.includes('violates row') || m.includes('unauthorized') || code === '403') return 'Envoi refusé par Supabase : ce compte n’a pas le droit d’ajouter des photos produit, ou les règles du dossier de photos sont absentes. Exécutez database/PRODUITS-REFONTE.sql dans Supabase.';
  if (m.includes('mime') || m.includes('not supported')) return 'Format refusé par le dossier de photos (JPG, PNG ou WebP uniquement).';
  if (m.includes('exceeded') || m.includes('too large') || m.includes('payload') || code === '413') return 'La photo est trop lourde pour le dossier (3 Mo maximum).';
  if (m.includes('jwt') || m.includes('expired') || code === '401') return 'Votre session a expiré : reconnectez-vous puis réessayez.';
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed')) return 'Connexion interrompue pendant l’envoi. Vérifiez le réseau puis touchez « Réessayer ».';
  return 'Envoi impossible : ' + raw;
}
export async function uploadImages(folder, files, max = 8) {
  const paths = [];
  try {
    for (const file of [...(files || [])].filter(f => f && f.size).slice(0, max)) {
      const blob = await compressImage(file), path = `${folder}/${Date.now()}-${crypto.randomUUID()}.webp`;
      const up = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
      if (up.error) throw up.error; paths.push(path);
    }
    return paths;
  } catch (e) { if (paths.length) await sb.storage.from(BUCKET).remove(paths); throw e; }
}
// Vérifie que la photo est réellement lisible par le public (bucket public-media public) ; prévient sinon.
export const isPublic = path => new Promise(res => { if (!path) return res(true); const i = new Image(), t = setTimeout(() => res(false), 12000); i.onload = () => { clearTimeout(t); res(true); }; i.onerror = () => { clearTimeout(t); res(false); }; i.src = publicUrl(path) + '?v=' + Date.now(); });
export async function warnIfPrivate(path) {
  if (await isPublic(path)) return true;
  alertBox('La photo est enregistrée, mais elle n’est pas accessible publiquement : l’application client ne pourra pas l’afficher.\n\nDans Supabase, exécutez le fichier database/v10_9_3_fix_public_media.sql (SQL Editor) pour rendre le bucket public-media public.');
  return false;
}

// Sélecteur de photos fiable dans les fenêtres (<dialog>) : le champ fichier est créé hors de la fenêtre, déclenché par le toucher,
// et chaque photo est copiée en mémoire dès la sélection (évite les fichiers illisibles du cloud sur Android).
// onStatus(texte) : messages visibles pendant la lecture. Le champ n'est jamais retiré tant qu'aucune photo n'est choisie.
let lastInput = null;
export function pickImages(max = 8, onStatus = () => {}) {
  return new Promise(resolve => {
    lastInput?.remove();
    const input = lastInput = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.multiple = max > 1;
    input.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;width:1px;height:1px';
    // Dans une fenêtre modale (<dialog>), le reste de la page est inactif : le champ fichier doit être DANS la fenêtre ouverte.
    ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(input);
    let busy = false;
    const read = async () => {
      if (busy) return; busy = true;
      const list = [...input.files].slice(0, max), files = [], errors = [];
      if (!list.length) { busy = false; return; }
      onStatus(`Lecture de ${list.length} photo(s)…`);
      for (const f of list) {
        try {
          if (!f || !f.size) throw new Error('fichier vide (0 Ko)');
          const buf = await f.arrayBuffer(); if (!buf.byteLength) throw new Error('fichier illisible');
          files.push(new File([buf], f.name || 'photo.jpg', { type: f.type || 'image/jpeg' }));
        } catch (e) { errors.push(`${(f && f.name) || 'photo'} : ${e && e.message ? e.message : 'illisible'}`); }
      }
      input.remove(); if (lastInput === input) lastInput = null;
      resolve({ files, rejected: errors.length, errors });
    };
    input.addEventListener('change', read); input.addEventListener('input', read);
    input.click();
  });
}

// Sélecteur par toucher DIRECT : le bouton est un <label> qui contient le vrai champ fichier (transparent, par-dessus le bouton).
// Aucun input.click() programmatique : fonctionne dans « Aperçu » et dans les vues web intégrées qui ignorent ce clic.
export function bindPicker(el, max, onStatus, handler) {
  const input = el && el.querySelector('input[type=file]'); if (!input) return;
  input.addEventListener('change', async () => {
    const list = [...(input.files || [])].slice(0, max), files = [], errors = [];
    if (!list.length) { onStatus('Aucune photo transmise à la page.'); return; }
    onStatus(`Lecture de ${list.length} photo(s)…`);
    for (const f of list) {
      try {
        if (!f || !f.size) throw new Error('fichier vide (0 Ko)');
        const buf = await f.arrayBuffer(); if (!buf.byteLength) throw new Error('fichier illisible');
        files.push(new File([buf], f.name || 'photo.jpg', { type: f.type || 'image/jpeg' }));
      } catch (e) { errors.push(`${(f && f.name) || 'photo'} : ${e && e.message ? e.message : 'illisible'}`); }
    }
    try { input.value = ''; } catch (e) {}
    await handler({ files, rejected: errors.length, errors });
  });
}
export const photoPreview = files => files.map(f => `<div class="product-preview-item"><img src="${URL.createObjectURL(f)}" alt=""><small>${String(f.name).replace(/[<>&"]/g, '')}</small></div>`).join('');
