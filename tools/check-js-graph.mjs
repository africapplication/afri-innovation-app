#!/usr/bin/env node
// Vérifie les imports locaux des deux applications sans installer de dépendance.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let count = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) walk(file);
    else if (name.endsWith('.js')) yieldFile(file);
  }
}
function yieldFile(file) {
  count++;
  const source = readFileSync(file, 'utf8');
  const re = /(?:\bfrom\s*|\bimport\s*\()(['"])(\.[^'"]+)\1/g;
  for (const match of source.matchAll(re)) {
    const target = path.resolve(path.dirname(file), match[2]);
    const candidates = [target, `${target}.js`, path.join(target, 'index.js')];
    if (!candidates.some(p => { try { return statSync(p).isFile(); } catch { return false; } })) {
      failures.push(`${path.relative(root, file)} -> ${match[2]}`);
    }
  }
}
for (const app of ['client', 'admin']) walk(path.join(root, app, 'js'));
if (failures.length) {
  console.error('Imports locaux introuvables :\n' + failures.join('\n'));
  process.exit(1);
}
console.log(`OK — ${count} modules JavaScript analysés, aucun import local manquant.`);
