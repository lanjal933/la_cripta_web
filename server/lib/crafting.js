// Crafteo y obtención de materias primas (Temporada 1, primera tanda). Lógica pura: sin base de datos.
const { GROUPS, tuning, materials, materialBySlug, recipes, recipeByMarketId, factionBySlug } = require('./season1Data');

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * Lo que cobra el Taller General: 20% del valor del objeto menos el descuento (hogares, etc.).
 * El descuento tiene tope, así nunca sale gratis. Devuelve el costo y si hay descuento (para marcarlo en rojo).
 */
function craftFee(itemValue, discountPct = 0) {
  const { feePct, maxDiscountPct } = tuning.crafting;
  const disc = clamp(Math.floor(discountPct) || 0, 0, maxDiscountPct);
  const base = Math.ceil((itemValue * feePct) / 100);
  const fee = Math.ceil((itemValue * Math.max(0, feePct - (feePct * disc) / 100)) / 100);
  return { base, fee, discountPct: disc, discounted: fee < base };
}

/** ¿Alcanza el saquito para esta receta? `have` es un Map slug de material → cantidad. */
function checkCraft(recipe, have, times = 1) {
  const missing = [];
  for (const ing of recipe.ingredients) {
    const need = ing.quantity * times;
    const got = have.get(ing.material) || 0;
    if (got < need) missing.push({ material: ing.material, need, have: got });
  }
  return { ok: missing.length === 0, missing };
}

/** Recetas que se pueden hacer con lo que hay en el saquito (para resaltarlas en la lista). */
function craftableRecipes(have) {
  return recipes.filter((r) => !r.excludedFromShop && checkCraft(r, have).ok);
}

/** Dado un conjunto de materiales elegidos en la grilla, qué recetas lo usan exactamente (el "producto que creás"). */
function recipesUsing(selected) {
  const want = [...selected].sort().join('|');
  return recipes.filter((r) => !r.excludedFromShop && r.ingredients.map((i) => i.material).sort().join('|') === want);
}

/** Cada grupo de materias primas dominante de una receta (sirve para saber a qué facción le conviene vender el objeto). */
function recipeGroup(recipe) {
  const tally = {};
  for (const ing of recipe.ingredients) {
    const g = materialBySlug.get(ing.material)?.group;
    if (g) tally[g] = (tally[g] || 0) + ing.quantity;
  }
  return Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

/** Grupo (tipo de materia prima) de un objeto: el suyo si es material, o el dominante de su receta. */
function itemGroup({ slug, marketId }) {
  const m = materialBySlug.get(slug);
  if (m) return m.group;
  const r = marketId && recipeByMarketId.get(marketId);
  return r ? recipeGroup(r) : null;
}

/**
 * Descuento del Taller General por pertenecer a una facción: solo si la especialidad de la facción coincide con el tipo
 * de materia prima dominante de la receta (principal o secundaria). Sin facción o sin coincidencia: 0.
 */
function factionCraftDiscount(factionSlug, recipe) {
  const f = factionSlug && factionBySlug.get(factionSlug);
  const group = f && recipe && recipeGroup(recipe);
  const level = group && f.specialties?.[group];
  if (!level) return 0;
  const pct = tuning.crafting.factionDiscountPct || {};
  return (level === 'principal' ? pct.principal : pct.secondary) || 0;
}

/** Valida una búsqueda de componentes en misión (/buscar_componentes_mision). */
function validateSearch({ hours, group }) {
  const { maxHours } = tuning.components;
  if (!Number.isInteger(hours) || hours < 1 || hours > maxHours) return `Las horas van de 1 a ${maxHours}`;
  if (!GROUPS.includes(group)) return `El tipo es uno de: ${GROUPS.join(', ')}`;
  return null;
}

function pickWeighted(rng, entries) {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let x = rng() * total;
  for (const [k, w] of entries) { x -= w; if (x < 0) return k; }
  return entries[entries.length - 1][0];
}

/**
 * Cada hora se busca 1 material de 1 tipo: 50% nada, 50% un material (la rareza se reparte por pesos).
 * El tope de materiales por sesión (5) se aplica al aprobarlos; acá se avisa cuántos exceden.
 * Los artefactos nunca salen por azar.
 * @returns {{ rolls: {hour:number, found: object|null}[], found: object[], overCap: number }}
 */
function rollComponentSearch({ hours, group, rng = Math.random }) {
  const err = validateSearch({ hours, group });
  if (err) throw new Error(err);
  const { hitChance, rarityWeights, maxPerSession } = tuning.components;
  const pool = materials.filter((m) => m.group === group && !m.dmOnly);
  const rolls = [];
  for (let hour = 1; hour <= hours; hour++) {
    if (rng() >= hitChance) { rolls.push({ hour, found: null }); continue; }
    const rarities = Object.entries(rarityWeights).filter(([r]) => pool.some((m) => m.rarity === r));
    const rarity = pickWeighted(rng, rarities);
    const options = pool.filter((m) => m.rarity === rarity);
    const m = options[Math.floor(rng() * options.length)];
    rolls.push({ hour, found: { slug: m.slug, code: m.code, name: m.name, rarity: m.rarity, group: m.group } });
  }
  const found = rolls.map((r) => r.found).filter(Boolean);
  return { rolls, found, overCap: Math.max(0, found.length - maxPerSession) };
}

module.exports = { factionCraftDiscount, craftFee, checkCraft, craftableRecipes, recipesUsing, recipeGroup, itemGroup, validateSearch, rollComponentSearch };
