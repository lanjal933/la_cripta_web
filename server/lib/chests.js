// Cofres por rango (I a VI). Cada cofre es un montón compartido de 8 a 14 objetos del Mercado
// y cada jugador elige qué se lleva. El azar está "trucado": los objetos comunes salen mucho
// más seguido que los raros, y el rango corre la balanza hacia lo raro.
const seed = require('../data/market-seed.json');
const { slugify } = require('./loot');

const BANDS = ['comun', 'poco comun', 'raro', 'muy raro'];
const BAND_LABEL = { comun: 'Común', 'poco comun': 'Poco común', raro: 'Raro', 'muy raro': 'Muy raro' };

// weights: probabilidad relativa de cada banda al elegir un objeto. blines: premio por personaje.
const TIERS = {
  1: { label: 'Cofre de rango I',   blines: [10, 20],   weights: [80, 18, 2, 0] },
  2: { label: 'Cofre de rango II',  blines: [20, 35],   weights: [60, 30, 9, 1] },
  3: { label: 'Cofre de rango III', blines: [35, 60],   weights: [40, 38, 18, 4] },
  4: { label: 'Cofre de rango IV',  blines: [60, 100],  weights: [25, 38, 27, 10] },
  5: { label: 'Cofre de rango V',   blines: [100, 160], weights: [12, 30, 38, 20] },
  6: { label: 'Cofre de rango VI',  blines: [160, 260], weights: [5, 20, 40, 35] }
};
const POOL_MIN = 8;
const POOL_MAX = 14;
const LOOT_CATEGORIES = new Set(['armas', 'armaduras', 'objetos', 'baratijas']);
const TYPE = { armas: 'arma', armaduras: 'armadura', objetos: 'objeto', baratijas: 'baratija' };

/** Objetos que pueden salir en un cofre, con su banda según el precio (cuartiles del catálogo). */
function buildPool(items = seed.items) {
  const used = new Set();
  const all = [];
  for (const i of items) {
    // Mismo criterio de slug que el Mercado, para que el objeto del cofre y el de la tienda sean el mismo
    let slug = slugify(i.name);
    if (used.has(slug)) slug = `${slug}-${i.category}`;
    used.add(slug);
    if (LOOT_CATEGORIES.has(i.category) && i.price > 0) all.push({ slug, name: i.name, category: TYPE[i.category], price: i.price });
  }
  const prices = all.map((i) => i.price).sort((a, b) => a - b);
  const at = (q) => prices[Math.min(prices.length - 1, Math.floor(prices.length * q))];
  const cuts = [at(0.5), at(0.8), at(0.95)];
  return all.map((i) => ({ ...i, band: BANDS[cuts.filter((c) => i.price >= c).length] }));
}

const POOL = buildPool();
const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

/**
 * Arma el contenido de un cofre.
 * @returns {{ items: object[], blines: number }} items: 8–14 objetos distintos
 */
function rollChest(tier, rng = Math.random, pool = POOL) {
  const cfg = TIERS[tier];
  if (!cfg) throw new Error(`Rango de cofre inválido: ${tier}`);
  const size = Math.min(randInt(rng, POOL_MIN, POOL_MAX), pool.length);
  const left = BANDS.map((b) => pool.filter((i) => i.band === b));
  const items = [];
  while (items.length < size) {
    // Bandas sin objetos disponibles no cuentan: el azar se reparte entre las que quedan
    const w = cfg.weights.map((x, k) => (left[k].length ? x : 0));
    const total = w.reduce((a, b) => a + b, 0);
    let k;
    if (total === 0) k = left.findIndex((l) => l.length);
    else {
      let r = rng() * total;
      for (k = 0; k < w.length - 1 && r >= w[k]; k++) r -= w[k];
      if (!w[k]) k = w.findIndex((x) => x > 0);
    }
    if (k < 0) break;
    items.push(left[k].splice(Math.floor(rng() * left[k].length), 1)[0]);
  }
  return { items, blines: randInt(rng, cfg.blines[0], cfg.blines[1]) };
}

/** Cuántos objetos puede llevarse cada jugador: el montón repartido en partes iguales (mínimo 1). */
const picksFor = (poolSize, players) => Math.max(1, Math.floor(poolSize / Math.max(1, players)));

module.exports = { TIERS, BANDS, BAND_LABEL, POOL, buildPool, rollChest, picksFor };
