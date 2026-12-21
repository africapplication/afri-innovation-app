#!/usr/bin/env python3
"""Remplace l'icône et l'écran de démarrage par défaut de Capacitor (croix bleue) par le logo AFRIC INNOVATION.

Usage (depuis la racine du dépôt, après « npx cap add android|ios ») :
    python3 tools/apply-app-icons.py <dossier-du-projet-natif> android|ios
  ex. python3 tools/apply-app-icons.py android android      |      python3 tools/apply-app-icons.py android-admin/ios/App ios
Source : tools/brand/logo-hd.png (logo haute définition), sinon client/assets/img/logo.webp.
"""
from pathlib import Path
import re, sys
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "tools/brand/logo-hd.png"   # logo haute définition ; repli sur le logo de l application si absent
if not SRC.is_file(): SRC = ROOT / "client/assets/img/logo.webp"
WHITE = (255, 255, 255)

def logo():
    im = Image.open(SRC).convert("RGB")
    px = im.load()
    for y in range(im.height):          # fond presque blanc -> blanc pur (bords propres)
        for x in range(im.width):
            r, g, b = px[x, y]
            if r > 238 and g > 238 and b > 238: px[x, y] = WHITE
    return im

def canvas(size, frac, bg=WHITE):
    """Carré size×size, fond uni, logo centré occupant `frac` de la largeur."""
    L = logo(); w = int(size * frac); h = int(w * L.height / L.width)
    if h > size * frac: h = int(size * frac); w = int(h * L.width / L.height)
    c = Image.new("RGB", (size, size), bg)
    c.paste(L.resize((w, h), Image.LANCZOS), ((size - w) // 2, (size - h) // 2))
    return c

def rounded(img, circle=False):
    s = img.size[0]; m = Image.new("L", (s * 4, s * 4), 0); d = ImageDraw.Draw(m)
    if circle: d.ellipse((0, 0, s * 4 - 1, s * 4 - 1), fill=255)
    else: d.rounded_rectangle((0, 0, s * 4 - 1, s * 4 - 1), radius=s * 4 // 5, fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0)); out.paste(img, mask=m.resize(img.size, Image.LANCZOS)); return out

def overwrite_like(path, make):
    """Réécrit un fichier existant (même taille) ; ne crée rien s'il n'existe pas."""
    with Image.open(path) as old: w, h = old.size
    make(w, h).save(path)

NIGHT = (16, 29, 53)

def tile(side, logo_frac=0.84):
    """Carré blanc arrondi contenant le logo (transparent autour)."""
    L = logo(); lw = int(side * logo_frac); lh = int(lw * L.height / L.width)
    t = Image.new("RGB", (side, side), WHITE); t.paste(L.resize((lw, lh), Image.LANCZOS), ((side - lw) // 2, (side - lh) // 2))
    m = Image.new("L", (side * 4, side * 4), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, side * 4 - 1, side * 4 - 1), radius=side * 4 * 22 // 100, fill=255)
    out = Image.new("RGBA", (side, side), (0, 0, 0, 0)); out.paste(t, mask=m.resize((side, side), Image.LANCZOS)); return out

def splash(w, h):
    """Écran de démarrage : fond bleu nuit, logo dans un carré blanc arrondi (identique à l'écran de l'application)."""
    c = Image.new("RGB", (w, h), NIGHT); side = int(min(w, h) * 0.34); tl = tile(side)
    c.paste(tl, ((w - side) // 2, (h - side) // 2), tl); return c

def splash_icon():
    """Android 12+ : icône de démarrage (le système la découpe dans un cercle : le carré reste dans la zone visible)."""
    c = Image.new("RGBA", (960, 960), (0, 0, 0, 0)); tl = tile(400); c.paste(tl, (280, 280), tl); return c

def notif_icon(size):
    """Petite icône de notification Android : silhouette blanche sur fond transparent (Android refuse les icônes en couleur :
    elles s'afficheraient en carré blanc). On garde la carte de l'Afrique du logo (pixels verts de l'écran)."""
    L = logo(); W, H = L.size; px = L.load()
    mask = Image.new("L", (W, H), 0); mp = mask.load()
    for y in range(int(H * 0.15), int(H * 0.76)):
        for x in range(int(W * 0.40), W):
            r, g, b = px[x, y]
            if g > 110 and r < 90 and b < 120: mp[x, y] = 255
    box = mask.getbbox()
    if not box: raise SystemExit("Carte de l'Afrique introuvable dans le logo.")
    m = mask.crop(box); pad = max(1, round(size * 0.08)); inner = size - 2 * pad
    k = min(inner / m.width, inner / m.height); w, h = max(1, round(m.width * k)), max(1, round(m.height * k))
    a = Image.new("L", (size, size), 0); a.paste(m.resize((w, h), Image.LANCZOS), ((size - w) // 2, (size - h) // 2))
    out = Image.new("RGBA", (size, size), (255, 255, 255, 0)); out.putalpha(a); return out

def android(app):
    res = Path(app) / "app/src/main/res"
    if not res.is_dir(): raise SystemExit(f"Dossier introuvable : {res} (lancez d'abord « npx cap add android »).")
    legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    fore = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
    for d, s in legacy.items():
        out = res / f"mipmap-{d}"; out.mkdir(parents=True, exist_ok=True)
        canvas(s, 0.86).save(out / "ic_launcher.png")
        rounded(canvas(s, 0.74), circle=True).save(out / "ic_launcher_round.png")
        f = canvas(fore[d], 0.60); a = Image.new("RGBA", f.size, (0, 0, 0, 0))   # avant-plan adaptatif : logo dans la zone sûre, fond transparent
        mask = f.convert("L").point(lambda v: 0 if v >= 250 else 255); a.paste(f, mask=mask); a.save(out / "ic_launcher_foreground.png")
    (res / "values").mkdir(exist_ok=True)
    (res / "values/ic_launcher_background.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n', encoding="utf-8")
    for d, s in {"mdpi": 24, "hdpi": 36, "xhdpi": 48, "xxhdpi": 72, "xxxhdpi": 96}.items():
        out = res / f"drawable-{d}"; out.mkdir(exist_ok=True); notif_icon(s).save(out / "ic_stat_afric.png")
    (res / "values/afric_colors.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="afric_notification_accent">#C5A46D</color>\n</resources>\n', encoding="utf-8")
    manifest = res.parent / "AndroidManifest.xml"
    if manifest.is_file():
        mt = manifest.read_text(encoding="utf-8")
        if "default_notification_icon" not in mt and "</application>" in mt:
            meta = '    <meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@drawable/ic_stat_afric" />\n    <meta-data android:name="com.google.firebase.messaging.default_notification_color" android:resource="@color/afric_notification_accent" />\n'
            manifest.write_text(mt.replace("</application>", meta + "    </application>", 1), encoding="utf-8")
    n = 0
    for p in res.glob("drawable*/splash.png"): overwrite_like(p, splash); n += 1
    (res / "drawable-nodpi").mkdir(exist_ok=True); splash_icon().save(res / "drawable-nodpi/splash_icon.png")
    styles = res / "values/styles.xml"
    if styles.is_file():
        s = styles.read_text(encoding="utf-8"); m = re.search(r'(<style name="AppTheme\.NoActionBarLaunch"[^>]*parent="[^"]*SplashScreen[^"]*"[^>]*>)(.*?)(</style>)', s, re.S)
        if m and "windowSplashScreenBackground" not in m.group(2):
            add = '\n        <item name="windowSplashScreenBackground">#101D35</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>\n    '
            s = s[:m.end(2)] + add + s[m.end(2):]; styles.write_text(s, encoding="utf-8")
        elif not m: print("Attention : style de lancement non reconnu, écran de démarrage Android 12 inchangé.")
    print(f"Android : icônes (5 densités) et {n} écran(s) de démarrage remplacés par le logo AFRIC INNOVATION.")

def ios(app):
    assets = Path(app) / "App/Assets.xcassets"
    icon = assets / "AppIcon.appiconset"
    if not icon.is_dir(): raise SystemExit(f"Dossier introuvable : {icon} (lancez d'abord « npx cap add ios »).")
    done = 0
    for p in icon.glob("*.png"): canvas(1024, 0.86).save(p); done += 1   # iOS : 1024×1024 sans transparence
    for p in (assets / "Splash.imageset").glob("*.png"): overwrite_like(p, splash); done += 1
    print(f"iOS : {done} image(s) (icône et démarrage) remplacée(s) par le logo AFRIC INNOVATION.")

if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[2] not in ("android", "ios"): raise SystemExit(__doc__)
    (android if sys.argv[2] == "android" else ios)(sys.argv[1])
