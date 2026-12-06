const { test } = require('node:test');
const assert = require('node:assert');
const { TIERS, POOL, rollChest, picksFor } = require('../lib/chests');

// Azar determinista para que el test no sea flaky
const seeded = (seed) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

test('catálogo del cofre: solo objetos reales, con las cuatro bandas', () => {
  assert.ok(POOL.length > 100);
  assert.ok(POOL.every((i) => i.slug && i.price > 0 && ['arma', 'armadura', 'objeto', 'baratija'].includes(i.category)));
  assert.deepStrictEqual([...new Set(POOL.map((i) => i.band))].sort(), ['comun', 'muy raro', 'poco comun', 'raro']);
});

test('cada cofre tiene 8–14 objetos distintos y blines dentro de su rango', () => {
  const rng = seeded(7);
  for (let tier = 1; tier <= 6; tier++) {
    for (let n = 0; n < 200; n++) {
      const { items, blines } = rollChest(tier, rng);
      assert.ok(items.length >= 8 && items.length <= 14, `tamaño ${items.length}`);
      assert.strictEqual(new Set(items.map((i) => i.slug)).size, items.length);
      assert.ok(blines >= TIERS[tier].blines[0] && blines <= TIERS[tier].blines[1]);
    }
  }
});

test('las probabilidades están trucadas: rango I casi todo común, rango VI mucho más raro', () => {
  const rng = seeded(11);
  const share = (tier, bands) => {
    let hit = 0, total = 0;
    for (let n = 0; n < 400; n++) for (const i of rollChest(tier, rng).items) { total++; if (bands.includes(i.band)) hit++; }
    return hit / total;
  };
  assert.ok(share(1, ['comun']) > 0.6, 'rango I: mayoría común');
  assert.strictEqual(share(1, ['muy raro']), 0, 'rango I: nunca muy raro');
  assert.ok(share(6, ['raro', 'muy raro']) > 0.5, 'rango VI: mayoría rara');
  assert.ok(share(6, ['raro', 'muy raro']) > share(3, ['raro', 'muy raro']) && share(3, ['raro', 'muy raro']) > share(1, ['raro', 'muy raro']));
});

test('reparto: el montón entre los jugadores, mínimo 1 cada uno', () => {
  assert.strictEqual(picksFor(12, 4), 3);
  assert.strictEqual(picksFor(8, 12), 1);
  assert.strictEqual(picksFor(10, 1), 10);
});
