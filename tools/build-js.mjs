#!/usr/bin/env node
// Regroupe tout le JavaScript du client en UN fichier compressé : client/assets/app.js
// (la bibliothèque Supabase, copiée dans client/assets/vendor/, y est incluse : aucune requête vers un serveur externe).
//
//   npm install                      (une seule fois : installe esbuild et Supabase)
//   node tools/build-js.mjs          régénère client/assets/app.js         ← à relancer après toute modification de client/js/
//   node tools/build-js.mjs --vendor régénère client/assets/vendor/supabase.js depuis le paquet npm
//   options de test : --stub <fichier> --out <fichier>
import { build } from 'esbuild';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const TARGET = 'es2020';
const VENDOR = path.join(ROOT, 'client/assets/vendor/supabase.js');
const size = f => { const b = readFileSync(f); return `${(b.length / 1024).toFixed(1)} Ko (${(gzipSync(b, { level: 9 }).length / 1024).toFixed(1)} Ko compressé)`; };

if (process.argv.includes('--vendor')) {
  const version = JSON.parse(readFileSync(path.join(ROOT, 'node_modules/@supabase/supabase-js/package.json'), 'utf8')).version;
  await build({ stdin: { contents: "export { createClient } from '@supabase/supabase-js';", resolveDir: ROOT }, bundle: true, minify: true, format: 'esm', target: TARGET, platform: 'browser', legalComments: 'none', outfile: VENDOR, banner: { js: `/* @supabase/supabase-js ${version} (MIT) — copie locale, reconstruite par : node tools/build-js.mjs --vendor */` } });
  console.log('vendor/supabase.js', size(VENDOR));
  process.exit(0);
}

const admin = process.argv.includes('--admin');
const app = admin ? 'admin' : 'client';
const stub = arg('--stub'), out = arg('--out') || path.join(ROOT, `${app}/assets/app.js`);
await build({
  entryPoints: [path.join(ROOT, `${app}/js/main.js`)],
  bundle: true, minify: true, format: 'esm', target: TARGET, platform: 'browser', legalComments: 'none', outfile: out,
  plugins: stub ? [{ name: 'stub', setup(b) { b.onResolve({ filter: /assets\/vendor\/supabase\.js$/ }, () => ({ path: path.resolve(stub) })); } }] : [],
  logLevel: 'warning',
});
console.log(`${app}: ${path.relative(ROOT, out)} ${size(out)}`);
