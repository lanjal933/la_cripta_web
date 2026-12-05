// Campañas y mesa virtual (Etapa 1): campañas mínimas, invitaciones, vínculo de PJ, tarjetas de la mesa,
// vida con auto-gestión y tiradas generadas en el servidor. Todo permiso se decide acá, no en el navegador.
// Reglas compartidas (fórmulas, visibilidad, vida): server/lib/sheet/table.js.
const crypto = require('crypto');
const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { auth } = require('../middleware/auth');
const rules = require('../lib/characterRules');
const R = require('../lib/sheet/rules');
const T = require('../lib/sheet/table');
const { HttpError } = require('../lib/httpError');

const router = express.Router();
router.use(auth);

const CAMPAIGN_ID_RE = /^CA-[2-9A-HJKMNP-Z]{6}$/;
const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    next(e);
  }
};
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const rng = (sides) => crypto.randomInt(1, sides + 1);

// ─────────────── Acceso ───────────────

/**
 * Campaña + rol del usuario en ella. ADMIN global actúa como DM en cualquier campaña.
 * `need`: 'member' (miembro activo o DM) o 'dm'.
 */
async function access(req, need = 'member') {
  const ref = String(req.params.ref || '').toUpperCase();
  const c = await prisma.campaign.findFirst({
    where: CAMPAIGN_ID_RE.test(ref) ? { shortId: ref, deletedAt: null } : { id: String(req.params.ref), deletedAt: null }
  });
  if (!c) throw new HttpError(404, 'Campaña no encontrada');
  const member = await prisma.campaignMember.findUnique({ where: { campaignId_userId: { campaignId: c.id, userId: req.user.id } } });
  const isAdmin = rules.atLeast(req.user, 'ADMIN');
  const isDm = c.dmId === req.user.id || isAdmin || (member?.status === 'ACTIVO' && ['DM', 'CO_DM'].includes(member.role));
  const isMember = isDm || member?.status === 'ACTIVO';
  if (!isMember) throw new HttpError(member?.status === 'PENDIENTE' ? 403 : 404, member?.status === 'PENDIENTE' ? 'Tu ingreso está pendiente: el DM tiene que aceptarlo.' : 'Campaña no encontrada');
  if (need === 'dm' && !isDm) throw new HttpError(403, 'Solo el DM de la campaña puede hacer esto.');
  return { c, member, isDm, settings: T.settingsOf(c.settings) };
}

/** Usuarios que ven todo (DM, co-DMs): para las tiradas ocultas. */
async function dmUserIds(c) {
  const co = await prisma.campaignMember.findMany({ where: { campaignId: c.id, status: 'ACTIVO', role: { in: ['DM', 'CO_DM'] } }, select: { userId: true } });
  return [...new Set([c.dmId, ...co.map((m) => m.userId)])];
}

// ─────────────── Tiempo real ───────────────

const io = (req) => req.app.get('io');
const tableChanged = (req, c, extra = {}) => io(req)?.to(`campaign:${c.id}`).emit('table:update', { campaign: c.shortId, ...extra });

async function emitRoll(req, c, roll) {
  const server = io(req);
  if (!server) return;
  const payload = { campaign: c.shortId, roll };
  if (roll.visibility === 'PUBLICA') return server.to(`campaign:${c.id}`).emit('roll:new', payload);
  const targets = new Set(await dmUserIds(c));
  if (roll.visibility === 'PRIVADA') targets.add(roll.userId);
  for (const u of targets) server.to(`user:${u}`).emit('roll:new', payload);
}

// ─────────────── Presentación ───────────────

function presentCampaign(c, extra = {}) {
  return {
    id: c.id, shortId: c.shortId, name: c.name, description: c.description, cover: c.cover,
    rules: c.rules, status: c.status, createdAt: c.createdAt, settings: T.settingsOf(c.settings), ...extra
  };
}

const LINK_SELECT = {
  id: true, status: true, active: true, state: true, userId: true, createdAt: true, updatedAt: true,
  user: { select: { id: true, username: true } },
  character: {
    select: {
      id: true, shortId: true, name: true, mode: true, status: true, level: true, xp: true, portrait: true, race: true, class: true, sheet: true,
      wallet: { select: { balance: true } },
      inventory: { select: { id: true, quantity: true, equipped: true, item: { select: { slug: true, name: true, type: true, rarity: true, weight: true, description: true, properties: true } } } }
    }
  }
};

/** Mano dominante y secundaria: lo que eligió el jugador o, si no, lo equipado (arma → mano dominante; escudo o segunda arma → secundaria). */
function handsOf(d, st) {
  const items = Array.isArray(d.items) ? d.items : [];
  const byKey = (k) => items.find((it) => it.key === k);
  const equipped = items.filter((it) => it.equipped || !d.equippedExplicit);
  const weapons = equipped.filter((it) => it.weapon);
  let main = st.hands.main ? byKey(st.hands.main) : weapons[0];
  let off = st.hands.off ? byKey(st.hands.off) : (equipped.find((it) => it.shield) || weapons.find((w) => w !== main && !(w.weapon.props || []).some((p) => /dos manos/i.test(p))));
  const show = (it) => (it ? { key: it.key, name: it.name, kind: it.kind, slug: it.slug || null, shield: !!it.shield, weapon: it.weapon ? { id: it.weapon.id, dice: it.weapon.dice, type: it.weapon.type, props: it.weapon.props || [] } : null } : null);
  return { main: show(main), off: show(off), options: items.filter((it) => it.weapon || it.shield || it.kind === 'proteccion').map((it) => ({ key: it.key, name: it.name, kind: it.kind })) };
}

/** Tarjeta de la mesa. */
function card(link, { userId, isDm }) {
  const ch = link.character;
  const inventory = (ch.inventory || []).map((en) => ({ id: en.id, name: en.item?.name, slug: en.item?.slug, type: en.item?.type, rarity: en.item?.rarity, qty: en.quantity, weight: en.item?.weight, description: en.item?.description, properties: en.item?.properties }));
  let d = {};
  try { d = R.deriveSheet(ch, { inventory }) || {}; } catch { d = {}; }
  const hpMax = Number(d.hp) || Number(ch.sheet?.hp?.max ?? ch.sheet?.hpMax) || 1;
  const st = T.normState(link.state, hpMax);
  const mine = link.userId === userId;
  return {
    linkId: link.id, status: link.status, active: link.active, mine,
    canUse: mine, canEdit: { dm: isDm, self: mine },
    player: link.user?.username || null,
    character: {
      id: ch.id, shortId: ch.shortId, name: ch.name, level: ch.level, mode: ch.mode,
      origin: ch.mode === 'CRIPTA' ? 'De la Cripta' : 'Libre',
      portrait: ch.portrait, race: ch.race, className: d.className || ch.class,
      xp: ch.xp, blines: ch.wallet ? ch.wallet.balance : null,
      ac: d.armorClass ? d.armorClass.ac : null, initiative: d.initiative ?? null, speed: d.speed ?? null
    },
    hp: { current: st.hp, max: st.hpMax, temp: st.temp },
    life: T.lifeStatus(st),
    conditions: st.conditions.map((x) => ({ ...x, name: T.CONDITIONS[x.id] || x.name || x.id })),
    deathSaves: st.deathSaves,
    hands: handsOf(d, st)
  };
}

async function loadLink(c, linkId) {
  const link = await prisma.campaignCharacter.findFirst({ where: { id: String(linkId), campaignId: c.id }, select: LINK_SELECT });
  if (!link) throw new HttpError(404, 'Ese personaje no está en la campaña');
  return link;
}

/** ¿Puede este usuario cambiar `field` del PJ? DM siempre; el dueño solo si la auto-gestión lo habilita. */
function assertCanEdit(ctx, link, field, userId) {
  if (ctx.isDm) return;
  if (link.userId !== userId) throw new HttpError(403, 'Solo podés modificar tus propios personajes.');
  if (!ctx.settings.selfManage[field]) throw new HttpError(403, `La auto-gestión de «${T.SELF_FIELDS[field]}» está desactivada: solo el DM puede cambiarlo.`);
  if (link.status !== 'APROBADO') throw new HttpError(403, 'El personaje todavía no está aprobado en la campaña.');
}

async function saveState(req, ctx, link, before, after, action, reason) {
  const plain = { hp: after.hp, temp: after.temp, conditions: after.conditions, hands: after.hands, deathSaves: after.deathSaves };
  await prisma.$transaction(async (tx) => {
    await tx.campaignCharacter.update({ where: { id: link.id }, data: { state: plain } });
    await audit({
      actorId: req.user.id, action, entityType: 'CampaignCharacter', entityId: link.id, source: 'VTT',
      campaignRef: ctx.c.id, reason: reason || null,
      before: { hp: before.hp, temp: before.temp, conditions: before.conditions.map((x) => x.id), hands: before.hands },
      after: { hp: after.hp, temp: after.temp, conditions: after.conditions.map((x) => x.id), hands: after.hands }
    }, tx);
  });
  tableChanged(req, ctx.c, { linkId: link.id });
  return card({ ...link, state: plain }, { userId: req.user.id, isDm: ctx.isDm });
}

// ─────────────── Campañas ───────────────

router.get('/', handle(async (req, res) => {
  const rows = await prisma.campaign.findMany({
    where: { deletedAt: null, OR: [{ dmId: req.user.id }, { members: { some: { userId: req.user.id, status: { in: ['ACTIVO', 'PENDIENTE'] } } } }] },
    include: { dm: { select: { username: true } }, members: { where: { userId: req.user.id }, select: { role: true, status: true } }, _count: { select: { members: { where: { status: 'ACTIVO' } }, characters: { where: { status: 'APROBADO' } } } } },
    orderBy: { updatedAt: 'desc' }
  });
  res.json({
    canCreate: rules.atLeast(req.user, 'DM'),
    campaigns: rows.map((c) => presentCampaign(c, {
      dm: c.dm.username, isDm: c.dmId === req.user.id,
      membership: c.members[0] || null, players: c._count.members, characters: c._count.characters
    }))
  });
}));

router.post('/', handle(async (req, res) => {
  if (!rules.atLeast(req.user, 'DM')) throw new HttpError(403, 'Crear campañas es para cuentas con rol DM Cripta. Pedile a un admin que te lo asigne.');
  const name = str(req.body?.name, 80);
  if (name.length < 3) throw new HttpError(400, 'El nombre necesita al menos 3 caracteres.');
  const description = str(req.body?.description, 1000) || null;
  let c;
  for (let i = 0; i < 5 && !c; i++) {
    try {
      c = await prisma.campaign.create({
        data: {
          shortId: `CA-${rules.generateShortId().slice(-6)}`, name, description, dmId: req.user.id, settings: T.DEFAULT_SETTINGS,
          members: { create: { userId: req.user.id, role: 'DM', status: 'ACTIVO' } }
        }
      });
    } catch (e) { if (e?.code !== 'P2002') throw e; }
  }
  if (!c) throw new HttpError(500, 'No se pudo generar el código de la campaña');
  await audit({ actorId: req.user.id, action: 'campaign.create', entityType: 'Campaign', entityId: c.id, source: 'WEB', after: { name } });
  res.status(201).json(presentCampaign(c, { isDm: true }));
}));

// Vista previa de una invitación (antes de /:ref para que no choque)
router.get('/invite/:code', handle(async (req, res) => {
  const inv = await prisma.campaignInvite.findUnique({ where: { code: String(req.params.code) }, include: { campaign: { include: { dm: { select: { username: true } } } } } });
  const problem = inviteProblem(inv);
  if (problem === 'missing') throw new HttpError(404, 'La invitación no existe.');
  const member = await prisma.campaignMember.findUnique({ where: { campaignId_userId: { campaignId: inv.campaignId, userId: req.user.id } } });
  res.json({
    valid: !problem, problem: problemText(problem), autoJoin: inv.autoJoin,
    membership: member ? { role: member.role, status: member.status } : null,
    campaign: { shortId: inv.campaign.shortId, name: inv.campaign.name, description: inv.campaign.description, dm: inv.campaign.dm.username }
  });
}));

function inviteProblem(inv, now = new Date()) {
  if (!inv || inv.campaign?.deletedAt) return 'missing';
  if (inv.revokedAt) return 'revoked';
  if (inv.expiresAt && inv.expiresAt <= now) return 'expired';
  if (inv.maxUses != null && inv.uses >= inv.maxUses) return 'used';
  return null;
}
const problemText = (p) => ({ revoked: 'La invitación fue revocada.', expired: 'La invitación venció.', used: 'La invitación ya no tiene usos disponibles.' }[p] || null);

router.post('/invite/:code/join', handle(async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const inv = await tx.campaignInvite.findUnique({ where: { code: String(req.params.code) }, include: { campaign: true } });
    const problem = inviteProblem(inv);
    if (problem === 'missing') throw new HttpError(404, 'La invitación no existe.');
    // Quien ya está adentro no gasta un uso (ni importa si la invitación venció)
    const existing = await tx.campaignMember.findUnique({ where: { campaignId_userId: { campaignId: inv.campaignId, userId: req.user.id } } });
    if (existing?.status === 'ACTIVO' || existing?.status === 'PENDIENTE') return { campaign: inv.campaign, member: existing, already: true };
    if (existing?.status === 'EXPULSADO') throw new HttpError(403, 'El DM te retiró de esta campaña.');
    if (problem) throw new HttpError(410, problemText(problem));
    // El contador se sube con condición: dos ingresos simultáneos no superan maxUses.
    const bumped = await tx.campaignInvite.updateMany({
      where: { id: inv.id, revokedAt: null, ...(inv.maxUses != null ? { uses: { lt: inv.maxUses } } : {}) },
      data: { uses: { increment: 1 } }
    });
    if (!bumped.count) throw new HttpError(410, 'La invitación ya no tiene usos disponibles.');
    // La invitación nunca da permisos de DM: siempre entra como jugador.
    const member = await tx.campaignMember.create({
      data: { campaignId: inv.campaignId, userId: req.user.id, role: 'PLAYER', status: inv.autoJoin ? 'ACTIVO' : 'PENDIENTE', inviteId: inv.id }
    });
    await audit({ actorId: req.user.id, action: 'campaign.join', entityType: 'Campaign', entityId: inv.campaignId, source: 'WEB', campaignRef: inv.campaignId, after: { status: member.status, invite: inv.id } }, tx);
    return { campaign: inv.campaign, member };
  });
  tableChanged(req, result.campaign, { members: true });
  res.json({ campaign: result.campaign.shortId, status: result.member.status, already: !!result.already });
}));

router.get('/:ref', handle(async (req, res) => {
  const ctx = await access(req);
  const { c, isDm } = ctx;
  const [members, links, invites, dm] = await Promise.all([
    prisma.campaignMember.findMany({ where: { campaignId: c.id, status: { in: isDm ? ['ACTIVO', 'PENDIENTE'] : ['ACTIVO'] } }, include: { user: { select: { id: true, username: true } } }, orderBy: { joinedAt: 'asc' } }),
    prisma.campaignCharacter.findMany({
      where: { campaignId: c.id, status: { in: isDm ? ['PENDIENTE', 'APROBADO'] : ['APROBADO'] } },
      select: { id: true, status: true, userId: true, user: { select: { username: true } }, character: { select: { shortId: true, name: true, level: true, mode: true, class: true, race: true } } },
      orderBy: { createdAt: 'asc' }
    }),
    isDm ? prisma.campaignInvite.findMany({ where: { campaignId: c.id }, orderBy: { createdAt: 'desc' }, take: 20 }) : [],
    prisma.user.findUnique({ where: { id: c.dmId }, select: { username: true } })
  ]);
  // Los vínculos pendientes de otros jugadores solo los ve el DM; los propios, su dueño.
  const mineLinks = isDm ? [] : await prisma.campaignCharacter.findMany({
    where: { campaignId: c.id, userId: req.user.id, status: { in: ['PENDIENTE', 'RECHAZADO'] } },
    select: { id: true, status: true, userId: true, user: { select: { username: true } }, character: { select: { shortId: true, name: true, level: true, mode: true, class: true, race: true } } }
  });
  res.json(presentCampaign(c, {
    dm: dm?.username, isDm, me: { id: req.user.id, role: ctx.member?.role || (isDm ? 'DM' : null) },
    members: members.map((m) => ({ userId: m.userId, username: m.user.username, role: m.role, status: m.status, joinedAt: m.joinedAt })),
    characters: [...links, ...mineLinks].map((l) => ({ linkId: l.id, status: l.status, mine: l.userId === req.user.id, player: l.user.username, ...l.character })),
    invites: invites.map((i) => ({ id: i.id, code: i.code, expiresAt: i.expiresAt, maxUses: i.maxUses, uses: i.uses, autoJoin: i.autoJoin, revoked: !!i.revokedAt, valid: !inviteProblem({ ...i, campaign: c }) }))
  }));
}));

router.patch('/:ref', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  const data = {};
  if (req.body?.name !== undefined) {
    data.name = str(req.body.name, 80);
    if (data.name.length < 3) throw new HttpError(400, 'El nombre necesita al menos 3 caracteres.');
  }
  if (req.body?.description !== undefined) data.description = str(req.body.description, 1000) || null;
  if (req.body?.settings !== undefined) data.settings = T.settingsOf({ ...ctx.settings, ...req.body.settings, selfManage: { ...ctx.settings.selfManage, ...(req.body.settings?.selfManage || {}) } });
  const c = await prisma.campaign.update({ where: { id: ctx.c.id }, data });
  await audit({ actorId: req.user.id, action: 'campaign.update', entityType: 'Campaign', entityId: c.id, source: 'WEB', campaignRef: c.id, before: { name: ctx.c.name, settings: ctx.settings }, after: { name: c.name, settings: T.settingsOf(c.settings) } });
  tableChanged(req, c, { settings: true });
  res.json(presentCampaign(c, { isDm: true }));
}));

// ─────────────── Invitaciones ───────────────

router.post('/:ref/invites', handle(async (req, res) => {
  const { c } = await access(req, 'dm');
  const days = Number(req.body?.expiresInDays);
  const uses = Number(req.body?.maxUses);
  const inv = await prisma.campaignInvite.create({
    data: {
      campaignId: c.id, code: crypto.randomBytes(9).toString('base64url'), createdById: req.user.id,
      expiresAt: days > 0 ? new Date(Date.now() + Math.min(days, 365) * 864e5) : null,
      maxUses: uses > 0 ? Math.min(Math.trunc(uses), 500) : null,
      autoJoin: req.body?.autoJoin !== false
    }
  });
  await audit({ actorId: req.user.id, action: 'campaign.invite.create', entityType: 'CampaignInvite', entityId: inv.id, source: 'WEB', campaignRef: c.id, after: { expiresAt: inv.expiresAt, maxUses: inv.maxUses, autoJoin: inv.autoJoin } });
  res.status(201).json({ id: inv.id, code: inv.code, expiresAt: inv.expiresAt, maxUses: inv.maxUses, uses: 0, autoJoin: inv.autoJoin, revoked: false, valid: true });
}));

router.delete('/:ref/invites/:id', handle(async (req, res) => {
  const { c } = await access(req, 'dm');
  const r = await prisma.campaignInvite.updateMany({ where: { id: String(req.params.id), campaignId: c.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!r.count) throw new HttpError(404, 'Invitación no encontrada o ya revocada');
  await audit({ actorId: req.user.id, action: 'campaign.invite.revoke', entityType: 'CampaignInvite', entityId: req.params.id, source: 'WEB', campaignRef: c.id });
  res.json({ ok: true });
}));

// Aceptar o retirar a un miembro
router.post('/:ref/members/:userId', handle(async (req, res) => {
  const { c } = await access(req, 'dm');
  const status = req.body?.status;
  if (!['ACTIVO', 'EXPULSADO'].includes(status)) throw new HttpError(400, 'Estado inválido');
  if (req.params.userId === c.dmId) throw new HttpError(400, 'El DM no se puede retirar de su campaña.');
  const m = await prisma.campaignMember.findUnique({ where: { campaignId_userId: { campaignId: c.id, userId: String(req.params.userId) } } });
  if (!m) throw new HttpError(404, 'Esa cuenta no está en la campaña');
  await prisma.$transaction(async (tx) => {
    await tx.campaignMember.update({ where: { id: m.id }, data: { status } });
    if (status === 'EXPULSADO') await tx.campaignCharacter.updateMany({ where: { campaignId: c.id, userId: m.userId, status: { in: ['PENDIENTE', 'APROBADO'] } }, data: { status: 'RETIRADO', active: false } });
    await audit({ actorId: req.user.id, action: 'campaign.member.status', entityType: 'CampaignMember', entityId: m.id, source: 'WEB', campaignRef: c.id, before: { status: m.status }, after: { status } }, tx);
  });
  tableChanged(req, c, { members: true });
  res.json({ ok: true });
}));

// ─────────────── Personajes de la campaña ───────────────

router.post('/:ref/characters', handle(async (req, res) => {
  const ctx = await access(req);
  const ref = String(req.body?.character || '').toUpperCase();
  const ch = await prisma.character.findFirst({ where: { shortId: ref } });
  if (!ch || ch.ownerId !== req.user.id) throw new HttpError(404, 'No encontramos ese personaje entre los tuyos.');
  if (['ARCHIVADO', 'SUSPENDIDO', 'BORRADOR'].includes(ch.status)) throw new HttpError(400, 'Ese personaje no puede entrar a una campaña (está en borrador, suspendido o archivado).');
  const existing = await prisma.campaignCharacter.findUnique({ where: { campaignId_characterId: { campaignId: ctx.c.id, characterId: ch.id } } });
  if (existing && ['PENDIENTE', 'APROBADO'].includes(existing.status)) throw new HttpError(409, 'Ese personaje ya está en la campaña.');
  // El DM no necesita aprobarse a sí mismo
  const status = ctx.isDm ? 'APROBADO' : 'PENDIENTE';
  const link = existing
    ? await prisma.campaignCharacter.update({ where: { id: existing.id }, data: { status, active: false } })
    : await prisma.campaignCharacter.create({ data: { campaignId: ctx.c.id, characterId: ch.id, userId: req.user.id, status } });
  await audit({ actorId: req.user.id, action: 'campaign.character.link', entityType: 'CampaignCharacter', entityId: link.id, source: 'WEB', campaignRef: ctx.c.id, after: { character: ch.shortId, status } });
  tableChanged(req, ctx.c, { linkId: link.id });
  res.status(201).json({ linkId: link.id, status });
}));

router.post('/:ref/characters/:linkId/review', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  const status = req.body?.status;
  if (!['APROBADO', 'RECHAZADO'].includes(status)) throw new HttpError(400, 'Estado inválido');
  const link = await loadLink(ctx.c, req.params.linkId);
  if (link.status !== 'PENDIENTE') throw new HttpError(409, 'Ese personaje no está pendiente.');
  await prisma.campaignCharacter.update({ where: { id: link.id }, data: { status } });
  await audit({ actorId: req.user.id, action: 'campaign.character.review', entityType: 'CampaignCharacter', entityId: link.id, source: 'WEB', campaignRef: ctx.c.id, before: { status: link.status }, after: { status }, reason: str(req.body?.reason, 300) || null });
  tableChanged(req, ctx.c, { linkId: link.id });
  res.json({ ok: true });
}));

router.delete('/:ref/characters/:linkId', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  if (!ctx.isDm && link.userId !== req.user.id) throw new HttpError(403, 'Solo podés retirar tus propios personajes.');
  await prisma.campaignCharacter.update({ where: { id: link.id }, data: { status: 'RETIRADO', active: false } });
  await audit({ actorId: req.user.id, action: 'campaign.character.remove', entityType: 'CampaignCharacter', entityId: link.id, source: 'WEB', campaignRef: ctx.c.id, before: { status: link.status }, after: { status: 'RETIRADO' } });
  tableChanged(req, ctx.c, { linkId: link.id });
  res.json({ ok: true });
}));

// ─────────────── Mesa ───────────────

router.get('/:ref/table', handle(async (req, res) => {
  const ctx = await access(req);
  const links = await prisma.campaignCharacter.findMany({ where: { campaignId: ctx.c.id, status: 'APROBADO' }, select: LINK_SELECT, orderBy: { createdAt: 'asc' } });
  const mine = await prisma.character.findMany({
    where: { ownerId: req.user.id, status: { notIn: ['ARCHIVADO', 'SUSPENDIDO', 'BORRADOR'] }, campaignLinks: { none: { campaignId: ctx.c.id, status: { in: ['PENDIENTE', 'APROBADO'] } } } },
    select: { shortId: true, name: true, level: true, mode: true }, orderBy: { updatedAt: 'desc' }, take: 50
  });
  res.json({
    campaign: presentCampaign(ctx.c, { isDm: ctx.isDm }),
    me: { id: req.user.id, username: req.user.username, isDm: ctx.isDm },
    conditions: T.CONDITIONS,
    cards: links.map((l) => card(l, { userId: req.user.id, isDm: ctx.isDm })),
    linkable: mine
  });
}));

// "Usar este personaje"
router.post('/:ref/characters/:linkId/use', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  if (link.userId !== req.user.id) throw new HttpError(403, 'Solo podés usar tus propios personajes.');
  if (link.status !== 'APROBADO') throw new HttpError(403, 'El DM todavía no aprobó este personaje.');
  await prisma.$transaction(async (tx) => {
    if (!ctx.settings.multiCharacter) {
      await tx.campaignCharacter.updateMany({ where: { campaignId: ctx.c.id, userId: req.user.id, id: { not: link.id } }, data: { active: false } });
    }
    await tx.campaignCharacter.update({ where: { id: link.id }, data: { active: true } });
  });
  tableChanged(req, ctx.c, { linkId: link.id });
  res.json({ ok: true });
}));

router.post('/:ref/characters/:linkId/hp', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  const op = req.body?.op;
  assertCanEdit(ctx, link, T.OP_FIELD[op] || 'hp', req.user.id);
  const cur = card(link, { userId: req.user.id, isDm: ctx.isDm });
  const before = T.normState(link.state, cur.hp.max);
  const { state, error } = T.applyHp(before, { op, amount: req.body?.amount });
  if (error) throw new HttpError(400, error);
  res.json(await saveState(req, ctx, link, before, state, `table.hp.${op}`, str(req.body?.reason, 200)));
}));

router.put('/:ref/characters/:linkId/conditions', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  assertCanEdit(ctx, link, 'conditions', req.user.id);
  const list = Array.isArray(req.body?.conditions) ? req.body.conditions : [];
  const conditions = [];
  for (const x of list.slice(0, 20)) {
    const id = String(x?.id || '');
    if (!T.CONDITIONS[id] && !/^custom:[\p{L}\d ]{2,30}$/u.test(id)) throw new HttpError(400, `Condición desconocida: ${id}`);
    if (conditions.some((y) => y.id === id)) continue;
    conditions.push({ id, name: T.CONDITIONS[id] || id.slice(7), note: str(x?.note, 120) || null, source: str(x?.source, 60) || null, rounds: Number.isInteger(x?.rounds) && x.rounds > 0 && x.rounds <= 100 ? x.rounds : null });
  }
  const cur = card(link, { userId: req.user.id, isDm: ctx.isDm });
  const before = T.normState(link.state, cur.hp.max);
  res.json(await saveState(req, ctx, link, before, { ...before, conditions }, 'table.conditions', str(req.body?.reason, 200)));
}));

router.put('/:ref/characters/:linkId/hands', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  assertCanEdit(ctx, link, 'hands', req.user.id);
  const cur = card(link, { userId: req.user.id, isDm: ctx.isDm });
  const valid = new Set(cur.hands.options.map((o) => o.key));
  const pick = (k) => {
    if (k == null || k === '') return null;
    if (!valid.has(String(k))) throw new HttpError(400, 'Ese objeto no está en el equipo del personaje o no se empuña.');
    return String(k);
  };
  const main = pick(req.body?.main);
  const off = pick(req.body?.off);
  if (main && main === off) throw new HttpError(400, 'El mismo objeto no puede estar en las dos manos.');
  const before = T.normState(link.state, cur.hp.max);
  res.json(await saveState(req, ctx, link, before, { ...before, hands: { main, off } }, 'table.hands'));
}));

router.get('/:ref/characters/:linkId/history', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  if (!ctx.isDm && link.userId !== req.user.id) throw new HttpError(403, 'Solo podés ver el historial de tus personajes.');
  const rows = await prisma.auditLog.findMany({
    where: { entityType: 'CampaignCharacter', entityId: link.id }, orderBy: { createdAt: 'desc' }, take: 50,
    select: { action: true, before: true, after: true, reason: true, createdAt: true, actor: { select: { username: true } } }
  });
  res.json(rows.map((r) => ({ action: r.action, before: r.before, after: r.after, reason: r.reason, at: r.createdAt, by: r.actor?.username || 'Sistema' })));
}));

// ─────────────── Tiradas ───────────────

const presentRoll = (r) => ({
  id: r.id, userId: r.userId, user: r.user?.username || null, character: r.character || null,
  formula: r.formula, terms: r.terms, total: r.total, visibility: r.visibility, label: r.label, context: r.context, at: r.createdAt
});

router.post('/:ref/rolls', handle(async (req, res) => {
  const ctx = await access(req);
  const visibility = T.allowedVisibility(req.body?.visibility, { isDm: ctx.isDm, settings: ctx.settings });
  if (!visibility) throw new HttpError(403, 'No podés hacer ese tipo de tirada en esta campaña.');
  let character = null, characterId = null;
  if (req.body?.linkId) {
    const link = await loadLink(ctx.c, req.body.linkId);
    if (link.userId !== req.user.id && !ctx.isDm) throw new HttpError(403, 'No podés tirar por un personaje que no controlás.');
    if (link.status !== 'APROBADO') throw new HttpError(403, 'Ese personaje no está aprobado en la campaña.');
    character = { linkId: link.id, shortId: link.character.shortId, name: link.character.name };
    characterId = link.character.id;
  }
  const r = T.roll(req.body?.formula, rng);
  if (r.errors.length) throw new HttpError(400, r.errors[0], { errors: r.errors });
  const label = str(req.body?.label, 120) || null;
  const row = await prisma.diceRoll.create({
    data: {
      campaignId: ctx.c.id, userId: req.user.id, characterId,
      formula: r.formula, terms: r.terms, total: r.total, visibility, label,
      context: { ...(character ? { character } : {}), modifier: r.modifier, kind: str(req.body?.kind, 30) || 'libre' }
    },
    include: { user: { select: { username: true } } }
  });
  const out = presentRoll({ ...row, character });
  await emitRoll(req, ctx.c, out);
  res.status(201).json(out);
}));

router.get('/:ref/rolls', handle(async (req, res) => {
  const ctx = await access(req);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const before = req.query.before ? new Date(String(req.query.before)) : null;
  const where = { campaignId: ctx.c.id, ...(before && !isNaN(before) ? { createdAt: { lt: before } } : {}) };
  // El filtro de visibilidad va en la consulta: el jugador nunca recibe tiradas que no puede ver.
  if (!ctx.isDm) where.OR = [{ visibility: 'PUBLICA' }, { visibility: 'PRIVADA', userId: req.user.id }];
  const rows = await prisma.diceRoll.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, include: { user: { select: { username: true } } } });
  res.json(rows.map((r) => presentRoll({ ...r, character: r.context?.character || null })));
}));

// ─────────────── Socket.io ───────────────

/** Autentica el socket con el mismo JWT de la web y lo une a su sala personal y a las campañas donde es miembro. */
function attachSockets(ioServer) {
  const jwt = require('jsonwebtoken');
  const nsp = ioServer;
  nsp.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(); // anónimo: solo matchmaking
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await prisma.user.findUnique({ where: { id: decoded.userId }, select: { id: true, role: true, tokenVersion: true } });
      if (user && user.tokenVersion === decoded.tv) {
        socket.data.user = user;
        socket.join(`user:${user.id}`);
      }
    } catch { /* token inválido: sigue como anónimo */ }
    next();
  });
  nsp.on('connection', (socket) => {
    socket.on('campaign:join', async (ref, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const user = socket.data.user;
        if (!user) return reply({ ok: false, error: 'Sin sesión' });
        const c = await prisma.campaign.findFirst({ where: { shortId: String(ref).toUpperCase(), deletedAt: null } });
        if (!c) return reply({ ok: false, error: 'Campaña no encontrada' });
        const m = await prisma.campaignMember.findUnique({ where: { campaignId_userId: { campaignId: c.id, userId: user.id } } });
        if (c.dmId !== user.id && m?.status !== 'ACTIVO' && !rules.atLeast(user, 'ADMIN')) return reply({ ok: false, error: 'No sos miembro' });
        socket.join(`campaign:${c.id}`);
        reply({ ok: true });
      } catch {
        reply({ ok: false, error: 'Error' });
      }
    });
  });
}

module.exports = router;
module.exports.attachSockets = attachSockets;
module.exports.inviteProblem = inviteProblem;
module.exports.handsOf = handsOf;
