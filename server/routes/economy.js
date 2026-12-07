const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { HttpError } = require('../lib/httpError');
const { optionalAuth, requireBot } = require('../middleware/auth');
const rules = require('../lib/characterRules');
const { changeBlines } = require('../lib/economy');
const { depositVault, grantKeys, openVault } = require('../lib/vault');
const work = require('../lib/workRules');

/**
 * Rutas solo para el bot: bóveda, trabajo/robo y perfil de DM (PdDM).
 * El bot manda X-Discord-User con quien usó el comando; el servidor revisa que el personaje sea suyo.
 */
const router = express.Router();
router.use(optionalAuth, requireBot);

const TX = { timeout: 20000 };
const SNOWFLAKE = /^\d{15,21}$/;

function handle(fn) {
  return async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
      if (e?.code === 'P2002') return res.status(409).json({ error: 'Operación duplicada, probá de nuevo' });
      next(e);
    }
  };
}

const whereRef = (ref) =>
  rules.SHORT_ID_RE.test(String(ref).toUpperCase()) ? { shortId: String(ref).toUpperCase() } : { id: String(ref) };

const needUser = (req) => {
  if (!req.user) throw new HttpError(400, 'X-Discord-User required');
  return req.user;
};

/** Personaje Cripta aprobado que pertenece a quien usa el comando. */
async function myCharacter(req, ref) {
  const user = needUser(req);
  const c = await prisma.character.findUnique({ where: whereRef(ref) });
  if (!c || c.ownerId !== user.id) throw new HttpError(404, 'Personaje no encontrado entre los tuyos');
  if (c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(409, `${c.name} todavía no está aprobado`);
  return c;
}

const src = (req) => req.source || 'BOT';

// ─────────────── Bóveda ───────────────

router.get('/vault/:ref', handle(async (req, res) => {
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref), include: { wallet: true } });
  if (!c) throw new HttpError(404, 'Personaje no encontrado');
  res.json({ vault: c.wallet?.vault ?? 0, keys: c.wallet?.vaultKeys ?? 0, balance: c.wallet?.balance ?? 0 });
}));

router.post('/vault/:ref/open', handle(async (req, res) => {
  const c = await myCharacter(req, req.params.ref);
  const r = await prisma.$transaction((tx) => openVault(tx, { characterId: c.id, actorId: req.user.id, source: src(req) }), TX);
  res.json({ name: c.name, ...r });
}));

// ─────────────── Trabajo ───────────────

const jobView = (j, c) => ({
  id: j.id, characterId: j.characterId, characterName: c?.name ?? j.character?.name, hours: j.hours, hoursDone: j.hoursDone,
  accrued: j.accrued, status: j.status, startedAt: j.startedAt, robbableUntil: j.robbableUntil
});

router.post('/work/start', handle(async (req, res) => {
  const c = await myCharacter(req, req.body?.character);
  const hours = req.body?.hours;
  if (!work.validHours(hours)) throw new HttpError(400, `Las horas van de ${work.WORK.MIN_HOURS} a ${work.WORK.MAX_HOURS}`);
  const busy = await prisma.workJob.findFirst({ where: { characterId: c.id, status: 'ACTIVE' } });
  if (busy) throw new HttpError(409, `${c.name} ya está trabajando`);
  const today = await prisma.workJob.aggregate({
    _sum: { hours: true }, where: { characterId: c.id, startedAt: { gte: new Date(Date.now() - 24 * work.WORK.HOUR_MS) } }
  });
  const left = work.WORK.MAX_HOURS_PER_DAY - (today._sum.hours || 0);
  if (hours > left) {
    throw new HttpError(409, left > 0 ? `A ${c.name} le quedan ${left} h de trabajo por hoy` : `${c.name} ya trabajó ${work.WORK.MAX_HOURS_PER_DAY} h en las últimas 24`);
  }
  const job = await prisma.workJob.create({ data: { characterId: c.id, userId: req.user.id, hours } });
  await audit({ actorId: req.user.id, action: 'work.start', entityType: 'Character', entityId: c.id, source: src(req), after: { hours } });
  res.status(201).json(jobView(job, c));
}));

// Estado de un personaje: trabajo activo con lo acumulado hasta ahora (sin escribir)
router.get('/work/active/:ref', handle(async (req, res) => {
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!c) throw new HttpError(404, 'Personaje no encontrado');
  const job = await prisma.workJob.findFirst({ where: { characterId: c.id, status: 'ACTIVE' } });
  if (!job) return res.json({ job: null });
  const adv = work.advanceJob(job, new Date(), () => 0.5);
  res.json({ job: { ...jobView(job, c), hoursDone: job.hoursDone, accrued: job.accrued, nextHourAt: new Date(new Date(job.startedAt).getTime() + (job.hoursDone + 1) * work.WORK.HOUR_MS), pendingHours: adv.hoursDone - job.hoursDone } });
}));

/** Lleva el trabajo a `now`: suma las horas cumplidas y abre la ventana de robo si toca. Devuelve el trabajo y las ventanas. */
async function settle(tx, job, now) {
  const adv = work.advanceJob(job, now);
  const data = { hoursDone: adv.hoursDone, accrued: adv.accrued };
  const last = adv.windows[adv.windows.length - 1];
  let opened = null;
  if (last) {
    const until = new Date(last.at.getTime() + work.WORK.THEFT_WINDOW_MS);
    if (until > now) { data.robbableUntil = until; opened = { until }; }
  }
  const u = await tx.workJob.update({ where: { id: job.id }, data });
  return { job: u, opened };
}

// Cobra lo acumulado (a la bóveda) y cancela las horas que faltan
router.post('/work/:id/claim', handle(async (req, res) => {
  needUser(req);
  const out = await prisma.$transaction(async (tx) => {
    const found = await tx.workJob.findUnique({ where: { id: req.params.id }, include: { character: true } });
    if (!found || found.userId !== req.user.id) throw new HttpError(404, 'Trabajo no encontrado');
    if (found.status === 'ROBBED') throw new HttpError(409, 'Te robaron lo acumulado de este trabajo');
    if (found.status !== 'ACTIVE') throw new HttpError(409, 'Ese trabajo ya se cobró');
    const { job } = await settle(tx, found, new Date());
    const r = await tx.workJob.updateMany({
      where: { id: job.id, status: 'ACTIVE' },
      data: { status: job.hoursDone >= job.hours ? 'DONE' : 'CLAIMED', robbableUntil: null }
    });
    if (r.count === 0) throw new HttpError(409, 'Te robaron lo acumulado justo antes de cobrar');
    if (job.accrued > 0) {
      await depositVault(tx, { characterId: job.characterId, amount: job.accrued, reason: 'Trabajo', actorId: req.user.id, source: src(req), sessionRef: job.id });
    }
    return { name: found.character.name, amount: job.accrued, hoursDone: job.hoursDone, hours: job.hours, completed: job.hoursDone >= job.hours };
  }, TX);
  res.json(out);
}));

// Robo anónimo: se lleva el 100% de lo acumulado. El servidor nunca devuelve la identidad del ladrón al canal.
router.post('/work/:id/steal', handle(async (req, res) => {
  const thief = await myCharacter(req, req.body?.character);
  const out = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const job = await tx.workJob.findUnique({ where: { id: req.params.id }, include: { character: true, user: { select: { discordId: true } } } });
    if (!job) throw new HttpError(404, 'Ese botín ya no existe');
    if (job.userId === req.user.id) throw new HttpError(403, 'No podés robarte a vos mismo');
    const r = await tx.workJob.updateMany({
      where: { id: job.id, status: 'ACTIVE', robbableUntil: { gt: now } },
      data: { status: 'ROBBED', stolenById: req.user.id, robbableUntil: null }
    });
    if (r.count === 0) throw new HttpError(409, 'Llegaste tarde: ya se cobró o se robó');
    // Lo acumulado hasta la hora de la ventana (las horas siguientes no cuentan)
    const loot = job.accrued;
    if (loot > 0) {
      await depositVault(tx, { characterId: thief.id, amount: loot, reason: 'Botín robado', actorId: req.user.id, source: src(req), sessionRef: job.id });
    }
    await audit({ actorId: req.user.id, action: 'work.steal', entityType: 'WorkJob', entityId: job.id, source: src(req), after: { amount: loot, victim: job.characterId } });
    return { amount: loot, victim: job.character.name, victimDiscordId: job.user.discordId };
  }, TX);
  res.json(out);
}));

// El bot lo llama cada minuto: avanza los trabajos y devuelve qué anunciar.
router.post('/work/tick', handle(async (req, res) => {
  const now = new Date();
  const jobs = await prisma.workJob.findMany({ where: { status: 'ACTIVE' }, include: { character: true, user: { select: { discordId: true } } } });
  const events = [];
  for (const j of jobs) {
    const ev = await prisma.$transaction(async (tx) => {
      const fresh = await tx.workJob.findUnique({ where: { id: j.id } });
      if (!fresh || fresh.status !== 'ACTIVE') return null;
      const { job, opened } = await settle(tx, fresh, now);
      if (opened) return { type: 'window', jobId: job.id, character: j.character.name, discordId: j.user.discordId, accrued: job.accrued, until: opened.until };
      const windowOpen = work.stealOpen(job, now);
      if (job.hoursDone >= job.hours && !windowOpen) {
        const r = await tx.workJob.updateMany({ where: { id: job.id, status: 'ACTIVE' }, data: { status: 'DONE', robbableUntil: null } });
        if (r.count === 0) return null;
        if (job.accrued > 0) await depositVault(tx, { characterId: job.characterId, amount: job.accrued, reason: 'Trabajo', source: 'SYSTEM', sessionRef: job.id });
        return { type: 'done', jobId: job.id, character: j.character.name, discordId: j.user.discordId, amount: job.accrued, hours: job.hours };
      }
      return null;
    }, TX);
    if (ev) events.push(ev);
  }
  // Ventanas que se cerraron sin robo: avisar para tachar el botón
  const expired = await prisma.workJob.findMany({ where: { status: 'ACTIVE', robbableUntil: { lte: now, not: null } }, select: { id: true } });
  if (expired.length) {
    await prisma.workJob.updateMany({ where: { id: { in: expired.map((e) => e.id) } }, data: { robbableUntil: null } });
    for (const e of expired) events.push({ type: 'window_closed', jobId: e.id });
  }
  res.json({ events });
}));

// ─────────────── Dungeon Masters ───────────────

async function profileView(userId, discordId) {
  const p = await prisma.dmProfile.findUnique({ where: { userId } });
  if (!p) return null;
  const published = await prisma.expedition.count({ where: { dmId: userId, status: { in: ['ABIERTA', 'CERRADA', 'EN_CURSO', 'FINALIZADA'] } } });
  const perks = await prisma.dmPerk.groupBy({ by: ['kind'], where: { userId, usedAt: null }, _count: true });
  return {
    discordId, name: p.name, firstSessionAt: p.firstSessionAt, seniority: work.seniority(p.firstSessionAt),
    pddm: p.pddm, gamesPublished: published, hoursDirected: Math.round(p.hoursDirected * 10) / 10,
    perks: Object.fromEntries(perks.map((x) => [x.kind, x._count]))
  };
}

router.get('/dm/me', handle(async (req, res) => {
  needUser(req);
  res.json({ profile: await profileView(req.user.id, req.user.discordId) });
}));

router.get('/dm/profile/:discordId', handle(async (req, res) => {
  if (!SNOWFLAKE.test(req.params.discordId)) throw new HttpError(400, 'discordId inválido');
  const u = await prisma.user.findUnique({ where: { discordId: req.params.discordId } });
  res.json({ profile: u ? await profileView(u.id, u.discordId) : null });
}));

router.post('/dm/register', handle(async (req, res) => {
  needUser(req);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (name.length < 2 || name.length > 40) throw new HttpError(400, 'El nombre de DM debe tener entre 2 y 40 caracteres');
  const since = work.parseFirstSession(req.body?.firstSession);
  if (!since) throw new HttpError(400, 'No entendí la fecha: escribí DD/MM/AAAA o algo como "hace un año"', { badDate: true });
  const p = await prisma.dmProfile.upsert({
    where: { userId: req.user.id }, update: { name, firstSessionAt: since },
    create: { userId: req.user.id, name, firstSessionAt: since }
  });
  await audit({ actorId: req.user.id, action: 'dm.register', entityType: 'DmProfile', entityId: p.id, source: src(req), after: { name, since } });
  res.json({ profile: await profileView(req.user.id, req.user.discordId) });
}));

// Dar o quitar PdDM (admin). body: { discordId, amount (con signo), reason }
router.post('/dm/pddm', handle(async (req, res) => {
  // Quién puede usarlo lo decide el bot (rol Staff en Discord); acá queda registrado en la auditoría.
  const admin = needUser(req);
  const { discordId, amount, reason } = req.body || {};
  if (!SNOWFLAKE.test(String(discordId))) throw new HttpError(400, 'discordId inválido');
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 10000) throw new HttpError(400, 'Cantidad inválida');
  if (!(typeof reason === 'string' && reason.trim().length >= 3)) throw new HttpError(400, 'El motivo es obligatorio');
  const target = await prisma.user.findUnique({ where: { discordId: String(discordId) } });
  const profile = target && (await prisma.dmProfile.findUnique({ where: { userId: target.id } }));
  if (!profile) throw new HttpError(404, 'Esa persona no está registrada como DM (/registrar_dm)');
  const r = await prisma.dmProfile.updateMany({ where: { id: profile.id, ...(amount < 0 ? { pddm: { gte: -amount } } : {}) }, data: { pddm: { increment: amount } } });
  if (r.count === 0) throw new HttpError(409, `No alcanza: tiene ${profile.pddm} PdDM`);
  await audit({ actorId: admin.id, action: amount > 0 ? 'dm.pddm.give' : 'dm.pddm.take', entityType: 'DmProfile', entityId: profile.id, source: src(req), before: { pddm: profile.pddm }, after: { pddm: profile.pddm + amount }, reason: reason.trim() });
  res.json({ name: profile.name, pddm: profile.pddm + amount });
}));

router.get('/dm/shop', (req, res) => res.json({ rate: work.PDDM.BLINES_RATE, rewards: Object.values(work.DM_SHOP) }));

/** Descuenta PdDM de forma atómica (nunca deja saldo negativo). */
async function spendPddm(tx, userId, cost) {
  const p = await tx.dmProfile.findUnique({ where: { userId } });
  if (!p) throw new HttpError(409, 'Registrate como DM primero (/registrar_dm)');
  const r = await tx.dmProfile.updateMany({ where: { id: p.id, pddm: { gte: cost } }, data: { pddm: { decrement: cost } } });
  if (r.count === 0) throw new HttpError(409, `No alcanza: tenés ${p.pddm} PdDM y cuesta ${cost}`);
  return p.pddm - cost;
}

// PdDM → blines (1 PdDM = 10). body: { character, pddm, destination?: 'cartera'|'boveda' }
router.post('/dm/convert', handle(async (req, res) => {
  const c = await myCharacter(req, req.body?.character);
  const n = req.body?.pddm;
  if (!Number.isInteger(n) || n < 1 || n > 1000) throw new HttpError(400, 'Cantidad de PdDM inválida');
  const toVault = req.body?.destination === 'boveda';
  const blines = n * work.PDDM.BLINES_RATE;
  const out = await prisma.$transaction(async (tx) => {
    const left = await spendPddm(tx, req.user.id, n);
    if (toVault) await depositVault(tx, { characterId: c.id, amount: blines, reason: `Canje de ${n} PdDM`, actorId: req.user.id, source: src(req) });
    else await changeBlines(tx, { characterId: c.id, amount: blines, type: 'REWARD', reason: `Canje de ${n} PdDM`, actorId: req.user.id, source: src(req) });
    return { name: c.name, blines, pddmLeft: left, destination: toVault ? 'boveda' : 'cartera' };
  }, TX);
  res.json(out);
}));

// Recompensas de la tienda de DM. body: { reward: 1..6, character }
router.post('/dm/redeem', handle(async (req, res) => {
  const c = await myCharacter(req, req.body?.character);
  const reward = work.DM_SHOP[Number(req.body?.reward)];
  if (!reward) throw new HttpError(400, 'Recompensa inexistente (1 a 6)');
  const out = await prisma.$transaction(async (tx) => {
    const left = await spendPddm(tx, req.user.id, reward.cost);
    const why = `Canje de PdDM: ${reward.name}`;
    let detail = reward.desc;
    if (reward.kind === 'BLINES') {
      await changeBlines(tx, { characterId: c.id, amount: reward.blines, type: 'REWARD', reason: why, actorId: req.user.id, source: src(req) });
      detail = `+${reward.blines} blines para ${c.name}.`;
    } else if (reward.kind === 'KEY') {
      await grantKeys(tx, { characterId: c.id, count: 1, reason: why, actorId: req.user.id, source: src(req) });
      detail = `+1 llave de bóveda para ${c.name}.`;
    } else if (reward.kind === 'XP') {
      const xp = work.levelXp(c.level);
      await tx.character.update({ where: { id: c.id }, data: { xp: { increment: xp } } });
      await audit({ actorId: req.user.id, action: 'character.xp', entityType: 'Character', entityId: c.id, source: src(req), before: { xp: c.xp }, after: { xp: c.xp + xp }, reason: why }, tx);
      detail = `+${xp} XP para ${c.name} (una sesión de su nivel).`;
    } else {
      await tx.dmPerk.create({ data: { userId: req.user.id, characterId: c.id, kind: reward.kind } });
      detail = reward.kind === 'FORGE'
        ? `Pedido de forja guardado para ${c.name}: un admin lo revisa y te contacta.`
        : `${reward.name} guardado para ${c.name}.`;
    }
    await audit({ actorId: req.user.id, action: 'dm.redeem', entityType: 'Character', entityId: c.id, source: src(req), after: { reward: reward.id, cost: reward.cost }, reason: why }, tx);
    return { reward: reward.name, cost: reward.cost, pddmLeft: left, detail, kind: reward.kind };
  }, TX);
  res.json(out);
}));

module.exports = router;
