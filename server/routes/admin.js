const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const contentBooks = require('../lib/contentBooks');
const Books = require('../lib/sheet/books');
const { auth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(auth, requireRole('ADMIN'));

const R = require('../lib/roles');
const { HttpError } = require('../lib/httpError');

const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((e) => {
  if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...(e.extra || {}) });
  next(e);
});
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const USER_SELECT = { id: true, discordId: true, username: true, avatar: true, role: true, createdAt: true, roleGrantedAt: true, roleGrantedBy: { select: { username: true } } };

// ─────────────── Resumen ───────────────

router.get('/summary', handle(async (req, res) => {
  const [byRole, campaigns, deleted, creatures, audits, pendingReview, pendingSources] = await Promise.all([
    prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
    prisma.campaign.count({ where: { deletedAt: null } }),
    prisma.campaign.count({ where: { deletedAt: { not: null } } }),
    prisma.creature.count({ where: { campaignId: null, deletedAt: null, bookEntries: { none: {} } } }),
    prisma.auditLog.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * 86400000) } } }),
    prisma.creature.count({ where: { campaignId: null, deletedAt: null, bookEntries: { none: {} }, review: 'PENDING' } }),
    prisma.contentSource.count({ where: { status: 'PENDING' } })
  ]);
  res.json({
    roles: Object.fromEntries(Object.keys(R.ROLE_LABEL).map((k) => [k, byRole.find((r) => r.role === k)?._count._all || 0])),
    roleLabels: R.ROLE_LABEL, campaigns, deletedCampaigns: deleted, globalCreatures: creatures, auditsLastWeek: audits, pendingReview, pendingSources,
    categories: Object.fromEntries(Object.entries(R.AUDIT_CATEGORIES).map(([k, v]) => [k, v.label]))
  });
}));

// ─────────────── Gestión de roles (12.2) ───────────────

// Buscar usuarios por nombre o Discord ID, y filtrar por rol
router.get('/users', handle(async (req, res) => {
  const q = str(req.query.q, 60);
  const role = R.ROLE_LABEL[req.query.role] ? req.query.role : null;
  const users = await prisma.user.findMany({
    where: { ...(q ? { OR: [{ username: { contains: q, mode: 'insensitive' } }, { discordId: q }] } : {}), ...(role ? { role } : {}) },
    select: USER_SELECT,
    orderBy: [{ role: 'desc' }, { username: 'asc' }],
    take: 50
  });
  res.json(users);
}));

// Historial de roles de una cuenta (desde la auditoría)
router.get('/users/:id/roles', handle(async (req, res) => {
  const rows = await prisma.auditLog.findMany({
    where: { entityType: 'User', entityId: String(req.params.id), action: { startsWith: 'user.role.' } },
    include: { actor: { select: { username: true } } }, orderBy: { createdAt: 'desc' }, take: 50
  });
  res.json(rows.map((r) => ({ at: r.createdAt, by: r.actor?.username || 'Sistema', from: r.before?.role, to: r.after?.role, reason: r.reason })));
}));

// Cambiar rol: solo ADMIN (router.use arriba), motivo obligatorio, auditado y cierra las sesiones de esa cuenta
router.put('/users/:id/role', handle(async (req, res) => {
  const { role, reason, confirmAdmin } = req.body || {};
  const updated = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: String(req.params.id) } });
    if (!target) throw new HttpError(404, 'Usuario no encontrado.');
    const adminCount = await tx.user.count({ where: { role: 'ADMIN' } });
    R.checkRoleChange({ actor: req.user, target, role, reason, confirmAdmin, adminCount });
    const user = await tx.user.update({
      where: { id: target.id },
      // Cambiar el rol invalida las sesiones abiertas del usuario.
      data: { role, tokenVersion: { increment: 1 }, roleGrantedById: req.user.id, roleGrantedAt: new Date() },
      select: USER_SELECT
    });
    await audit({
      actorId: req.user.id, action: 'user.role.change', entityType: 'User', entityId: target.id,
      source: req.source || 'WEB', before: { role: target.role }, after: { role }, reason: reason.trim()
    }, tx);
    return user;
  });
  res.json(updated);
}));

// ─────────────── Campañas ───────────────

router.get('/campaigns', handle(async (req, res) => {
  const q = str(req.query.q, 60);
  const rows = await prisma.campaign.findMany({
    where: {
      ...(req.query.deleted === '1' ? { deletedAt: { not: null } } : { deletedAt: null }),
      ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { shortId: q.toUpperCase() }, { dm: { username: { contains: q, mode: 'insensitive' } } }] } : {})
    },
    include: { dm: { select: { username: true, role: true } }, _count: { select: { members: { where: { status: 'ACTIVO' } }, characters: { where: { status: 'APROBADO' } }, sessions: true } } },
    orderBy: { updatedAt: 'desc' }, take: 100
  });
  res.json(rows.map((c) => ({
    id: c.id, shortId: c.shortId, name: c.name, status: c.status, createdAt: c.createdAt, updatedAt: c.updatedAt, deletedAt: c.deletedAt,
    dm: c.dm.username, dmRole: c.dm.role, members: c._count.members, characters: c._count.characters, sessions: c._count.sessions
  })));
}));

async function campaignById(id) {
  const c = await prisma.campaign.findUnique({ where: { id: String(id) } });
  if (!c) throw new HttpError(404, 'Campaña no encontrada.');
  return c;
}

// Eliminar (se puede deshacer): la campaña deja de verse para todos. Motivo obligatorio.
router.delete('/campaigns/:id', handle(async (req, res) => {
  const c = await campaignById(req.params.id);
  if (c.deletedAt) throw new HttpError(409, 'La campaña ya está eliminada.');
  const reason = str(req.body?.reason, 300);
  if (reason.length < 3) throw new HttpError(400, 'Escribí el motivo (queda en la auditoría).');
  await prisma.$transaction(async (tx) => {
    await tx.campaign.update({ where: { id: c.id }, data: { deletedAt: new Date() } });
    await audit({ actorId: req.user.id, action: 'campaign.delete', entityType: 'Campaign', entityId: c.id, source: 'WEB', campaignRef: c.id, before: { name: c.name, status: c.status }, reason }, tx);
  });
  res.status(204).end();
}));

router.post('/campaigns/:id/restore', handle(async (req, res) => {
  const c = await campaignById(req.params.id);
  if (!c.deletedAt) throw new HttpError(409, 'La campaña no está eliminada.');
  await prisma.$transaction(async (tx) => {
    await tx.campaign.update({ where: { id: c.id }, data: { deletedAt: null } });
    await audit({ actorId: req.user.id, action: 'campaign.restore', entityType: 'Campaign', entityId: c.id, source: 'WEB', campaignRef: c.id, after: { name: c.name } }, tx);
  });
  res.json({ ok: true });
}));

// ─────────────── Biblioteca global, fuentes y revisión (Etapas 6 y 7) ───────────────

require('./books').mountAdmin(router, { handle, str });
require('./adminContent')(router, { handle, str });

// ─────────────── Libros de contenido ───────────────

router.get('/content-books', async (req, res, next) => {
  try {
    res.json(await contentBooks.listBooks({ contents: true }));
  } catch (error) {
    next(error);
  }
});

// Activar o desactivar un libro. Queda auditado.
router.put('/books/:id', async (req, res, next) => {
  try {
    const book = Books.byId[req.params.id];
    if (!book) return res.status(404).json({ error: 'Libro desconocido' });
    const { enabled } = req.body || {};
    if (typeof enabled !== 'boolean') return res.status(400).json({ error: 'enabled tiene que ser true o false' });

    await prisma.$transaction(async (tx) => {
      const before = await tx.contentBook.findUnique({ where: { id: book.id } });
      await tx.contentBook.upsert({
        where: { id: book.id },
        create: { id: book.id, enabled, updatedById: req.user.id },
        update: { enabled, updatedById: req.user.id }
      });
      await audit({
        actorId: req.user.id, action: enabled ? 'book.enable' : 'book.disable', entityType: 'ContentBook', entityId: book.id,
        source: req.source || 'WEB', before: { enabled: before ? before.enabled : true }, after: { enabled }
      }, tx);
    });
    contentBooks.invalidate();
    res.json(await contentBooks.listBooks({ contents: true }));
  } catch (error) {
    next(error);
  }
});

// ─────────────── Mover contenido de libro y dotes propias ───────────────

const OVERRIDE_KINDS = ['race', 'class', 'subclass', 'background', 'feat', 'spell', 'creature'];

router.put('/content-item', handle(async (req, res) => {
  const kind = String(req.body?.kind || '');
  const key = str(req.body?.key, 120);
  const bookId = String(req.body?.bookId || '');
  if (!OVERRIDE_KINDS.includes(kind) || !key || !Books.byId[bookId]) throw new HttpError(400, 'Datos inválidos');
  const id = `${kind}:${key}`;
  await prisma.contentOverride.upsert({ where: { id }, create: { id, bookId }, update: { bookId } });
  await audit({ actorId: req.user.id, action: 'book.item.move', entityType: 'ContentBook', entityId: bookId, source: req.source || 'WEB', after: { item: id } });
  contentBooks.invalidate();
  res.json(await contentBooks.listBooks({ contents: true }));
}));

router.post('/feats', handle(async (req, res) => {
  const name = str(req.body?.name, 80);
  const bookId = String(req.body?.bookId || '');
  if (name.length < 3) throw new HttpError(400, 'El nombre necesita al menos 3 letras.');
  if (!Books.byId[bookId]) throw new HttpError(400, 'Elegí un libro.');
  const feat = await prisma.customFeat.create({ data: { name, bookId, prereq: str(req.body?.prereq, 120), summary: str(req.body?.summary, 2000) } });
  await audit({ actorId: req.user.id, action: 'feat.create', entityType: 'CustomFeat', entityId: feat.id, source: req.source || 'WEB', after: { name, bookId } });
  res.status(201).json(await contentBooks.listBooks({ contents: true }));
}));

router.delete('/feats/:id', handle(async (req, res) => {
  const id = String(req.params.id).replace(/^custom:/, '');
  const found = await prisma.customFeat.findUnique({ where: { id } });
  if (!found) throw new HttpError(404, 'No encontramos esa dote.');
  await prisma.customFeat.delete({ where: { id } });
  await prisma.contentOverride.deleteMany({ where: { id: `feat:custom:${id}` } });
  await audit({ actorId: req.user.id, action: 'feat.delete', entityType: 'CustomFeat', entityId: id, source: req.source || 'WEB', before: { name: found.name } });
  res.json(await contentBooks.listBooks({ contents: true }));
}));

// ─────────────── Auditoría (12.3) ───────────────

// Filtros: categoría, acción, tipo y id de entidad, quién (nombre), campaña, fechas; paginado hacia atrás con `before`.
router.get('/audit', handle(async (req, res) => {
  const take = Math.min(parseInt(req.query.limit, 10) || 50, 200);
  const q = { ...req.query };
  // La campaña se puede buscar por su código corto (CA-XXXXXX)
  if (typeof q.campaignRef === 'string' && /^CA-/i.test(q.campaignRef.trim())) {
    const c = await prisma.campaign.findFirst({ where: { shortId: q.campaignRef.trim().toUpperCase() }, select: { id: true } });
    q.campaignRef = c ? c.id : '__ninguna__';
  }
  const logs = await prisma.auditLog.findMany({
    where: R.auditWhere(q),
    include: { actor: { select: { id: true, username: true } } },
    orderBy: { createdAt: 'desc' },
    take: take + 1
  });
  const page = logs.slice(0, take);
  const campIds = [...new Set(page.map((l) => l.campaignRef).filter(Boolean))];
  const camps = campIds.length ? await prisma.campaign.findMany({ where: { id: { in: campIds } }, select: { id: true, name: true, shortId: true } }) : [];
  const cName = Object.fromEntries(camps.map((c) => [c.id, `${c.name} (${c.shortId})`]));
  res.json({
    logs: page.map((l) => ({ ...l, campaign: l.campaignRef ? cName[l.campaignRef] || l.campaignRef : null })),
    next: logs.length > take ? page[page.length - 1].createdAt : null
  });
}));

// ─────────────── Reseñas ───────────────

router.get('/reviews', handle(async (req, res) => {
  res.json(await prisma.review.findMany({
    orderBy: { updatedAt: 'desc' }, take: 200,
    select: { opinion: true, impression: true, improve: true, updatedAt: true, user: { select: { username: true } } }
  }));
}));

module.exports = router;
