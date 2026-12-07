// Cofres por rango (I a VI). Cada cofre es un montón compartido de 8 a 14 objetos del Mercado
// y cada jugador elige qué se lleva. El azar está "trucado": los objetos comunes salen mucho
// más seguido que los raros, y el rango corre la balanza hacia lo raro.
const seed = require('../data/market-seed.json');
const { slugify } = require('./loot');

const BANDS = ['comun', 'poco comun', 'raro', 'muy raro'];
const BAND_LABEL = { comun: 'Común', 'poco comun': 'Poco común', raro: 'Raro', 'muy raro': 'Muy raro' };

// weights: probabilidad relativa de cada banda al elegir un objeto. blines: premio por personaje
// (un plus chico: de 5 a 15 en el rango I hasta 30 a 90 en el VI).
const TIERS = {
  1: { label: 'Cofre de rango I',   blines: [20, 60],  weights: [80, 18, 2, 0] },
  2: { label: 'Cofre de rango II',  blines: [40, 100], weights: [60, 30, 9, 1] },
  3: { label: 'Cofre de rango III', blines: [60, 160], weights: [40, 38, 18, 4] },
  4: { label: 'Cofre de rango IV',  blines: [80, 220], weights: [25, 38, 27, 10] },
  5: { label: 'Cofre de rango V',   blines: [100, 280], weights: [12, 30, 38, 20] },
  6: { label: 'Cofre de rango VI',  blines: [120, 360], weights: [5, 20, 40, 35] }
};
const MODES = ['orden', 'tirada', 'dm', 'rapido'];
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
function rollChest(tier, rng = Math.random, pool = POOL, minSize = 0, exactSize = 0) {
  const cfg = TIERS[tier];
  if (!cfg) throw new Error(`Rango de cofre inválido: ${tier}`);
  const size = exactSize ? Math.min(exactSize, pool.length) : Math.min(poolSizeFor(randInt(rng, POOL_MIN, POOL_MAX), minSize), pool.length);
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

/** Objetos que se lleva cada personaje según su nivel: 1-4 → 1, 5-8 → 2, 9 en adelante → 3. */
const picksForLevel = (level) => (level <= 4 ? 1 : level <= 8 ? 2 : 3);

/** El montón tiene que alcanzar para que todos lleguen a su cupo (hasta el tope del catálogo). */
const poolSizeFor = (rolled, totalPicks) => Math.min(Math.max(rolled, totalPicks), 40);

const d20 = () => require('crypto').randomInt(1, 21);

/**
 * Orden de elección: cada personaje aparece tantas veces como objetos puede llevarse y se mezclan
 * todos los turnos al azar (un personaje fuerte puede quedarse con los dos primeros turnos).
 */
function draftTurns(characters, rand = (n) => require('crypto').randomInt(n)) {
  const turns = characters.flatMap((c) => Array(c.picks).fill(c.characterId));
  for (let i = turns.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [turns[i], turns[j]] = [turns[j], turns[i]];
  }
  return turns;
}

/**
 * De quién es el turno. Regla de oro: todos tienen que poder llevarse al menos 1. Un turno extra
 * (de quien ya tiene un objeto) se cede si lo que queda no alcanza para los que todavía no tienen ninguno.
 * @returns {{ index: number, characterId: string|null }} index ya salteando los turnos cedidos
 */
function currentTurn(r) {
  const d = r.draft;
  if (!d) return { index: 0, characterId: null };
  const free = r.pool.filter((i) => !i.takenBy).length;
  const empty = r.characters.filter((c) => !c.took.length).length;
  for (let k = d.index; k < d.turns.length; k++) {
    const me = r.characters.find((c) => c.characterId === d.turns[k]);
    if (free > 0 && me.took.length < me.picks && (!me.took.length || free > empty)) return { index: k, characterId: me.characterId };
  }
  return { index: d.turns.length, characterId: null };
}

/**
 * Tiradas de d20 por cada objeto que alguien pidió. Se va objeto por objeto, en el orden del montón:
 * entre quienes lo pidieron y todavía tienen cupo, gana la tirada más alta (los empates se repiten
 * solo entre los empatados). Devuelve quién se lleva qué y el registro de todas las tiradas.
 */
function resolveWishes(pool, characters, roll = d20) {
  const left = new Map(characters.map((c) => [c.characterId, c.picks]));
  const assignments = [];
  const log = [];
  for (const item of pool) {
    if (item.takenBy) continue;
    let cands = characters.filter((c) => c.wishes?.includes(item.slug) && left.get(c.characterId) > 0);
    if (!cands.length) continue;
    const rounds = [];
    while (cands.length > 1) {
      const rolls = cands.map((c) => ({ characterId: c.characterId, name: c.name, roll: roll() }));
      rounds.push(rolls);
      const top = Math.max(...rolls.map((r) => r.roll));
      cands = cands.filter((c) => rolls.find((r) => r.characterId === c.characterId).roll === top);
    }
    const winner = cands[0];
    left.set(winner.characterId, left.get(winner.characterId) - 1);
    assignments.push({ slug: item.slug, characterId: winner.characterId });
    log.push({ slug: item.slug, name: item.name, winner: winner.characterId, winnerName: winner.name, rounds });
  }
  return { assignments, log };
}

// Baúl de Boost: 10 objetos con la rareza de un cofre de rango V; el personaje elige 4, y se lleva 400 blines y 5 XP.
const BOOST = { tier: 5, poolSize: 10, picks: 4, blines: 400, xp: 5, label: 'Baúl de Boost' };

module.exports = { BOOST, draftTurns, currentTurn, TIERS, MODES, BANDS, BAND_LABEL, POOL, buildPool, rollChest, picksForLevel, poolSizeFor, resolveWishes, d20 };
