const { test } = require('node:test');
const assert = require('node:assert');
const { TIERS, POOL, rollChest, picksForLevel, resolveWishes, draftTurns, currentTurn } = require('../lib/chests');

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

test('cupo por nivel: 1-4 → 1 objeto, 5-8 → 2, 9 en adelante → 3', () => {
  assert.deepStrictEqual([1, 4, 5, 8, 9, 12, 20].map(picksForLevel), [1, 1, 2, 2, 3, 3, 3]);
});

test('blines por rango según la tabla de La Cripta', () => {
  assert.deepStrictEqual(Object.values(TIERS).map((t) => t.blines), [[20, 60], [40, 100], [60, 160], [80, 220], [100, 280], [120, 360]]);
});

test('el montón alcanza para el cupo de todos', () => {
  const { items } = rollChest(3, seeded(5), POOL, 30);
  assert.ok(items.length >= 30);
});

test('tiradas: gana el d20 más alto, respeta el cupo y los empates se repiten', () => {
  const pool = [{ slug: 'a', name: 'A' }, { slug: 'b', name: 'B' }, { slug: 'c', name: 'C' }];
  const ch = (id, picks, wishes) => ({ characterId: id, name: id, picks, wishes });
  const chars = [ch('x', 1, ['a', 'b']), ch('y', 1, ['a'])];
  // x saca 15 e y saca 10 en 'a'; luego x ya no tiene cupo para 'b'
  const rolls = [15, 10];
  const r = resolveWishes(pool, chars, () => rolls.shift() ?? 1);
  assert.deepStrictEqual(r.assignments, [{ slug: 'a', characterId: 'x' }]);
  // empate 12-12 → se vuelve a tirar solo entre los empatados
  const seq = [12, 12, 3, 18];
  const t = resolveWishes([{ slug: 'a', name: 'A' }], [ch('x', 1, ['a']), ch('y', 1, ['a'])], () => seq.shift());
  assert.strictEqual(t.assignments[0].characterId, 'y');
  assert.strictEqual(t.log[0].rounds.length, 2);
  // nadie lo pidió → nadie se lo lleva
  assert.deepStrictEqual(resolveWishes(pool, [ch('x', 2, [])], () => 10).assignments, []);
});

test('orden de elección: cada personaje aparece tantas veces como su cupo', () => {
  const chars = [{ characterId: 'a', picks: 3 }, { characterId: 'b', picks: 1 }, { characterId: 'c', picks: 2 }];
  const turns = draftTurns(chars, () => 0);
  assert.strictEqual(turns.length, 6);
  assert.deepStrictEqual(['a', 'b', 'c'].map((id) => turns.filter((t) => t === id).length), [3, 1, 2]);
});

test('a todos les toca al menos 1: el turno extra se cede si no alcanzan los objetos', () => {
  const pool = ['x', 'y', 'z'].map((slug) => ({ slug, name: slug, takenBy: null }));
  const chars = [
    { characterId: 'a', picks: 3, took: [] }, { characterId: 'b', picks: 1, took: [] }, { characterId: 'c', picks: 1, took: [] }
  ];
  const r = { pool, characters: chars, draft: { turns: ['a', 'a', 'a', 'b', 'c'], index: 0 } };
  // a elige primero: queda 2 objetos y 2 sin nada (b, c) → su segundo turno se cede y pasa a b
  pool[0].takenBy = 'a'; chars[0].took.push('x');
  assert.strictEqual(currentTurn(r).characterId, 'b');
  pool[1].takenBy = 'b'; chars[1].took.push('y');
  assert.strictEqual(currentTurn(r).characterId, 'c');
  pool[2].takenBy = 'c'; chars[2].took.push('z');
  assert.strictEqual(currentTurn(r).characterId, null);
});

test('si sobran objetos, los turnos extra se usan', () => {
  const pool = ['x', 'y', 'z', 'w'].map((slug) => ({ slug, name: slug, takenBy: null }));
  const chars = [{ characterId: 'a', picks: 2, took: [] }, { characterId: 'b', picks: 1, took: [] }];
  const r = { pool, characters: chars, draft: { turns: ['a', 'a', 'b'], index: 0 } };
  pool[0].takenBy = 'a'; chars[0].took.push('x');
  assert.strictEqual(currentTurn(r).characterId, 'a');   // quedan 3, solo b sin nada
});

test('baúl de boost: 10 objetos con la rareza del rango V, elige 4, 400 blines y 5 XP', () => {
  const { BOOST } = require('../lib/chests');
  assert.deepStrictEqual([BOOST.tier, BOOST.poolSize, BOOST.picks, BOOST.blines, BOOST.xp], [5, 10, 4, 400, 5]);
  const { items } = rollChest(BOOST.tier, seeded(3), POOL, 0, BOOST.poolSize);
  assert.strictEqual(items.length, 10);
  assert.strictEqual(new Set(items.map((i) => i.slug)).size, 10);
});
