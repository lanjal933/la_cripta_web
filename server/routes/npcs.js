// NPCs comunitarios: cada cuenta crea hasta 3 por mes con el creador tipo lego (server/lib/sheet/world.js).
// Cualquiera con sesión ve la parte pública; la parte oculta (estadísticas, objetos, secreto, motivación)
// solo la ven el autor y los DMs, que además pueden exportar la ficha para la mesa o el VTT.
const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { auth, requireRole } = require('../middleware/auth');
const rules = require('../lib/characterRules');
const World = require('../lib/sheet/world');
const { HttpError } = require('../lib/httpError');

const router = express.Router();
router.use(auth);

const NPC_ID_RE = /^NP-[2-9A-HJKMNP-Z]{6}$/;
const isDm = (u) => rules.atLeast(u, 'DM');
const unlimited = (u) => rules.atLeast(u, 'ADMIN');

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    next(e);
  }
};

/** Inicio del mes actual en Argentina (UTC-3) y del siguiente. */
function monthWindow(now = new Date()) {
  const ar = new Date(now.getTime() - 3 * 3600e3);
  const y = ar.getUTCFullYear(), m = ar.getUTCMonth();
  return { start: new Date(Date.UTC(y, m, 1, 3)), next: new Date(Date.UTC(y, m + 1, 1, 3)) };
}

async function quotaOf(user) {
  const { start, next } = monthWindow();
  // Los borrados también cuentan: si no, se podría crear y borrar sin límite.
  const used = await prisma.npc.count({ where: { authorId: user.id, createdAt: { gte: start } } });
  return { used, limit: unlimited(user) ? null : World.NPC_MONTHLY_LIMIT, resetsAt: next.toISOString() };
}

function present(n, user) {
  const { pub, hidden } = World.splitNpc({ ...n.data, id: n.id, shortId: n.shortId });
  const mine = n.authorId === user.id;
  const out = { ...pub, author: n.author?.username || null, mine, hiddenByDm: !!n.hiddenAt, createdAt: n.createdAt, updatedAt: n.updatedAt };
  if (mine || isDm(user)) out.hidden = hidden;
  if (mine) out.raw = n.data;
  return out;
}

const SELECT = { id: true, shortId: true, authorId: true, name: true, city: true, job: true, data: true, hiddenAt: true, deletedAt: true, createdAt: true, updatedAt: true, author: { select: { username: true } } };

async function findNpc(ref, user) {
  const where = NPC_ID_RE.test(String(ref).toUpperCase()) ? { shortId: String(ref).toUpperCase() } : { id: String(ref) };
  const n = await prisma.npc.findUnique({ where, select: SELECT });
  if (!n || n.deletedAt || (n.hiddenAt && n.authorId !== user.id && !isDm(user))) throw new HttpError(404, 'NPC no encontrado');
  return n;
}

/** Valida lo que manda el creador y resuelve los objetos contra el catálogo del Mercado. */
async function buildData(body) {
  const { errors, value } = World.validateNpc(body);
  if (errors.length) throw new HttpError(400, errors[0], { errors });
  if (value.items.length) {
    const found = await prisma.item.findMany({
      where: { slug: { in: value.items } }, select: { id: true, slug: true, name: true, type: true, rarity: true }
    });
    if (found.length !== value.items.length) throw new HttpError(400, 'Algún objeto no existe en el catálogo');
    value.items = value.items.map((slug) => found.find((f) => f.slug === slug));
  }
  return value;
}

// ─────────────── Lectura ───────────────

router.get('/quota', handle(async (req, res) => res.json(await quotaOf(req.user))));

// Buscador: ?q=nombre o resumen, ?city=id|none, ?job=id, ?mine=1, ?page=1
router.get('/', handle(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const take = 24;
  const q = String(req.query.q || '').trim().slice(0, 60);
  const where = { deletedAt: null };
  if (req.query.mine === '1') where.authorId = req.user.id;
  else if (!isDm(req.user)) where.OR = [{ hiddenAt: null }, { authorId: req.user.id }];
  if (req.query.city === 'none') where.city = null;
  else if (World.CITY[req.query.city]) where.city = req.query.city;
  if (World.JOBS[req.query.job]) where.job = req.query.job;
  if (q) where.AND = [{ OR: [{ name: { contains: q, mode: 'insensitive' } }, { shortId: { equals: q.toUpperCase() } }] }];
  const [total, rows] = await Promise.all([
    prisma.npc.count({ where }),
    prisma.npc.findMany({ where, select: SELECT, orderBy: { createdAt: 'desc' }, skip: (page - 1) * take, take })
  ]);
  res.json({ total, page, pages: Math.max(1, Math.ceil(total / take)), npcs: rows.map((n) => present(n, req.user)) });
}));

router.get('/:ref', handle(async (req, res) => res.json(present(await findNpc(req.params.ref, req.user), req.user))));

// Ficha lista para la mesa o para el futuro VTT (solo autor y DMs).
router.get('/:ref/vtt', handle(async (req, res) => {
  const n = await findNpc(req.params.ref, req.user);
  if (n.authorId !== req.user.id && !isDm(req.user)) throw new HttpError(403, 'Solo los DMs pueden exportar la ficha de un NPC');
  const { pub, hidden } = World.splitNpc({ ...n.data, id: n.id, shortId: n.shortId });
  res.json({ format: 'cripta-npc', version: 1, npc: { ...pub, ...hidden } });
}));

// ─────────────── Escritura ───────────────

router.post('/', handle(async (req, res) => {
  const quota = await quotaOf(req.user);
  if (quota.limit !== null && quota.used >= quota.limit) {
    throw new HttpError(429, `Ya creaste ${quota.limit} NPCs este mes. Podés crear más desde el ${new Date(quota.resetsAt).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}`, { quota });
  }
  const data = await buildData(req.body);
  let created;
  for (let i = 0; i < 5 && !created; i++) {
    try {
      created = await prisma.npc.create({
        data: { shortId: rules.generateShortId().replace(/^CR-/, 'NP-'), authorId: req.user.id, name: data.name, city: data.city, job: data.job, data },
        select: SELECT
      });
    } catch (e) {
      if (e?.code !== 'P2002') throw e;
    }
  }
  if (!created) throw new Error('No se pudo generar un id único');
  await audit({ actorId: req.user.id, action: 'npc.create', entityType: 'Npc', entityId: created.id, source: req.source || 'WEB', after: { name: data.name, city: data.city, job: data.job } });
  res.status(201).json({ ...present(created, req.user), quota: await quotaOf(req.user) });
}));

// Editar: solo el autor (no consume cupo).
router.put('/:ref', handle(async (req, res) => {
  const n = await findNpc(req.params.ref, req.user);
  if (n.authorId !== req.user.id) throw new HttpError(403, 'Solo el autor puede editar este NPC');
  const data = await buildData(req.body);
  const u = await prisma.npc.update({ where: { id: n.id }, data: { name: data.name, city: data.city, job: data.job, data }, select: SELECT });
  await audit({ actorId: req.user.id, action: 'npc.update', entityType: 'Npc', entityId: n.id, source: req.source || 'WEB', before: { name: n.name }, after: { name: u.name } });
  res.json(present(u, req.user));
}));

// Borrar: el autor o un DM. Queda en la base (no devuelve cupo).
router.delete('/:ref', handle(async (req, res) => {
  const n = await findNpc(req.params.ref, req.user);
  if (n.authorId !== req.user.id && !isDm(req.user)) throw new HttpError(403, 'No podés borrar este NPC');
  await prisma.npc.update({ where: { id: n.id }, data: { deletedAt: new Date() } });
  await audit({ actorId: req.user.id, action: 'npc.delete', entityType: 'Npc', entityId: n.id, source: req.source || 'WEB', before: { name: n.name } });
  res.json({ ok: true });
}));

// Moderación: un DM oculta (o vuelve a mostrar) un NPC que no respeta las normas.
router.post('/:ref/hide', requireRole('DM'), handle(async (req, res) => {
  const n = await findNpc(req.params.ref, req.user);
  const hide = req.body?.hidden !== false;
  const u = await prisma.npc.update({ where: { id: n.id }, data: { hiddenAt: hide ? new Date() : null }, select: SELECT });
  await audit({ actorId: req.user.id, action: hide ? 'npc.hide' : 'npc.unhide', entityType: 'Npc', entityId: n.id, source: req.source || 'WEB' });
  res.json(present(u, req.user));
}));

module.exports = router;
module.exports.monthWindow = monthWindow;
