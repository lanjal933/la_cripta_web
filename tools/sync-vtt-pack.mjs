#!/usr/bin/env node
// Trae el pack de arte al tablero. No toca la carpeta original: copia a images/vtt lo que la web usa
// y avisa si algo del índice no está.
//   node tools/sync-vtt-pack.mjs <carpeta del vtt-pack-web>
// Para sumar mapas: agregalos al pack y a su manifest.json (con "categoria" opcional: cada una es una carpeta
// en la barra del tablero) y volvé a correr esto.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const from = process.argv[2];
if (!from) { console.error('Falta la carpeta del pack.'); process.exit(1); }
const to = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'images', 'vtt');
const manifest = JSON.parse(fs.readFileSync(path.join(from, 'manifest.json'), 'utf8'));
const problems = [];
let copied = 0, bytes = 0;

function copy(file) {
  if (!file) return;
  // El tablero solo acepta nombres en minúscula, sin espacios ni acentos
  if (!/^[a-z0-9_/-]+\.(svg|jpg|png|webp|json)$/.test(file)) return problems.push(`nombre no admitido: ${file}`);
  const src = path.join(from, file), dst = path.join(to, file);
  if (!fs.existsSync(src)) return problems.push(`falta: ${file}`);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  copied++;
  bytes += fs.statSync(src).size;
}

for (const k of ['objetos', 'suelos', 'calles', 'monstruos', 'tokensCenitales', 'npcs']) for (const x of manifest[k] || []) copy(x.archivo || x.cenital);
for (const e of manifest.edificios || []) { copy(e.interior); copy(e.techo); }
for (const p of manifest.personajes || []) copy(p.retrato);
const houses = new Set((manifest.edificios || []).map((e) => e.id));
for (const m of manifest.mapas || []) {
  copy(m.imagen);
  copy(m.datos);
  const file = path.join(from, m.datos || '');
  if (!fs.existsSync(file)) continue;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const t of data.techos || []) if (!houses.has(t.edificio)) problems.push(`${m.id}: el techo "${t.edificio}" no está en edificios`);
  if (!(data.paredes || []).length && !(data.objetos || []).some((o) => o.mov || o.vista)) problems.push(`${m.id}: no tiene paredes ni nada que estorbe`);
}
fs.mkdirSync(to, { recursive: true });
fs.copyFileSync(path.join(from, 'manifest.json'), path.join(to, 'manifest.json'));

console.log(`${(manifest.mapas || []).length} mapas, ${copied} archivos, ${(bytes / 1048576).toFixed(1)} MB en images/vtt`);
if (problems.length) console.log(`Para revisar:\n- ${problems.join('\n- ')}`);
