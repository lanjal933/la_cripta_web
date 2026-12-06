const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { HttpError } = require('../lib/httpError');
const { auth, requireRole, requireRoleOrBot } = require('../middleware/auth');
const { BOOST, TIERS, MODES, BAND_LABEL, rollChest, picksForLevel, resolveWishes, draftTurns, currentTurn } = require('../lib/chests');
const { addItem } = require('../lib/economy');
const { depositVault, grantKeys } = require('../lib/vault');
const { chestKeys } = require('../lib/workRules');
const { SHORT_ID_RE, atLeast } = require('../lib/characterRules');

/**
 * Cofres por rango (I–VI). El DM abre un cofre para varios personajes: sale un montón compartido y
 * cada personaje puede llevarse tantos objetos como su nivel permite (1-4 → 1, 5-8 → 2, 9+ → 3).
 * Cuatro modos de reparto:
 *   orden (por defecto)  · "Lanzar tiradas" sortea el orden de elección: los turnos de todos se mezclan al azar,
 *                          cada uno elige en su turno y a todos les tiene que tocar al menos 1 objeto.
 *   tirada · cada jugador anota los objetos que quiere y el DM resuelve: se tira un d20
 *                          por objeto entre los interesados, gana el más alto.
 *   dm                   · el DM decide a quién le toca cada objeto.
 *   rapido               · el primero que lo elige se lo lleva (cupo por personaje igual).
 * Quedan en LootRoll con chestType "tierN" y results = { v: 3, mode, pool, characters, log }.
 */
const router = express.Router();
router.use(auth);

const TTL_HOURS = 24;
const MAX_TARGETS = 12;
const EXTRA_WISHES = 3; // cuántos objetos de más puede anotar quien juega a la tirada

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    next(e);
  }
};

const whereRef = (ref) => (SHORT_ID_RE.test(String(ref).toUpperCase()) ? { shortId: String(ref).toUpperCase() } : { id: String(ref) });
const isTier = (roll) => /^tier[1-6]$/.test(roll.chestType) && roll.results?.v === 3;
const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

// Lo que ve quien consulta. Lo que anotó cada jugador no se muestra (solo cuántos objetos anotó).
function present(roll) {
  const r = roll.results;
  const byChar = new Map(r.characters.map((c) => [c.characterId, c]));
  const tier = Number(roll.chestType.slice(4));
  return {
    id: roll.id, tier, label: r.boost ? BOOST.label : TIERS[tier].label, boost: !!r.boost, xp: r.xp || 0, status: roll.status, expiresAt: roll.expiresAt,
    open: roll.status === 'PREVIEW' && roll.expiresAt > new Date(),
    mode: r.mode, openerDiscordId: r.openerDiscordId,
    draft: r.draft ? { order: r.draft.turns.map((id) => ({ characterId: id, name: byChar.get(id)?.name })), ...currentTurn(r),
      currentName: byChar.get(currentTurn(r).characterId)?.name } : null,
    pool: r.pool.map((i) => ({
      slug: i.slug, name: i.name, category: i.category, band: i.band, bandLabel: BAND_LABEL[i.band], price: i.price,
      takenBy: i.takenBy ? { characterId: i.takenBy, name: byChar.get(i.takenBy)?.name } : null
    })),
    characters: r.characters.map((c) => ({
      characterId: c.characterId, shortId: c.shortId, name: c.name, level: c.level, picks: c.picks, ownerDiscordId: c.ownerDiscordId,
      blines: c.blines, took: c.took, wished: (c.wishes || []).length, claimed: c.took.length >= c.picks || !!c.done
    })),
    log: r.log || []
  };
}

const isManager = (user, roll) => roll.actorId === user.id || atLeast(user, 'DM');
const canViewRoll = (user, roll) => isManager(user, roll) || roll.results.characters.some((c) => c.ownerId === user.id);

/** Candado de fila + cofre abierto: base de toda operación que cambia el cofre. */
async function lockOpen(tx, id) {
  await tx.$queryRaw`SELECT id FROM "LootRoll" WHERE id = ${id} FOR UPDATE`;
  const roll = await tx.lootRoll.findUnique({ where: { id } });
  if (!roll || !isTier(roll)) throw new HttpError(404, 'Cofre no encontrado');
  if (roll.status !== 'PREVIEW' || roll.expiresAt <= new Date()) throw new HttpError(409, 'Este cofre ya está cerrado');
  return roll;
}

const labelOf = (roll) => (roll.results.boost ? BOOST.label : TIERS[Number(roll.chestType.slice(4))].label);

async function giveItems(tx, req, roll, me, items) {
  const reason = `${labelOf(roll)} (cofre ${roll.id})`;
  for (const it of items) {
    await addItem(tx, { characterId: me.characterId, item: { slug: it.slug, name: it.name, category: it.category },
      origin: 'LOOT', sessionRef: roll.sessionRef, actorId: req.user.id, source: req.source || 'WEB', reason });
    it.takenBy = me.characterId;
    me.took.push(it.name);
  }
}

// Los blines se pagan una sola vez por personaje (clave idempotente), al cerrar o al terminar de elegir.
// Los blines del cofre no van a la cartera: quedan en la bóveda. Cada cofre da llaves (1 y 20% de una extra).
async function payBlines(tx, req, roll, me) {
  if (me.paid) return;
  const base = {
    characterId: me.characterId, reason: `${labelOf(roll)} (cofre ${roll.id})`, actorId: req.user.id,
    sessionRef: roll.sessionRef, source: req.source || 'WEB'
  };
  if (me.blines) await depositVault(tx, { ...base, amount: me.blines });
  me.keys = chestKeys();
  await grantKeys(tx, { ...base, count: me.keys });
  me.paid = true;
}

// XP extra del cofre (baúl de boost), una sola vez por personaje
async function payXp(tx, req, roll, me) {
  const amount = roll.results.xp;
  if (!amount || me.xpPaid) return;
  const fresh = await tx.character.findUnique({ where: { id: me.characterId } });
  await tx.character.update({ where: { id: me.characterId }, data: { xp: fresh.xp + amount } });
  await audit({ actorId: req.user.id, action: 'character.xp', entityType: 'Character', entityId: me.characterId, source: req.source || 'WEB',
    before: { xp: fresh.xp }, after: { xp: fresh.xp + amount }, reason: `${labelOf(roll)} (cofre ${roll.id})`, sessionRef: roll.sessionRef }, tx);
  me.xpPaid = true;
}

const save = (tx, roll, r) => tx.lootRoll.update({ where: { id: roll.id }, data: { results: r } });

router.get('/tiers', (req, res) => {
  res.json(Object.entries(TIERS).map(([tier, c]) => ({ tier: Number(tier), label: c.label, blines: c.blines })));
});

/**
 * Baúl de Boost: lo entrega un admin (o el bot, que ya verificó el rol de Discord) a un personaje.
 * 10 objetos con la rareza del rango V, elige 4, y se lleva 100 blines y 5 XP. body: { character: id o DNI }
 */
router.post('/boost', requireRoleOrBot('ADMIN'), handle(async (req, res) => {
  const ref = req.body?.character;
  if (!ref) throw new HttpError(400, 'Indicá el personaje');
  const c = await prisma.character.findUnique({ where: whereRef(ref), include: { owner: { select: { id: true, discordId: true, username: true } } } });
  if (!c) throw new HttpError(404, 'Personaje no encontrado');
  if (c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(409, `${c.name} no es un personaje Cripta aprobado`);
  const { items } = rollChest(BOOST.tier, Math.random, undefined, 0, BOOST.poolSize);
  const results = {
    v: 3, mode: 'rapido', boost: true, xp: BOOST.xp, openerDiscordId: req.user.discordId || null, log: [], draft: null,
    pool: items.map((i) => ({ ...i, takenBy: null })),
    characters: [{
      characterId: c.id, shortId: c.shortId, name: c.name, level: c.level, picks: BOOST.picks, ownerId: c.owner.id,
      ownerDiscordId: c.owner.discordId, ownerName: c.owner.username, blines: BOOST.blines, paid: false, done: false, took: [], wishes: []
    }]
  };
  const roll = await prisma.lootRoll.create({
    data: { chestType: `tier${BOOST.tier}`, actorId: req.user.id, results, expiresAt: new Date(Date.now() + 7 * 24 * 3600000) }
  });
  await audit({ actorId: req.user.id, action: 'chest.open', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB',
    after: { boost: true, character: c.shortId, poolSize: items.length } });
  res.status(201).json(present(roll));
}));

/** body: { tier: 1-6, characters: [id o DNI], mode?: tirada|dm|rapido, sessionRef? } */
router.post('/open', requireRole('DM'), handle(async (req, res) => {
  const { tier, characters, sessionRef } = req.body || {};
  const mode = req.body?.mode || 'orden';
  if (!TIERS[tier]) throw new HttpError(400, 'Rango de cofre inválido (1 a 6)');
  if (!MODES.includes(mode)) throw new HttpError(400, 'Modo inválido (tirada, dm o rapido)');
  if (!Array.isArray(characters) || !characters.length) throw new HttpError(400, 'Indicá al menos un personaje');
  if (characters.length > MAX_TARGETS) throw new HttpError(400, `Máximo ${MAX_TARGETS} personajes por cofre`);

  const found = [];
  for (const ref of characters) {
    const c = await prisma.character.findUnique({ where: whereRef(ref), include: { owner: { select: { id: true, discordId: true, username: true } } } });
    if (!c) throw new HttpError(404, `Personaje no encontrado: ${ref}`);
    if (c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(409, `${c.name} no es un personaje Cripta aprobado`);
    if (found.some((f) => f.id === c.id)) throw new HttpError(400, `${c.name} está repetido`);
    found.push(c);
  }

  const picks = found.map((c) => picksForLevel(c.level));
  const { items } = rollChest(tier, Math.random, undefined, picks.reduce((a, b) => a + b, 0));
  const [lo, hi] = TIERS[tier].blines;
  const results = {
    v: 3, mode, openerDiscordId: req.user.discordId || null, log: [], draft: null,
    pool: items.map((i) => ({ ...i, takenBy: null })),
    characters: found.map((c, k) => ({
      characterId: c.id, shortId: c.shortId, name: c.name, level: c.level, picks: picks[k], ownerId: c.owner.id,
      ownerDiscordId: c.owner.discordId, ownerName: c.owner.username, blines: randInt(lo, hi), paid: false, done: false, took: [], wishes: []
    }))
  };
  const roll = await prisma.lootRoll.create({
    data: {
      chestType: `tier${tier}`, actorId: req.user.id, results,
      sessionRef: typeof sessionRef === 'string' ? sessionRef.slice(0, 64) : null,
      expiresAt: new Date(Date.now() + TTL_HOURS * 3600000)
    }
  });
  await audit({ actorId: req.user.id, action: 'chest.open', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB',
    after: { tier, mode, poolSize: items.length, characters: found.map((c) => c.shortId) }, sessionRef: roll.sessionRef });
  res.status(201).json(present(roll));
}));

router.get('/:id', handle(async (req, res) => {
  const roll = await prisma.lootRoll.findUnique({ where: { id: req.params.id } });
  if (!roll || !isTier(roll) || !canViewRoll(req.user, roll)) throw new HttpError(404, 'Cofre no encontrado');
  res.json(present(roll));
}));

const findMine = (r, user, characterId) => {
  const me = r.characters.find((c) => c.characterId === characterId || c.shortId === String(characterId).toUpperCase());
  if (!me) throw new HttpError(404, 'Ese personaje no está en este cofre');
  if (me.ownerId !== user.id) throw new HttpError(403, 'Solo el dueño del personaje puede hacerlo');
  return me;
};
const itemOf = (r, slug) => {
  const it = r.pool.find((i) => i.slug === slug);
  if (!it) throw new HttpError(400, `Ese objeto no está en el cofre: ${slug}`);
  return it;
};
const slugList = (body) => {
  const { slugs } = body || {};
  if (!Array.isArray(slugs) || !slugs.length || slugs.some((s) => typeof s !== 'string')) throw new HttpError(400, 'Elegí al menos un objeto');
  return [...new Set(slugs)];
};

/** Modo rápido: el primero que elige se lo lleva. body: { characterId, slugs } */
router.post('/:id/claim', handle(async (req, res) => {
  const chosen = slugList(req.body);
  const out = await prisma.$transaction(async (tx) => {
    const roll = await lockOpen(tx, req.params.id);
    const r = roll.results;
    if (r.mode !== 'rapido') throw new HttpError(409, 'Este cofre no es de elección rápida');
    const me = findMine(r, req.user, req.body.characterId);
    if (me.done) throw new HttpError(409, `${me.name} ya eligió su parte`);
    const room = me.picks - me.took.length;
    if (chosen.length > room) throw new HttpError(400, `${me.name} puede llevarse hasta ${room} objeto${room === 1 ? '' : 's'} (por su nivel)`);
    const picked = chosen.map((slug) => {
      const it = itemOf(r, slug);
      if (it.takenBy) throw new HttpError(409, `${it.name} ya se lo llevó otro jugador`);
      return it;
    });
    await giveItems(tx, req, roll, me, picked);
    me.done = true;
    await payBlines(tx, req, roll, me);
    await payXp(tx, req, roll, me);
    // Cuando todos eligieron, el cofre se cierra solo
    const everyone = r.characters.every((c) => c.done);
    const updated = await tx.lootRoll.update({ where: { id: roll.id },
      data: everyone ? { results: r, status: 'APPLIED', appliedAt: new Date() } : { results: r } });
    await audit({ actorId: req.user.id, action: 'chest.claim', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB',
      after: { character: me.shortId, items: picked.map((i) => i.slug), blines: me.blines }, sessionRef: roll.sessionRef }, tx);
    return updated;
  }, { timeout: 30000 });
  res.json(present(out));
}));

/** Modo tirada: el jugador anota (o corrige) los objetos que quiere. body: { characterId, slugs } */
router.post('/:id/wish', handle(async (req, res) => {
  const chosen = slugList(req.body);
  const out = await prisma.$transaction(async (tx) => {
    const roll = await lockOpen(tx, req.params.id);
    const r = roll.results;
    if (r.mode !== 'tirada') throw new HttpError(409, 'Este cofre no se reparte por tiradas');
    const me = findMine(r, req.user, req.body.characterId);
    const max = me.picks + EXTRA_WISHES;
    if (chosen.length > max) throw new HttpError(400, `Podés anotar hasta ${max} objetos`);
    chosen.forEach((s) => itemOf(r, s));
    me.wishes = chosen;
    return save(tx, roll, r);
  });
  res.json(present(out));
}));

/** Modo tirada: el DM tira los d20 y se reparte. Cierra el cofre. */
router.post('/:id/resolve', handle(async (req, res) => {
  const out = await prisma.$transaction(async (tx) => {
    const roll = await lockOpen(tx, req.params.id);
    if (!isManager(req.user, roll)) throw new HttpError(403, 'Solo quien abrió el cofre puede resolverlo');
    const r = roll.results;
    if (r.mode !== 'tirada') throw new HttpError(409, 'Este cofre no se reparte por tiradas');
    const { assignments, log } = resolveWishes(r.pool, r.characters);
    for (const a of assignments) {
      const me = r.characters.find((c) => c.characterId === a.characterId);
      await giveItems(tx, req, roll, me, [r.pool.find((i) => i.slug === a.slug)]);
    }
    for (const me of r.characters) { me.done = true; await payBlines(tx, req, roll, me); }
    r.log = log;
    const updated = await tx.lootRoll.update({ where: { id: roll.id }, data: { results: r, status: 'APPLIED', appliedAt: new Date() } });
    await audit({ actorId: req.user.id, action: 'chest.resolve', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB',
      after: { assignments }, sessionRef: roll.sessionRef }, tx);
    return updated;
  }, { timeout: 30000 });
  res.json(present(out));
}));

/** Modo orden: "Lanzar tiradas". Sortea el orden de elección (una sola vez). */
router.post('/:id/start', handle(async (req, res) => {
  const out = await prisma.$transaction(async (tx) => {
    const roll = await lockOpen(tx, req.params.id);
    if (!isManager(req.user, roll)) throw new HttpError(403, 'Solo el DM (o quien abrió el cofre) puede lanzar las tiradas');
    const r = roll.results;
    if (r.mode !== 'orden') throw new HttpError(409, 'Este cofre no se reparte por orden de elección');
    if (r.draft) throw new HttpError(409, 'Las tiradas ya se lanzaron');
    r.draft = { turns: draftTurns(r.characters), index: 0 };
    r.draft.index = currentTurn(r).index;
    const updated = await save(tx, roll, r);
    await audit({ actorId: req.user.id, action: 'chest.start', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB',
      after: { order: r.draft.turns }, sessionRef: roll.sessionRef }, tx);
    return updated;
  });
  res.json(present(out));
}));

/** Modo orden: elige quien tiene el turno (o el DM por él). body: { slug, characterId? } */
router.post('/:id/pick', handle(async (req, res) => {
  const out = await prisma.$transaction(async (tx) => {
    const roll = await lockOpen(tx, req.params.id);
    const r = roll.results;
    if (r.mode !== 'orden') throw new HttpError(409, 'Este cofre no se reparte por orden de elección');
    if (!r.draft) throw new HttpError(409, 'Todavía no se lanzaron las tiradas');
    const turn = currentTurn(r);
    if (!turn.characterId) throw new HttpError(409, 'Ya no quedan turnos');
    const me = r.characters.find((c) => c.characterId === turn.characterId);
    if (me.ownerId !== req.user.id && !isManager(req.user, roll)) throw new HttpError(403, `No es tu turno: le toca a ${me.name}`);
    const it = itemOf(r, String(req.body?.slug));
    if (it.takenBy) throw new HttpError(409, `${it.name} ya se lo llevó otro jugador`);
    await giveItems(tx, req, roll, me, [it]);
    r.draft.index = turn.index + 1;
    r.draft.index = currentTurn(r).index;
    let data = { results: r };
    if (!currentTurn(r).characterId) {
      for (const c of r.characters) { c.done = true; await payBlines(tx, req, roll, c); }
      data = { results: r, status: 'APPLIED', appliedAt: new Date() };
    }
    const updated = await tx.lootRoll.update({ where: { id: roll.id }, data });
    await audit({ actorId: req.user.id, action: 'chest.pick', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB',
      after: { character: me.shortId, item: it.slug }, sessionRef: roll.sessionRef }, tx);
    return updated;
  }, { timeout: 30000 });
  res.json(present(out));
}));

/** Modo DM: el DM entrega un objeto a un personaje. body: { slug, characterId } */
router.post('/:id/assign', handle(async (req, res) => {
  const { slug, characterId } = req.body || {};
  const out = await prisma.$transaction(async (tx) => {
    const roll = await lockOpen(tx, req.params.id);
    if (!isManager(req.user, roll)) throw new HttpError(403, 'Solo quien abrió el cofre puede repartirlo');
    const r = roll.results;
    if (r.mode !== 'dm') throw new HttpError(409, 'Este cofre no lo reparte el DM');
    const me = r.characters.find((c) => c.characterId === characterId || c.shortId === String(characterId).toUpperCase());
    if (!me) throw new HttpError(404, 'Ese personaje no está en este cofre');
    const it = itemOf(r, String(slug));
    if (it.takenBy) throw new HttpError(409, `${it.name} ya está entregado`);
    if (me.took.length >= me.picks) throw new HttpError(409, `${me.name} ya tiene todos los objetos que le corresponden (${me.picks})`);
    await giveItems(tx, req, roll, me, [it]);
    const updated = await save(tx, roll, r);
    await audit({ actorId: req.user.id, action: 'chest.assign', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB',
      after: { character: me.shortId, item: it.slug }, sessionRef: roll.sessionRef }, tx);
    return updated;
  }, { timeout: 30000 });
  res.json(present(out));
}));

// Cierra el cofre: lo que no se repartió se pierde y cada personaje cobra sus blines. Solo quien lo abrió (o un admin).
router.post('/:id/close', handle(async (req, res) => {
  const out = await prisma.$transaction(async (tx) => {
    const roll = await lockOpen(tx, req.params.id);
    if (!isManager(req.user, roll)) throw new HttpError(403, 'Solo quien abrió el cofre puede cerrarlo');
    const r = roll.results;
    for (const me of r.characters) { me.done = true; await payBlines(tx, req, roll, me); }
    const updated = await tx.lootRoll.update({ where: { id: roll.id }, data: { results: r, status: 'APPLIED', appliedAt: new Date() } });
    await audit({ actorId: req.user.id, action: 'chest.close', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB' }, tx);
    return updated;
  }, { timeout: 30000 });
  res.json(present(out));
}));

module.exports = router;
