#!/usr/bin/env python3
"""Prépare le projet iOS généré par Capacitor pour recevoir les notifications Firebase (FCM).

Sans ce script, le plugin Push de Capacitor renvoie le jeton APNs brut sur iPhone : Firebase le refuse
(INVALID_ARGUMENT) et la fonction send-push le supprime. Le script :
  1. ajoute le pod FirebaseMessaging au Podfile (iOS 15 minimum, exigé par Firebase 12) ;
  2. initialise Firebase dans AppDelegate.swift et renvoie le jeton FCM (et non APNs) au plugin ;
  3. ajoute le mode d'arrière-plan « remote-notification » dans Info.plist.
Usage : python3 tools/ios-firebase-messaging.py ios/App   (depuis le dossier de l'application : . ou android-admin)
Idempotent : peut être relancé sans doubler les modifications.
"""
from pathlib import Path
import plistlib, re, sys

app = Path(sys.argv[1] if len(sys.argv) > 1 else "ios/App")
podfile, delegate, plist = app / "Podfile", app / "App/AppDelegate.swift", app / "App/Info.plist"
pbx = app / "App.xcodeproj/project.pbxproj"
for f in (podfile, delegate, plist, pbx):
    if not f.is_file():
        raise SystemExit(f"Fichier introuvable : {f} (lancez d'abord « npx cap add ios »).")

# 1. Podfile
t = podfile.read_text(encoding="utf-8")
if "FirebaseMessaging" not in t:
    t, n = re.subn(r"(target 'App' do\s*\n)", r"\1  pod 'FirebaseMessaging'\n", t, count=1)
    if n != 1:
        raise SystemExit("Podfile : bloc « target 'App' do » introuvable.")
t = re.sub(r"platform :ios, '1[0-4]\.0'", "platform :ios, '15.0'", t)
podfile.write_text(t, encoding="utf-8")
p = pbx.read_text(encoding="utf-8")
pbx.write_text(re.sub(r"IPHONEOS_DEPLOYMENT_TARGET = 1[0-4]\.0;", "IPHONEOS_DEPLOYMENT_TARGET = 15.0;", p), encoding="utf-8")

# 2. AppDelegate.swift
s = delegate.read_text(encoding="utf-8")
if "FirebaseApp.configure()" not in s:
    if "import Capacitor" not in s:
        raise SystemExit("AppDelegate.swift : « import Capacitor » introuvable.")
    s = s.replace("import Capacitor", "import Capacitor\nimport FirebaseCore\nimport FirebaseMessaging", 1)
    s, n = re.subn(r"(didFinishLaunchingWithOptions[^\n]*\{\n)", r"\1        FirebaseApp.configure()\n", s, count=1)
    if n != 1:
        raise SystemExit("AppDelegate.swift : didFinishLaunchingWithOptions introuvable.")
    old = "NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)"
    new = """Messaging.messaging().apnsToken = deviceToken
        Messaging.messaging().token(completion: { (token, error) in
            if let error = error {
                NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
            } else if let token = token {
                NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: token)
            }
        })"""
    if old not in s:
        raise SystemExit("AppDelegate.swift : gestionnaire didRegisterForRemoteNotifications introuvable.")
    s = s.replace(old, new, 1)
    delegate.write_text(s, encoding="utf-8")

# 3. Info.plist
d = plistlib.loads(plist.read_bytes())
modes = d.setdefault("UIBackgroundModes", [])
if "remote-notification" not in modes:
    modes.append("remote-notification")
plist.write_bytes(plistlib.dumps(d))
print("iOS prêt pour Firebase Messaging : Podfile, AppDelegate.swift, Info.plist.")
