#!/usr/bin/env python3
"""Build safe, ordered CSS bundles for AFRIC INNOVATION.

This script concatenates only stylesheets explicitly loaded by each app's index.html
in the V11 baseline order. It does not purge selectors, deduplicate declarations,
rewrite CSS, or delete source files. Run from the project root:
    python3 tools/build-css-consolidated.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCES = {
    "client": [
        "bundle.css", "boutique-2027.css", "v24.css",
    ],
    "admin": [
        "fonts.css", "tokens.css", "admin.css", "design.css", "anim.css",
        "ux.css", "guide.css", "nova.css", "v20.css", "v23.css", "notif.css",
        "v1.css", "compact.css", "produits.css", "v24.css", "v25.css", "v28.css",
    ],
}

for app, names in SOURCES.items():
    css_dir = ROOT / app / "assets" / "css"
    chunks = []
    for name in names:
        source = css_dir / name
        if not source.is_file():
            raise SystemExit(f"Source CSS introuvable : {source}")
        chunks.append(f"/* SOURCE: {name} — ordre V11 conservé */\n" + source.read_text(encoding="utf-8"))
    output = css_dir / ("app-consolidated.css" if app == "client" else "admin-consolidated.css")
    output.write_text("\n\n".join(chunks).rstrip() + "\n", encoding="utf-8")
    print(f"{app}: {len(names)} feuilles -> {output.relative_to(ROOT)} ({output.stat().st_size} octets)")
