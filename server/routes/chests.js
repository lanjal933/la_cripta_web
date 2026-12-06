const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { HttpError } = require('../lib/httpError');
const { auth, requireRole } = require('../middleware/auth');
const { TIERS, BAND_LABEL, rollChest, picksFor } = require('../lib/chests');
const { changeBlines, addItem } = require('../lib/economy');
const { SHORT_ID_RE, atLeast } = require('../lib/characterRules');

/**
 * Cofres por rango (I–VI). El DM abre un cofre para varios personajes: sale un montón
 * compartido de 8–14 objetos y cada jugador elige qué se lleva (tantos como `picks`).
 * Quedan en LootRoll con chestType "tierN" y results = { v: 2, pool, picks, characters }.
 */
const router = express.Router();
router.use(auth);

const TTL_HOURS = 24;
const MAX_TARGETS = 12;

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    next(e);
  }
};

const whereRef = (ref) => (SHORT_ID_RE.test(String(ref).toUpperCase()) ? { shortId: String(ref).toUpperCase() } : { id: String(ref) });
const isTier = (roll) => /^tier[1-6]$/.test(roll.chestType) && roll.results?.v === 2;

// Lo que ve quien consulta: el montón con quién se llevó cada objeto, y el estado de cada personaje.
function present(roll) {
  const r = roll.results;
  const byChar = new Map(r.characters.map((c) => [c.characterId, c]));
  const tier = Number(roll.chestType.slice(4));
  return {
    id: roll.id, tier, label: TIERS[tier].label, status: roll.status, expiresAt: roll.expiresAt,
    open: roll.status === 'PREVIEW' && roll.expiresAt > new Date(),
    picks: r.picks,
    pool: r.pool.map((i) => ({
      slug: i.slug, name: i.name, category: i.category, band: i.band, bandLabel: BAND_LABEL[i.band], price: i.price,
      takenBy: i.takenBy ? { characterId: i.takenBy, name: byChar.get(i.takenBy)?.name } : null
    })),
    characters: r.characters.map((c) => ({
      characterId: c.characterId, shortId: c.shortId, name: c.name, ownerDiscordId: c.ownerDiscordId,
      blines: c.blines, claimed: c.claimed, took: c.took
    }))
  };
}

const canViewRoll = (user, roll) =>
  roll.actorId === user.id || atLeast(user, 'ADMIN') || roll.results.characters.some((c) => c.ownerId === user.id);

router.get('/tiers', (req, res) => {
  res.json(Object.entries(TIERS).map(([tier, c]) => ({ tier: Number(tier), label: c.label, blines: c.blines })));
});

/** body: { tier: 1-6, characters: [id o DNI], sessionRef? } */
router.post('/open', requireRole('DM'), handle(async (req, res) => {
  const { tier, characters, sessionRef } = req.body || {};
  if (!TIERS[tier]) throw new HttpError(400, 'Rango de cofre inválido (1 a 6)');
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

  const { items, blines } = rollChest(tier);
  const results = {
    v: 2,
    pool: items.map((i) => ({ ...i, takenBy: null })),
    picks: picksFor(items.length, found.length),
    characters: found.map((c) => ({
      characterId: c.id, shortId: c.shortId, name: c.name, ownerId: c.owner.id,
      ownerDiscordId: c.owner.discordId, ownerName: c.owner.username, blines, claimed: false, took: []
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
    after: { tier, poolSize: items.length, characters: found.map((c) => c.shortId) }, sessionRef: roll.sessionRef });
  res.status(201).json(present(roll));
}));

router.get('/:id', handle(async (req, res) => {
  const roll = await prisma.lootRoll.findUnique({ where: { id: req.params.id } });
  if (!roll || !isTier(roll) || !canViewRoll(req.user, roll)) throw new HttpError(404, 'Cofre no encontrado');
  res.json(present(roll));
}));

/** body: { characterId, slugs: [..] }. Solo el dueño del personaje; una sola vez por personaje. */
router.post('/:id/claim', handle(async (req, res) => {
  const { characterId, slugs } = req.body || {};
  if (!Array.isArray(slugs) || !slugs.length || slugs.some((s) => typeof s !== 'string')) throw new HttpError(400, 'Elegí al menos un objeto');
  const chosen = [...new Set(slugs)];

  const out = await prisma.$transaction(async (tx) => {
    // Candado de fila: dos jugadores eligiendo a la vez no pueden llevarse el mismo objeto.
    await tx.$queryRaw`SELECT id FROM "LootRoll" WHERE id = ${req.params.id} FOR UPDATE`;
    const roll = await tx.lootRoll.findUnique({ where: { id: req.params.id } });
    if (!roll || !isTier(roll)) throw new HttpError(404, 'Cofre no encontrado');
    if (roll.status !== 'PREVIEW' || roll.expiresAt <= new Date()) throw new HttpError(409, 'Este cofre ya está cerrado');

    const r = roll.results;
    const me = r.characters.find((c) => c.characterId === characterId || c.shortId === String(characterId).toUpperCase());
    if (!me) throw new HttpError(404, 'Ese personaje no está en este cofre');
    if (me.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño del personaje puede elegir');
    if (me.claimed) throw new HttpError(409, `${me.name} ya eligió su parte`);
    if (chosen.length > r.picks) throw new HttpError(400, `Podés llevarte hasta ${r.picks} objeto${r.picks === 1 ? '' : 's'}`);

    const picked = chosen.map((slug) => {
      const it = r.pool.find((i) => i.slug === slug);
      if (!it) throw new HttpError(400, `Ese objeto no está en el cofre: ${slug}`);
      if (it.takenBy) throw new HttpError(409, `${it.name} ya se lo llevó otro jugador`);
      return it;
    });

    const label = TIERS[Number(roll.chestType.slice(4))].label;
    const reason = `${label} (cofre ${roll.id})`;
    const source = req.source || 'WEB';
    if (me.blines) {
      await changeBlines(tx, { characterId: me.characterId, amount: me.blines, type: 'LOOT', reason, actorId: req.user.id,
        sessionRef: roll.sessionRef, idempotencyKey: `chest:${roll.id}:${me.characterId}`, source });
    }
    for (const it of picked) {
      await addItem(tx, { characterId: me.characterId, item: { slug: it.slug, name: it.name, category: it.category },
        origin: 'LOOT', sessionRef: roll.sessionRef, actorId: req.user.id, source, reason });
      it.takenBy = me.characterId;
    }
    me.claimed = true;
    me.took = picked.map((i) => i.name);
    const updated = await tx.lootRoll.update({ where: { id: roll.id }, data: { results: r } });
    await audit({ actorId: req.user.id, action: 'chest.claim', entityType: 'LootRoll', entityId: roll.id, source,
      after: { character: me.shortId, items: picked.map((i) => i.slug), blines: me.blines }, sessionRef: roll.sessionRef }, tx);
    return updated;
  }, { timeout: 30000 });

  res.json(present(out));
}));

// Cierra el cofre: lo que no se eligió se pierde. Solo quien lo abrió (o un admin).
router.post('/:id/close', handle(async (req, res) => {
  const roll = await prisma.lootRoll.findUnique({ where: { id: req.params.id } });
  if (!roll || !isTier(roll)) throw new HttpError(404, 'Cofre no encontrado');
  if (roll.actorId !== req.user.id && !atLeast(req.user, 'ADMIN')) throw new HttpError(403, 'Solo quien abrió el cofre puede cerrarlo');
  const r = await prisma.lootRoll.updateMany({ where: { id: roll.id, status: 'PREVIEW' }, data: { status: 'APPLIED', appliedAt: new Date() } });
  if (r.count === 0) throw new HttpError(409, 'Este cofre ya estaba cerrado');
  await audit({ actorId: req.user.id, action: 'chest.close', entityType: 'LootRoll', entityId: roll.id, source: req.source || 'WEB' });
  res.json(present(await prisma.lootRoll.findUnique({ where: { id: roll.id } })));
}));

module.exports = router;
