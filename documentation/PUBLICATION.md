# PWA et Android

## PWA
Publiez le dossier `client/` sur un hébergeur HTTPS (Netlify, Vercel, GitHub Pages).
Ajoutez cette adresse dans Supabase > Authentication > URL Configuration.
Ouvrez le site dans Chrome, puis « Installer l’application ».

## Android depuis un téléphone
Collez l’adresse publiée dans pwabuilder.com, choisissez Android et téléchargez le paquet.
Conservez précieusement la clé de signature fournie.

## Android depuis un ordinateur (Capacitor, Node 20+, Android Studio)
    npm install
    npm run android:init
    npm run android:sync
Puis ouvrez le dossier `android/` dans Android Studio et générez l’APK.
Limite : les liens reçus par e-mail (confirmation, mot de passe) ne rouvrent pas l’application Capacitor sans configuration de liens profonds.
L’application charge Supabase depuis Internet : une connexion est requise au premier lancement.
