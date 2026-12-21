const express = require('express');
const prisma = require('../lib/prisma');
const { HttpError } = require('../lib/httpError');
const { auth, optionalAuth } = require('../middleware/auth');
const svc = require('../lib/guildService');

/**
 * Gremios de la Temporada 1. Se monta en server.js detrás de `requireSeasonStarted`
 * (antes de la fecha de lanzamiento responde 404).
 */
const TX = { timeout: 20000 };
const router = express.Router();

const handle = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    if (e?.code === 'P2002') return res.status(409).json({ error: 'Eso ya existe o ya se hizo', duplicate: true });
    next(e);
  }
};
const ctx = (req) => ({ userId: req.user.id, actorId: req.user.id, source: req.source || 'WEB' });
const run = (req, fn) => prisma.$transaction((tx) => fn(tx, ctx(req)), TX);

router.get('/config', (req, res) => res.json(svc.publicConfig()));
router.get('/me', auth, handle(async (req, res) => res.json(await svc.myGuild(prisma, req.user.id))));
// Mapa: público, pero solo muestra los H.O. de nivel 5 o más (más el del propio gremio si hay sesión).
router.get('/map', optionalAuth, handle(async (req, res) => res.json(await svc.mapView(prisma, { userId: req.user?.id || null }))));

router.post('/', auth, handle(async (req, res) => {
  const { name, banner, ideals, leaderId, coLeaderId, payerId } = req.body || {};
  res.status(201).json(await run(req, (tx, c) => svc.createGuild(tx, { ...c, name, banner, ideals, leaderId, coLeaderId, payerId })));
}));

router.post('/invites/:id/accept', auth, handle(async (req, res) => res.json(await run(req, (tx, c) => svc.acceptInvite(tx, { ...c, inviteId: req.params.id })))));
router.post('/invites/:id/decline', auth, handle(async (req, res) => res.json(await run(req, (tx, c) => svc.declineInvite(tx, { ...c, inviteId: req.params.id })))));

router.post('/:id/invite', auth, handle(async (req, res) => res.status(201).json(await run(req, (tx, c) => svc.invite(tx, { ...c, guildId: req.params.id, characterId: req.body?.characterId })))));
router.post('/:id/members/:characterId/remove', auth, handle(async (req, res) => res.json(await run(req, (tx, c) => svc.removeMember(tx, { ...c, guildId: req.params.id, characterId: req.params.characterId })))));
router.post('/:id/role', auth, handle(async (req, res) => res.json(await run(req, (tx, c) => svc.setRole(tx, { ...c, guildId: req.params.id, characterId: req.body?.characterId, role: req.body?.role })))));
router.put('/:id/banner', auth, handle(async (req, res) => res.json(await run(req, (tx, c) => svc.updateBanner(tx, { ...c, guildId: req.params.id, banner: req.body?.banner })))));
router.post('/:id/vault', auth, handle(async (req, res) => res.json(await run(req, (tx, c) => svc.contribute(tx, { ...c, guildId: req.params.id, characterId: req.body?.characterId, amount: req.body?.amount })))));

router.post('/:id/hideout', auth, handle(async (req, res) => res.status(201).json(await run(req, (tx, c) => svc.placeHideout(tx, { ...c, guildId: req.params.id, cell: req.body?.cell })))));
router.post('/:id/hideout/upgrade', auth, handle(async (req, res) => res.json(await run(req, (tx, c) => svc.upgradeHideout(tx, { ...c, guildId: req.params.id })))));
router.post('/:id/war', auth, handle(async (req, res) => {
  const { defenderHideoutId, generalId, participantIds, formation } = req.body || {};
  res.status(201).json(await run(req, (tx, c) => svc.declareWar(tx, { ...c, guildId: req.params.id, defenderHideoutId, generalId, participantIds, formation })));
}));

module.exports = router;
