#!/usr/bin/env node
// Copia el módulo compartido de fichas (server/lib/sheet) a la web (js/character/sheet).
// El backend se despliega solo con la carpeta server/, así que la fuente vive acá y la web
// recibe una copia idéntica. Un test verifica que no se desincronicen.
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'lib', 'sheet');
const DEST = path.join(__dirname, '..', '..', 'js', 'character', 'sheet');
const FILES = ['catalog.js', 'features.js', 'feats.js', 'spells.js', 'spell-details.js', 'rules.js', 'books.js', 'world.js', 'table.js'];

fs.mkdirSync(DEST, { recursive: true });
for (const f of FILES) fs.copyFileSync(path.join(SRC, f), path.join(DEST, f));
console.log(`Copiados ${FILES.length} archivos a ${path.relative(process.cwd(), DEST) || DEST}`);
module.exports = { SRC, DEST, FILES };
