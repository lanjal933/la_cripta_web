// Parte con base de datos de la primera tanda de la Temporada 1. Todo corre dentro de una transacción (`tx`).
// Estas funciones solo se llaman desde rutas detrás de `requireSeasonStarted` (o desde un gancho con la misma puerta).
const { audit } = require('./audit');
const { HttpError } = require('./httpError');
const { changeBlines } = require('./economy');
const { recipeByMarketId, materialBySlug, factionBySlug } = require('./season1Data');
const crafting = require('./crafting');
const fac = require('./factions');
const { rewardsFor } = require('./factionRewards');

const SEASON_SLUG = 'temporada-1';

async function findSeason(tx) {
  const s = await tx.season.findUnique({ where: { slug: SEASON_SLUG } });
  if (!s) throw new HttpError(503, 'La temporada todavía no está cargada');
  return s;
}

const itemByMarketId = (tx, marketId) => tx.item.findFirst({ where: { properties: { path: ['marketId'], equals: marketId } } });

/** Personaje del usuario, Cripta y aprobado. */
async function ownCharacter(tx, userId, characterId) {
  const c = typeof characterId === 'string' && await tx.character.findUnique({ where: { id: characterId } });
  if (!c || c.ownerId !== userId) throw new HttpError(404, 'Personaje no encontrado');
  if (c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(409, 'Solo los personajes Cripta aprobados participan');
  return c;
}

/** Suma al inventario (apila con lo suelto y sin equipar). */
async function giveItem(tx, { characterId, itemId, quantity, origin = 'REWARD', sessionRef = null }) {
  const existing = await tx.inventoryEntry.findFirst({ where: { characterId, itemId, containerId: null, equipped: false } });
  if (existing) return tx.inventoryEntry.update({ where: { id: existing.id }, data: { quantity: { increment: quantity } } });
  return tx.inventoryEntry.create({ data: { characterId, itemId, quantity, origin, sessionRef } });
}

/** Resta del inventario (solo lo suelto y sin equipar). Falla sin tocar nada si no alcanza. */
async function takeItem(tx, { characterId, itemId, quantity }) {
  const entries = await tx.inventoryEntry.findMany({ where: { characterId, itemId, containerId: null, equipped: false }, orderBy: { createdAt: 'asc' } });
  if (entries.reduce((s, e) => s + e.quantity, 0) < quantity) throw new HttpError(409, 'No tenés suficientes unidades sueltas de ese objeto');
  let left = quantity;
  for (const e of entries) {
    if (left <= 0) break;
    const use = Math.min(e.quantity, left);
    if (use === e.quantity) await tx.inventoryEntry.delete({ where: { id: e.id } });
    else await tx.inventoryEntry.update({ where: { id: e.id }, data: { quantity: { decrement: use } } });
    left -= use;
  }
}

/** Saquito de materiales: slug → cantidad. */
async function materialBag(tx, characterId) {
  const rows = await tx.inventoryEntry.findMany({
    where: { characterId, containerId: null, item: { material: { isNot: null } } },
    include: { item: { select: { slug: true } } }
  });
  const bag = new Map();
  for (const r of rows) bag.set(r.item.slug, (bag.get(r.item.slug) || 0) + r.quantity);
  return bag;
}

/**
 * Descuento del Taller General para este personaje y esta receta: el de su facción (si la especialidad coincide)
 * más, cuando existan, los de Hogares y Talleres (hoy 0). craftFee aplica el tope.
 */
async function craftDiscountPct(tx, character, recipe) {
  const season = await findSeason(tx);
  const m = season && await activeMembership(tx, character.id, season.id);
  const faction = m ? crafting.factionCraftDiscount(m.faction.slug, recipe) : 0;
  const hogar = 0;
  return faction + hogar;
}

/** Fabrica 1 unidad de una receta. Cobra el 20% (menos descuento), gasta los materiales y entrega el objeto. */
async function craft(tx, { character, marketId, actorId, source, idempotencyKey = null }) {
  const recipe = recipeByMarketId.get(marketId);
  if (!recipe || recipe.excludedFromShop) throw new HttpError(404, 'Receta no encontrada');
  const result = await itemByMarketId(tx, marketId);
  if (!result || !result.active) throw new HttpError(404, 'Ese objeto no está disponible');

  const bag = await materialBag(tx, character.id);
  const check = crafting.checkCraft(recipe, bag);
  if (!check.ok) throw new HttpError(409, 'Te faltan materiales', { missing: check.missing });

  const fee = crafting.craftFee(result.value, await craftDiscountPct(tx, character, recipe));
  const { balance } = await changeBlines(tx, {
    characterId: character.id, amount: -fee.fee, type: 'CRAFT', reason: `Taller General: ${result.name}`, actorId, source,
    idempotencyKey: idempotencyKey ? `craft:${actorId}:${idempotencyKey}` : null
  });
  for (const ing of recipe.ingredients) {
    const m = await tx.item.findUnique({ where: { slug: ing.material } });
    if (!m) throw new HttpError(500, `Falta cargar el material ${ing.material}`);
    await takeItem(tx, { characterId: character.id, itemId: m.id, quantity: ing.quantity });
  }
  await giveItem(tx, { characterId: character.id, itemId: result.id, quantity: 1, origin: 'CRAFT' });
  await audit({
    actorId, action: 'craft', entityType: 'Character', entityId: character.id, source,
    after: { item: result.slug, fee: fee.fee, discounted: fee.discounted, ingredients: recipe.ingredients }, reason: `Taller General: ${result.name}`
  }, tx);
  return { item: { slug: result.slug, name: result.name }, fee, balance };
}

/** Entrega materiales (los componentes aprobados por un DM): respeta el tope por sesión. */
async function grantMaterials(tx, { characterId, slugs, sessionRef, actorId, source }) {
  const granted = [];
  for (const slug of slugs) {
    if (!materialBySlug.has(slug)) throw new HttpError(400, `Material desconocido: ${slug}`);
    const it = await tx.item.findUnique({ where: { slug } });
    if (!it) throw new HttpError(500, `Falta cargar el material ${slug}`);
    await giveItem(tx, { characterId, itemId: it.id, quantity: 1, origin: 'LOOT', sessionRef });
    granted.push(slug);
  }
  await audit({ actorId, action: 'materials.grant', entityType: 'Character', entityId: characterId, source, after: { slugs: granted }, sessionRef }, tx);
  return granted;
}

/** Entrega lo elegido de una recompensa de facción (blines + objetos). */
async function grantReward(tx, { character, picked, reason, actorId, source, sessionRef }) {
  if (picked.blines) await changeBlines(tx, { characterId: character.id, amount: picked.blines, type: 'REWARD', reason, actorId, source, sessionRef });
  for (const it of picked.items) {
    const row = it.kind === 'material' ? await tx.item.findUnique({ where: { slug: it.slug } }) : await itemByMarketId(tx, it.marketId);
    if (!row) throw new HttpError(500, `Falta cargar el objeto ${it.name}`);
    await giveItem(tx, { characterId: character.id, itemId: row.id, quantity: it.quantity, origin: 'REWARD', sessionRef });
  }
}

async function activeMembership(tx, characterId, seasonId) {
  return tx.factionMembership.findFirst({ where: { characterId, seasonId, leftAt: null }, include: { faction: true } });
}

async function joinFaction(tx, { character, factionSlug, actorId, source }) {
  const def = factionBySlug.get(factionSlug);
  const faction = def && await tx.faction.findUnique({ where: { slug: factionSlug } });
  if (!faction || !faction.active) throw new HttpError(404, 'Facción no encontrada');
  const season = await findSeason(tx);
  const current = await activeMembership(tx, character.id, season.id);
  const last = await tx.factionMembership.findFirst({ where: { characterId: character.id, seasonId: season.id }, orderBy: { joinedAt: 'desc' } });
  const err = fac.canJoin(character, current || last);
  if (err) throw new HttpError(409, err);
  // Si vuelve a una facción de la que ya salió, retoma sus puntos.
  const prev = await tx.factionMembership.findFirst({ where: { characterId: character.id, seasonId: season.id, factionId: faction.id } });
  const m = prev
    ? await tx.factionMembership.update({ where: { id: prev.id }, data: { leftAt: null, rejoinAfter: null } })
    : await tx.factionMembership.create({ data: { seasonId: season.id, characterId: character.id, factionId: faction.id } });
  await audit({ actorId, action: 'faction.join', entityType: 'Character', entityId: character.id, source, after: { faction: factionSlug } }, tx);
  return m;
}

async function leaveFaction(tx, { character, actorId, source }) {
  const season = await findSeason(tx);
  const current = await activeMembership(tx, character.id, season.id);
  if (!current) throw new HttpError(409, 'No pertenecés a ninguna facción');
  const days = require('./season1Data').tuning.factions.switchCooldownDays;
  const m = await tx.factionMembership.update({
    where: { id: current.id }, data: { leftAt: new Date(), rejoinAfter: new Date(Date.now() + days * 86400000) }
  });
  await audit({ actorId, action: 'faction.leave', entityType: 'Character', entityId: character.id, source, after: { faction: current.faction.slug } }, tx);
  return m;
}

/** Puntos de facción por partida jugada (se llama al cerrar la expedición, una vez por personaje). */
async function awardGamePoints(tx, { characterId, expeditionId, rng, actorId, source }) {
  const season = await tx.season.findUnique({ where: { slug: SEASON_SLUG } });
  if (!season) return null;
  const m = await activeMembership(tx, characterId, season.id);
  if (!m) return null;
  const key = `pf:${expeditionId}:${characterId}`;
  if (await tx.reputationEvent.findUnique({ where: { idempotencyKey: key } })) return null;
  const r = fac.addPoints(m.points, fac.rollGamePoints(rng));
  if (r.applied <= 0) return r;
  await tx.reputationEvent.create({
    data: { seasonId: season.id, characterId, factionId: m.factionId, points: r.applied, source: 'expedicion_global', expeditionId, idempotencyKey: key }
  });
  await tx.factionMembership.update({ where: { id: m.id }, data: { points: r.after } });
  await audit({ actorId, action: 'faction.points', entityType: 'Character', entityId: characterId, source, before: { points: r.before }, after: { points: r.after }, sessionRef: expeditionId }, tx);
  return r;
}

/** Retira una recompensa de facción ya alcanzada. Cada una se retira una sola vez (idempotencyKey única). */
async function claimFactionReward(tx, { character, points, choice, actorId, source }) {
  const season = await findSeason(tx);
  const m = await activeMembership(tx, character.id, season.id);
  if (!m) throw new HttpError(409, 'No pertenecés a ninguna facción');
  const reward = rewardsFor(m.faction.slug).find((r) => r.points === points);
  if (!reward) throw new HttpError(404, 'Recompensa inexistente');
  if (reward.points > m.points) throw new HttpError(409, 'Todavía no alcanzaste esos puntos');
  let picked;
  try { picked = fac.pickChoice(reward, choice); } catch (e) { throw new HttpError(400, e.message); }
  const key = `pfclaim:${m.id}:${points}`;
  if (await tx.reputationEvent.findUnique({ where: { idempotencyKey: key } })) throw new HttpError(409, 'Esa recompensa ya la retiraste');
  await tx.reputationEvent.create({
    data: { seasonId: season.id, characterId: character.id, factionId: m.factionId, points: 0, source: `claim:${points}`, idempotencyKey: key }
  });
  await grantReward(tx, { character, picked, reason: `Facción ${m.faction.name}: ${reward.title}`, actorId, source });
  return { reward: reward.title, picked };
}

/** PF ya retirados de la facción actual (para mostrar qué falta). */
async function claimedPoints(tx, characterId, seasonId) {
  const rows = await tx.reputationEvent.findMany({ where: { characterId, seasonId, source: { startsWith: 'claim:' } }, select: { source: true } });
  return new Set(rows.map((r) => Number(r.source.slice(6))));
}

/** Vende 1 unidad de un objeto a una facción: paga entre -5% y +30% del valor; sin ser tu facción, arancel de 50 a 200. */
async function sellToFaction(tx, { character, factionSlug, itemSlug, rng, actorId, source, idempotencyKey = null }) {
  const season = await findSeason(tx);
  const faction = await tx.faction.findUnique({ where: { slug: factionSlug } });
  if (!faction || !faction.active) throw new HttpError(404, 'Facción no encontrada');
  const item = await tx.item.findUnique({ where: { slug: itemSlug } });
  if (!item || item.kind === 'service' || !item.active) throw new HttpError(404, 'Objeto no encontrado');
  const own = await activeMembership(tx, character.id, season.id);
  const group = crafting.itemGroup({ slug: item.slug, marketId: item.properties?.marketId });
  const sale = fac.salePayout({ value: item.value, group, factionSlug, ownFactionSlug: own?.faction.slug || null, rng });

  await takeItem(tx, { characterId: character.id, itemId: item.id, quantity: 1 });
  if (sale.net !== 0) {
    await changeBlines(tx, {
      characterId: character.id, amount: sale.net, type: 'SALE', actorId, source,
      reason: `Venta a ${faction.name}: ${item.name} (${sale.pct}% del valor${sale.tariff ? `, arancel ${sale.tariff}` : ''})`,
      idempotencyKey: idempotencyKey ? `fsell:${actorId}:${idempotencyKey}` : null
    });
  }
  await audit({ actorId, action: 'faction.sell', entityType: 'Character', entityId: character.id, source, after: { item: item.slug, faction: factionSlug, ...sale } }, tx);
  return { item: { slug: item.slug, name: item.name }, faction: { slug: faction.slug, name: faction.name }, ...sale };
}

/**
 * Regalo entre personajes. `to` puede ser un personaje (shortId) o un DM registrado: en ese caso el objeto
 * se elimina (sirve para "entregar" cosas a la narrativa). Los blines solo van a personajes.
 */
async function giftItem(tx, { from, toCharacter = null, itemSlug, quantity = 1, actorId, source, note }) {
  const item = await tx.item.findUnique({ where: { slug: itemSlug } });
  if (!item || item.kind === 'service') throw new HttpError(404, 'Objeto no encontrado');
  if (toCharacter && toCharacter.id === from.id) throw new HttpError(400, 'No podés regalarte a vos mismo');
  await takeItem(tx, { characterId: from.id, itemId: item.id, quantity });
  if (toCharacter) await giveItem(tx, { characterId: toCharacter.id, itemId: item.id, quantity, origin: 'REWARD' });
  await audit({
    actorId, action: toCharacter ? 'gift.item' : 'gift.item.destroy', entityType: 'Character', entityId: from.id, source,
    after: { item: item.slug, quantity, to: toCharacter?.id || 'DM' }, reason: note
  }, tx);
  return { item: { slug: item.slug, name: item.name }, quantity, destroyed: !toCharacter };
}

async function giftBlines(tx, { from, toCharacter, amount, actorId, source, note }) {
  if (toCharacter.id === from.id) throw new HttpError(400, 'No podés regalarte a vos mismo');
  await changeBlines(tx, { characterId: from.id, amount: -amount, type: 'TRANSFER', reason: `Regalo a ${toCharacter.name}${note ? `: ${note}` : ''}`, actorId, source });
  await changeBlines(tx, { characterId: toCharacter.id, amount, type: 'TRANSFER', reason: `Regalo de ${from.name}${note ? `: ${note}` : ''}`, actorId, source });
  return { amount };
}

module.exports = {
  SEASON_SLUG, findSeason, craftDiscountPct, ownCharacter, itemByMarketId, giveItem, takeItem, materialBag, craft, grantMaterials, grantReward,
  activeMembership, joinFaction, leaveFaction, awardGamePoints, claimFactionReward, claimedPoints, sellToFaction, giftItem, giftBlines
};
