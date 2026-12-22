const express = require('express');
const prisma = require('../lib/prisma');
const { HttpError } = require('../lib/httpError');
const { optionalAuth, requireBot } = require('../middleware/auth');
const { SHORT_ID_RE, atLeast } = require('../lib/characterRules');
const crafting = require('../lib/crafting');
const slots = require('../lib/slots');
const svc = require('../lib/season1Service');
const { MAX_BLINES_CHANGE, changeBlines } = require('../lib/economy');
const { audit } = require('../lib/audit');
const { tuning, materials, materialBySlug } = require('../lib/season1Data');

/**
 * Endpoints solo para el bot (X-Bot-Key) de la primera tanda: componentes, regalos y tragaperras.
 * Se monta en /api/bot/t1 detrás de `requireSeasonStarted`. Los comandos de Discord viven en el repositorio del bot.
 */
const TX = { timeout: 20000 };
// Fecha de hoy en hora Argentina (AAAA-MM-DD)
const weekDay = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const router = express.Router();
router.use(optionalAuth, requireBot);

const handle = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    next(e);
  }
};
const byRef = async (tx, ref) => {
  const r = String(ref || '').toUpperCase();
  if (!SHORT_ID_RE.test(r)) throw new HttpError(400, 'Código de personaje inválido (CR-XXXXXX)');
  const c = await tx.character.findUnique({ where: { shortId: r } });
  if (!c || c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(404, 'Personaje no encontrado');
  return c;
};
const mine = async (tx, req) => {
  if (!req.user) throw new HttpError(400, 'X-Discord-User required');
  const c = await byRef(tx, req.body?.character);
  if (c.ownerId !== req.user.id) throw new HttpError(403, 'Ese personaje no es tuyo');
  return c;
};

// /buscar_componentes_mision: tira la búsqueda y devuelve lo hallado SIN entregarlo. Hasta que el DM lo apruebe no se muestra.
router.post('/components/search', handle(async (req, res) => {
  const hours = Number(req.body?.hours);
  const group = String(req.body?.group || '');
  const err = crafting.validateSearch({ hours, group });
  if (err) throw new HttpError(400, err);
  const out = crafting.rollComponentSearch({ hours, group });
  res.json({ ...out, maxPerSession: tuning.components.maxPerSession });
}));

// El DM aprobó (y el mercader aprendiz revisó el hilo): ahora sí se entregan. Tope de 5 por sesión.
router.post('/components/approve', handle(async (req, res) => {
  if (!req.user || !atLeast(req.user, 'DM')) throw new HttpError(403, 'Solo un DM aprueba los componentes');
  const codes = req.body?.codes;
  const slugs = Array.isArray(codes)
    ? codes.map((c) => materials.find((m) => m.code === c)?.slug)
    : req.body?.slugs;
  if (Array.isArray(slugs) && slugs.some((x) => !x)) throw new HttpError(400, 'Código de material inválido');
  const max = tuning.components.maxPerSession;
  if (!Array.isArray(slugs) || slugs.length < 1 || slugs.length > max) throw new HttpError(400, `Entre 1 y ${max} materiales por sesión`);
  const out = await prisma.$transaction(async (tx) => {
    const c = await byRef(tx, req.body?.character);
    const granted = await svc.grantMaterials(tx, { characterId: c.id, slugs, sessionRef: req.body?.mission || null, actorId: req.user.id, source: 'BOT' });
    return { character: c.shortId, granted, items: granted.map((g) => { const m = materialBySlug.get(g); return { code: m.code, name: m.name, rarity: m.rarity, group: m.group }; }) };
  }, TX);
  res.json(out);
}));

// /dar_blines y /dar_item. El destinatario puede ser un personaje o un DM registrado (el objeto se elimina).
router.post('/gift/blines', handle(async (req, res) => {
  const amount = req.body?.amount;
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_BLINES_CHANGE) throw new HttpError(400, 'Monto inválido');
  const out = await prisma.$transaction(async (tx) => {
    const from = await mine(tx, req);
    const to = await byRef(tx, req.body?.to);
    return svc.giftBlines(tx, { from, toCharacter: to, amount, actorId: req.user.id, source: 'BOT', note: String(req.body?.note || '').slice(0, 120) || null });
  }, TX);
  res.json(out);
}));

router.post('/gift/item', handle(async (req, res) => {
  const quantity = req.body?.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new HttpError(400, 'Cantidad entre 1 y 20');
  const out = await prisma.$transaction(async (tx) => {
    const from = await mine(tx, req);
    let toCharacter = null;
    if (req.body?.toDm) {
      // DM registrado: debe tener cuenta con rol de DM en Cripta20
      const dm = await tx.user.findFirst({ where: { discordId: String(req.body.toDm) } });
      if (!dm || !atLeast(dm, 'DM')) throw new HttpError(404, 'Ese usuario no es un DM registrado');
    } else toCharacter = await byRef(tx, req.body?.to);
    return svc.giftItem(tx, { from, toCharacter, itemSlug: String(req.body?.item || ''), quantity, actorId: req.user.id, source: 'BOT', note: String(req.body?.note || '').slice(0, 120) || null });
  }, TX);
  res.json(out);
}));

// Botón del canal de blines: tira los 3 rodillos y paga el premio. Una tirada por personaje por día (hora Argentina).
router.post('/slots/play', handle(async (req, res) => {
  const out = await prisma.$transaction(async (tx) => {
    const c = await mine(tx, req);
    const dayStart = new Date(`${weekDay()}T00:00:00-03:00`);
    const already = await tx.auditLog.findFirst({ where: { action: 'slots.play', entityId: c.id, createdAt: { gte: dayStart } } });
    if (already) throw new HttpError(409, 'Ya tiraste hoy. Volvé mañana.');
    const spin = slots.spin();
    const prize = Math.round(tuning.slots.baseBlines * spin.multiplier);
    let balance = null;
    if (prize > 0) ({ balance } = await changeBlines(tx, { characterId: c.id, amount: prize, type: 'REWARD', reason: `Tragaperras: ${spin.reels.join(' ')}`, actorId: req.user.id, source: 'BOT' }));
    await audit({ actorId: req.user.id, action: 'slots.play', entityType: 'Character', entityId: c.id, source: 'BOT', after: { reels: spin.reels, prize } }, tx);
    return { ...spin, prize, balance, character: { name: c.name, shortId: c.shortId } };
  }, TX);
  res.json(out);
}));

module.exports = router;
