/**
 * Carga la primera tanda de la Temporada 1 en la base: temporada, facciones (con sus 20 niveles de PF),
 * los 32 materiales, las recetas del Taller General y las ciudades. Idempotente (upsert).
 *
 * NO SE EJECUTA SOLO: no está enganchado al arranque del servidor ni a ningún despliegue.
 *   node scripts/seed-temporada-1.js            → simulacro: cuenta lo que haría, no toca la base
 *   node scripts/seed-temporada-1.js --apply    → escribe en la base de DATABASE_URL
 * Antes de --apply hay que haber corrido docs/temporada-1/migracion-tanda-1.sql (y las tablas de la temporada).
 * Es seguro hacerlo antes del lanzamiento: lo cargado no se ve mientras las rutas /api/t1 respondan 404.
 */
const d = require('../lib/season1Data');
const { rewardsFor } = require('../lib/factionRewards');
const { seasonStart } = require('../lib/season');
const { slugify } = require('../lib/loot');

const APPLY = process.argv.includes('--apply');
const CITY_GROUP = { Mordicuis: 'magicos', 'Fuerte Norte': 'minerales', Avarus: 'minerales', 'Reino Esmeralda': 'herbolaria' };

// Los Ziidov salen de la tienda (pedido del PDF): se dejan de vender, el objeto y los inventarios no se borran.
const isZiidov = (i) => /ziidov/i.test(i.name);

function plan() {
  const levels = d.factions.flatMap((f) => rewardsFor(f.slug).map((r, idx) => ({ faction: f.slug, level: idx + 1, points: r.points, text: r.title })));
  return {
    season: { slug: 'temporada-1', startsAt: seasonStart() },
    factions: d.factions.length, levels: levels.length, materials: d.materials.length,
    recipes: d.recipes.filter((r) => !r.excludedFromShop).length,
    potions: d.potions.length,
    cities: Object.keys(CITY_GROUP).length,
    removedFromShop: d.shopByMarketId.size && [...d.shopByMarketId.values()].filter(isZiidov).map((i) => i.name),
    levelsList: levels
  };
}

async function apply(prisma, p) {
  const season = await prisma.season.upsert({
    where: { slug: 'temporada-1' }, update: { startsAt: p.season.startsAt },
    create: { slug: 'temporada-1', name: 'La Plaga Mortífera', startsAt: p.season.startsAt, lore: {} }
  });

  for (const f of d.factions) {
    const row = await prisma.faction.upsert({
      where: { slug: f.slug }, update: { name: f.name, kind: f.kind, city: f.city },
      create: { slug: f.slug, name: f.name, kind: f.kind, city: f.city }
    });
    for (const l of p.levelsList.filter((x) => x.faction === f.slug)) {
      await prisma.factionLevel.upsert({
        where: { factionId_level: { factionId: row.id, level: l.level } },
        update: { pointsRequired: l.points, rewardText: l.text },
        create: { factionId: row.id, level: l.level, pointsRequired: l.points, rewardText: l.text }
      });
    }
  }

  for (const m of d.materials) {
    const data = {
      name: m.name, type: 'material', rarity: m.rarity, value: m.value, forSale: false, kind: 'item', weight: 0,
      description: `${m.uses} Se obtiene en: ${m.origin}`,
      properties: { materialCode: m.code, group: m.group, dmOnly: m.dmOnly }
    };
    const item = await prisma.item.upsert({ where: { slug: m.slug }, update: data, create: { slug: m.slug, ...data } });
    await prisma.material.upsert({ where: { itemId: item.id }, update: { category: m.category }, create: { itemId: item.id, category: m.category } });
  }

  for (const r of d.recipes.filter((x) => !x.excludedFromShop)) {
    const result = await prisma.item.findFirst({ where: { properties: { path: ['marketId'], equals: r.marketId } } });
    if (!result) { console.warn(`  (sin objeto de tienda para ${r.marketId}: se omite la receta)`); continue; }
    const existing = await prisma.recipe.findFirst({ where: { resultItemId: result.id } });
    const recipe = existing
      ? await prisma.recipe.update({ where: { id: existing.id }, data: { workshop: r.tool, active: true } })
      : await prisma.recipe.create({ data: { resultItemId: result.id, workshop: r.tool } });
    await prisma.recipeIngredient.deleteMany({ where: { recipeId: recipe.id } });
    for (const ing of r.ingredients) {
      const mat = await prisma.item.findUnique({ where: { slug: ing.material } });
      await prisma.recipeIngredient.create({ data: { recipeId: recipe.id, itemId: mat.id, quantity: ing.quantity } });
    }
  }

  for (const [city, group] of Object.entries(CITY_GROUP)) {
    await prisma.cityTrade.upsert({ where: { city }, update: { specialty: group }, create: { city, specialty: group } });
  }

  // Pociones nuevas del Mercado. Si el valor ya se movió por el mercado vivo, no se pisa: solo se actualiza lo demás.
  for (const pt of d.potions) {
    const slug = slugify(pt.name);
    const existing = await prisma.item.findUnique({ where: { slug }, select: { value: true, properties: true } });
    const data = {
      name: pt.name, description: pt.description, type: 'pocion', rarity: pt.rarity, weight: 0.5, forSale: true, kind: 'item',
      shopCategory: d.potionsFile.category, shopSubcategory: d.potionsFile.subcategory,
      properties: { ...(existing?.properties || {}), marketId: pt.id, baseValue: existing?.properties?.baseValue ?? pt.price, potion: true }
    };
    await prisma.item.upsert({ where: { slug }, update: data, create: { slug, ...data, value: pt.price } });
  }

  const hidden = await prisma.item.updateMany({ where: { forSale: true, name: { contains: 'Ziidov', mode: 'insensitive' } }, data: { forSale: false } });
  return { seasonId: season.id, hiddenFromShop: hidden.count };
}

async function main() {
  const p = plan();
  console.log(`Temporada: ${p.season.slug}, empieza ${p.season.startsAt.toISOString()}`);
  console.log(`Facciones: ${p.factions} (${p.levels} niveles de PF) · Materiales: ${p.materials} · Recetas: ${p.recipes} · Pociones: ${p.potions} · Ciudades: ${p.cities}`);
  console.log(`Salen de la tienda: ${p.removedFromShop.join(', ') || 'nada'}`);
  if (!APPLY) { console.log('\nSimulacro: no se escribió nada. Para cargar de verdad: --apply'); return; }
  if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL');
  const prisma = require('../lib/prisma');
  console.log('\nCargando en la base…');
  console.log(await apply(prisma, p));
  await prisma.$disconnect();
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { plan, isZiidov, slugify };
