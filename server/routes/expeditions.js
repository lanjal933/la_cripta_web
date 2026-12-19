const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { HttpError } = require('../lib/httpError');
const { auth, optionalAuth, requireRole, requireRoleOrBot, requireBot } = require('../middleware/auth');
const { snapshotOf, atLeast } = require('../lib/characterRules');
const rules = require('../lib/expeditionRules');
const work = require('../lib/workRules');
const { depositVault } = require('../lib/vault');
const { changeBlines } = require('../lib/economy');
const pantheon = require('../lib/pantheon');
const { hasSeasonStarted } = require('../lib/season');
const { awardGamePoints } = require('../lib/season1Service');

const router = express.Router();

const TX_OPTS = { timeout: 20000 };

// ─────────────── Helpers ───────────────

// Bloquea la fila de la expedición hasta el fin de la transacción:
// serializa inscripciones, retiros y cierres sobre la misma expedición.
async function lockExpedition(tx, id) {
  await tx.$queryRaw`SELECT id FROM "Expedition" WHERE id = ${id} FOR UPDATE`;
  const exp = await tx.expedition.findUnique({ where: { id } });
  if (!exp) throw new HttpError(404, 'Expedición no encontrada');
  return exp;
}

const notify = (tx, userId, type, title, message) =>
  tx.notification.create({ data: { userId, type, title, message } });

const broadcast = (req, id) => req.app.get('io')?.emit('expedition:update', { id });

const fmtDate = (d) =>
  new Date(d).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'medium', timeStyle: 'short' }) + ' (UTC-3)';

// Sube de la lista de espera (por orden de llegada) mientras haya cupo.
async function promoteWaitlist(tx, exp) {
  if (exp.selectionMode !== 'AUTO') return [];
  const confirmed = await tx.expeditionSignup.count({ where: { expeditionId: exp.id, status: 'CONFIRMADO' } });
  const free = exp.slots - confirmed;
  if (free <= 0) return [];
  const waiting = await tx.expeditionSignup.findMany({ where: { expeditionId: exp.id, status: 'ESPERA' } });
  const next = work.waitlistOrder(waiting).slice(0, free);
  for (const s of next) {
    await tx.expeditionSignup.update({ where: { id: s.id }, data: { status: 'CONFIRMADO', bumpedAt: null } });
    await notify(tx, s.userId, 'expedition.promoted', '¡Tenés lugar!',
      `Se liberó un cupo en "${exp.title}" (${fmtDate(exp.startsAt)}). Tu inscripción está confirmada.`);
  }
  return next;
}

function handle(fn) {
  return async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
      if (e?.code === 'P2002') return res.status(409).json({ error: 'Operación duplicada, recargá e intentá de nuevo' });
      next(e);
    }
  };
}

// Serialización pública: personajes y nombres de usuario. Los Discord IDs y las notas
// solo salen hacia el bot (para mencionar) o hacia quien gestiona la expedición.
const PUBLIC_SIGNUP = {
  id: true, status: true, createdAt: true, priority: true, bumpedAt: true,
  user: { select: { id: true, username: true, avatar: true, discordId: true } },
  character: { select: { id: true, shortId: true, name: true, level: true, class: true, race: true, portrait: true } }
};

const stripDiscord = (u) => (u ? { ...u, discordId: undefined } : u);

function shapeExpedition(exp, user, isBot = false) {
  const manager = user && rules.isManager(user, exp);
  const keepIds = isBot || manager;
  const signups = (exp.signups || []).map((s) => (keepIds ? s : { ...s, user: stripDiscord(s.user) }));
  if (!keepIds) exp = { ...exp, dm: stripDiscord(exp.dm), discordChannelId: undefined, discordMessageId: undefined, discordEventId: undefined };
  const visible = manager ? signups : signups.filter((s) => ['CONFIRMADO', 'ESPERA', 'ASISTIO'].includes(s.status));
  const mine = user ? signups.find((s) => s.user.id === user.id) : null;
  const { signups: _omit, ...rest } = exp;
  return {
    ...rest,
    confirmedCount: signups.filter((s) => s.status === 'CONFIRMADO' || s.status === 'ASISTIO').length,
    waitlistCount: signups.filter((s) => s.status === 'ESPERA').length,
    pendingCount: signups.filter((s) => s.status === 'PENDIENTE').length,
    signups: visible.map((s) => (manager ? s : { ...s, note: undefined, xpAwarded: undefined, blinesAwarded: undefined })),
    mySignup: mine ? { id: mine.id, status: mine.status, characterId: mine.character.id } : null,
    canManage: Boolean(manager)
  };
}

const EXP_INCLUDE = (manager) => ({
  dm: { select: { id: true, username: true, avatar: true, discordId: true } },
  signups: {
    select: { ...PUBLIC_SIGNUP, ...(manager ? { note: true, xpAwarded: true, blinesAwarded: true } : {}) },
    orderBy: { createdAt: 'asc' }
  }
});

// ─────────────── Listados ───────────────

// GET /api/expeditions?scope=upcoming|past|dm&region=&level=
router.get('/', optionalAuth, handle(async (req, res) => {
  const scope = req.query.scope || 'upcoming';
  const where = {};
  let orderBy = { startsAt: 'asc' };
  let take = 50;

  if (scope === 'upcoming') {
    where.status = { in: ['ABIERTA', 'CERRADA', 'EN_CURSO'] };
    where.startsAt = { gte: new Date(Date.now() - 24 * 3600 * 1000) };
  } else if (scope === 'past') {
    where.status = { in: ['FINALIZADA', 'CANCELADA'] };
    orderBy = { startsAt: 'desc' };
    take = 30;
  } else if (scope === 'dm') {
    if (!req.user || !atLeast(req.user, 'DM')) throw new HttpError(403, 'Solo DMs');
    if (!atLeast(req.user, 'ADMIN') || req.query.all !== '1') where.dmId = req.user.id;
    orderBy = { startsAt: 'desc' };
  } else if (scope === 'discord') {
    // Para que el bot refresque los mensajes publicados (activas y cerradas hace poco)
    if (!req.isBot) throw new HttpError(403, 'Solo el bot');
    where.discordMessageId = { not: null };
    where.OR = [
      { status: { in: ['ABIERTA', 'CERRADA', 'EN_CURSO'] } },
      { updatedAt: { gte: new Date(Date.now() - 2 * 24 * 3600 * 1000) } }
    ];
    take = 100;
  } else {
    throw new HttpError(400, 'scope inválido');
  }
  if (typeof req.query.region === 'string' && req.query.region) where.region = req.query.region;
  const level = parseInt(req.query.level, 10);
  if (level >= 1 && level <= 20) Object.assign(where, { minLevel: { lte: level }, maxLevel: { gte: level } });

  const list = await prisma.expedition.findMany({ where, orderBy, take, include: EXP_INCLUDE(scope === 'dm') });
  res.json(list.map((e) => shapeExpedition(e, req.user, req.isBot)));
}));

// Mis inscripciones activas y recientes
router.get('/mine/signups', auth, handle(async (req, res) => {
  const list = await prisma.expeditionSignup.findMany({
    where: { userId: req.user.id },
    orderBy: { updatedAt: 'desc' },
    take: 30,
    include: {
      character: { select: { id: true, shortId: true, name: true } },
      expedition: { select: { id: true, title: true, startsAt: true, durationMin: true, status: true, region: true } }
    }
  });
  res.json(list);
}));

router.get('/:id', optionalAuth, handle(async (req, res) => {
  const base = await prisma.expedition.findUnique({ where: { id: req.params.id }, select: { dmId: true, status: true } });
  if (!base) throw new HttpError(404, 'Expedición no encontrada');
  const manager = req.user && rules.isManager(req.user, base);
  if (base.status === 'BORRADOR' && !manager) throw new HttpError(404, 'Expedición no encontrada');
  const exp = await prisma.expedition.findUnique({ where: { id: req.params.id }, include: EXP_INCLUDE(manager) });
  res.json(shapeExpedition(exp, req.user, req.isBot));
}));

// ─────────────── Crear y editar (DM) ───────────────

router.post('/', auth, requireRoleOrBot('DM'), handle(async (req, res) => {
  const v = rules.validateExpeditionInput(req.body);
  if (!v.ok) throw new HttpError(400, v.error);
  const exp = await prisma.$transaction(async (tx) => {
    const e = await tx.expedition.create({ data: { ...v.data, dmId: req.user.id, status: 'BORRADOR' } });
    await audit({ actorId: req.user.id, action: 'expedition.create', entityType: 'Expedition', entityId: e.id, source: req.source || 'WEB', after: v.data }, tx);
    return e;
  });
  res.status(201).json(exp);
}));

router.patch('/:id', auth, requireRoleOrBot('DM'), handle(async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const exp = await lockExpedition(tx, req.params.id);
    if (!rules.isManager(req.user, exp)) throw new HttpError(403, 'Solo el DM de la expedición o un admin');
    if (!['BORRADOR', 'ABIERTA', 'CERRADA'].includes(exp.status)) throw new HttpError(409, `No se edita una expedición ${exp.status}`);

    const v = rules.validateExpeditionInput(req.body, { partial: true, current: exp });
    if (!v.ok) throw new HttpError(400, v.error);
    if (!Object.keys(v.data).length) throw new HttpError(400, 'Nada para actualizar');

    const confirmed = await tx.expeditionSignup.count({ where: { expeditionId: exp.id, status: 'CONFIRMADO' } });
    if (v.data.slots !== undefined && v.data.slots < confirmed) {
      throw new HttpError(400, `Ya hay ${confirmed} confirmados: no podés bajar los cupos a ${v.data.slots}`);
    }
    if (v.data.selectionMode && v.data.selectionMode !== exp.selectionMode && exp.status !== 'BORRADOR') {
      throw new HttpError(400, 'El modo de selección solo se cambia en borrador');
    }

    const updated = await tx.expedition.update({ where: { id: exp.id }, data: v.data });
    await audit({
      actorId: req.user.id, action: 'expedition.edit', entityType: 'Expedition', entityId: exp.id, source: req.source || 'WEB',
      before: Object.fromEntries(Object.keys(v.data).map((k) => [k, exp[k]])), after: v.data
    }, tx);

    // Cambio de horario: avisar a los anotados
    if (v.data.startsAt && +v.data.startsAt !== +exp.startsAt) {
      const active = await tx.expeditionSignup.findMany({ where: { expeditionId: exp.id, status: { in: rules.ACTIVE_SIGNUP } } });
      for (const s of active) {
        await notify(tx, s.userId, 'expedition.rescheduled', 'Cambio de horario',
          `"${updated.title}" ahora es el ${fmtDate(updated.startsAt)}.`);
      }
    }
    await promoteWaitlist(tx, updated); // si subieron los cupos
    return updated;
  }, TX_OPTS);
  broadcast(req, result.id);
  res.json(result);
}));

// El bot guarda dónde publicó la expedición (canal, mensaje y evento nativo de Discord).
const SNOWFLAKE = /^\d{15,21}$/;
router.put('/:id/discord', auth, requireBot, handle(async (req, res) => {
  const exp = await prisma.expedition.findUnique({ where: { id: req.params.id } });
  if (!exp) throw new HttpError(404, 'Expedición no encontrada');
  if (!rules.isManager(req.user, exp)) throw new HttpError(403, 'Solo el DM de la expedición o un admin');
  const data = {};
  for (const [k, field] of [['channelId', 'discordChannelId'], ['messageId', 'discordMessageId'], ['eventId', 'discordEventId'], ['threadId', 'discordThreadId']]) {
    if (!(k in (req.body || {}))) continue;
    const v = req.body[k];
    if (v !== null && !(typeof v === 'string' && SNOWFLAKE.test(v))) throw new HttpError(400, `${k} inválido`);
    data[field] = v;
  }
  res.json(await prisma.expedition.update({ where: { id: exp.id }, data }));
}));

// ─────────────── Cambios de estado (DM) ───────────────

const STATUS_NOTICE = {
  cancel: (e, reason) => ['Expedición cancelada', `"${e.title}" (${fmtDate(e.startsAt)}) fue cancelada. Motivo: ${reason}`],
  start: (e) => ['La expedición empezó', `"${e.title}" está en curso. ¡Suerte!`]
};

router.post('/:id/:action(publish|close|reopen|start|cancel)', auth, requireRoleOrBot('DM'), handle(async (req, res) => {
  const { action } = req.params;
  const reason = req.body?.reason;
  const result = await prisma.$transaction(async (tx) => {
    const exp = await lockExpedition(tx, req.params.id);
    const check = rules.checkTransition(action, exp, req.user, reason);
    if (!check.ok) throw new HttpError(check.status, check.error);
    if (action === 'publish' && exp.startsAt < new Date()) throw new HttpError(400, 'La fecha ya pasó: editala antes de publicar');

    const updated = await tx.expedition.update({
      where: { id: exp.id },
      data: {
        status: check.to,
        ...(action === 'cancel' ? { cancelReason: reason.trim() } : {}),
        ...(action === 'start' && !exp.sessionStartedAt ? { sessionStartedAt: new Date() } : {})
      }
    });
    await audit({
      actorId: req.user.id, action: `expedition.${action}`, entityType: 'Expedition', entityId: exp.id, source: req.source || 'WEB',
      before: { status: exp.status }, after: { status: check.to }, reason: typeof reason === 'string' ? reason.trim() : null
    }, tx);

    if (STATUS_NOTICE[action]) {
      const statuses = action === 'start' ? ['CONFIRMADO'] : rules.ACTIVE_SIGNUP;
      const active = await tx.expeditionSignup.findMany({ where: { expeditionId: exp.id, status: { in: statuses } } });
      const [title, message] = STATUS_NOTICE[action](exp, reason);
      for (const s of active) await notify(tx, s.userId, `expedition.${action}`, title, message);
    }
    return updated;
  }, TX_OPTS);
  broadcast(req, result.id);
  res.json(result);
}));

// ─────────────── Inscripción (jugadores) ───────────────

router.post('/:id/signup', auth, handle(async (req, res) => {
  const { characterId, note } = req.body || {};
  if (typeof characterId !== 'string') throw new HttpError(400, 'Elegí un personaje');
  if (note !== undefined && !(typeof note === 'string' && note.length <= 300)) throw new HttpError(400, 'Nota inválida (máx. 300)');

  const signup = await prisma.$transaction(async (tx) => {
    const exp = await lockExpedition(tx, req.params.id);
    const character = await tx.character.findUnique({ where: { id: characterId } });
    const elig = rules.checkSignupEligibility(exp, character, req.user);
    if (!elig.ok) throw new HttpError(elig.status, elig.error);

    const existing = await tx.expeditionSignup.findUnique({
      where: { expeditionId_userId: { expeditionId: exp.id, userId: req.user.id } }
    });
    if (existing && rules.ACTIVE_SIGNUP.includes(existing.status)) throw new HttpError(409, 'Ya estás anotado en esta expedición');
    if (existing?.status === 'RECHAZADO') throw new HttpError(403, 'El DM rechazó tu inscripción en esta expedición');

    // Sin reservas incompatibles: ni el usuario ni el personaje en dos expediciones a la vez.
    const others = await tx.expeditionSignup.findMany({
      where: {
        OR: [{ userId: req.user.id }, { characterId }],
        status: { in: rules.ACTIVE_SIGNUP },
        expeditionId: { not: exp.id },
        expedition: { status: { in: ['ABIERTA', 'CERRADA', 'EN_CURSO'] } }
      },
      include: { expedition: { select: { title: true, startsAt: true, durationMin: true } } }
    });
    const clash = others.find((o) => rules.overlaps(o.expedition, exp));
    if (clash) throw new HttpError(409, `Se superpone con "${clash.expedition.title}", donde ya estás anotado`);

    // 🗝️ Prioridad semanal: solo si no jugó desde el lunes (00:00, UTC-3)
    const wantsPriority = req.body?.priority === true;
    if (wantsPriority) {
      const played = await tx.expeditionSignup.count({
        where: { userId: req.user.id, status: 'ASISTIO', expedition: { finishedAt: { gte: work.weekStart(new Date()) } } }
      });
      // El plan del Panteón del personaje suma llaves de prioridad por semana
      if (played > pantheon.extraPriority(character)) {
        throw new HttpError(409, 'Ya usaste tu prioridad de esta semana. Se reinicia el próximo lunes. Usá Unirme', { alreadyPlayed: true });
      }
    }
    // Sello de Protagonista: cupo VIP en una Misión Global
    const seal = exp.isGlobal ? await tx.dmPerk.findFirst({ where: { characterId, kind: 'SEAL', usedAt: null } }) : null;
    let status;
    let bump = null;
    if (exp.selectionMode === 'MANUAL') {
      status = 'PENDIENTE';
    } else {
      const titulares = await tx.expeditionSignup.findMany({ where: { expeditionId: exp.id, status: 'CONFIRMADO' } });
      ({ status, bump } = work.placeSignup({ slots: exp.slots, confirmed: titulares, priority: wantsPriority, vip: Boolean(seal) }));
    }
    let bumped = null;
    if (bump) {
      await tx.expeditionSignup.update({ where: { id: bump.id }, data: { status: 'ESPERA', bumpedAt: new Date() } });
      const bu = await tx.user.findUnique({ where: { id: bump.userId }, select: { discordId: true } });
      bumped = { discordId: bu?.discordId || null, signupId: bump.id };
      await notify(tx, bump.userId, 'expedition.bumped', 'Pasaste a la lista de espera',
        `Alguien con prioridad semanal tomó tu lugar en "${exp.title}". Sos el primero de la lista de espera.`);
    }
    if (seal && status === 'CONFIRMADO') await tx.dmPerk.update({ where: { id: seal.id }, data: { usedAt: new Date() } });
    const data = { characterId, status, note: note?.trim() || null, createdAt: new Date(), priority: wantsPriority || Boolean(seal), bumpedAt: null };
    const s = existing
      ? await tx.expeditionSignup.update({ where: { id: existing.id }, data })
      : await tx.expeditionSignup.create({ data: { ...data, expeditionId: exp.id, userId: req.user.id } });

    await audit({
      actorId: req.user.id, action: 'expedition.signup', entityType: 'Expedition', entityId: exp.id, source: req.source || 'WEB',
      after: { signupId: s.id, characterId, status }
    }, tx);
    if (exp.selectionMode === 'MANUAL') {
      await notify(tx, exp.dmId, 'expedition.signup', 'Nueva inscripción',
        `${character.name} pidió unirse a "${exp.title}".`);
    }
    return { ...s, bumped, vip: Boolean(seal) };
  }, TX_OPTS);
  broadcast(req, req.params.id);
  res.status(201).json(signup);
}));

router.post('/:id/withdraw', auth, handle(async (req, res) => {
  await prisma.$transaction(async (tx) => {
    const exp = await lockExpedition(tx, req.params.id);
    if (!['ABIERTA', 'CERRADA'].includes(exp.status)) throw new HttpError(409, 'Ya no te podés retirar de esta expedición');
    const s = await tx.expeditionSignup.findUnique({
      where: { expeditionId_userId: { expeditionId: exp.id, userId: req.user.id } }
    });
    if (!s || !rules.ACTIVE_SIGNUP.includes(s.status)) throw new HttpError(404, 'No estás anotado');

    await tx.expeditionSignup.update({ where: { id: s.id }, data: { status: 'RETIRADO' } });
    await audit({
      actorId: req.user.id, action: 'expedition.withdraw', entityType: 'Expedition', entityId: exp.id, source: req.source || 'WEB',
      before: { status: s.status }, after: { status: 'RETIRADO' }
    }, tx);
    if (s.status === 'CONFIRMADO') await promoteWaitlist(tx, exp);
  }, TX_OPTS);
  broadcast(req, req.params.id);
  res.json({ ok: true });
}));

// ─────────────── Gestión de inscripciones (DM) ───────────────

router.post('/:id/signups/:signupId/:action(accept|reject)', auth, requireRoleOrBot('DM'), handle(async (req, res) => {
  const { action, signupId } = req.params;
  const reason = req.body?.reason;
  const updated = await prisma.$transaction(async (tx) => {
    const exp = await lockExpedition(tx, req.params.id);
    if (!rules.isManager(req.user, exp)) throw new HttpError(403, 'Solo el DM de la expedición o un admin');
    if (!['ABIERTA', 'CERRADA'].includes(exp.status)) throw new HttpError(409, 'La inscripción ya no se puede modificar');
    const s = await tx.expeditionSignup.findFirst({ where: { id: signupId, expeditionId: exp.id }, include: { character: true } });
    if (!s) throw new HttpError(404, 'Inscripción no encontrada');

    let status;
    if (action === 'accept') {
      if (!['PENDIENTE', 'ESPERA'].includes(s.status)) throw new HttpError(409, `No se acepta una inscripción ${s.status}`);
      const confirmed = await tx.expeditionSignup.count({ where: { expeditionId: exp.id, status: 'CONFIRMADO' } });
      if (confirmed >= exp.slots) throw new HttpError(409, 'Los cupos están llenos: subí los cupos o rechazá a alguien');
      status = 'CONFIRMADO';
    } else {
      if (!rules.ACTIVE_SIGNUP.includes(s.status)) throw new HttpError(409, `No se rechaza una inscripción ${s.status}`);
      if (!(typeof reason === 'string' && reason.trim().length >= 3)) throw new HttpError(400, 'El motivo es obligatorio');
      status = 'RECHAZADO';
    }

    const u = await tx.expeditionSignup.update({ where: { id: s.id }, data: { status } });
    await audit({
      actorId: req.user.id, action: `expedition.signup.${action}`, entityType: 'Expedition', entityId: exp.id, source: req.source || 'WEB',
      before: { signupId: s.id, status: s.status }, after: { status }, reason: reason?.trim() || null
    }, tx);
    await notify(tx, s.userId, `expedition.signup.${action}`,
      action === 'accept' ? 'Inscripción confirmada' : 'Inscripción rechazada',
      action === 'accept'
        ? `${s.character.name} está confirmado en "${exp.title}" (${fmtDate(exp.startsAt)}).`
        : `${s.character.name} no participará en "${exp.title}". Motivo: ${reason.trim()}`);
    if (action === 'reject' && s.status === 'CONFIRMADO') await promoteWaitlist(tx, exp);
    return u;
  }, TX_OPTS);
  broadcast(req, req.params.id);
  res.json(updated);
}));

// ─────────────── Cierre con asistencia y recompensas (DM) ───────────────
// body: { summary, worldChanges?, attendees: [{ signupId, attended, xp?, blines? }] }
router.post('/:id/finish', auth, requireRole('DM'), handle(async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const exp = await lockExpedition(tx, req.params.id);
    const check = rules.checkTransition('finish', exp, req.user);
    if (!check.ok) throw new HttpError(check.status, check.error);

    const confirmed = await tx.expeditionSignup.findMany({
      where: { expeditionId: exp.id, status: 'CONFIRMADO' },
      include: { character: { include: { wallet: true } } }
    });
    const v = rules.validateFinish(req.body, confirmed.map((s) => s.id));
    if (!v.ok) throw new HttpError(400, v.error);

    const byId = new Map(confirmed.map((s) => [s.id, s]));
    const rewarded = [];

    for (const a of v.data.attendees) {
      const s = byId.get(a.signupId);
      const c = s.character;
      if ((a.xp || a.blines) && !(c.mode === 'CRIPTA' && c.status === 'APROBADO')) {
        throw new HttpError(409, `${c.name} ya no está aprobado: no puede recibir recompensas`);
      }

      await tx.expeditionSignup.update({
        where: { id: s.id },
        data: { status: a.attended ? 'ASISTIO' : 'AUSENTE', xpAwarded: a.xp || null, blinesAwarded: a.blines || null }
      });

      if (a.xp) {
        const xp = c.xp + a.xp;
        const updated = await tx.character.update({ where: { id: c.id }, data: { xp } }); // el nivel se sube aparte, con fichas semanales
        await tx.characterVersion.create({
          data: {
            characterId: c.id,
            version: ((await tx.characterVersion.aggregate({ where: { characterId: c.id }, _max: { version: true } }))._max.version || 0) + 1,
            snapshot: snapshotOf(updated),
            reason: `XP +${a.xp}: expedición "${exp.title}"`,
            createdById: req.user.id
          }
        });
        await audit({
          actorId: req.user.id, action: 'character.xp', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
          before: { xp: c.xp, level: c.level }, after: { xp, level: updated.level },
          reason: `Expedición "${exp.title}"`, sessionRef: exp.id
        }, tx);
      }

      if (a.blines) {
        const wallet = c.wallet || (await tx.wallet.create({ data: { characterId: c.id } }));
        const w = await tx.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: a.blines } } });
        await tx.transaction.create({
          data: {
            walletId: w.id, amount: a.blines, balanceAfter: w.balance, type: 'REWARD',
            reason: `Expedición "${exp.title}"`, actorId: req.user.id, sessionRef: exp.id,
            idempotencyKey: `expedition:${exp.id}:${s.id}:blines`
          }
        });
        await audit({
          actorId: req.user.id, action: 'wallet.reward', entityType: 'Wallet', entityId: w.id, source: req.source || 'WEB',
          before: { balance: w.balance - a.blines }, after: { balance: w.balance },
          reason: `Expedición "${exp.title}"`, sessionRef: exp.id
        }, tx);
      }

      if (a.attended) {
        const parts = [a.xp && `+${a.xp} XP`, a.blines && `+${a.blines} blines`].filter(Boolean);
        await notify(tx, s.userId, 'expedition.finish', 'Expedición finalizada',
          `"${exp.title}" terminó.${parts.length ? ` ${c.name} recibió ${parts.join(' y ')}.` : ''}`);
        rewarded.push({ character: c.name, xp: a.xp, blines: a.blines });
        // Temporada 1: puntos de facción por partida jugada (solo después del lanzamiento)
        if (hasSeasonStarted()) await awardGamePoints(tx, { characterId: c.id, expeditionId: exp.id, actorId: req.user.id, source: req.source || 'WEB' });
      }
    }

    // Lista de espera / pendientes que no llegaron a jugar
    await tx.expeditionSignup.updateMany({
      where: { expeditionId: exp.id, status: { in: ['ESPERA', 'PENDIENTE'] } },
      data: { status: 'RETIRADO' }
    });

    const updated = await tx.expedition.update({
      where: { id: exp.id },
      data: { status: 'FINALIZADA', summary: v.data.summary, worldChanges: v.data.worldChanges, finishedAt: new Date() }
    });
    await audit({
      actorId: req.user.id, action: 'expedition.finish', entityType: 'Expedition', entityId: exp.id, source: req.source || 'WEB',
      before: { status: exp.status }, after: { status: 'FINALIZADA', rewarded, worldChanges: v.data.worldChanges }
    }, tx);
    return updated;
  }, { timeout: 30000 });
  broadcast(req, result.id);
  res.json(result);
}));

// ─────────────── Cronómetro de sesión (botones de Discord) ───────────────

router.post('/:id/session/:action(start|end)', auth, requireRoleOrBot('DM'), handle(async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const exp = await lockExpedition(tx, req.params.id);
    if (!rules.isManager(req.user, exp)) throw new HttpError(403, 'Solo el DM de la expedición o un admin');
    const now = new Date();
    if (req.params.action === 'start') {
      if (!['ABIERTA', 'CERRADA', 'EN_CURSO'].includes(exp.status)) throw new HttpError(409, `No se puede iniciar una sesión ${exp.status}`);
      if (exp.sessionStartedAt && !exp.sessionEndedAt) throw new HttpError(409, 'La sesión ya está en curso');
      return tx.expedition.update({ where: { id: exp.id }, data: { status: 'EN_CURSO', sessionStartedAt: now, sessionEndedAt: null, highlights: null } });
    }
    if (!exp.sessionStartedAt) throw new HttpError(409, 'La sesión no se inició');
    if (exp.sessionEndedAt) throw new HttpError(409, 'La sesión ya terminó');
    // Auto-cierre por inactividad: el bot manda el último momento con actividad
    let at = req.body?.at ? new Date(req.body.at) : now;
    if (Number.isNaN(at.getTime()) || at > now || at < exp.sessionStartedAt) at = now;
    return tx.expedition.update({ where: { id: exp.id }, data: { sessionEndedAt: at } });
  }, TX_OPTS);
  broadcast(req, result.id);
  const minutes = result.sessionEndedAt ? Math.max(0, Math.round((result.sessionEndedAt - result.sessionStartedAt) / 60000)) : 0;
  res.json({ id: result.id, status: result.status, sessionStartedAt: result.sessionStartedAt, sessionEndedAt: result.sessionEndedAt, minutes });
}));

// Cierre de la sesión: premios de fin de mesa (a la bóveda) y PdDM del DM. body: { highlights: { mvp: signupId, ... } }
router.post('/:id/session/close', auth, requireRoleOrBot('DM'), handle(async (req, res) => {
  const picks = req.body?.highlights && typeof req.body.highlights === 'object' ? req.body.highlights : {};
  const result = await prisma.$transaction(async (tx) => {
    const exp = await lockExpedition(tx, req.params.id);
    if (!rules.isManager(req.user, exp)) throw new HttpError(403, 'Solo el DM de la expedición o un admin');
    if (!exp.sessionStartedAt || !exp.sessionEndedAt) throw new HttpError(409, 'Terminá la sesión antes de cerrarla');
    if (exp.highlights) throw new HttpError(409, 'La sesión ya se cerró');
    const minutes = Math.max(0, Math.round((exp.sessionEndedAt - exp.sessionStartedAt) / 60000));

    const signups = await tx.expeditionSignup.findMany({
      where: { expeditionId: exp.id, status: { in: ['CONFIRMADO', 'ASISTIO'] } },
      include: { character: { select: { id: true, name: true, level: true } }, user: { select: { discordId: true } } }
    });
    const byId = new Map(signups.map((s) => [s.id, s]));
    const awarded = [];
    for (const [key, cfg] of Object.entries(work.HIGHLIGHTS)) {
      const id = picks[key];
      if (!id) continue;
      const s = byId.get(id);
      if (!s) throw new HttpError(400, `"${cfg.label}": esa persona no jugó la mesa`);
      await depositVault(tx, {
        characterId: s.character.id, amount: cfg.blines, reason: `${cfg.label} en "${exp.title}"`,
        actorId: req.user.id, source: req.source || 'BOT', sessionRef: exp.id
      });
      awarded.push({ key, label: cfg.label, blines: cfg.blines, character: s.character.name, discordId: s.user.discordId });
    }

    const pay = work.sessionPay(minutes);
    if (pay > 0) {
      for (const s of signups) {
        await changeBlines(tx, {
          characterId: s.character.id, amount: pay, type: 'REWARD', reason: `Mesa jugada: "${exp.title}"`,
          actorId: req.user.id, source: req.source || 'BOT', sessionRef: exp.id
        });
      }
    }

    const hasNovice = signups.some((s) => s.character.level <= work.PDDM.NOVICE_MAX_LEVEL);
    const pddm = work.sessionPddm(minutes, hasNovice);
    const dm = await tx.user.findUnique({ where: { id: exp.dmId } });
    const profile = await tx.dmProfile.upsert({
      where: { userId: exp.dmId },
      update: { pddm: { increment: pddm }, hoursDirected: { increment: minutes / 60 } },
      create: { userId: exp.dmId, name: dm.username, firstSessionAt: new Date(), pddm, hoursDirected: minutes / 60 }
    });
    await tx.expedition.update({
      where: { id: exp.id },
      data: { highlights: { picks, awarded, minutes, pddm, hasNovice, closedAt: new Date().toISOString() } }
    });
    await audit({
      actorId: req.user.id, action: 'expedition.session.close', entityType: 'Expedition', entityId: exp.id, source: req.source || 'BOT',
      after: { minutes, pddm, awarded: awarded.map((a) => [a.key, a.character]) }
    }, tx);
    return { title: exp.title, minutes, pay, pddm, hasNovice, pddmTotal: profile.pddm, awarded };
  }, { timeout: 30000 });
  broadcast(req, req.params.id);
  res.json(result);
}));

module.exports = Object.assign(router, { lockExpedition, promoteWaitlist });
