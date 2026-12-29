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

test('cada conjuro pertenece a un libro y se apaga con él', () => {
  const SP = require('../lib/sheet/spells');
  for (const s of SP.SPELLS) assert.ok(B.byId[B.bookOf('spell', s)], s.id);
  assert.strictEqual(B.bookOf('spell', 'fireball'), 'srd51');
  assert.ok(B.allowed('spell', SP.BY_ID.fireball, ['srd51']));
  assert.ok(!B.allowed('spell', SP.BY_ID.fireball, ['phb']));
  // Un conjuro de otro libro (homebrew u oficial) se marca con `book`
  const ajeno = { id: 'conjuro-de-prueba', book: 'xanathar' };
  assert.strictEqual(B.bookOf('spell', ajeno), 'xanathar');
  assert.ok(!B.allowed('spell', ajeno, ['srd51', 'srd52']));
  assert.ok(B.allowed('spell', ajeno, ['xanathar']));
});

test('conjuros de otros libros: con clase, sin ids repetidos y apagables', () => {
  const SP = require('../lib/sheet/spells');
  const extra = SP.SPELLS.filter((s) => s.book);
  assert.strictEqual(extra.length, 180);
  assert.strictEqual(new Set(SP.SPELLS.map((s) => s.id)).size, SP.SPELLS.length);
  for (const s of extra) {
    assert.ok(['phb', 'xanathar', 'tasha', 'spelljammer', 'strixhaven', 'wildemount'].includes(s.book) && s.classes.length && s.classes.every(Boolean) && s.text, s.id);
    assert.ok(!B.allowed('spell', s, ['srd51']), s.id);
  }
});

test('razas de otros libros: ficha completa y apagables', () => {
  const S = require('../lib/sheet/rules');
  for (const name of ['Búhonido', 'Forjado de guerra', 'Híbrido símico', 'Kalashtar', 'Kender', 'Leonino', 'Loxodonte', 'Thri-kreen']) {
    assert.ok(S.findRace(name), name);
    assert.strictEqual(B.bookOf('race', name), ({ 'Búhonido': 'strixhaven', 'Thri-kreen': 'spelljammer' })[name] || 'otros', name);
    assert.deepStrictEqual(S.parseSkillGrant(S.findRace(name).skills).unknown, [], name);
  }
});

test('listas ampliadas de Tasha: el bardo suma Orden imperiosa, marcada como opcional', () => {
  const rules = require('../lib/sheet/rules');
  const spells = require('../lib/sheet/spells');
  assert.equal(rules.classSpells('Bardo').find((s) => s.id === 'command').optional, 'tasha');
  assert.equal(rules.classSpells('Clerigo').find((s) => s.id === 'command').optional, undefined);
  for (const [cls, ids] of Object.entries(spells.TASHA_LISTS)) {
    for (const id of ids) assert.ok(spells.BY_ID[id] && !spells.BY_ID[id].classes.includes(cls), cls + ': ' + id);
  }
});

test('libros nuevos (DM, Wildemount, Spelljammer, Strixhaven, Gigantes): todo cargado y apagable', () => {
  const rules = require('../lib/sheet/rules');
  const Fe = require('../lib/sheet/features');
  const Ft = require('../lib/sheet/feats');
  for (const name of ["Dracónido Rapaz","Dracónido Sangredraco","Elfo pálido","Mediano Lotusden"]) {
    assert.ok(rules.findRace(name), name);
    assert.strictEqual(B.bookOf('race', name), 'wildemount');
  }
  for (const name of ["Oriundo del Espacio Salvaje","Estudiante de Lorehold","Estudiante de Prismari","Estudiante de Quandrix","Estudiante de Silverquill","Estudiante de Witherbloom","Sonriente (Grinner)","Agente Volstrucker","Criado entre gigantes","Tallador de runas"]) {
    const bg = C.BACKGROUNDS.find((b) => b.name === name);
    assert.strictEqual(rules.parseSkillGrant(bg.skills).fixed.length, 2, name);
    assert.ok(C.BACKGROUND_FEATURES[name], name);
    assert.ok(!B.allowed('background', name, ['srd51']), name);
  }
  for (const id of ["muerte","rompejuramentos","eco","cronurgia","graviturgia","gigante"]) assert.ok(Fe.SUBCLASSES[id].features.length && B.byId[Fe.SUBCLASSES[id].book], id);
  for (const f of Ft.FEATS) assert.ok(B.byId[f.book], f.id);
  assert.strictEqual(new Set(Ft.FEATS.map((f) => f.id)).size, Ft.FEATS.length);
});
