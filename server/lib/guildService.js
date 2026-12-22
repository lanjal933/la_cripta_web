// Gremios (Temporada 1): parte con base de datos. Todo corre dentro de una transacción (`tx`).
// Solo se usa desde rutas detrás de `requireSeasonStarted`.
const crypto = require('node:crypto');
const { audit } = require('./audit');
const { HttpError } = require('./httpError');
const { changeBlines } = require('./economy');
const pantheon = require('./pantheon');
const G = require('./guilds');

const { cfg } = G;
const approvedCripta = (c) => c && c.mode === 'CRIPTA' && c.status === 'APROBADO';

async function loadCharacter(tx, characterId) {
  const ref = characterId ? String(characterId).trim() : '';
  // Se acepta el id o el DNI Cripta (CR-XXXXXX).
  const c = ref && (await tx.character.findUnique({ where: { id: ref }, include: { guildMember: true } })
    || await tx.character.findUnique({ where: { shortId: ref.toUpperCase() }, include: { guildMember: true } }));
  if (!c) throw new HttpError(404, 'Personaje no encontrado');
  return c;
}
async function ownCharacter(tx, userId, characterId) {
  const c = await loadCharacter(tx, characterId);
  if (c.ownerId !== userId) throw new HttpError(404, 'Personaje no encontrado');
  if (!approvedCripta(c)) throw new HttpError(409, 'Solo los personajes Cripta aprobados participan');
  return c;
}

/** El personaje del usuario que es líder o colíder de ese gremio (o 403). */
async function officerOf(tx, userId, guildId) {
  const m = await tx.guildMember.findFirst({ where: { guildId, character: { ownerId: userId }, rank: { in: ['LEADER', 'COLEADER'] } }, include: { character: true } });
  if (!m) throw new HttpError(403, 'Solo el líder o el colíder pueden hacer esto');
  return m;
}
async function memberOf(tx, userId, guildId) {
  const m = await tx.guildMember.findFirst({ where: { guildId, character: { ownerId: userId } }, include: { character: true } });
  if (!m) throw new HttpError(403, 'No sos miembro de ese gremio');
  return m;
}
async function loadGuild(tx, guildId) {
  const g = await tx.guild.findUnique({ where: { id: String(guildId) } });
  if (!g || g.disbandedAt) throw new HttpError(404, 'Gremio no encontrado');
  return g;
}

const patronCount = (members, now = new Date()) => members.filter((m) => pantheon.isActive(m.character, now) && pantheon.PLANS[m.character.pantheonTitle].rank >= cfg.hideout.patronRank).length;

// ───────── Fundar ─────────

async function createGuild(tx, { userId, name, banner, ideals, leaderId, coLeaderId, payerId, actorId, source }) {
  const nm = G.validateName(name); if (nm.error) throw new HttpError(400, nm.error);
  const bn = G.validateBanner(banner); if (bn.error) throw new HttpError(400, bn.error);
  const payer = await ownCharacter(tx, userId, payerId);
  const leader = await loadCharacter(tx, leaderId);
  const coLeader = await loadCharacter(tx, coLeaderId);
  const owned = new Set([leader, coLeader, payer].filter((c) => c.ownerId === userId).map((c) => c.id));
  const bad = G.validateFoundingPair({ leaderId: leader.id, coLeaderId: coLeader.id, ownedByCreator: owned });
  if (bad) throw new HttpError(400, bad);
  for (const c of [leader, coLeader]) {
    if (!approvedCripta(c)) throw new HttpError(409, `${c.name} no es un personaje Cripta aprobado`);
    if (c.guildMember) throw new HttpError(409, `${c.name} ya está en un gremio`);
  }
  if (await tx.guild.findFirst({ where: { name: { equals: nm.name, mode: 'insensitive' } } })) throw new HttpError(409, 'Ya existe un gremio con ese nombre');

  await changeBlines(tx, { characterId: payer.id, amount: -cfg.createCost, type: 'GUILD', reason: `Fundar el gremio ${nm.name}`, actorId, source });
  const guild = await tx.guild.create({ data: { name: nm.name, banner: { ...bn.banner, changes: 0 }, ideals: typeof ideals === 'string' ? ideals.slice(0, 500) : null, maxMembers: cfg.maxMembers } });
  await tx.guildPayment.create({ data: { guildId: guild.id, characterId: payer.id, kind: 'FOUNDING', amount: cfg.createCost } });

  const paidUntil = new Date(Date.now() + 30 * 86400000);
  const invited = [];
  for (const [c, rank] of [[leader, 'LEADER'], [coLeader, 'COLEADER']]) {
    if (c.ownerId === userId) await tx.guildMember.create({ data: { guildId: guild.id, characterId: c.id, rank, paidUntil } });
    else {
      await tx.guildInvite.create({ data: { guildId: guild.id, characterId: c.id, rank, invitedById: userId, expiresAt: new Date(Date.now() + cfg.inviteDays * 86400000) } });
      invited.push({ characterId: c.id, name: c.name, rank });
    }
  }
  await audit({ actorId, action: 'guild.create', entityType: 'Guild', entityId: guild.id, source, after: { name: guild.name, leader: leader.id, coLeader: coLeader.id } }, tx);
  return { guild: { id: guild.id, name: guild.name }, invited };
}

// ───────── Miembros ─────────

async function slotsTaken(tx, guildId) {
  const [m, i] = await Promise.all([
    tx.guildMember.count({ where: { guildId } }),
    tx.guildInvite.count({ where: { guildId, expiresAt: { gt: new Date() } } })
  ]);
  return m + i;
}

async function invite(tx, { userId, guildId, characterId, actorId, source }) {
  const guild = await loadGuild(tx, guildId);
  await officerOf(tx, userId, guild.id);
  const c = await loadCharacter(tx, characterId);
  if (!approvedCripta(c)) throw new HttpError(409, 'Solo se invita a personajes Cripta aprobados');
  if (c.guildMember) throw new HttpError(409, `${c.name} ya está en un gremio`);
  if (await slotsTaken(tx, guild.id) >= guild.maxMembers) throw new HttpError(409, `El gremio está completo (${guild.maxMembers})`);
  await tx.guildInvite.deleteMany({ where: { guildId: guild.id, characterId: c.id } });
  const inv = await tx.guildInvite.create({ data: { guildId: guild.id, characterId: c.id, rank: 'MEMBER', invitedById: userId, expiresAt: new Date(Date.now() + cfg.inviteDays * 86400000) } });
  await audit({ actorId, action: 'guild.invite', entityType: 'Guild', entityId: guild.id, source, after: { characterId: c.id } }, tx);
  return { inviteId: inv.id, character: { id: c.id, name: c.name } };
}

async function acceptInvite(tx, { userId, inviteId, actorId, source }) {
  const inv = await tx.guildInvite.findUnique({ where: { id: String(inviteId) }, include: { character: true, guild: true } });
  if (!inv || inv.character.ownerId !== userId) throw new HttpError(404, 'Invitación no encontrada');
  if (inv.expiresAt < new Date()) { await tx.guildInvite.delete({ where: { id: inv.id } }); throw new HttpError(410, 'La invitación venció'); }
  if (inv.guild.disbandedAt) throw new HttpError(404, 'Ese gremio ya no existe');
  if (await tx.guildMember.findUnique({ where: { characterId: inv.characterId } })) throw new HttpError(409, 'Ese personaje ya está en un gremio');
  if (inv.rank !== 'MEMBER' && await tx.guildMember.findFirst({ where: { guildId: inv.guildId, rank: inv.rank } })) throw new HttpError(409, 'Ese puesto ya lo ocupa otro personaje');
  if (await tx.guildMember.count({ where: { guildId: inv.guildId } }) >= inv.guild.maxMembers) throw new HttpError(409, 'El gremio está completo');
  await tx.guildMember.create({ data: { guildId: inv.guildId, characterId: inv.characterId, rank: inv.rank, paidUntil: new Date(Date.now() + 30 * 86400000) } });
  await tx.guildInvite.deleteMany({ where: { characterId: inv.characterId } });
  await audit({ actorId, action: 'guild.join', entityType: 'Guild', entityId: inv.guildId, source, after: { characterId: inv.characterId, rank: inv.rank } }, tx);
  return { guildId: inv.guildId, rank: inv.rank };
}

async function declineInvite(tx, { userId, inviteId }) {
  const inv = await tx.guildInvite.findUnique({ where: { id: String(inviteId) }, include: { character: true } });
  if (!inv || inv.character.ownerId !== userId) throw new HttpError(404, 'Invitación no encontrada');
  await tx.guildInvite.delete({ where: { id: inv.id } });
  return { ok: true };
}

async function removeMember(tx, { userId, guildId, characterId, actorId, source }) {
  const target = await tx.guildMember.findFirst({ where: { guildId: String(guildId), characterId: String(characterId) }, include: { character: true } });
  if (!target) throw new HttpError(404, 'Ese personaje no está en el gremio');
  const own = target.character.ownerId === userId;
  if (!own) {
    await officerOf(tx, userId, target.guildId);
    if (target.rank === 'LEADER') throw new HttpError(403, 'No se puede echar al líder');
    const me = await officerOf(tx, userId, target.guildId);
    if (target.rank === 'COLEADER' && me.rank !== 'LEADER') throw new HttpError(403, 'Solo el líder puede echar al colíder');
  } else if (target.rank === 'LEADER') throw new HttpError(409, 'El líder tiene que pasar el liderazgo antes de irse');
  await tx.guildMember.delete({ where: { id: target.id } });
  await audit({ actorId, action: own ? 'guild.leave' : 'guild.kick', entityType: 'Guild', entityId: target.guildId, source, after: { characterId: target.characterId } }, tx);
  return { ok: true };
}

/** El líder pasa el liderazgo o cambia al colíder. role: LEADER | COLEADER. */
async function setRole(tx, { userId, guildId, characterId, role, actorId, source }) {
  if (role !== 'LEADER' && role !== 'COLEADER') throw new HttpError(400, 'El puesto es LEADER o COLEADER');
  const me = await officerOf(tx, userId, String(guildId));
  if (me.rank !== 'LEADER') throw new HttpError(403, 'Solo el líder cambia los puestos');
  const target = await tx.guildMember.findFirst({ where: { guildId: String(guildId), characterId: String(characterId) } });
  if (!target) throw new HttpError(404, 'Ese personaje no está en el gremio');
  if (target.id === me.id) throw new HttpError(400, 'Ya sos el líder');
  const coLeader = await tx.guildMember.findFirst({ where: { guildId: target.guildId, rank: 'COLEADER' } });
  const setRank = (m, rank) => tx.guildMember.update({ where: { id: m.id }, data: { rank } });
  if (role === 'LEADER') {
    // Se libera primero cada puesto (hay un índice único por puesto) y después se reparte.
    await setRank(me, 'MEMBER');
    if (target.rank === 'COLEADER') await setRank(target, 'MEMBER');
    await setRank(target, 'LEADER');
    // El líder anterior queda de colíder si ese puesto quedó libre.
    if (!coLeader || coLeader.id === target.id) await setRank(me, 'COLEADER');
  } else {
    if (coLeader) await setRank(coLeader, 'MEMBER');
    await setRank(target, 'COLEADER');
  }
  await audit({ actorId, action: 'guild.role', entityType: 'Guild', entityId: String(guildId), source, after: { characterId: target.characterId, role } }, tx);
  return { ok: true };
}

// ───────── Bandera y bóveda ─────────

async function updateBanner(tx, { userId, guildId, banner, actorId, source }) {
  const guild = await loadGuild(tx, guildId);
  const me = await officerOf(tx, userId, guild.id);
  const bn = G.validateBanner(banner); if (bn.error) throw new HttpError(400, bn.error);
  const changes = Number(guild.banner?.changes) || 0;
  const cost = changes >= cfg.banner.freeChanges ? cfg.banner.changeCost : 0;
  if (cost) {
    const r = await tx.guild.updateMany({ where: { id: guild.id, vault: { gte: cost } }, data: { vault: { decrement: cost } } });
    if (r.count === 0) throw new HttpError(409, `La bóveda no alcanza: cambiar la bandera cuesta ${cost}`);
    await tx.guildPayment.create({ data: { guildId: guild.id, characterId: me.characterId, kind: 'TRIBUTE', amount: -cost } });
  }
  await tx.guild.update({ where: { id: guild.id }, data: { banner: { ...bn.banner, changes: changes + 1 } } });
  await audit({ actorId, action: 'guild.banner', entityType: 'Guild', entityId: guild.id, source, after: { ...bn.banner, cost } }, tx);
  return { banner: bn.banner, cost };
}

async function contribute(tx, { userId, guildId, characterId, amount, actorId, source }) {
  const guild = await loadGuild(tx, guildId);
  const c = await ownCharacter(tx, userId, characterId);
  if (!c.guildMember || c.guildMember.guildId !== guild.id) throw new HttpError(403, 'Ese personaje no es del gremio');
  const n = Number(amount);
  if (!Number.isInteger(n) || n < 1) throw new HttpError(400, 'El aporte es un número entero positivo');
  await changeBlines(tx, { characterId: c.id, amount: -n, type: 'GUILD', reason: `Aporte a la bóveda de ${guild.name}`, actorId, source });
  const g = await tx.guild.update({ where: { id: guild.id }, data: { vault: { increment: n } } });
  await tx.guildPayment.create({ data: { guildId: guild.id, characterId: c.id, kind: 'TRIBUTE', amount: n } });
  return { vault: g.vault };
}

// ───────── H.O. ─────────

async function hideoutFor(tx, guildId) {
  const h = await tx.hideout.findUnique({ where: { guildId } });
  if (!h) return null;
  const members = await tx.guildMember.findMany({ where: { guildId }, include: { character: true } });
  const level = G.effectiveLevel(h.level, patronCount(members));
  return { ...h, level, storedLevel: h.level, patrons: patronCount(members) };
}

async function placeHideout(tx, { userId, guildId, cell, actorId, source }) {
  const guild = await loadGuild(tx, guildId);
  await officerOf(tx, userId, guild.id);
  if (await tx.hideout.findUnique({ where: { guildId: guild.id } })) throw new HttpError(409, 'El gremio ya tiene su H.O.');
  const c = G.normCell(cell);
  const problem = G.terrainProblem(c);
  if (problem) throw new HttpError(409, problem);
  // Mismo mensaje si lo ocupa otro gremio: no se revela qué hay (los H.O. chicos son secretos).
  if (await tx.hideout.findUnique({ where: { mapCell: c } })) throw new HttpError(409, 'Ese cuadro no está disponible');
  const price = G.tier(1).price;
  const r = await tx.guild.updateMany({ where: { id: guild.id, vault: { gte: price } }, data: { vault: { decrement: price } } });
  if (r.count === 0) throw new HttpError(409, `La bóveda no alcanza: el H.O. cuesta ${price}`);
  const h = await tx.hideout.create({ data: { guildId: guild.id, mapCell: c, level: 1 } });
  await tx.guildPayment.create({ data: { guildId: guild.id, kind: 'TRIBUTE', amount: -price } });
  await audit({ actorId, action: 'guild.hideout.place', entityType: 'Guild', entityId: guild.id, source, after: { cell: c } }, tx);
  return { hideoutId: h.id, cell: c, level: 1, paid: price };
}

async function upgradeHideout(tx, { userId, guildId, actorId, source }) {
  const guild = await loadGuild(tx, guildId);
  await officerOf(tx, userId, guild.id);
  const h = await hideoutFor(tx, guild.id);
  if (!h) throw new HttpError(404, 'El gremio todavía no tiene H.O.');
  const from = h.storedLevel;
  if (from >= cfg.hideout.maxLevel) throw new HttpError(409, 'El H.O. ya está al máximo');
  const to = from + 1;
  if (to === cfg.hideout.maxLevel) {
    if (!G.canReachSix(h.patrons)) throw new HttpError(409, `El nivel 6 se abre con ${G.tier(6).requiredPatrons} miembros con plan Esmeralda o superior (hoy ${h.patrons})`);
    await tx.hideout.update({ where: { id: h.id }, data: { level: 6 } });
    return { level: 6, paid: 0 };
  }
  const price = G.upgradeCost(from);
  const r = await tx.guild.updateMany({ where: { id: guild.id, vault: { gte: price } }, data: { vault: { decrement: price } } });
  if (r.count === 0) throw new HttpError(409, `La bóveda no alcanza: subir al nivel ${to} cuesta ${price}`);
  await tx.hideout.update({ where: { id: h.id }, data: { level: to } });
  await tx.guildPayment.create({ data: { guildId: guild.id, kind: 'TRIBUTE', amount: -price } });
  await audit({ actorId, action: 'guild.hideout.upgrade', entityType: 'Guild', entityId: guild.id, source, after: { from, to, price } }, tx);
  return { level: to, paid: price, revealed: to >= cfg.hideout.revealLevel };
}

/**
 * Mapa de cuadros. A los demás solo se les muestran los H.O. de nivel 5 o más (y el cuadro de su propio gremio).
 * Los cuadros que no se pueden usar (mar y ciudades) se marcan como bloqueados; los H.O. ocultos no aparecen en absoluto.
 */
async function mapView(tx, { userId = null } = {}) {
  const hideouts = await tx.hideout.findMany({ include: { guild: true } });
  let mine = null;
  if (userId) {
    const m = await tx.guildMember.findFirst({ where: { character: { ownerId: userId } } });
    mine = m?.guildId || null;
  }
  const guildLevels = new Map();
  const out = [];
  for (const h of hideouts) {
    const eff = await hideoutFor(tx, h.guildId);
    guildLevels.set(h.id, eff.level);
    const own = mine && h.guildId === mine;
    if (!own && !G.isRevealed({ level: eff.level })) continue;
    out.push({ cell: h.mapCell, level: eff.level, own: !!own, guild: { id: h.guild.id, name: h.guild.name, banner: h.guild.banner }, hideoutId: h.id, shielded: !!(h.shieldUntil && h.shieldUntil > new Date()) });
  }
  const blocked = G.allCells().filter((c) => G.terrainProblem(c));
  return { cols: cfg.map.cols.split(''), rows: cfg.map.rows, blocked, hideouts: out, revealLevel: cfg.hideout.revealLevel };
}

// ───────── Guerra ─────────

async function declareWar(tx, { userId, guildId, defenderHideoutId, generalId, participantIds, formation = {}, actorId, source, now = new Date() }) {
  const guild = await loadGuild(tx, guildId);
  const me = await officerOf(tx, userId, guild.id);
  const mine = await hideoutFor(tx, guild.id);
  if (!mine) throw new HttpError(409, 'Para ir a la guerra el gremio necesita su propio H.O.');
  if (!G.tier(mine.level).unlocksWars) throw new HttpError(409, 'El H.O. tiene que ser nivel 2 o más para ir a la guerra');
  const members = await tx.guildMember.findMany({ where: { guildId: guild.id }, include: { character: true } });
  if (members.length < cfg.war.minGuildMembersToDeclare) throw new HttpError(409, `El gremio necesita al menos ${cfg.war.minGuildMembersToDeclare} miembros`);

  const target = await tx.hideout.findUnique({ where: { id: String(defenderHideoutId || '') }, include: { guild: true } });
  const eff = target && await hideoutFor(tx, target.guildId);
  // Un H.O. oculto no se puede atacar: no se sabe que existe.
  if (!target || !G.isRevealed(eff)) throw new HttpError(404, 'Ese H.O. no está a la vista');
  if (target.guildId === guild.id) throw new HttpError(400, 'No podés atacar a tu propio gremio');
  if (target.shieldUntil && target.shieldUntil > now) throw new HttpError(409, 'Ese H.O. está protegido por ahora');

  const ids = Array.isArray(participantIds) ? [...new Set(participantIds.map(String))] : [];
  if (!ids.length || ids.length > cfg.war.maxParticipants) throw new HttpError(400, `Entran de 1 a ${cfg.war.maxParticipants} personajes`);
  const byId = new Map(members.map((m) => [m.characterId, m.character]));
  if (ids.some((id) => !byId.has(id))) throw new HttpError(400, 'Todos los que van tienen que ser del gremio');
  const general = String(generalId || me.characterId);
  if (!ids.includes(general)) throw new HttpError(400, 'El general tiene que estar entre los que van');

  const wk = G.weekKey(now);
  if (await tx.guildWar.findFirst({ where: { attackerGuildId: guild.id, weekKey: wk, status: { not: 'CANCELLED' } } })) throw new HttpError(409, 'El gremio ya declaró una guerra esta semana');

  const seed = crypto.randomBytes(12).toString('hex');
  const units = await tx.hideoutUnit.findMany({ where: { hideoutId: target.id } });
  const defGuild = await tx.guild.findUnique({ where: { id: target.guildId } });
  const result = G.resolveWar({ seed, participants: ids.map((id) => byId.get(id)), hideout: { level: eff.level }, units, defenderVault: defGuild.vault });

  const war = await tx.guildWar.create({
    data: {
      attackerGuildId: guild.id, defenderHideoutId: target.id, generalId: general, participants: ids, formation, weekKey: wk,
      status: 'RESOLVED', outcome: result.outcome, log: result, seed, resolvedAt: now
    }
  });
  await tx.hideout.update({ where: { id: target.id }, data: { shieldUntil: new Date(now.getTime() + cfg.war.shieldHours * 3600000) } });
  if (result.loot > 0) {
    await tx.guild.update({ where: { id: target.guildId }, data: { vault: { decrement: result.loot } } });
    await tx.guild.update({ where: { id: guild.id }, data: { vault: { increment: result.loot } } });
  }
  await audit({ actorId, action: 'guild.war', entityType: 'GuildWar', entityId: war.id, source, after: { attacker: guild.id, defender: target.guildId, outcome: result.outcome, loot: result.loot } }, tx);
  return { warId: war.id, outcome: result.outcome, rounds: result.rounds, loot: result.loot, attacker: guild.name, defender: target.guild.name, seed };
}

// ───────── Lectura ─────────

async function myGuild(tx, userId) {
  const memberships = await tx.guildMember.findMany({ where: { character: { ownerId: userId } }, include: { character: true, guild: true } });
  const characters = await tx.character.findMany({ where: { ownerId: userId, mode: 'CRIPTA', status: 'APROBADO' }, select: { id: true, name: true, shortId: true, level: true, guildMember: { select: { guildId: true, rank: true } } } });
  const invites = await tx.guildInvite.findMany({ where: { character: { ownerId: userId }, expiresAt: { gt: new Date() } }, include: { guild: { select: { id: true, name: true, banner: true } }, character: { select: { id: true, name: true } } } });
  const base = { characters, invites: invites.map((i) => ({ id: i.id, rank: i.rank, expiresAt: i.expiresAt, guild: i.guild, character: i.character })), config: publicConfig() };
  const m = memberships[0];
  if (!m) return { ...base, guild: null };
  const guild = m.guild;
  const members = await tx.guildMember.findMany({ where: { guildId: guild.id }, include: { character: { select: { id: true, name: true, level: true, pantheonTitle: true, pantheonUntil: true } } }, orderBy: { joinedAt: 'asc' } });
  const pending = await tx.guildInvite.findMany({ where: { guildId: guild.id, expiresAt: { gt: new Date() } }, include: { character: { select: { id: true, name: true } } } });
  const h = await hideoutFor(tx, guild.id);
  const wars = await tx.guildWar.findMany({ where: { OR: [{ attackerGuildId: guild.id }, ...(h ? [{ defenderHideoutId: h.id }] : [])] }, orderBy: { createdAt: 'desc' }, take: 10 });
  const mine = memberships.map((x) => ({ characterId: x.characterId, rank: x.rank }));
  const officer = mine.some((x) => G.isOfficer(x.rank));
  return {
    ...base,
    guild: {
      id: guild.id, name: guild.name, banner: guild.banner, ideals: guild.ideals, vault: guild.vault, maxMembers: guild.maxMembers, myRanks: mine, canManage: officer,
      members: members.map((x) => ({ characterId: x.characterId, name: x.character.name, level: x.character.level, rank: x.rank, patron: pantheon.isActive(x.character) && pantheon.PLANS[x.character.pantheonTitle].rank >= cfg.hideout.patronRank })),
      pendingInvites: pending.map((p) => ({ id: p.id, rank: p.rank, character: p.character, expiresAt: p.expiresAt })),
      hideout: h && { cell: h.mapCell, level: h.level, storedLevel: h.storedLevel, patrons: h.patrons, revealed: G.isRevealed(h), shieldUntil: h.shieldUntil, nextUpgrade: h.storedLevel >= cfg.hideout.maxLevel ? null : (h.storedLevel + 1 === cfg.hideout.maxLevel ? { level: 6, price: 0, needsPatrons: G.tier(6).requiredPatrons } : { level: h.storedLevel + 1, price: G.upgradeCost(h.storedLevel) }), tier: G.tier(h.level) },
      wars: wars.map((w) => ({ id: w.id, outcome: w.outcome, weekKey: w.weekKey, createdAt: w.createdAt, attacker: w.attackerGuildId === guild.id, loot: w.log?.loot || 0, rounds: w.log?.rounds || [] }))
    }
  };
}

function publicConfig() {
  return {
    createCost: cfg.createCost, maxMembers: cfg.maxMembers, banner: G.bannerOptions(), bannerChangeCost: cfg.banner.changeCost,
    hideout: { revealLevel: cfg.hideout.revealLevel, maxLevel: cfg.hideout.maxLevel, placeCost: G.tier(1).price, tiers: cfg.hideout.tiers },
    map: { cols: cfg.map.cols.split(''), rows: cfg.map.rows }, war: { maxParticipants: cfg.war.maxParticipants, minGuildMembers: cfg.war.minGuildMembersToDeclare, shieldHours: cfg.war.shieldHours }
  };
}

module.exports = {
  createGuild, invite, acceptInvite, declineInvite, removeMember, setRole, updateBanner, contribute,
  placeHideout, upgradeHideout, mapView, declareWar, myGuild, publicConfig, hideoutFor, patronCount
};
