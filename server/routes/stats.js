const express = require('express');
const prisma = require('../lib/prisma');

const router = express.Router();

// Cifras públicas del registro para la portada. Se cachean un minuto.
let cache = null;
let cachedAt = 0;

router.get('/', async (req, res, next) => {
  try {
    if (!cache || Date.now() - cachedAt > 60_000) {
      const [approvedCharacters, adventurers, upcomingExpeditions] = await Promise.all([
        prisma.character.count({ where: { mode: 'CRIPTA', status: 'APROBADO' } }),
        prisma.user.count({ where: { characters: { some: { mode: 'CRIPTA', status: 'APROBADO' } } } }),
        prisma.expedition.count({ where: { status: { in: ['ABIERTA', 'CERRADA'] }, startsAt: { gte: new Date() } } })
      ]);
      cache = { approvedCharacters, adventurers, upcomingExpeditions };
      cachedAt = Date.now();
    }
    res.set('Cache-Control', 'public, max-age=60');
    res.json(cache);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
