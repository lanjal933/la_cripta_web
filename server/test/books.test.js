const test = require('node:test');
const assert = require('node:assert');
const C = require('../lib/sheet/catalog');
const B = require('../lib/sheet/books');

test('cada raza, trasfondo y clase del asistente pertenece a un libro registrado', () => {
  for (const r of C.RACES) assert.ok(B.byId[B.bookOf('race', r.name)], r.name);
  for (const b of C.BACKGROUNDS) assert.ok(B.byId[B.bookOf('background', b.name)], b.name);
  for (const k of Object.keys(C.CLASSES)) assert.ok(B.byId[B.bookOf('class', k)], k);
});

test('los mapas solo nombran opciones que existen en el catálogo', () => {
  const races = new Set(C.RACES.map((r) => r.name));
  const bgs = new Set(C.BACKGROUNDS.map((b) => b.name));
  for (const k of Object.keys(B.RACE_BOOK)) assert.ok(races.has(k), `raza inexistente: ${k}`);
  for (const k of Object.keys(B.BACKGROUND_BOOK)) assert.ok(bgs.has(k), `trasfondo inexistente: ${k}`);
});

test('solo los dos SRD figuran como contenido de licencia abierta', () => {
  assert.deepStrictEqual(B.BOOKS.filter((b) => b.srd).map((b) => b.id), ['srd51', 'srd52']);
});

test('allowed respeta los libros activos', () => {
  assert.strictEqual(B.bookOf('race', 'Humano'), 'srd51');
  assert.strictEqual(B.bookOf('class', 'Artífice'), 'tasha');
  assert.strictEqual(B.bookOf('background', 'Agente de una faccion (Con Arcanos)'), 'scag');
  assert.ok(B.allowed('race', 'Humano', ['srd51']));
  assert.ok(!B.allowed('race', 'Tabaxi', ['srd51', 'srd52']));
  assert.ok(B.allowed('race', '', ['srd51']));
  assert.ok(B.allowed('race', 'Tabaxi', undefined));
});
