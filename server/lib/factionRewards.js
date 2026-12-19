// Recompensas por Puntos de Facción (PF). Se generan de forma determinística, sin base de datos:
//  - cada 500 PF "impares" (500, 1500 … 9500): recompensa menor (blines + algo común, mundano, temático) → 10
//  - cada 1000 PF (1000 … 10000): cofre de facción, la persona elige 1 de 3 opciones, cada vez mejores → 10
// Total: 20 recompensas por facción (10 simples y 10 mejores, como pide el documento).
const { materials, factionBySlug, shopByMarketId, tuning } = require('./season1Data');

// Rareza objetivo de los cofres según el escalón (1 = 1000 PF … 10 = 10000 PF)
const CHEST_RARITY = ['comun', 'poco comun', 'poco comun', 'raro', 'raro', 'muy raro', 'muy raro', 'legendario', 'legendario', 'legendario'];
const MINOR_RARITY = ['comun', 'comun', 'comun', 'poco comun', 'poco comun'];

const pickMaterial = (group, rarity, salt) => {
  const pool = materials.filter((m) => m.group === group && m.rarity === rarity && !m.dmOnly);
  return pool.length ? pool[salt % pool.length] : null;
};
const mat = (m, quantity = 1) => ({ kind: 'material', slug: m.slug, name: m.name, quantity });
const shop = (marketId, quantity = 1) => {
  const i = shopByMarketId.get(marketId);
  return { kind: 'item', marketId, name: i.name, quantity };
};

/** Las 20 recompensas de una facción, de menor a mayor PF. */
function rewardsFor(factionSlug) {
  const f = factionBySlug.get(factionSlug);
  if (!f) throw new Error(`Facción desconocida: ${factionSlug}`);
  const [g1, g2] = f.rewardGroups;
  const { minorEvery, majorEvery } = tuning.factions;
  const out = [];

  for (let k = 0; k < 10; k++) {
    // Menor: 500, 1500, 2500 …
    const points = minorEvery + k * majorEvery;
    const group = k % 2 ? g2 : g1;
    const rarity = MINOR_RARITY[Math.floor(k / 2)];
    const m = pickMaterial(group, rarity, k);
    out.push({
      points, tier: 'minor',
      title: `Reconocimiento menor ${k + 1}`,
      blines: 50 + k * 25,
      items: [shop(f.themeItems[k % f.themeItems.length]), ...(m ? [mat(m, 1 + Math.floor(k / 5))] : [])]
    });
  }
  for (let t = 1; t <= 10; t++) {
    // Cofre de facción: 1000, 2000 … 10000 con 3 opciones
    const rarity = CHEST_RARITY[t - 1];
    const a = pickMaterial(g1, rarity, t);
    const b = pickMaterial(g2, rarity, t + 1);
    const themed = f.themeItems[(t + 2) % f.themeItems.length];
    out.push({
      points: t * majorEvery, tier: 'chest',
      title: `Cofre de facción ${t}`,
      choices: [
        { label: 'Materia prima de la especialidad', items: [a && mat(a, 2 + Math.floor(t / 3))].filter(Boolean) },
        { label: 'Materia prima complementaria', items: [b && mat(b, 2 + Math.floor(t / 3))].filter(Boolean) },
        { label: 'Fondos y equipo', blines: 150 * t, items: [shop(themed)] }
      ].filter((c) => c.items.length || c.blines)
    });
  }
  return out.sort((x, y) => x.points - y.points);
}

module.exports = { rewardsFor };
