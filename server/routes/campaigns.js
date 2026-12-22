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
const A = require('../lib/vttActions');
const { HttpError } = require('../lib/httpError');
const ROLES = require('../lib/roles');

const router = express.Router();
router.use(auth);
// Etapa 3: el combate se monta más abajo (routes/campaignCombat.js) y lo usan la consola y /act
let combat = null;

const CAMPAIGN_ID_RE = /^CA-[2-9A-HJKMNP-Z]{6}$/;
const CAMPAIGN_STATUS = ['ACTIVA', 'PAUSADA', 'TERMINADA'];
const MAX_FREE_CAMPAIGNS = 10;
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
  const dms = await dmUserIds(c);
  const shared = roll.visibility === 'PUBLICA' && (T.settingsOf(c.settings).partyRolls || dms.includes(roll.userId));
  if (shared) return server.to(`campaign:${c.id}`).emit('roll:new', payload);
  const targets = new Set(dms);
  if (roll.visibility !== 'DM') targets.add(roll.userId);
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
      id: true, shortId: true, name: true, mode: true, status: true, level: true, xp: true, weeklyTokens: true, portrait: true, race: true, class: true, sheet: true,
      wallet: { select: { balance: true } },
      inventory: { select: { id: true, quantity: true, equipped: true, item: { select: { id: true, slug: true, name: true, type: true, rarity: true, weight: true, description: true, properties: true, campaignId: true, author: { select: { username: true } } } } } }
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
/** Ficha calculada y estado de juego normalizado de un vínculo. */
function derive(link) {
  const ch = link.character;
  const inventory = (ch.inventory || []).map((en) => ({
    id: en.id, name: en.item?.name, slug: en.item?.slug, type: en.item?.type, rarity: en.item?.rarity, qty: en.quantity, weight: en.item?.weight, description: en.item?.description,
    properties: en.item?.campaignId ? { ...(en.item.properties || {}), author: en.item.author?.username || null } : en.item?.properties
  }));
  let d = {};
  try { d = R.deriveSheet(ch, { inventory }) || {}; } catch { d = {}; }
  const hpMax = Number(d.hp) || Number(ch.sheet?.hp?.max ?? ch.sheet?.hpMax) || 1;
  return { d, st: T.normState(link.state, hpMax) };
}

/** XP según la tabla del servidor (rules.js → PROGRESSION): tier, XP del próximo nivel y si ya puede subir. */
function progressOf(ch) {
  if (ch.mode !== 'CRIPTA') return null;
  const up = R.levelUpStatus({ level: ch.level, xp: ch.xp, weeklyTokens: ch.weeklyTokens });
  return { tier: R.tierOf(ch.level), nextLevel: up.next ? up.next.level : null, nextXp: up.next ? up.next.xp : null, canLevelUp: up.ok, reason: up.reason || '' };
}

function card(link, { userId, isDm }) {
  const ch = link.character;
  const { d, st } = derive(link);
  const mine = link.userId === userId;
  return {
    linkId: link.id, status: link.status, active: link.active, mine,
    canUse: mine, canEdit: { dm: isDm, self: mine },
    player: link.user?.username || null,
    character: {
      id: ch.id, shortId: ch.shortId, name: ch.name, level: ch.level, mode: ch.mode,
      origin: ch.mode === 'CRIPTA' ? 'De la Cripta' : 'Libre',
      portrait: st.pic || ch.portrait, ownPicture: !!st.pic, race: ch.race, className: d.className || ch.class,
      xp: ch.xp, blines: ch.wallet ? ch.wallet.balance : null,
      progress: progressOf(ch),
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

const auditView = (x) => ({ hp: x.hp, temp: x.temp, conditions: x.conditions.map((c) => c.id), hands: x.hands, slots: x.slots, res: x.res });

async function saveState(req, ctx, link, before, after, action, reason) {
  const { hpMax, ...plain } = after;
  await prisma.$transaction(async (tx) => {
    await tx.campaignCharacter.update({ where: { id: link.id }, data: { state: plain } });
    await audit({
      actorId: req.user.id, action, entityType: 'CampaignCharacter', entityId: link.id, source: 'VTT',
      campaignRef: ctx.c.id, reason: reason || null,
      before: auditView(before), after: auditView(after)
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
    canCreate: true,
    campaigns: rows.map((c) => presentCampaign(c, {
      dm: c.dm.username, isDm: c.dmId === req.user.id,
      membership: c.members[0] || null, players: c._count.members, characters: c._count.characters
    }))
  });
}));

router.post('/', handle(async (req, res) => {
  // Cualquiera crea campañas (modo libre). Sin rol DM Cripta hay un tope, para que nadie llene la base.
  if (!rules.atLeast(req.user, 'DM') && (await prisma.campaign.count({ where: { dmId: req.user.id, deletedAt: null } })) >= MAX_FREE_CAMPAIGNS) {
    throw new HttpError(409, `Podés tener hasta ${MAX_FREE_CAMPAIGNS} campañas propias.`);
  }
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
  if (req.body?.cover !== undefined) {
    const cover = str(req.body.cover, 500);
    if (cover && !/^https:\/\/[^\s"'<>]+$/i.test(cover)) throw new HttpError(400, 'La portada tiene que ser un enlace https a una imagen.');
    data.cover = cover || null;
  }
  if (req.body?.status !== undefined) {
    if (!CAMPAIGN_STATUS.includes(req.body.status)) throw new HttpError(400, 'Estado de campaña desconocido.');
    data.status = req.body.status;
  }
  if (req.body?.settings !== undefined) data.settings = T.settingsOf({ ...ctx.settings, ...req.body.settings, selfManage: { ...ctx.settings.selfManage, ...(req.body.settings?.selfManage || {}) }, panels: { ...ctx.settings.panels, ...(req.body.settings?.panels || {}) } });
  const c = await prisma.campaign.update({ where: { id: ctx.c.id }, data });
  await audit({ actorId: req.user.id, action: 'campaign.update', entityType: 'Campaign', entityId: c.id, source: 'WEB', campaignRef: c.id, before: { name: ctx.c.name, status: ctx.c.status, cover: ctx.c.cover, settings: ctx.settings }, after: { name: c.name, status: c.status, cover: c.cover, settings: T.settingsOf(c.settings) } });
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
  if (['ARCHIVADO', 'SUSPENDIDO', ...(ch.mode === 'LIBRE' ? [] : ['BORRADOR'])].includes(ch.status)) throw new HttpError(400, 'Ese personaje no puede entrar a una campaña (está en borrador, suspendido o archivado).');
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
    where: { ownerId: req.user.id, status: { notIn: ['ARCHIVADO', 'SUSPENDIDO'] }, NOT: { mode: 'CRIPTA', status: 'BORRADOR' }, campaignLinks: { none: { campaignId: ctx.c.id, status: { in: ['PENDIENTE', 'APROBADO'] } } } },
    select: { shortId: true, name: true, level: true, mode: true }, orderBy: { updatedAt: 'desc' }, take: 50
  });
  res.json({
    campaign: presentCampaign(ctx.c, { isDm: ctx.isDm }),
    me: { id: req.user.id, username: req.user.username, isDm: ctx.isDm, criptaRoll: rules.atLeast(req.user, 'DM') },
    conditions: T.CONDITIONS,
    cards: links.map((l) => T.redactCard(card(l, { userId: req.user.id, isDm: ctx.isDm }), ctx)),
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

// Foto del PJ en esta campaña. No toca el retrato de la cuenta (el bot lo usa como enlace).
router.post('/:ref/characters/:linkId/portrait', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  assertCanEdit(ctx, link, 'portrait', req.user.id);
  const image = req.body?.image;
  if (image !== null && !T.isPicture(image)) throw new HttpError(400, 'La imagen no sirve: tiene que ser JPG, PNG o WebP chica.');
  const cur = card(link, { userId: req.user.id, isDm: ctx.isDm });
  const before = T.normState(link.state, cur.hp.max);
  const state = { ...before };
  if (image) state.pic = image; else delete state.pic;
  res.json(await saveState(req, ctx, link, before, state, 'table.portrait'));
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

// Salvación de muerte: el dado lo tira el servidor. La tira el dueño del PJ o el DM.
router.post('/:ref/characters/:linkId/death-save', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  assertOwnOrDm(ctx, link, req.user.id);
  const cur = card(link, { userId: req.user.id, isDm: ctx.isDm });
  const before = T.normState(link.state, cur.hp.max);
  const r = T.roll('1d20', rng);
  const { state, outcome, error } = T.deathSave(before, r.total);
  if (error) throw new HttpError(409, error);
  const character = { linkId: link.id, shortId: link.character.shortId, name: link.character.name };
  const row = await prisma.diceRoll.create({
    data: {
      campaignId: ctx.c.id, userId: req.user.id, characterId: link.character.id,
      formula: r.formula, terms: r.terms, total: r.total, visibility: 'PUBLICA', label: `Salvación de muerte · ${outcome}`,
      context: { character, kind: 'salvacion-muerte', modifier: 0 }
    },
    include: { user: { select: { username: true } } }
  });
  const updated = await saveState(req, ctx, link, before, state, 'table.death-save', outcome);
  await emitRoll(req, ctx.c, presentRoll({ ...row, character }));
  res.status(201).json({ card: updated, roll: presentRoll({ ...row, character }), outcome });
}));

/**
 * Condiciones válidas: de la lista o personalizadas («custom:Nombre»), con nota, origen,
 * forma de eliminación (manual | rondas | salvacion | descanso), rondas y salvación.
 */
function cleanConditions(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const conditions = [];
  for (const x of list.slice(0, 20)) {
    const id = String(x?.id || '');
    if (!T.CONDITIONS[id] && !/^custom:[\p{L}\d ]{2,30}$/u.test(id)) throw new HttpError(400, `Condición desconocida: ${id}`);
    if (conditions.some((y) => y.id === id)) continue;
    const rounds = Number.isInteger(x?.rounds) && x.rounds > 0 && x.rounds <= 100 ? x.rounds : null;
    let removal = T.REMOVALS[x?.removal] ? x.removal : (rounds ? 'rondas' : 'manual');
    if (removal === 'rondas' && !rounds) removal = 'manual';
    conditions.push({
      id, name: T.CONDITIONS[id] || id.slice(7), note: str(x?.note, 120) || null, source: str(x?.source, 60) || null,
      rounds, removal, save: removal === 'salvacion' ? (str(x?.save, 60) || null) : null
    });
  }
  return conditions;
}

router.put('/:ref/characters/:linkId/conditions', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  assertCanEdit(ctx, link, 'conditions', req.user.id);
  const conditions = cleanConditions(req.body?.conditions);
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

/** ¿La tirada va en modo Cripta? Solo cuentas DM Cripta (o más); queda en la auditoría. */
function criptaMode(req) {
  if (req.body?.cripta !== true) return false;
  if (!rules.atLeast(req.user, 'DM')) throw new HttpError(403, 'Tirar en modo Cripta es para cuentas DM Cripta.');
  return true;
}

function auditCriptaRoll(tx, req, ctx, row) {
  return audit({
    actorId: req.user.id, action: 'vtt.roll.cripta', entityType: 'DiceRoll', entityId: row.id, source: 'VTT', campaignRef: ctx.c.id,
    reason: row.label || null,
    after: {
      formula: row.formula, total: row.total, dados: row.terms.filter((t) => t.kind === 'dice').flatMap((t) => t.results),
      visibilidad: row.visibility, personaje: row.context?.character?.name || null
    }
  }, tx);
}

const presentRoll = (r) => ({
  id: r.id, userId: r.userId, user: r.user?.username || null, character: r.character || null,
  formula: r.formula, terms: r.terms, total: r.total, visibility: r.visibility, label: r.label, context: r.context, at: r.createdAt
});

router.post('/:ref/rolls', handle(async (req, res) => {
  const ctx = await access(req);
  const visibility = T.allowedVisibility(req.body?.visibility, { isDm: ctx.isDm, settings: ctx.settings });
  if (!visibility) throw new HttpError(403, 'No podés hacer ese tipo de tirada en esta campaña.');
  let character = null, characterId = null, sheetLink = null;
  if (req.body?.linkId) {
    const link = await loadLink(ctx.c, req.body.linkId);
    if (link.userId !== req.user.id && !ctx.isDm) throw new HttpError(403, 'No podés tirar por un personaje que no controlás.');
    if (link.status !== 'APROBADO') throw new HttpError(403, 'Ese personaje no está aprobado en la campaña.');
    character = { linkId: link.id, shortId: link.character.shortId, name: link.character.name };
    characterId = link.character.id;
    sheetLink = link;
  }
  // Sin dados libres, el jugador solo tira pruebas de su ficha: la fórmula tiene que ser la de la prueba
  if (!ctx.isDm && !ctx.settings.freeRolls) {
    const check = sheetLink && (await consoleOf(ctx.c, sheetLink)).con.checks?.find((k) => k.label === req.body?.label);
    const own = check && T.parseFormula(req.body?.formula);
    const ok = own && !own.errors.length && own.terms.length <= 2 && own.terms[0].kind === 'dice' && own.terms[0].sides === 20 && own.terms[0].count === 1
      && own.terms.slice(1).reduce((a, x) => a + (x.kind === 'mod' ? x.value : NaN), 0) === check.mod;
    if (!ok) throw new HttpError(403, 'El DM desactivó los dados libres: tirá desde Pruebas o desde tus acciones.');
  }
  const cripta = criptaMode(req);
  const r = T.rollMode(req.body?.formula, req.body?.mode, rng);
  if (r.errors.length) throw new HttpError(400, r.errors[0], { errors: r.errors });
  const label = str(req.body?.label, 120) || null;
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.diceRoll.create({
      data: {
        campaignId: ctx.c.id, userId: req.user.id, characterId,
        formula: r.formula, terms: r.terms, total: r.total, visibility, label,
        context: { ...(character ? { character } : {}), modifier: r.modifier, kind: str(req.body?.kind, 30) || 'libre', ...(cripta ? { cripta: true } : {}) }
      },
      include: { user: { select: { username: true } } }
    });
    if (cripta) await auditCriptaRoll(tx, req, ctx, created);
    return created;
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
  if (!ctx.isDm) {
    // Sin «ver tiradas de otros», quedan las propias y las públicas del DM
    const pub = ctx.settings.partyRolls ? { visibility: 'PUBLICA' } : { visibility: 'PUBLICA', userId: { in: [req.user.id, ...await dmUserIds(ctx.c)] } };
    where.OR = [pub, { visibility: 'PRIVADA', userId: req.user.id }];
  }
  const rows = await prisma.diceRoll.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, include: { user: { select: { username: true } } } });
  res.json(rows.map((r) => presentRoll({ ...r, character: r.context?.character || null })));
}));

/**
 * Anular una tirada hecha por error: queda tachada en el registro (no se borra). Si vino de una acción,
 * se anula entera y vuelve lo gastado (espacios, usos y la acción del turno).
 */
router.post('/:ref/rolls/:id/void', handle(async (req, res) => {
  const ctx = await access(req);
  const first = await prisma.diceRoll.findFirst({ where: { id: String(req.params.id), campaignId: ctx.c.id } });
  if (!first) throw new HttpError(404, 'Esa tirada no existe.');
  if (!T.canVoidRoll({ isDm: ctx.isDm, own: first.userId === req.user.id, settings: ctx.settings })) throw new HttpError(403, ctx.settings.playerVoid ? 'Solo podés anular tus tiradas.' : 'Solo el DM puede anular tiradas en esta mesa.');
  const info = first.context || {};
  if (!['libre', 'prueba', 'accion', 'uso'].includes(info.kind) || info.rollKind === 'iniciativa') throw new HttpError(400, 'Esa tirada no se puede anular.');
  const link = info.undo && info.character?.linkId ? await loadLink(ctx.c, info.character.linkId) : null;
  let refunded = false, combatTouched = false;
  const rows = await prisma.$transaction(async (tx) => {
    const group = await tx.diceRoll.findMany({
      where: info.use ? { campaignId: ctx.c.id, userId: first.userId, context: { path: ['use'], equals: info.use } } : { id: first.id },
      include: { user: { select: { username: true } } }
    });
    if (group.some((r) => r.context?.voided)) throw new HttpError(409, 'Esa tirada ya está anulada.');
    const actionId = group.find((r) => r.context?.turnActionId)?.context.turnActionId;
    const action = actionId ? await tx.turnAction.findUnique({ where: { id: actionId }, include: { combatant: true, encounter: true } }) : null;
    // Si el DM ya la había rechazado, lo gastado ya volvió
    if (info.undo && link && !action?.payload?.refunded) {
      const { st } = derive(await tx.campaignCharacter.findUnique({ where: { id: link.id }, select: LINK_SELECT }));
      const next = JSON.parse(JSON.stringify(st));
      for (const k of ['slots', 'res']) for (const [id, n] of Object.entries(info.undo[k] || {})) next[k][id] = Math.max(0, (next[k][id] || 0) - n);
      if (info.undo.reaction) next.reactionAt = info.undo.reaction.prev;
      const { hpMax, ...plain } = T.normState(next, st.hpMax);
      await tx.campaignCharacter.update({ where: { id: link.id }, data: { state: plain } });
      refunded = true;
    }
    if (action) {
      const same = await tx.turnAction.count({ where: { id: { not: action.id }, combatantId: action.combatantId, round: action.round, category: action.category, status: { in: ['AUTOMATICA', 'PENDIENTE', 'APROBADA'] } } });
      if (!same && action.round === action.encounter.round && action.encounter.status === 'ACTIVO' && ['action', 'bonus', 'reaction'].includes(action.category) && !action.payload?.refunded) {
        const turn = { ...(action.combatant.state?.turn || {}), [action.category]: false };
        await tx.combatant.update({ where: { id: action.combatantId }, data: { state: { ...(action.combatant.state || {}), turn } } });
      }
      await tx.turnAction.update({ where: { id: action.id }, data: { status: 'RECHAZADA', dmNote: 'Anulada', payload: { ...(action.payload || {}), refunded: true } } });
      combatTouched = true;
    }
    const voided = { by: req.user.username, at: new Date().toISOString() };
    const out = [];
    for (const r of group) out.push(await tx.diceRoll.update({ where: { id: r.id }, data: { context: { ...r.context, voided } }, include: { user: { select: { username: true } } } }));
    out.push(await tx.diceRoll.create({
      data: { campaignId: ctx.c.id, userId: first.userId, formula: '', terms: [], total: 0, visibility: first.visibility, label: `${req.user.username} anuló «${info.action?.name || first.label || first.formula}»`.slice(0, 120), context: { kind: 'evento' } },
      include: { user: { select: { username: true } } }
    }));
    await audit({ actorId: req.user.id, action: 'vtt.roll.void', entityType: 'DiceRoll', entityId: first.id, source: 'VTT', campaignRef: ctx.c.id, before: { rolls: group.map((r) => ({ label: r.label, total: r.total })) }, after: { refunded } }, tx);
    return out;
  }, { isolationLevel: 'Serializable' });
  const out = rows.map((r) => presentRoll({ ...r, character: r.context?.character || null }));
  for (const r of out) await emitRoll(req, ctx.c, r);
  if (refunded) tableChanged(req, ctx.c, { linkId: link.id });
  if (combatTouched) combat.combatChanged(req, ctx.c);
  res.json({ rolls: out });
}));

// ─────────────── Socket.io ───────────────

// ─────────────── Etapa 2: consola de acciones ───────────────

const TRAIT_SELECT = { id: true, name: true, description: true, kind: true, activation: true, effect: true, requirements: true, restrictions: true, uses: true, recovery: true, cost: true, roll: true, data: true, characterId: true, createdAt: true, updatedAt: true, author: { select: { username: true } } };

async function consoleOf(c, link) {
  const traits = await prisma.trait.findMany({ where: { campaignId: c.id, characterId: link.character.id, deletedAt: null }, select: TRAIT_SELECT, orderBy: { createdAt: 'asc' } });
  const { d, st } = derive(link);
  return { con: A.buildConsole(d, st, { traits }), st };
}

function assertOwnOrDm(ctx, link, userId) {
  if (!ctx.isDm && link.userId !== userId) throw new HttpError(403, 'Solo podés usar tus propios personajes.');
  if (link.status !== 'APROBADO') throw new HttpError(403, 'El personaje todavía no está aprobado en la campaña.');
}

router.get('/:ref/characters/:linkId/console', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  assertOwnOrDm(ctx, link, req.user.id);
  const { con, st } = await consoleOf(ctx.c, link);
  const self = ctx.settings.selfManage;
  res.json({
    ...con, linkId: link.id, character: { shortId: link.character.shortId, name: link.character.name },
    combat: combat.consoleInfo(await combat.gate(ctx.c, link), st), conditionWarnings: T.conditionWarnings(st.conditions),
    can: { slots: ctx.isDm || self.slots, resources: ctx.isDm || self.resources, hp: ctx.isDm || self.hp }
  });
}));

/** Fórmula fija ("3") o tirada: devuelve lo mismo que T.roll. */
function rollOrFixed(formula, mode) {
  const r = T.rollMode(formula, mode, rng);
  if (!r.errors.length) return r;
  const n = Number(String(formula).trim());
  if (Number.isFinite(n) && Math.abs(n) <= 999) return { errors: [], formula: String(n), terms: [{ kind: 'mod', value: n }], total: n, modifier: n };
  return r;
}

router.post('/:ref/characters/:linkId/act', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  assertOwnOrDm(ctx, link, req.user.id);
  const { con, st } = await consoleOf(ctx.c, link);
  const entry = con.entries.find((e) => e.id === String(req.body?.entryId || ''));
  if (!entry) throw new HttpError(404, 'Esa acción no está disponible para este personaje.');
  if (entry.cost?.slot && !req.body?.ritual) assertCanEdit(ctx, link, 'slots', req.user.id);
  if (entry.cost?.resource) assertCanEdit(ctx, link, 'resources', req.user.id);
  const visibility = T.allowedVisibility(req.body?.visibility, { isDm: ctx.isDm, settings: ctx.settings });
  if (!visibility) throw new HttpError(403, 'No podés hacer ese tipo de tirada en esta campaña.');
  // Combate: acción y adicional en su turno, una reacción por ronda (el DM puede saltear el control)
  const g = await combat.gate(ctx.c, link);
  if (g) {
    const problem = require('../lib/vttCombat').useProblem(g.turn, entry.cat, { isTurn: g.isTurn });
    if (problem && !(ctx.isDm && req.body?.override)) throw new HttpError(409, problem, { combat: true, canOverride: ctx.isDm });
  }
  const spent = A.spend(con, st, entry, { slotLevel: req.body?.slotLevel, ritual: !!req.body?.ritual, amount: req.body?.amount });
  if (spent.error) throw new HttpError(409, spent.error);

  // Qué tiradas: las elegidas por índice o, si no, todas las que no son opcionales
  const pick = Array.isArray(req.body?.rolls) ? req.body.rolls.map(Number) : null;
  const chosen = entry.rolls.filter((r, i) => (pick ? pick.includes(i) : !r.optional));
  const target = str(req.body?.target, 80) || null;
  const character = { linkId: link.id, shortId: link.character.shortId, name: link.character.name };
  const action = { id: entry.id, name: entry.name, cat: entry.cat, catLabel: entry.catLabel };
  const extra = str(req.body?.extra, 30);
  const rows = [];
  const items = chosen.length ? chosen : [{ label: 'Uso', formula: null }];
  for (const r of items) {
    let result = { formula: '', terms: [], total: 0, modifier: 0 };
    if (r.formula) {
      // Un modificador extra opcional (p. ej. +1d4 de Bendecir) solo se suma a ataques y salvaciones
      const f = extra && r.kind !== 'damage' && r.kind !== 'heal' ? `${r.formula}${/^[+-]/.test(extra) ? extra : `+${extra}`}` : r.formula;
      result = rollOrFixed(f, r.kind === 'damage' || r.kind === 'heal' ? null : req.body?.mode);
      if (result.errors.length) throw new HttpError(400, `${r.label}: ${result.errors[0]}`);
    }
    rows.push({
      campaignId: ctx.c.id, userId: req.user.id, characterId: link.character.id,
      formula: result.formula, terms: result.terms, total: result.total, visibility,
      label: `${entry.name} · ${r.formula ? r.label : entry.catLabel}`.slice(0, 120),
      context: { character, kind: r.formula ? 'accion' : 'uso', action, rollKind: r.kind || null, target, spent: spent.spent.map((x) => x.label), modifier: result.modifier, slotLevel: Number(req.body?.slotLevel) || null, ritual: !!req.body?.ritual }
    });
  }
  // Para poder anular: las tiradas de un mismo uso van juntas, con lo que gastaron
  const gained = (k) => Object.fromEntries(Object.entries(spent.state[k] || {}).map(([id, n]) => [id, n - (st[k]?.[id] || 0)]).filter(([, n]) => n > 0));
  const use = crypto.randomUUID();
  const undo = { slots: gained('slots'), res: gained('res'), reaction: spent.state.reactionAt !== st.reactionAt ? { prev: st.reactionAt || null } : null };
  for (const row of rows) Object.assign(row.context, { use, undo });
  const changed = JSON.stringify(spent.state) !== JSON.stringify(st);
  let turnAction = null;
  const created = await prisma.$transaction(async (tx) => {
    const out = [];
    for (const data of rows) {
      const cripta = !!data.formula && criptaMode(req);
      const row = await tx.diceRoll.create({ data: cripta ? { ...data, context: { ...data.context, cripta: true } } : data, include: { user: { select: { username: true } } } });
      if (cripta) await auditCriptaRoll(tx, req, ctx, row);
      out.push(row);
    }
    if (g) {
      turnAction = await combat.record(tx, {
        g, ctx, req, entry, spent: spent.spent, before: st, after: spent.state, target,
        results: out.filter((x) => x.formula).map((x) => ({ label: x.label, total: x.total })), rollIds: out.map((x) => x.id)
      });
      for (const row of out) await tx.diceRoll.update({ where: { id: row.id }, data: { context: { ...row.context, turnActionId: turnAction.id, approval: turnAction.status } } });
    }
    if (changed) {
      const { hpMax, ...plain } = spent.state;
      await tx.campaignCharacter.update({ where: { id: link.id }, data: { state: plain } });
    }
    await audit({
      actorId: req.user.id, action: 'vtt.act', entityType: 'CampaignCharacter', entityId: link.id, source: 'VTT', campaignRef: ctx.c.id,
      reason: [entry.name, target ? `objetivo: ${target}` : '', ...spent.spent.map((x) => x.label)].filter(Boolean).join(' · ').slice(0, 300),
      before: changed ? auditView(st) : null, after: changed ? auditView(spent.state) : null
    }, tx);
    return out;
  });
  const out = created.map((row) => presentRoll({ ...row, character, context: turnAction ? { ...row.context, turnActionId: turnAction.id, approval: turnAction.status } : row.context }));
  for (const r of out) await emitRoll(req, ctx.c, r);
  if (changed) tableChanged(req, ctx.c, { linkId: link.id });
  if (turnAction) combat.combatChanged(req, ctx.c);
  res.status(201).json({ rolls: out, spent: spent.spent, turnAction: turnAction ? { id: turnAction.id, status: turnAction.status } : null });
}));

router.post('/:ref/characters/:linkId/rest', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  assertOwnOrDm(ctx, link, req.user.id);
  const type = req.body?.type === 'largo' ? 'largo' : req.body?.type === 'corto' ? 'corto' : null;
  if (!type) throw new HttpError(400, 'Elegí descanso corto o largo.');
  assertCanEdit(ctx, link, 'resources', req.user.id);
  const { con, st } = await consoleOf(ctx.c, link);
  const r = A.rest(con, st, type);
  const restored = [...r.restored];
  // Descanso largo: vida al máximo y sin temporales, solo si quien descansa puede tocar la vida
  if (type === 'largo' && (ctx.isDm || ctx.settings.selfManage.hp) && !st.deathSaves.dead && (r.state.hp < r.state.hpMax || r.state.temp)) {
    r.state.hp = r.state.hpMax; r.state.temp = 0; r.state.deathSaves = { ok: 0, fail: 0, dead: false };
    restored.push('Puntos de golpe');
  }
  const out = await saveState(req, ctx, link, st, r.state, `vtt.rest.${type}`, `Descanso ${type}${restored.length ? `: ${restored.join(', ')}` : ''}`);
  res.json({ restored, card: out });
}));

/** Ajuste manual: { kind: 'slot' | 'resource', id, used }. */
router.put('/:ref/characters/:linkId/resources', handle(async (req, res) => {
  const ctx = await access(req);
  const link = await loadLink(ctx.c, req.params.linkId);
  const kind = req.body?.kind === 'slot' ? 'slot' : req.body?.kind === 'resource' ? 'resource' : null;
  if (!kind) throw new HttpError(400, 'Tipo de ajuste desconocido.');
  assertCanEdit(ctx, link, kind === 'slot' ? 'slots' : 'resources', req.user.id);
  const { con, st } = await consoleOf(ctx.c, link);
  const used = Math.trunc(Number(req.body?.used));
  const next = JSON.parse(JSON.stringify(st));
  if (kind === 'slot') {
    const slot = con.spells?.slots.find((s) => s.level === Math.trunc(Number(req.body?.id)));
    if (!slot) throw new HttpError(404, 'Ese nivel de espacio no existe para este personaje.');
    if (!(used >= 0 && used <= slot.total)) throw new HttpError(400, `Usados va de 0 a ${slot.total}.`);
    next.slots[slot.level] = used;
  } else {
    const r = con.resources.find((x) => x.id === String(req.body?.id || ''));
    if (!r) throw new HttpError(404, 'Ese recurso no existe para este personaje.');
    if (!(used >= 0 && used <= r.max)) throw new HttpError(400, `Usados va de 0 a ${r.max}.`);
    next.res[r.id] = used;
  }
  const out = await saveState(req, ctx, link, st, T.normState(next, st.hpMax), 'vtt.resources', str(req.body?.reason, 200));
  res.json(out);
}));

// ─────────────── Etapa 2: rasgos y objetos del DM ───────────────

const { RARITIES, ITEM_TYPES, intIn, traitData, itemData } = require('../lib/contentForms');

/** Personaje aprobado de la campaña a partir de su vínculo (o null si no se manda). */
async function targetCharacter(c, linkId) {
  if (!linkId) return null;
  const link = await prisma.campaignCharacter.findFirst({ where: { id: String(linkId), campaignId: c.id, status: 'APROBADO' }, select: { id: true, characterId: true, character: { select: { name: true } } } });
  if (!link) throw new HttpError(400, 'Ese personaje no está aprobado en la campaña.');
  return link;
}

const ITEM_SELECT = { id: true, name: true, description: true, type: true, rarity: true, weight: true, properties: true, active: true, createdAt: true, updatedAt: true, author: { select: { username: true } },
  entries: { select: { id: true, quantity: true, character: { select: { id: true, shortId: true, name: true } } } } };
const presentItem = (it) => ({ ...it, weight: Number(it.weight), holders: (it.entries || []).map((e) => ({ entryId: e.id, qty: e.quantity, ...e.character })), entries: undefined });

router.get('/:ref/content', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  const [traits, items, links] = await Promise.all([
    prisma.trait.findMany({ where: { campaignId: ctx.c.id, deletedAt: null }, select: TRAIT_SELECT, orderBy: { createdAt: 'desc' } }),
    prisma.item.findMany({ where: { campaignId: ctx.c.id, active: true }, select: ITEM_SELECT, orderBy: { createdAt: 'desc' } }),
    prisma.campaignCharacter.findMany({ where: { campaignId: ctx.c.id, status: 'APROBADO' }, select: { id: true, characterId: true, character: { select: { name: true, shortId: true } } } })
  ]);
  const byChar = Object.fromEntries(links.map((l) => [l.characterId, l]));
  res.json({
    traits: traits.map((t) => ({ ...t, linkId: byChar[t.characterId]?.id || null, characterName: byChar[t.characterId]?.character.name || null })),
    items: items.map(presentItem),
    characters: links.map((l) => ({ linkId: l.id, name: l.character.name, shortId: l.character.shortId })),
    options: { activations: A.ACTIVATIONS, recoveries: A.RECOVERY, rarities: RARITIES, itemTypes: ITEM_TYPES },
    can: ROLES.capabilities(req.user)
  });
}));

const traitAudit = (t) => (t ? { name: t.name, kind: t.kind, activation: t.activation, uses: t.uses, recovery: t.recovery, characterId: t.characterId, description: t.description, effect: t.effect } : null);

router.post('/:ref/traits', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  ROLES.requireAdvanced(req.user);
  const data = traitData(req.body);
  const target = await targetCharacter(ctx.c, req.body?.linkId);
  const t = await prisma.$transaction(async (tx) => {
    const row = await tx.trait.create({ data: { ...data, campaignId: ctx.c.id, authorId: req.user.id, characterId: target?.characterId || null }, select: TRAIT_SELECT });
    await audit({ actorId: req.user.id, action: 'trait.create', entityType: 'Trait', entityId: row.id, source: 'VTT', campaignRef: ctx.c.id, after: traitAudit(row), reason: target ? `Para ${target.character.name}` : null }, tx);
    return row;
  });
  tableChanged(req, ctx.c, { content: true });
  res.status(201).json(t);
}));

router.patch('/:ref/traits/:id', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  ROLES.requireAdvanced(req.user);
  const before = await prisma.trait.findFirst({ where: { id: String(req.params.id), campaignId: ctx.c.id, deletedAt: null }, select: TRAIT_SELECT });
  if (!before) throw new HttpError(404, 'Rasgo no encontrado');
  const data = traitData({ ...before, ...req.body });
  const target = 'linkId' in (req.body || {}) ? await targetCharacter(ctx.c, req.body.linkId) : undefined;
  const t = await prisma.$transaction(async (tx) => {
    const row = await tx.trait.update({ where: { id: before.id }, data: { ...data, ...(target !== undefined ? { characterId: target?.characterId || null } : {}) }, select: TRAIT_SELECT });
    await audit({ actorId: req.user.id, action: 'trait.update', entityType: 'Trait', entityId: row.id, source: 'VTT', campaignRef: ctx.c.id, before: traitAudit(before), after: traitAudit(row), reason: str(req.body?.reason, 200) || null }, tx);
    return row;
  });
  tableChanged(req, ctx.c, { content: true });
  res.json(t);
}));

router.delete('/:ref/traits/:id', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  ROLES.requireAdvanced(req.user);
  const before = await prisma.trait.findFirst({ where: { id: String(req.params.id), campaignId: ctx.c.id, deletedAt: null }, select: TRAIT_SELECT });
  if (!before) throw new HttpError(404, 'Rasgo no encontrado');
  await prisma.$transaction(async (tx) => {
    await tx.trait.update({ where: { id: before.id }, data: { deletedAt: new Date() } });
    await audit({ actorId: req.user.id, action: 'trait.delete', entityType: 'Trait', entityId: before.id, source: 'VTT', campaignRef: ctx.c.id, before: traitAudit(before) }, tx);
  });
  tableChanged(req, ctx.c, { content: true });
  res.json({ ok: true });
}));

const itemAudit = (it) => (it ? { name: it.name, type: it.type, rarity: it.rarity, properties: it.properties } : null);

router.post('/:ref/items', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  ROLES.requireAdvanced(req.user);
  const data = itemData(req.body);
  const it = await prisma.$transaction(async (tx) => {
    const row = await tx.item.create({
      data: { ...data, slug: `camp-${ctx.c.shortId.toLowerCase()}-${crypto.randomBytes(4).toString('hex')}`, campaignId: ctx.c.id, authorId: req.user.id, source: 'dm', forSale: false, kind: 'item' },
      select: ITEM_SELECT
    });
    await audit({ actorId: req.user.id, action: 'item.create', entityType: 'Item', entityId: row.id, source: 'VTT', campaignRef: ctx.c.id, after: itemAudit(row) }, tx);
    return row;
  });
  res.status(201).json(presentItem(it));
}));

async function campaignItem(c, id) {
  const it = await prisma.item.findFirst({ where: { id: String(id), campaignId: c.id, active: true }, select: ITEM_SELECT });
  if (!it) throw new HttpError(404, 'Objeto no encontrado en esta campaña');
  return it;
}

router.patch('/:ref/items/:id', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  ROLES.requireAdvanced(req.user);
  const before = await campaignItem(ctx.c, req.params.id);
  const data = itemData({ ...before.properties, ...before, ...req.body });
  const it = await prisma.$transaction(async (tx) => {
    const row = await tx.item.update({ where: { id: before.id }, data, select: ITEM_SELECT });
    await audit({ actorId: req.user.id, action: 'item.update', entityType: 'Item', entityId: row.id, source: 'VTT', campaignRef: ctx.c.id, before: itemAudit(before), after: itemAudit(row), reason: str(req.body?.reason, 200) || null }, tx);
    return row;
  });
  tableChanged(req, ctx.c, { content: true });
  res.json(presentItem(it));
}));

router.delete('/:ref/items/:id', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  ROLES.requireAdvanced(req.user);
  const before = await campaignItem(ctx.c, req.params.id);
  if (before.entries.length) throw new HttpError(409, 'Primero retiralo de los personajes que lo tienen.');
  await prisma.$transaction(async (tx) => {
    await tx.item.update({ where: { id: before.id }, data: { active: false } });
    await audit({ actorId: req.user.id, action: 'item.delete', entityType: 'Item', entityId: before.id, source: 'VTT', campaignRef: ctx.c.id, before: itemAudit(before) }, tx);
  });
  res.json({ ok: true });
}));

router.post('/:ref/items/:id/give', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  ROLES.requireAdvanced(req.user);
  const it = await campaignItem(ctx.c, req.params.id);
  const target = await targetCharacter(ctx.c, req.body?.linkId);
  if (!target) throw new HttpError(400, 'Elegí a qué personaje se lo das.');
  const qty = intIn(req.body?.qty ?? 1, 1, 99);
  if (!qty) throw new HttpError(400, 'La cantidad va de 1 a 99.');
  await prisma.$transaction(async (tx) => {
    const entry = await tx.inventoryEntry.create({ data: { characterId: target.characterId, itemId: it.id, quantity: qty, origin: 'CAMPAIGN', sessionRef: ctx.c.shortId } });
    await audit({ actorId: req.user.id, action: 'inventory.grant', entityType: 'Character', entityId: target.characterId, source: 'VTT', campaignRef: ctx.c.id, after: { item: it.name, itemId: it.id, entryId: entry.id, qty }, reason: str(req.body?.reason, 200) || `Objeto de campaña: ${it.name}` }, tx);
  });
  tableChanged(req, ctx.c, { linkId: target.id });
  res.status(201).json(presentItem(await campaignItem(ctx.c, it.id)));
}));

router.post('/:ref/items/:id/take', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  ROLES.requireAdvanced(req.user);
  const it = await campaignItem(ctx.c, req.params.id);
  const entry = it.entries.find((e) => e.id === String(req.body?.entryId || ''));
  if (!entry) throw new HttpError(404, 'Ese personaje no tiene este objeto.');
  await prisma.$transaction(async (tx) => {
    await tx.inventoryEntry.delete({ where: { id: entry.id } });
    await audit({ actorId: req.user.id, action: 'inventory.remove', entityType: 'Character', entityId: entry.character.id, source: 'VTT', campaignRef: ctx.c.id, before: { item: it.name, itemId: it.id, entryId: entry.id, qty: entry.quantity }, reason: str(req.body?.reason, 200) || null }, tx);
  });
  const link = await prisma.campaignCharacter.findFirst({ where: { campaignId: ctx.c.id, characterId: entry.character.id }, select: { id: true } });
  tableChanged(req, ctx.c, { linkId: link?.id });
  res.json(presentItem(await campaignItem(ctx.c, it.id)));
}));

router.get('/:ref/content/:type(item|trait)/:id/history', handle(async (req, res) => {
  const ctx = await access(req, 'dm');
  const entityType = req.params.type === 'item' ? 'Item' : 'Trait';
  const rows = await prisma.auditLog.findMany({
    where: { entityType, entityId: String(req.params.id), campaignRef: ctx.c.id }, orderBy: { createdAt: 'desc' }, take: 50,
    select: { action: true, before: true, after: true, reason: true, createdAt: true, actor: { select: { username: true } } }
  });
  res.json(rows.map((r) => ({ action: r.action, before: r.before, after: r.after, reason: r.reason, at: r.createdAt, by: r.actor?.username || 'Sistema' })));
}));

/** Autentica el socket con el mismo JWT de la web y lo une a su sala personal y a las campañas donde es miembro. */
// ─────────────── Etapa 5: herramientas del DM (criaturas, sesiones, notas) ───────────────
require('./books').mountCampaign(router, { handle, access, targetCharacter, tableChanged });
const dmTools = require('./campaignCreatures')(router, { handle, access, str, tableChanged });
// ─────────────── Etapa 3: combate ───────────────
combat = require('./campaignCombat')(router, {
  handle, access, loadLink, card, LINK_SELECT, saveState, emitRoll, presentRoll, str, rng, cleanConditions, tableChanged, io, criptaMode, auditCriptaRoll, resolveCreature: dmTools.resolve
});
// ─────────────── Etapa 4: Home y diario ───────────────
require('./campaignDiary')(router, { handle, access, tableChanged, sessionsInfo: dmTools.sessionsInfo });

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
