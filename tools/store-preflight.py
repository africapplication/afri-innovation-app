#!/usr/bin/env python3
"""Read-only preflight checks for AFRIC INNOVATION store packaging."""
from pathlib import Path
import json, sys

ROOT = Path(__file__).resolve().parents[1]
errors, warnings = [], []

def require(path, label):
    if not (ROOT / path).is_file():
        errors.append(f"MANQUANT : {label} ({path})")

for p, label in [
    ("package.json", "package principal"),
    ("package-lock.json", "verrou npm"),
    ("capacitor.config.json", "configuration Capacitor client"),
    ("android-admin/package.json", "package admin"),
    ("android-admin/capacitor.config.json", "configuration Capacitor admin"),
    (".github/workflows/android.yml", "workflow Android"),
    (".github/workflows/ios.yml", "workflow iOS"),
    ("client/index.html", "entrée client"),
    ("admin/index.html", "entrée administration"),
    ("firebase/google-services.json", "configuration Firebase Android"),
    ("documentation/POLITIQUE-CONFIDENTIALITE-A-PUBLIER.md", "modèle de politique de confidentialité"),
]:
    require(p, label)

try:
    manifest = json.loads((ROOT / "client/manifest.webmanifest").read_text(encoding="utf-8"))
    for icon in manifest.get("icons", []):
        require("client/" + icon["src"], "icône PWA " + icon["src"])
except Exception as exc:
    errors.append(f"Manifest PWA invalide : {exc}")

pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
if "@capacitor/core" not in pkg.get("dependencies", {}):
    errors.append("Dépendance @capacitor/core absente.")
if not (ROOT / "admin/assets/css/admin-consolidated.css").is_file():
    errors.append("CSS compilé admin absent.")
if not (ROOT / "client/assets/css/app-consolidated.css").is_file():
    errors.append("CSS compilé client absent.")

# Store approval requirements that need business/account-owner decisions.
profile = (ROOT / "client/js/pages/profile.js").read_text(encoding="utf-8", errors="ignore")
sql_delete = ROOT / "database/v29_suppression_compte_client.sql"
if "delete_my_account" not in profile or not sql_delete.is_file():
    warnings.append("Suppression de compte client : vérifier le parcours intégré et appliquer la migration v29 dans Supabase avant les tests.")
else:
    print("OK - Parcours de suppression client intégré ; migration v29 présente (exécution Supabase à confirmer).")
warnings.append("Politique de confidentialité : le modèle doit être complété, publié sur une URL HTTPS et refléter exactement les données réellement collectées.")
warnings.append("iOS : certificats, profils de provisioning avec capacité Push, équipe Apple, deux configurations Firebase iOS/APNs, icônes et captures restent à fournir et tester.")
warnings.append("Android : keystore, secrets Play Console, fiche, captures et formulaire Sécurité des données restent à fournir et tester.")
warnings.append("Tests réels : aucune compilation signée ni soumission aux stores n'est effectuée par ce contrôle statique.")

print("AFRIC INNOVATION — CONTRÔLE PRÉPUBLICATION")
print(f"Erreurs bloquantes de structure : {len(errors)}")
for item in errors: print("ERREUR -", item)
print(f"Points à traiter avant publication : {len(warnings)}")
for item in warnings: print("À FAIRE -", item)
sys.exit(1 if errors else 0)
