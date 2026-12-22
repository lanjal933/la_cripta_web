// Cofres de loot. Mismas reglas que usaba el bot (data/loot-items.json viene de Bot_Cat),
// pero la tirada la genera y la guarda el backend.
const path = require('path');
const fs = require('fs');

const CATALOG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'loot-items.json'), 'utf8'));

const CATEGORY = {
  objetos_mundanos: { type: 'objeto', rarity: 'comun', label: 'Objeto mundano' },
  baratijas_magicas: { type: 'baratija', rarity: 'poco comun', label: 'Baratija mágica' },
  armas_cuerpo_a_cuerpo: { type: 'arma', rarity: 'comun', label: 'Arma cuerpo a cuerpo' },
  armas: { type: 'arma', rarity: 'comun', label: 'Arma' },
  armaduras: { type: 'armadura', rarity: 'comun', label: 'Armadura' },
  pocion: { type: 'pocion', rarity: 'poco comun', label: 'Poción' }
};

// blines: [min, max]; pick: una entrada al azar de `options` [categoría, cantidad];
// pooled: N objetos distintos de todo el catálogo.
const CHESTS = {
  menor:   { label: 'Cofre menor',   blines: [20, 40], options: [['objetos_mundanos', 1]] },
  mediano: { label: 'Cofre mediano', blines: [30, 50], options: [['objetos_mundanos', 1], ['baratijas_magicas', 1], ['armas_cuerpo_a_cuerpo', 1], ['pocion', 1]] },
  grande:  { label: 'Cofre grande',  blines: [50, 70], options: [['objetos_mundanos', 2], ['baratijas_magicas', 1], ['armas', 1], ['armaduras', 1], ['pocion', 1]] },
  gigante: { label: 'Cofre gigante', blines: [70, 120], pooled: 2 }
};

const slugify = (name) =>
  name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

// n elementos distintos (si no alcanzan, se permiten repetidos)
function sample(rng, arr, n) {
  if (!arr.length) return [];
  if (arr.length < n) return Array.from({ length: n }, () => arr[Math.floor(rng() * arr.length)]);
  const copy = [...arr];
  const out = [];
  for (let i = 0; i < n; i++) out.push(copy.splice(Math.floor(rng() * copy.length), 1)[0]);
  return out;
}

const toItem = (name, category) => ({ slug: slugify(name), name, category });

/**
 * Tira un cofre.
 * @param {string} chestType
 * @param {() => number} [rng] fuente de azar en [0, 1), inyectable para tests
 * @returns {{ blines: number, items: { slug: string, name: string, category: string }[] }}
 */
function rollChest(chestType, rng = Math.random, catalog = CATALOG) {
  const cfg = CHESTS[chestType];
  if (!cfg) throw new Error(`Tipo de cofre inválido: ${chestType}`);
  const blines = randInt(rng, cfg.blines[0], cfg.blines[1]);

  if (cfg.pooled) {
    const seen = new Map();
    for (const [cat, names] of Object.entries(catalog)) for (const n of names) if (!seen.has(n)) seen.set(n, cat);
    const picked = sample(rng, [...seen.keys()], cfg.pooled);
    return { blines, items: picked.map((n) => toItem(n, seen.get(n))) };
  }
  const [category, qty] = cfg.options[Math.floor(rng() * cfg.options.length)];
  return { blines, items: sample(rng, catalog[category] || [], qty).map((n) => toItem(n, category)) };
}

module.exports = { CHESTS, CATEGORY, CATALOG, rollChest, slugify };
