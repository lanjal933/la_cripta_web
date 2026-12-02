const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { HttpError } = require('../lib/httpError');
const { auth, requireRole } = require('../middleware/auth');
const { CHESTS, rollChest } = require('../lib/loot');
const { changeBlines, addItem } = require('../lib/economy');
const { SHORT_ID_RE, atLeast } = require('../lib/characterRules');

const router = express.Router();
router.use(auth, requireRole('DM'));

const PREVIEW_TTL_MIN = 15;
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

// Tipos de cofre disponibles
router.get('/chests', (req, res) => {
  res.json(Object.entries(CHESTS).map(([id, c]) => ({ id, label: c.label, blines: c.blines })));
});

/**
 * Genera una tirada (vista previa). Nada se entrega hasta confirmar.
 * body: { chestType, characters: [id o DNI], sessionRef? }
 */
router.post('/preview', handle(async (req, res) => {
  const { chestType, characters, sessionRef } = req.body || {};
  if (!CHESTS[chestType]) throw new HttpError(400, `Tipo de cofre inválido. Opciones: ${Object.keys(CHESTS).join(', ')}`);
  if (!Array.isArray(characters) || !characters.length) throw new HttpError(400, 'Indicá al menos un personaje');
  if (characters.length > MAX_TARGETS) throw new HttpError(400, `Máximo ${MAX_TARGETS} personajes por cofre`);

  const found = [];
  for (const ref of characters) {
    const c = await prisma.character.findUnique({
      where: whereRef(ref), include: { owner: { select: { discordId: true, username: true } } }
    });
    if (!c) throw new HttpError(404, `Personaje no encontrado: ${ref}`);
    if (c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(409, `${c.name} no es un personaje Cripta aprobado`);
    if (found.some((f) => f.id === c.id)) throw new HttpError(400, `${c.name} está repetido`);
    found.push(c);
  }

  const results = found.map((c) => ({
    characterId: c.id, shortId: c.shortId, name: c.name,
    ownerDiscordId: c.owner.discordId, ownerName: c.owner.username,
    ...rollChest(chestType)
  }));
  const roll = await prisma.lootRoll.create({
    data: {
      chestType, actorId: req.user.id, results,
      sessionRef: typeof sessionRef === 'string' ? sessionRef.slice(0, 64) : null,
      expiresAt: new Date(Date.now() + PREVIEW_TTL_MIN * 60000)
    }
  });
  res.status(201).json({ id: roll.id, chestType, label: CHESTS[chestType].label, expiresAt: roll.expiresAt, results });
}));

// Entrega una tirada. Solo una vez: un segundo clic (o un reintento del bot) recibe 409.
router.post('/:id/confirm', handle(async (req, res) => {
  const roll = await prisma.lootRoll.findUnique({ where: { id: req.params.id } });
  if (!roll) throw new HttpError(404, 'Tirada no encontrada');
  if (roll.actorId !== req.user.id && !atLeast(req.user, 'ADMIN')) throw new HttpError(403, 'Solo quien tiró el cofre puede entregarlo');

  const applied = await prisma.$transaction(async (tx) => {
    // Marca APPLIED solo si seguía en vista previa y no venció: esto es el candado contra dobles entregas.
    const r = await tx.lootRoll.updateMany({
      where: { id: roll.id, status: 'PREVIEW', expiresAt: { gt: new Date() } },
      data: { status: 'APPLIED', appliedAt: new Date() }
    });
    if (r.count === 0) {
      throw new HttpError(409, roll.status === 'APPLIED' ? 'Este cofre ya se entregó' : 'La tirada venció o se descartó: tirá de nuevo');
    }
    const label = CHESTS[roll.chestType]?.label || roll.chestType;
    const source = req.source || 'WEB';
    for (const res of roll.results) {
      const c = await tx.character.findUnique({ where: { id: res.characterId } });
      if (!c || c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(409, `${res.name} ya no está aprobado: tirá de nuevo`);
      const reason = `${label} (tirada ${roll.id})`;
      if (res.blines) {
        await changeBlines(tx, {
          characterId: c.id, amount: res.blines, type: 'LOOT', reason, actorId: req.user.id,
          sessionRef: roll.sessionRef, idempotencyKey: `loot:${roll.id}:${c.id}`, source
        });
      }
      for (const item of res.items) {
        await addItem(tx, { characterId: c.id, item, origin: 'LOOT', sessionRef: roll.sessionRef, actorId: req.user.id, source, reason });
      }
      const parts = [res.blines && `${res.blines} blines`, ...res.items.map((i) => i.name)].filter(Boolean);
      await tx.notification.create({
        data: { userId: c.ownerId, type: 'loot.received', title: `${label} abierto`, message: `${c.name} recibió: ${parts.join(', ')}.` }
      });
    }
    await audit({
      actorId: req.user.id, action: 'loot.apply', entityType: 'LootRoll', entityId: roll.id, source,
      after: { chestType: roll.chestType, results: roll.results }, sessionRef: roll.sessionRef
    }, tx);
    return roll;
  }, { timeout: 30000 });

  res.json({ id: applied.id, status: 'APPLIED', results: applied.results });
}));

router.post('/:id/discard', handle(async (req, res) => {
  const roll = await prisma.lootRoll.findUnique({ where: { id: req.params.id } });
  if (!roll) throw new HttpError(404, 'Tirada no encontrada');
  if (roll.actorId !== req.user.id && !atLeast(req.user, 'ADMIN')) throw new HttpError(403, 'Solo quien tiró el cofre');
  const r = await prisma.lootRoll.updateMany({ where: { id: roll.id, status: 'PREVIEW' }, data: { status: 'DISCARDED' } });
  if (r.count === 0) throw new HttpError(409, 'Esa tirada ya no está en vista previa');
  res.json({ ok: true });
}));

module.exports = router;
