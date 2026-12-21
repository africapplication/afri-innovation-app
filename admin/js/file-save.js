// Enregistrement, partage et aperçu de fichiers.
// Navigateur : lien de téléchargement + iframe. Application Android/iPhone (WebView) : ni l'un ni l'autre ne fonctionne
// pour un PDF ; on écrit le fichier dans le cache (Filesystem) puis on ouvre la feuille de partage du téléphone (Share),
// et l'aperçu est dessiné page par page avec pdf.js.
const cap = () => { try { return window.Capacitor; } catch (_) { return null; } };
export const isNativeApp = () => { try { return !!cap()?.isNativePlatform?.(); } catch (_) { return false; } };
const toBase64 = blob => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => ko(r.error); r.readAsDataURL(blob); });

export async function saveOrShare(file, title) {
  if (isNativeApp()) {
    const FS = cap().Plugins?.Filesystem, SH = cap().Plugins?.Share;
    if (!FS || !SH) throw new Error('Modules Filesystem/Share absents : recompilez l’application.');
    const w = await FS.writeFile({ path: file.name, data: await toBase64(file), directory: 'CACHE', recursive: true });
    await SH.share({ title: title || file.name, url: w.uri, dialogTitle: title || file.name });
    return 'shared';
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return 'downloaded';
}
export const isCancel = e => /cancel/i.test(String(e?.message || e || ''));

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
export async function renderPdf(box, blob) {
  if (!window.pdfjsLib) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js'; s.onload = ok; s.onerror = () => ko(new Error('Aperçu indisponible : connexion Internet requise')); document.head.append(s); });
  const lib = window.pdfjsLib;
  if (!lib.GlobalWorkerOptions.workerSrc) { const js = await (await fetch(PDFJS + 'pdf.worker.min.js')).text(); lib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([js], { type: 'text/javascript' })); }
  const pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  box.innerHTML = ''; box.style.overflow = 'auto';
  const wrap = document.createElement('div'); wrap.style.cssText = 'display:grid;gap:10px;padding:8px'; box.append(wrap);
  const cssW = Math.max(240, box.clientWidth - 16), dpr = Math.min(2, window.devicePixelRatio || 1);
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: (cssW / base.width) * dpr });
    const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    c.style.cssText = `width:${cssW}px;max-width:100%;height:auto;background:#fff;box-shadow:0 1px 6px #0003`;
    wrap.append(c); await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  }
}
