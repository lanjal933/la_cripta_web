const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../lib/season1Data');
const crafting = require('../lib/crafting');
const fac = require('../lib/factions');
const { rewardsFor } = require('../lib/factionRewards');
const live = require('../lib/marketLive');
const slots = require('../lib/slots');
const { slugify } = require('../lib/loot');
const seedPlan = require('../scripts/seed-temporada-1');

// RNG repetible
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
const lcg = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

test('datos: 4 tipos con 8 materiales cada uno', () => {
  assert.equal(d.materials.length, 32);
  for (const g of d.GROUPS) assert.equal(d.materials.filter((m) => m.group === g).length, 8, g);
  assert.equal(new Set(d.materials.map((m) => m.slug)).size, 32);
});

test('datos: los materiales no pisan ningún objeto de la tienda', () => {
  const shopSlugs = new Set(d.shopByMarketId.size ? [...d.shopByMarketId.values()].map((i) => slugify(i.name)) : []);
  for (const m of d.materials) assert.ok(!shopSlugs.has(m.slug), `${m.slug} choca con un objeto de la tienda`);
});

test('datos: el Fragmento de Antiguo es un artefacto que solo da un DM', () => {
  const f = d.materialBySlug.get('mat-fragmento-de-antiguo');
  assert.equal(f.rarity, 'artefacto');
  assert.equal(f.dmOnly, true);
});

test('datos: cada receta apunta a un objeto de la tienda y a materiales que existen', () => {
  for (const r of d.recipes) {
    assert.ok(d.shopByMarketId.has(r.marketId), `${r.marketId} no está en la tienda`);
    assert.ok(r.ingredients.length >= 1, `${r.marketId} sin ingredientes`);
    for (const i of r.ingredients) assert.ok(d.materialBySlug.has(i.material), `${r.marketId}: ${i.material}`);
  }
  assert.equal(d.recipes.length, 93);
});

test('datos: la Hoja de Ziidov no se craftea y los Ziidov salen de la tienda', () => {
  assert.equal(d.recipeByMarketId.get('wep_hoja_ziidov').excludedFromShop, true);
  assert.deepEqual(seedPlan.plan().removedFromShop.sort(), ['Engaste para Ziidov', 'Engaste para Ziidov', 'Hoja de Ziidov']);
});

test('datos: 8 facciones (4 de ciudad, 4 privadas) con objetos temáticos válidos', () => {
  assert.equal(d.factions.length, 8);
  assert.equal(d.factions.filter((f) => f.kind === 'CITY').length, 4);
  for (const f of d.factions) {
    for (const id of f.themeItems) assert.ok(d.shopByMarketId.has(id), `${f.slug}: ${id}`);
    for (const g of f.rewardGroups) assert.ok(d.GROUPS.includes(g));
  }
});

test('facciones de ciudad: una especialidad principal cada una, según el documento', () => {
  const main = (slug) => Object.entries(d.factionBySlug.get(slug).specialties).filter(([, v]) => v === 'principal').map(([k]) => k);
  assert.deepEqual(main('camara-refinadores-mordicuis'), ['magicos']);
  assert.deepEqual(main('liga-bastiones-fuerte-norte'), ['minerales']);
  assert.deepEqual(main('camara-accionistas-avarus'), ['minerales']);
  assert.deepEqual(main('circulo-custodios-reino-esmeralda'), ['herbolaria']);
});

test('crafteo: el Taller General cobra 20% y marca el descuento', () => {
  assert.deepEqual(crafting.craftFee(1000), { base: 200, fee: 200, discountPct: 0, discounted: false });
  const c = crafting.craftFee(1000, 10);
  assert.equal(c.fee, 180);
  assert.equal(c.discounted, true);
  assert.equal(crafting.craftFee(1000, 999).fee, 160); // el descuento tiene tope (20%), nunca gratis
  assert.ok(crafting.craftFee(20).fee >= 1);
});

test('crafteo: avisa qué materiales faltan', () => {
  const daga = d.recipeByMarketId.get('wep_daga');
  assert.equal(crafting.checkCraft(daga, new Map([['mat-hierro', 1], ['mat-piel', 1]])).ok, true);
  const r = crafting.checkCraft(daga, new Map([['mat-hierro', 1]]));
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing, [{ material: 'mat-piel', need: 1, have: 0 }]);
});

test('crafteo: los materiales tocados en la grilla muestran su producto', () => {
  assert.ok(crafting.recipesUsing(new Set(['mat-hierro', 'mat-piel'])).some((r) => r.marketId === 'wep_daga'));
});

test('búsqueda de componentes: horas 1 a 8 y tipo válido', () => {
  assert.ok(crafting.validateSearch({ hours: 0, group: 'minerales' }));
  assert.ok(crafting.validateSearch({ hours: 9, group: 'minerales' }));
  assert.ok(crafting.validateSearch({ hours: 3, group: 'madera' }));
  assert.equal(crafting.validateSearch({ hours: 8, group: 'magicos' }), null);
});

test('búsqueda de componentes: 50% nada, 50% un material del tipo pedido; nunca artefactos', () => {
  const none = crafting.rollComponentSearch({ hours: 4, group: 'animales', rng: () => 0.9 });
  assert.equal(none.found.length, 0);
  const all = crafting.rollComponentSearch({ hours: 8, group: 'magicos', rng: lcg(7) });
  assert.equal(all.rolls.length, 8);
  for (let s = 1; s < 200; s++) {
    const r = crafting.rollComponentSearch({ hours: 8, group: 'magicos', rng: lcg(s) });
    for (const f of r.found) { assert.equal(f.group, 'magicos'); assert.notEqual(f.rarity, 'artefacto'); }
    assert.equal(r.overCap, Math.max(0, r.found.length - 5));
  }
});

test('facciones: nivel 3, personaje aprobado y una sola facción', () => {
  const ok = { mode: 'CRIPTA', status: 'APROBADO', level: 3 };
  assert.equal(fac.canJoin(ok, null), null);
  assert.ok(fac.canJoin({ ...ok, level: 2 }, null));
  assert.ok(fac.canJoin({ ...ok, status: 'BORRADOR' }, null));
  assert.ok(fac.canJoin(ok, { leftAt: null }));
  const later = new Date(Date.now() + 86400000);
  assert.ok(fac.canJoin(ok, { leftAt: new Date(), rejoinAfter: later }));
  assert.equal(fac.canJoin(ok, { leftAt: new Date(), rejoinAfter: new Date(0) }), null);
});

test('facciones: 10.000 PF salen entre 20 y 40 partidas', () => {
  const games = (seed) => { const rng = lcg(seed); let p = 0; let n = 0; while (p < 10000) { p = fac.addPoints(p, fac.rollGamePoints(rng)).after; n++; } return n; };
  const all = Array.from({ length: 500 }, (_, i) => games(i + 1));
  assert.ok(Math.min(...all) >= 20 && Math.max(...all) <= 40, `${Math.min(...all)}–${Math.max(...all)}`);
  assert.equal(fac.rollGamePoints(() => 0), 250);
  assert.equal(fac.rollGamePoints(() => 0.999999), 500);
});

test('facciones: el tope es 10.000 y se marcan los umbrales cruzados', () => {
  assert.equal(fac.addPoints(9900, 500).after, 10000);
  assert.equal(fac.addPoints(10000, 500).applied, 0);
  assert.deepEqual(fac.addPoints(400, 700).crossed, [500, 1000]);
  assert.deepEqual(fac.addPoints(0, 250).crossed, []);
});

test('recompensas: 20 por facción, 10 menores (500, 1500…) y 10 cofres (1000, 2000…)', () => {
  for (const f of d.factions) {
    const r = rewardsFor(f.slug);
    assert.equal(r.length, 20);
    assert.deepEqual(r.filter((x) => x.tier === 'minor').map((x) => x.points), [500, 1500, 2500, 3500, 4500, 5500, 6500, 7500, 8500, 9500]);
    assert.deepEqual(r.filter((x) => x.tier === 'chest').map((x) => x.points), [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000]);
    for (const c of r.filter((x) => x.tier === 'chest')) assert.equal(c.choices.length, 3, 'el cofre tiene 3 opciones');
  }
});

test('recompensas: los cofres mejoran a más PF y el artefacto nunca es premio', () => {
  const r = rewardsFor('camara-accionistas-avarus').filter((x) => x.tier === 'chest');
  const order = d.RARITIES;
  const rar = (c) => Math.max(...c.choices.flatMap((o) => o.items).filter((i) => i.kind === 'material').map((i) => order.indexOf(d.materialBySlug.get(i.slug).rarity)));
  assert.ok(rar(r[9]) > rar(r[0]));
  for (const x of rewardsFor('seguidores-de-mordisa')) {
    for (const i of [...(x.items || []), ...(x.choices || []).flatMap((c) => c.items)]) if (i.kind === 'material') assert.notEqual(d.materialBySlug.get(i.slug).rarity, 'artefacto');
  }
});

test('recompensas: pendientes y elección del cofre', () => {
  const p = fac.pendingRewards('guardabosques-esmeralda', 1200, new Set([500]));
  assert.deepEqual(p.map((x) => x.points), [1000]);
  const chest = p[0];
  assert.throws(() => fac.pickChoice(chest, 5));
  assert.ok(fac.pickChoice(chest, 2).blines > 0);
});

test('venta a facción: entre -5% y +30% del valor; arancel solo si no es tu facción', () => {
  const base = { value: 1000, group: null, factionSlug: 'concilio-de-comercio' };
  const worst = fac.salePayout({ ...base, ownFactionSlug: 'concilio-de-comercio', rng: () => 0 });
  const best = fac.salePayout({ ...base, ownFactionSlug: 'concilio-de-comercio', rng: () => 0.999999 });
  assert.equal(worst.pct, -5); assert.equal(worst.gross, -50); assert.equal(worst.tariff, 0);
  assert.equal(best.pct, 30); assert.equal(best.gross, 300);
  const foreign = fac.salePayout({ ...base, ownFactionSlug: null, rng: seq(0.5, 0) });
  assert.equal(foreign.tariff, 50);
  assert.equal(fac.salePayout({ ...base, rng: seq(0.5, 0.999999) }).tariff, 200);
});

test('venta a facción: la especialidad sube el pago', () => {
  const plain = fac.salePayout({ value: 1000, group: 'herbolaria', factionSlug: 'liga-bastiones-fuerte-norte', rng: () => 0.999999 });
  const main = fac.salePayout({ value: 1000, group: 'minerales', factionSlug: 'liga-bastiones-fuerte-norte', rng: () => 0.999999 });
  const second = fac.salePayout({ value: 1000, group: 'animales', factionSlug: 'liga-bastiones-fuerte-norte', rng: () => 0.999999 });
  assert.equal(plain.specialty, null);
  assert.equal(main.specialty, 'principal');
  assert.ok(main.pct > second.pct && second.pct > plain.pct);
});

test('venta a facción: el rango previo coincide con los extremos', () => {
  const r = fac.salePreviewRange({ value: 1000, group: null, factionSlug: 'cazadores-del-crepusculo', ownFactionSlug: null });
  assert.equal(r.min, -50 - 200);
  assert.equal(r.max, 300 - 50);
});

test('mercado vivo: nunca se mueve más de 20% por semana', () => {
  for (let s = 1; s < 500; s++) {
    const rng = lcg(s);
    const { value, changePct } = live.nextWeekValue(1000, { bought: s % 40, sold: (s * 7) % 40, chestsFound: s % 5 }, rng);
    assert.ok(changePct >= -20 && changePct <= 20);
    assert.ok(value >= 800 && value <= 1200);
  }
  assert.equal(live.nextWeekValue(1, {}, () => 0).value >= 1, true);
});

test('mercado vivo: más compras encarece y más ventas o cofres abaratan', () => {
  assert.ok(live.demandPressure({ bought: 30 }) > 0);
  assert.ok(live.demandPressure({ sold: 30 }) < 0);
  assert.ok(live.demandPressure({ chestsFound: 10 }) < 0);
  assert.equal(live.demandPressure({}), 0);
});

test('tragaperras: 3 rodillos, premio por trío o par', () => {
  assert.equal(slots.spin(() => 0).reels.length, 3);
  assert.equal(slots.spin(() => 0).kind, 'triple');
  const no = slots.spin(seq(0, 0.5, 0.99));
  assert.equal(no.kind, 'none');
  assert.equal(slots.spin(seq(0, 0, 0.99)).kind, 'pair');
});

test('seed: el simulacro no toca la base y cuenta lo esperado', () => {
  const p = seedPlan.plan();
  assert.equal(p.factions, 8);
  assert.equal(p.levels, 160);
  assert.equal(p.materials, 32);
  assert.equal(p.recipes, 92);
  assert.equal(p.season.startsAt.toISOString(), '2026-12-20T03:00:00.000Z');
});

test('crafteo: descuento de facción solo si la especialidad coincide con el tipo de la receta', () => {
  const r = d.recipes.find((x) => !x.excludedFromShop);
  const group = crafting.recipeGroup(r);
  const { principal, secondary } = d.tuning.crafting.factionDiscountPct;
  const con = d.factions.find((f) => f.specialties[group] === 'principal');
  const sec = d.factions.find((f) => f.specialties[group] === 'secondary');
  const sin = d.factions.find((f) => !f.specialties[group]);
  if (con) assert.equal(crafting.factionCraftDiscount(con.slug, r), principal);
  if (sec) assert.equal(crafting.factionCraftDiscount(sec.slug, r), secondary);
  assert.equal(crafting.factionCraftDiscount(sin.slug, r), 0);
  assert.equal(crafting.factionCraftDiscount(null, r), 0);
  assert.equal(crafting.factionCraftDiscount('no-existe', r), 0);
  // El descuento baja la tarifa y queda marcado, pero nunca la deja gratis.
  const base = crafting.craftFee(1000, 0);
  const rebajada = crafting.craftFee(1000, secondary || principal);
  assert.ok(rebajada.fee < base.fee && rebajada.discounted && rebajada.fee > 0);
});
