const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { optionalAuth, requireBot } = require('../middleware/auth');

/**
 * Rutas solo para el bot de Discord (X-Bot-Key).
 * - GET /ranks: nivel más alto de cada jugador con personaje Cripta aprobado (para los roles de rango).
 * - POST /sync-dm: el bot ya comprobó que la persona tiene el rol de DM en Discord; acá se refleja
 *   en la cuenta (solo PLAYER → DM; nunca baja ni toca DM avanzado o admin) y queda en la auditoría.
 */
const router = express.Router();
router.use(optionalAuth, requireBot);

router.get('/ranks', async (req, res, next) => {
  try {
    const rows = await prisma.character.groupBy({
      by: ['ownerId'], where: { mode: 'CRIPTA', status: 'APROBADO', owner: { discordId: { not: null } } },
      _max: { level: true }, _count: { _all: true }
    });
    const owners = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.ownerId) } }, select: { id: true, discordId: true } });
    const byId = new Map(owners.map((o) => [o.id, o.discordId]));
    res.json(rows.map((r) => ({ discordId: byId.get(r.ownerId), level: r._max.level, characters: r._count._all })));
  } catch (e) { next(e); }
});

router.post('/sync-dm', async (req, res, next) => {
  try {
    if (!req.user) return res.status(400).json({ error: 'X-Discord-User required' });
    if (req.user.role !== 'PLAYER') return res.json({ role: req.user.role, promoted: false });
    const r = await prisma.user.updateMany({ where: { id: req.user.id, role: 'PLAYER' }, data: { role: 'DM' } });
    if (r.count) {
      await audit({ actorId: req.user.id, action: 'user.role.sync', entityType: 'User', entityId: req.user.id, source: 'BOT',
        before: { role: 'PLAYER' }, after: { role: 'DM' }, reason: 'Tiene el rol de DM en Discord' });
    }
    res.json({ role: 'DM', promoted: r.count > 0 });
  } catch (e) { next(e); }
});

module.exports = router;
