/**
 * Catálogo del Mercado (data/market-seed.json) en la tabla Item.
 * Lo usan `npm run seed:market` y el arranque del servidor (si la tabla no tiene nada a la venta).
 * Idempotente: actualiza precio, descripción y categoría; nunca borra objetos ni inventarios.
 * El slug sale del nombre, así "Daga" del Mercado y "Daga" de un cofre son el mismo objeto.
 */
const { slugify } = require('./loot');
const seed = require('../data/market-seed.json');

// Los Ziidov salen de la tienda (pedido del PDF): no se cargan y, si ya estaban, se dejan de vender.
const isZiidov = (i) => /ziidov/i.test(i.name);

// Servicios: se pagan pero no ocupan inventario
const SERVICE = (i) => i.category === 'servicios' || ['Servicios', 'Personalización de Armas', 'Mejoras y Reparaciones'].includes(i.subcategory);
// Peso aproximado (lb) por tipo, al estilo del SRD, hasta cargar el peso real de cada objeto
const WEIGHT = {
  'Armas Simples': 2, 'Armas Marciales': 4, 'Armas a Distancia': 2, 'Armas Especiales': 3,
  'Armaduras Ligeras': 10, 'Armaduras Medias': 20, 'Armaduras Pesadas': 55, 'Escudos': 6,
  'Aventurería Básica': 2, 'Utilidades y Herramientas': 3, 'Escritura y Navegación': 1, 'Consumibles Mundanos': 0.5,
  'Equipamiento para Monturas': 10
};
const TYPE = { armas: 'arma', armaduras: 'armadura', objetos: 'objeto', baratijas: 'baratija', monturas: 'montura', servicios: 'servicio' };

/** Carga o actualiza todo el catálogo. Devuelve cuántos objetos hay por categoría. */
async function seedMarket(prisma) {
  const counts = {};
  const used = new Set();
  for (const i of seed.items.filter((x) => !isZiidov(x))) {
    let slug = slugify(i.name);
    if (used.has(slug)) slug = `${slug}-${i.category}`;
    used.add(slug);
    const kind = SERVICE(i) ? 'service' : 'item';
    const weight = kind === 'service' || i.category === 'monturas' && i.subcategory !== 'Equipamiento para Monturas'
      ? 0 : (WEIGHT[i.subcategory] ?? (i.category === 'baratijas' ? 0.5 : 1));
    const data = {
      name: i.name, description: i.description || null, value: i.price, type: TYPE[i.category] || 'objeto',
      weight, forSale: true, kind, shopCategory: i.category, shopSubcategory: i.subcategory || null,
      properties: { marketId: i.id, baseValue: i.price, weightEstimated: true, priceVersion: seed.priceVersion, ...(i.ficha ? { ficha: i.ficha } : {}) }
    };
    await prisma.item.upsert({ where: { slug }, update: data, create: { slug, ...data } });
    counts[i.category] = (counts[i.category] || 0) + 1;
  }
  await prisma.item.updateMany({ where: { forSale: true, name: { contains: 'Ziidov', mode: 'insensitive' } }, data: { forSale: false } });
  return counts;
}

/**
 * Al arrancar: carga el catálogo si no hay nada a la venta o si cambió `priceVersion` en el JSON.
 * Entre versiones no se toca nada, así los cambios de precio hechos a mano se mantienen.
 */
async function seedMarketIfEmpty(prisma) {
  const current = { forSale: true, properties: { path: ['priceVersion'], equals: seed.priceVersion } };
  if (await prisma.item.count({ where: current })) return null;
  return seedMarket(prisma);
}

module.exports = { seedMarket, seedMarketIfEmpty, isZiidov };
