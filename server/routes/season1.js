const express = require('express');
const prisma = require('../lib/prisma');
const { HttpError } = require('../lib/httpError');
const { auth } = require('../middleware/auth');
const lore = require('../data/season1/lore.json');
const d = require('../lib/season1Data');
const crafting = require('../lib/crafting');
const fac = require('../lib/factions');
const { rewardsFor } = require('../lib/factionRewards');
const svc = require('../lib/season1Service');

/**
 * Primera tanda de la Temporada 1: crafteo, facciones y venta a facciones.
 * Se monta en server.js detrás de `requireSeasonStarted`, así antes de la fecha de lanzamiento responde 404.
 */
const TX = { timeout: 20000 };
const router = express.Router();

const handle = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    if (e?.code === 'P2002') return res.status(409).json({ error: 'Esa operación ya se hizo', duplicate: true });
    next(e);
  }
};
const idemOk = (k) => k === undefined || (typeof k === 'string' && k.length <= 128);

// Públicas (ya detrás de la puerta de fecha): las páginas las usan para saber si la temporada empezó y mostrar el lore.
router.get('/status', (req, res) => res.json({ started: true }));
router.get('/lore', (req, res) => res.json(lore));

// ───────── Crafteo ─────────

// Lista de recetas con lo que cuesta hacerlas en el Taller General (el descuento sale marcado).
router.get('/crafting/recipes', auth, handle(async (req, res) => {
  // Con ?characterId= el descuento de su facción sale ya aplicado (y marcado).
  const character = req.query.characterId ? await svc.ownCharacter(prisma, req.user.id, String(req.query.characterId)) : null;
  const items = await prisma.item.findMany({ where: { active: true, properties: { path: ['marketId'], not: null } }, select: { slug: true, name: true, value: true, properties: true } });
  const byMarket = new Map(items.map((i) => [i.properties.marketId, i]));
  const out = [];
  for (const r of d.recipes.filter((x) => !x.excludedFromShop && byMarket.has(x.marketId))) {
    const it = byMarket.get(r.marketId);
    const disc = character ? await svc.craftDiscountPct(prisma, character, r) : 0;
    out.push({
      marketId: r.marketId, slug: it.slug, name: it.name, category: r.category, tool: r.tool, otherInputs: r.otherInputs || [],
      ingredients: r.ingredients.map((i) => ({ ...i, name: d.materialBySlug.get(i.material).name })),
      fee: crafting.craftFee(it.value, disc)
    });
  }
  res.json({ feePct: d.tuning.crafting.feePct, recipes: out });
}));

// Saquito de materiales: 4 tipos de 8 materiales, con lo que tiene cada personaje.
router.get('/crafting/bag/:characterId', auth, handle(async (req, res) => {
  const c = await svc.ownCharacter(prisma, req.user.id, req.params.characterId);
  const bag = await svc.materialBag(prisma, c.id);
  res.json({
    groups: d.GROUPS.map((g) => ({
      group: g,
      materials: d.materials.filter((m) => m.group === g).map((m) => ({ slug: m.slug, name: m.name, rarity: m.rarity, quantity: bag.get(m.slug) || 0 }))
    }))
  });
}));

// Qué producto crean los materiales tocados en la grilla (recetas que usan exactamente esos materiales).
router.post('/crafting/preview', auth, handle(async (req, res) => {
  const sel = req.body?.materials;
  if (!Array.isArray(sel) || sel.length < 1 || sel.length > 9 || sel.some((s) => !d.materialBySlug.has(s))) throw new HttpError(400, 'Elegí de 1 a 9 materiales');
  res.json({ recipes: crafting.recipesUsing(new Set(sel)).map((r) => ({ marketId: r.marketId, name: r.name, ingredients: r.ingredients })) });
}));

router.post('/crafting/craft', auth, handle(async (req, res) => {
  const { characterId, marketId, idempotencyKey } = req.body || {};
  if (typeof marketId !== 'string' || !idemOk(idempotencyKey)) throw new HttpError(400, 'Datos inválidos');
  const out = await prisma.$transaction(async (tx) => {
    const character = await svc.ownCharacter(tx, req.user.id, characterId);
    return svc.craft(tx, { character, marketId, actorId: req.user.id, source: req.source || 'WEB', idempotencyKey });
  }, TX);
  res.json(out);
}));

// ───────── Facciones ─────────

router.get('/factions', handle(async (req, res) => {
  res.json({
    minLevel: d.tuning.factions.minLevel, maxPoints: d.tuning.factions.maxPoints,
    factions: d.factions.map(({ rewardGroups, themeItems, ...f }) => f)
  });
}));

// Estado de un personaje: su facción, puntos y recompensas disponibles.
router.get('/factions/me/:characterId', auth, handle(async (req, res) => {
  const c = await svc.ownCharacter(prisma, req.user.id, req.params.characterId);
  const season = await svc.findSeason(prisma);
  const m = await svc.activeMembership(prisma, c.id, season.id);
  if (!m) return res.json({ member: false, canJoin: fac.canJoin(c, null) === null, reason: fac.canJoin(c, null) });
  const claimed = await svc.claimedPoints(prisma, c.id, season.id);
  res.json({
    member: true, faction: { slug: m.faction.slug, name: m.faction.name }, points: m.points,
    rewards: rewardsFor(m.faction.slug).map((r) => ({ ...r, reached: r.points <= m.points, claimed: claimed.has(r.points) }))
  });
}));

router.post('/factions/join', auth, handle(async (req, res) => {
  const { characterId, factionSlug } = req.body || {};
  if (typeof factionSlug !== 'string') throw new HttpError(400, 'Elegí una facción');
  await prisma.$transaction(async (tx) => {
    const character = await svc.ownCharacter(tx, req.user.id, characterId);
    await svc.joinFaction(tx, { character, factionSlug, actorId: req.user.id, source: req.source || 'WEB' });
  }, TX);
  res.json({ ok: true });
}));

router.post('/factions/leave', auth, handle(async (req, res) => {
  await prisma.$transaction(async (tx) => {
    const character = await svc.ownCharacter(tx, req.user.id, req.body?.characterId);
    await svc.leaveFaction(tx, { character, actorId: req.user.id, source: req.source || 'WEB' });
  }, TX);
  res.json({ ok: true });
}));

router.post('/factions/claim', auth, handle(async (req, res) => {
  const { characterId, points, choice } = req.body || {};
  if (!Number.isInteger(points)) throw new HttpError(400, 'Indicá qué recompensa retirás');
  const out = await prisma.$transaction(async (tx) => {
    const character = await svc.ownCharacter(tx, req.user.id, characterId);
    return svc.claimFactionReward(tx, { character, points, choice, actorId: req.user.id, source: req.source || 'WEB' });
  }, TX);
  res.json(out);
}));

// Antes de vender: el rango posible de pago, sin tirar el azar.
router.get('/factions/sell-preview', auth, handle(async (req, res) => {
  const { itemSlug, factionSlug, characterId } = req.query;
  const item = await prisma.item.findUnique({ where: { slug: String(itemSlug) } });
  if (!item || !d.factionBySlug.has(String(factionSlug))) throw new HttpError(404, 'No encontrado');
  const c = await svc.ownCharacter(prisma, req.user.id, String(characterId));
  const season = await svc.findSeason(prisma);
  const own = await svc.activeMembership(prisma, c.id, season.id);
  const group = crafting.itemGroup({ slug: item.slug, marketId: item.properties?.marketId });
  res.json({ item: item.name, group, value: item.value, ...fac.salePreviewRange({ value: item.value, group, factionSlug: String(factionSlug), ownFactionSlug: own?.faction.slug || null }) });
}));

router.post('/factions/sell', auth, handle(async (req, res) => {
  const { characterId, factionSlug, itemSlug, idempotencyKey } = req.body || {};
  if (typeof factionSlug !== 'string' || typeof itemSlug !== 'string' || !idemOk(idempotencyKey)) throw new HttpError(400, 'Datos inválidos');
  const out = await prisma.$transaction(async (tx) => {
    const character = await svc.ownCharacter(tx, req.user.id, characterId);
    return svc.sellToFaction(tx, { character, factionSlug, itemSlug, actorId: req.user.id, source: req.source || 'WEB', idempotencyKey });
  }, TX);
  res.json(out);
}));

module.exports = router;
