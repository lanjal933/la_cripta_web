const { test } = require('node:test');
const assert = require('node:assert/strict');
const { rollChest, CHESTS, CATALOG, slugify } = require('../lib/loot');
const { validBlinesAmount } = require('../lib/economy');

// Generador determinista para reproducir tiradas
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('cada tipo de cofre respeta su rango de blines', () => {
  for (const [type, cfg] of Object.entries(CHESTS)) {
    const rng = seeded(7);
    for (let i = 0; i < 500; i++) {
      const { blines } = rollChest(type, rng);
      assert.ok(blines >= cfg.blines[0] && blines <= cfg.blines[1], `${type}: ${blines}`);
    }
  }
});

test('el mínimo y el máximo del rango son alcanzables', () => {
  assert.equal(rollChest('menor', () => 0).blines, 20);
  assert.equal(rollChest('menor', () => 0.9999999).blines, 40);
});

test('cofre menor: un objeto mundano', () => {
  const { items } = rollChest('menor', seeded(3));
  assert.equal(items.length, 1);
  assert.equal(items[0].category, 'objetos_mundanos');
  assert.ok(CATALOG.objetos_mundanos.includes(items[0].name));
});

test('cofre grande: 2 mundanos o 1 de otra categoría', () => {
  const rng = seeded(11);
  for (let i = 0; i < 200; i++) {
    const { items } = rollChest('grande', rng);
    if (items[0].category === 'objetos_mundanos') assert.equal(items.length, 2);
    else assert.equal(items.length, 1);
  }
});

test('cofre gigante: 2 objetos distintos de todo el catálogo', () => {
  const rng = seeded(5);
  for (let i = 0; i < 200; i++) {
    const { items } = rollChest('gigante', rng);
    assert.equal(items.length, 2);
    assert.notEqual(items[0].name, items[1].name);
  }
});

test('tipo de cofre inválido', () => {
  assert.throws(() => rollChest('legendario'), /inválido/);
});

test('slug estable y sin acentos', () => {
  assert.equal(slugify('Cuerda de Cáñamo (15m)'), 'cuerda-de-canamo-15m');
  assert.equal(slugify('Brújula Caprichosa'), 'brujula-caprichosa');
});

test('montos de blines: enteros, distintos de 0 y con tope (el bot aceptaba cualquier cosa)', () => {
  assert.equal(validBlinesAmount(50), true);
  assert.equal(validBlinesAmount(-50), true);
  assert.equal(validBlinesAmount(0), false);
  assert.equal(validBlinesAmount(1.5), false);
  assert.equal(validBlinesAmount(100001), false);
  assert.equal(validBlinesAmount(8217635002), false);
  assert.equal(validBlinesAmount('50'), false);
});
