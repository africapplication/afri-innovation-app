#!/usr/bin/env python3
"""Remplace l'icône et l'écran de démarrage par défaut de Capacitor (croix bleue) par le logo AFRIC INNOVATION.

Usage (depuis la racine du dépôt, après « npx cap add android|ios ») :
    python3 tools/apply-app-icons.py <dossier-du-projet-natif> android|ios
  ex. python3 tools/apply-app-icons.py android android      |      python3 tools/apply-app-icons.py android-admin/ios/App ios
Source : tools/brand/logo-hd.png (logo haute définition), sinon client/assets/img/logo.webp.
"""
from pathlib import Path
import sys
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

def splash(w, h):
    c = Image.new("RGB", (w, h), WHITE); L = logo(); lw = int(min(w, h) * 0.46); lh = int(lw * L.height / L.width)
    c.paste(L.resize((lw, lh), Image.LANCZOS), ((w - lw) // 2, (h - lh) // 2)); return c

def android(app):
    res = Path(app) / "app/src/main/res"
    if not res.is_dir(): raise SystemExit(f"Dossier introuvable : {res} (lancez d'abord « npx cap add android »).")
    legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    fore = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
    for d, s in legacy.items():
        out = res / f"mipmap-{d}"; out.mkdir(parents=True, exist_ok=True)
        canvas(s, 0.86).save(out / "ic_launcher.png")
        rounded(canvas(s, 0.74), circle=True).save(out / "ic_launcher_round.png")
        f = canvas(fore[d], 0.52); a = Image.new("RGBA", f.size, (0, 0, 0, 0))   # avant-plan adaptatif : logo dans la zone sûre, fond transparent
        mask = f.convert("L").point(lambda v: 0 if v >= 250 else 255); a.paste(f, mask=mask); a.save(out / "ic_launcher_foreground.png")
    (res / "values").mkdir(exist_ok=True)
    (res / "values/ic_launcher_background.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFFFFF</color>\n</resources>\n', encoding="utf-8")
    n = 0
    for p in res.glob("drawable*/splash.png"): overwrite_like(p, splash); n += 1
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
