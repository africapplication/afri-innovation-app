#!/usr/bin/env node
// Copie firebase/google-services.json dans android/app/ du projet Android indiqué (obligatoire pour les notifications push).
//   node tools/copy-firebase.mjs android            (application client, depuis la racine)
//   node ../tools/copy-firebase.mjs android         (application admin, depuis android-admin/)
import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../firebase/google-services.json');
const dir = path.resolve(process.cwd(), process.argv[2] || 'android', 'app');
if (!existsSync(src)) { console.error('firebase/google-services.json introuvable.'); process.exit(1); }
if (!existsSync(dir)) { console.error(`Dossier ${dir} introuvable : lancez d'abord « npm run android:init ».`); process.exit(1); }
copyFileSync(src, path.join(dir, 'google-services.json'));
console.log('google-services.json copié dans', dir);
