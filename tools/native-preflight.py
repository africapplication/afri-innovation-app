#!/usr/bin/env python3
"""Validate native app identifiers and Firebase Android configuration."""
from pathlib import Path
import json, sys
ROOT = Path(__file__).resolve().parents[1]
errors, notes = [], []
apps = {
    "client": {"bundle": "com.africinnovation.app", "config": "capacitor.config.json"},
    "admin": {"bundle": "com.africinnovation.admin", "config": "android-admin/capacitor.config.json"},
}
for name, spec in apps.items():
    try:
        data = json.loads((ROOT / spec["config"]).read_text(encoding="utf-8"))
        if data.get("appId") != spec["bundle"]:
            errors.append(f"{name}: appId Capacitor inattendu ({data.get('appId')!r}).")
    except Exception as exc:
        errors.append(f"{name}: configuration Capacitor illisible : {exc}")
try:
    firebase = json.loads((ROOT / "firebase/google-services.json").read_text(encoding="utf-8"))
    packages = {c.get("client_info", {}).get("android_client_info", {}).get("package_name") for c in firebase.get("client", [])}
    for name, spec in apps.items():
        if spec["bundle"] not in packages:
            errors.append(f"Firebase Android : client {spec['bundle']} absent du google-services.json.")
except Exception as exc:
    errors.append(f"Configuration Firebase Android invalide : {exc}")
for name, path in [("client", "package.json"), ("admin", "android-admin/package.json")]:
    try:
        pkg = json.loads((ROOT / path).read_text(encoding="utf-8"))
        deps = pkg.get("dependencies", {})
        for dep in ("@capacitor/core", "@capacitor/android", "@capacitor/push-notifications"):
            if dep not in deps:
                errors.append(f"{name}: dépendance native absente : {dep}.")
    except Exception as exc:
        errors.append(f"{name}: package.json illisible : {exc}")
for name, path in [("client", "capacitor.config.json"), ("admin", "android-admin/capacitor.config.json")]:
    opts = json.loads((ROOT / path).read_text(encoding="utf-8")).get("plugins", {}).get("PushNotifications", {}).get("presentationOptions", [])
    if "sound" not in opts:
        errors.append(f"{name}: presentationOptions sans « sound » (son standard iPhone au premier plan).")
if not (ROOT / "tools/ios-firebase-messaging.py").is_file():
    errors.append("tools/ios-firebase-messaging.py absent : sur iPhone, Firebase refuserait le jeton APNs brut.")
if errors:
    print("CONTRÔLE NATIF — ÉCHEC")
    for e in errors: print("ERREUR -", e)
    sys.exit(1)
print("CONTRÔLE NATIF — OK")
print("Deux Bundle IDs Capacitor concordent avec les deux clients Firebase Android.")
print("Les dépendances Capacitor Push sont déclarées pour les deux applications.")
print("À fournir séparément : plist Firebase iOS, APNs, certificats/profils Apple et keystore Android.")
