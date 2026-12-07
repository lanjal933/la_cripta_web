const test = require('node:test');
const assert = require('node:assert');
const Feats = require('../lib/sheet/feats');
const Books = require('../lib/sheet/books');
const Catalog = require('../lib/sheet/catalog');
const Sheet = require('../lib/sheet/rules');

const race = (name) => Catalog.RACES.find((r) => r.name === name);

test('lugares de dote por clase, nivel y raza', () => {
  assert.strictEqual(Feats.featSlots(race('Humano'), 'Mago', 3), 0);
  assert.strictEqual(Feats.featSlots(race('Humano (Alternativo)'), 'Mago', 1), 1);
  assert.strictEqual(Feats.featSlots(race('Humano'), 'Guerrero', 6), 2);
  assert.strictEqual(Feats.featSlots(race("Thyn'kora"), 'Mago', 2), 2);
});

test('las dotes suben características sin pasar de 20', () => {
  const base = { FUE: 15, DES: 10, CON: 10, INT: 10, SAB: 10, CAR: 19 };
  const build = { abilities: { base }, feats: [{ id: 'asi', up: ['FUE'] }, { id: 'actor', up: ['CAR'] }, { id: 'actor', up: ['CAR'] }] };
  const out = Sheet.finalAbilities(build, null);
  assert.strictEqual(out.FUE, 17);
  assert.strictEqual(out.CAR, 20);
});

test('cada dote es de un libro que existe y un admin puede moverla', () => {
  for (const f of Feats.FEATS) assert.ok(Books.byId[f.book], f.id);
  Books.setOverrides({ 'feat:actor': 'homebrew' });
  assert.strictEqual(Books.bookOf('feat', Feats.BY_ID.actor), 'homebrew');
  Books.setOverrides({});
  assert.strictEqual(Books.bookOf('feat', Feats.BY_ID.actor), 'phb');
  assert.strictEqual(Books.bookOf('race', 'Vástago Oseo'), 'academia');
});
