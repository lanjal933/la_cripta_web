const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { auth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(auth, requireRole('ADMIN'));

const ROLES = ['PLAYER', 'DM', 'ADMIN'];

// Buscar usuarios por nombre o Discord ID
router.get('/users', async (req, res, next) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const users = await prisma.user.findMany({
      where: q
        ? { OR: [{ username: { contains: q, mode: 'insensitive' } }, { discordId: q }] }
        : undefined,
      select: { id: true, discordId: true, username: true, avatar: true, role: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    res.json(users);
  } catch (error) {
    next(error);
  }
});

// Cambiar rol (motivo obligatorio, queda auditado)
router.put('/users/:id/role', async (req, res, next) => {
  try {
    const { role, reason } = req.body || {};
    if (!ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (typeof reason !== 'string' || reason.trim().length < 3) {
      return res.status(400).json({ error: 'Reason is required' });
    }
    if (req.params.id === req.user.id && role !== 'ADMIN') {
      return res.status(400).json({ error: 'No podés quitarte tu propio rol de admin' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id: req.params.id } });
      if (!target) return null;
      const user = await tx.user.update({
        where: { id: target.id },
        // Cambiar el rol invalida las sesiones abiertas del usuario.
        data: { role, tokenVersion: { increment: 1 } },
        select: { id: true, username: true, role: true }
      });
      await audit({
        actorId: req.user.id, action: 'user.role.change', entityType: 'User', entityId: target.id,
        source: req.source || 'WEB', before: { role: target.role }, after: { role }, reason: reason.trim()
      }, tx);
      return user;
    });

    if (!updated) return res.status(404).json({ error: 'User not found' });
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// Consultar auditoría (filtros opcionales)
router.get('/audit', async (req, res, next) => {
  try {
    const { entityType, entityId, actorId, action } = req.query;
    const take = Math.min(parseInt(req.query.limit, 10) || 100, 500);
    const where = {};
    for (const [k, v] of Object.entries({ entityType, entityId, actorId, action })) {
      if (typeof v === 'string' && v) where[k] = v;
    }
    const logs = await prisma.auditLog.findMany({
      where,
      include: { actor: { select: { id: true, username: true } } },
      orderBy: { createdAt: 'desc' },
      take
    });
    res.json(logs);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
