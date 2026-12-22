const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../lib/season1Data');
const live = require('../lib/marketLive');
const { runWeeklyMarket } = require('../lib/marketWeekly');
const { slugify, CATALOG, rollChest } = require('../lib/loot');
const market = require('../data/market-seed.json');
const { isZiidov } = require('../lib/marketSeed');

test('pociones: datos completos y sin repetir', () => {
  assert.ok(d.potions.length >= 8);
  assert.equal(new Set(d.potions.map((p) => p.id)).size, d.potions.length);
  assert.equal(new Set(d.potions.map((p) => slugify(p.name))).size, d.potions.length);
  for (const p of d.potions) {
    assert.ok(Number.isInteger(p.price) && p.price > 0, p.name);
    assert.ok(p.description.length > 30, `${p.name} necesita descripción`);
    assert.ok(d.RARITIES.includes(p.rarity), p.name);
  }
  const shop = new Set(market.items.map((i) => slugify(i.name)));
  for (const p of d.potions) assert.ok(!shop.has(slugify(p.name)), `${p.name} ya está en la tienda vieja`);
});

test('cofres: las pociones de los cofres son las mismas de la tienda (mismo slug)', () => {
  assert.deepEqual(CATALOG.pocion.map(slugify).sort(), d.potions.map((p) => slugify(p.name)).sort());
  const salio = new Set();
  for (let s = 1; s < 400; s++) {
    let i = s; const rng = () => (i = (i * 16807) % 2147483647) / 2147483647;
    for (const t of ['mediano', 'grande', 'gigante']) for (const it of rollChest(t, rng).items) if (it.category === 'pocion') salio.add(it.slug);
  }
  assert.ok(salio.size > 0, 'las pociones tienen que poder salir de un cofre');
});

test('Ziidov: ni en la tienda que se carga ni en los cofres', () => {
  assert.equal(market.items.filter(isZiidov).length, 3); // siguen en el JSON viejo, pero marketSeed los saltea
  for (const names of Object.values(CATALOG)) for (const n of names) assert.ok(!/ziidov/i.test(n), n);
});

test('mercado vivo: razón de la transacción → objeto y tipo', () => {
  assert.deepEqual(live.parseTradeReason('Compra en el Mercado: Daga ×3'), { kind: 'bought', name: 'Daga' });
  assert.deepEqual(live.parseTradeReason('Venta a Mercaderes de Avarus: Hacha de Mano (20% del valor, arancel 80)'), { kind: 'sold', name: 'Hacha de Mano' });
  assert.deepEqual(live.parseTradeReason('Venta a Gremio X: Cuerda'), { kind: 'sold', name: 'Cuerda' });
  assert.equal(live.parseTradeReason('Taller General: Daga'), null);
  assert.equal(live.parseTradeReason(null), null);
});

test('mercado vivo: cofres que aparecieron, de los dos formatos', () => {
  const m = live.chestAppearances([
    { results: { v: 3, pool: [{ slug: 'daga' }, { slug: 'red' }] } },
    { results: { characters: [{ items: [{ slug: 'daga' }] }, { items: [] }] } },
    { results: null }
  ]);
  assert.equal(m.get('daga'), 2);
  assert.equal(m.get('red'), 1);
});

test('mercado vivo: el valor nunca sale de 50%–200% del base', () => {
  assert.equal(live.clampToBase(10, 100), 50);
  assert.equal(live.clampToBase(1000, 100), 200);
  assert.equal(live.clampToBase(120, 100), 120);
  assert.equal(live.clampToBase(1, 1), 1);
});

// Prisma falso con lo justo para el cambio semanal
function fakePrisma({ items, tx = [], rolls = [] }) {
  const writes = [];
  return {
    writes, items,
    item: {
      findMany: async () => items.map((i) => ({ ...i })),
      update: async ({ where, data }) => { const it = items.find((i) => i.id === where.id); Object.assign(it, data); writes.push(where.id); }
    },
    transaction: { findMany: async () => tx },
    lootRoll: { findMany: async () => rolls }
  };
}
const mk = (n, value, properties = {}) => ({ id: n, slug: n, name: n, value, properties });

test('mercado vivo semanal: el simulacro no escribe y aplicar guarda semana, base y cambio', async () => {
  const p = fakePrisma({ items: [mk('daga', 100), mk('red', 200)] });
  const dry = await runWeeklyMarket(p, { apply: false, rng: () => 0.9, now: new Date('2026-12-21T12:00:00Z') });
  assert.equal(dry.changes.length, 2);
  assert.equal(p.writes.length, 0);
  const real = await runWeeklyMarket(p, { apply: true, rng: () => 0.9, now: new Date('2026-12-21T12:00:00Z') });
  assert.equal(p.writes.length, 2);
  const daga = p.items[0];
  assert.equal(daga.properties.baseValue, 100);
  assert.equal(daga.properties.marketWeek, real.week);
  assert.ok(daga.value > 100 && daga.value <= 120);
  assert.equal(daga.properties.lastChangePct, Math.round(((daga.value - 100) / 100) * 1000) / 10);
});

test('mercado vivo semanal: dos veces en la misma semana no cambia dos veces', async () => {
  const p = fakePrisma({ items: [mk('daga', 100)] });
  const now = new Date('2026-12-22T12:00:00Z');
  await runWeeklyMarket(p, { apply: true, rng: () => 0.9, now });
  const after = p.items[0].value;
  const again = await runWeeklyMarket(p, { apply: true, rng: () => 0.9, now });
  assert.equal(again.changes.length, 0);
  assert.equal(again.alreadyApplied, 1);
  assert.equal(p.items[0].value, after);
});

test('mercado vivo semanal: semanas seguidas al alza se frenan en el doble del base', async () => {
  const p = fakePrisma({ items: [mk('daga', 100)] });
  for (let w = 0; w < 30; w++) await runWeeklyMarket(p, { apply: true, rng: () => 0.999, now: new Date(Date.UTC(2026, 11, 21 + 7 * w, 12)) });
  assert.ok(p.items[0].value <= 200);
  assert.equal(p.items[0].value, 200);
});

test('mercado vivo semanal: la demanda mueve el precio (cofres y ventas abaratan, compras encarecen)', async () => {
  const rolls = Array.from({ length: 20 }, () => ({ results: { v: 3, pool: [{ slug: 'cofre-item' }] } }));
  const tx = [
    ...Array.from({ length: 30 }, () => ({ reason: 'Compra en el Mercado: caro' })),
    ...Array.from({ length: 30 }, () => ({ reason: 'Venta a Facción: barato (10% del valor)' }))
  ];
  const p = fakePrisma({ items: [mk('caro', 1000), mk('barato', 1000), mk('cofre-item', 1000)], tx, rolls });
  await runWeeklyMarket(p, { apply: true, rng: () => 0.5, now: new Date('2026-12-21T12:00:00Z') }); // azar neutro
  const v = Object.fromEntries(p.items.map((i) => [i.slug, i.value]));
  assert.ok(v.caro > 1000, 'más compras → más caro');
  assert.ok(v.barato < 1000, 'más ventas → más barato');
  assert.ok(v['cofre-item'] < 1000, 'aparece mucho en cofres → más barato');
});
