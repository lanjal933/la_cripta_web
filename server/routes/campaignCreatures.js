// Mesa virtual · Etapa 5: herramientas del DM.
// Biblioteca de criaturas (SRD + propias de la campaña), sesiones de juego y notas privadas del DM.
// Todo es solo para el DM (y co-DM); el jugador no ve fichas de criaturas ni notas.
'use strict';

const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const F = require('../lib/creatures/format');
const L = require('../lib/creatures/library');
const { HttpError } = require('../lib/httpError');
const ROLES = require('../lib/roles');
const V = require('../lib/creatures/versions');

const REF_RE = /^(srd|cripta|db):([a-zA-Z0-9_-]{1,60})$/;

module.exports = function mountCreatures(router, h) {
  const { handle, access, str, tableChanged } = h;

  /** DMs de la campaña: sus criaturas compartidas se pueden usar acá. */
  async function dmIds(c) {
    const co = await prisma.campaignMember.findMany({ where: { campaignId: c.id, status: 'ACTIVO', role: { in: ['DM', 'CO_DM'] } }, select: { userId: true } });
    return [...new Set([c.dmId, ...co.map((m) => m.userId)])];
  }
  // De la campaña, compartidas por sus DMs y la biblioteca global de Cripta20 (sin campaña)
  const rowsWhere = async (c) => ({ deletedAt: null, OR: [{ campaignId: c.id }, { shared: true, authorId: { in: await dmIds(c) } }, { campaignId: null, review: 'APPROVED' }, { bookEntries: { some: { book: { status: 'ACTIVE', deletedAt: null, campaigns: { some: { campaignId: c.id } } } } } }] });
  const ROW_INCLUDE = { author: { select: { username: true } }, sourceRef: true, bookEntries: { select: { bookId: true } } };

  /** Resuelve una referencia de la biblioteca a su ficha completa (o 404). */
  async function resolve(c, ref) {
    const m = REF_RE.exec(String(ref || ''));
    if (!m) throw new HttpError(400, 'Referencia de criatura inválida.');
    if (m[1] !== 'db') {
      const e = L.BY_REF.get(ref);
      if (!e) throw new HttpError(404, 'Esa criatura no está en el bestiario.');
      return e;
    }
    const row = await prisma.creature.findFirst({ where: { id: m[2], ...(await rowsWhere(c)) }, include: ROW_INCLUDE });
    if (!row) throw new HttpError(404, 'Esa criatura no está en la biblioteca de la campaña.');
    return { ...L.fromRow(row, c.id), row };
  }

  // ─────────────── Biblioteca de criaturas ───────────────

  router.get('/:ref/creatures', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const f = L.cleanFilters(req.query);
    const rows = await prisma.creature.findMany({ where: await rowsWhere(ctx.c), include: ROW_INCLUDE, orderBy: { name: 'asc' }, take: 500 });
    const enabled = await require('../lib/contentBooks').enabledBookIds();
    const builtin = L.BUILTIN.filter((e) => require('../lib/sheet/books').allowed('creature', e.ref, enabled));
    const all = [...rows.map((r) => L.fromRow(r, ctx.c.id)), ...builtin];
    const items = all.filter((e) => L.matches(e, f)).sort(L.sortEntries);
    res.json({
      items: items.map(L.listItem), total: all.length,
      filters: { types: F.TYPES, sizes: F.SIZES, environments: F.ENVIRONMENTS, crs: Object.keys(F.XP_BY_CR) },
      attribution: L.SRD_ATTRIBUTION, can: ROLES.capabilities(req.user)
    });
  }));

  router.get('/:ref/creatures/:cref', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const e = await resolve(ctx.c, req.params.cref);
    const { row, ...entry } = e;
    res.json({ ...entry, can: ROLES.capabilities(req.user), speedText: F.speedText(e.data.speed), initMod: F.mod(e.data.abilities.des), skillsInfo: F.SKILLS, abilitiesInfo: F.ABILITIES, environmentsInfo: F.ENVIRONMENTS });
  }));

  function cleanSheet(body) {
    const { data, errors } = F.normalize(body?.data);
    if (errors.length) throw new HttpError(400, errors[0], { errors });
    return data;
  }

  router.post('/:ref/creatures', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    ROLES.requireAdvanced(req.user);
    const data = cleanSheet(req.body);
    const row = await prisma.$transaction(async (tx) => {
      const r = await tx.creature.create({ data: { ...L.columnsOf(data), data, campaignId: ctx.c.id, authorId: req.user.id, shared: !!req.body?.shared, source: 'Propia', license: null } });
      await V.recordInitial(tx, r, req.user.id);
      await audit({ actorId: req.user.id, action: 'campaign.creature.create', entityType: 'Creature', entityId: r.id, source: 'WEB', campaignRef: ctx.c.id, after: { name: r.name, cr: r.cr } }, tx);
      return r;
    });
    res.status(201).json({ ref: `db:${row.id}` });
  }));

  // Duplicar: una copia propia de la campaña, que se puede modificar sin tocar la plantilla.
  router.post('/:ref/creatures/:cref/duplicate', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    ROLES.requireAdvanced(req.user);
    const src = await resolve(ctx.c, req.params.cref);
    const name = str(req.body?.name, 80) || `${src.data.name} (copia)`;
    const data = cleanSheet({ data: { ...src.data, name } });
    const row = await prisma.$transaction(async (tx) => {
      const r = await tx.creature.create({
        data: {
          ...L.columnsOf(data), data, campaignId: ctx.c.id, authorId: req.user.id, shared: false,
          source: src.origin === 'srd' ? 'SRD 5.1 (adaptada)' : src.origin === 'cripta' || src.origin === 'global' ? 'La Cripta (adaptada)' : src.source,
          license: src.license, basedOn: src.basedOn && src.ref.startsWith('db:') ? src.basedOn : src.ref,
          sourceId: src.row?.sourceId || null
        }
      });
      await V.recordInitial(tx, r, req.user.id, `Duplicada de ${src.data.name}`);
      await audit({ actorId: req.user.id, action: 'campaign.creature.duplicate', entityType: 'Creature', entityId: r.id, source: 'WEB', campaignRef: ctx.c.id, after: { name: r.name, from: src.ref } }, tx);
      return r;
    });
    res.status(201).json({ ref: `db:${row.id}` });
  }));

  async function ownRow(ctx, cref) {
    const m = REF_RE.exec(String(cref || ''));
    if (!m || m[1] !== 'db') throw new HttpError(400, 'Solo se modifican las criaturas propias. Duplicala primero.');
    const row = await prisma.creature.findFirst({ where: { id: m[2], deletedAt: null } });
    if (!row) throw new HttpError(404, 'Criatura no encontrada.');
    if (row.campaignId !== ctx.c.id) throw new HttpError(403, row.campaignId ? 'Esa criatura es de otra campaña: duplicala para cambiarla acá.' : 'Es de la biblioteca global de Cripta20: duplicala para cambiarla acá.');
    return row;
  }

  router.patch('/:ref/creatures/:cref', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    ROLES.requireAdvanced(req.user);
    const row = await ownRow(ctx, req.params.cref);
    const upd = {};
    if (req.body?.data !== undefined) { const data = cleanSheet(req.body); Object.assign(upd, L.columnsOf(data), { data }); }
    if (req.body?.shared !== undefined) upd.shared = !!req.body.shared;
    if (!Object.keys(upd).length) throw new HttpError(400, 'No hay cambios para guardar.');
    await prisma.$transaction(async (tx) => {
      if (upd.data) upd.version = await V.recordVersion(tx, row, upd.data, req.user.id, str(req.body?.note, 200) || null);
      await tx.creature.update({ where: { id: row.id }, data: upd });
      await audit({ actorId: req.user.id, action: 'campaign.creature.update', entityType: 'Creature', entityId: row.id, source: 'WEB', campaignRef: ctx.c.id, before: { name: row.name, cr: row.cr, shared: row.shared }, after: { name: upd.name ?? row.name, cr: upd.cr ?? row.cr, shared: upd.shared ?? row.shared } }, tx);
    });
    res.json({ ref: `db:${row.id}` });
  }));

  // Historial de cambios de una criatura de la campaña, y volver a una versión anterior
  router.get('/:ref/creatures/:cref/versions', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const row = await ownRow(ctx, req.params.cref);
    res.json({ current: row.version, versions: await V.list(prisma, row.id) });
  }));

  router.post('/:ref/creatures/:cref/versions/:v/restore', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    ROLES.requireAdvanced(req.user);
    const row = await ownRow(ctx, req.params.cref);
    const old = await prisma.creatureVersion.findUnique({ where: { creatureId_version: { creatureId: row.id, version: Number(req.params.v) || 0 } } });
    if (!old) throw new HttpError(404, 'Esa versión no existe.');
    const data = cleanSheet({ data: old.data });
    await prisma.$transaction(async (tx) => {
      const version = await V.recordVersion(tx, row, data, req.user.id, `Restaurada la versión ${old.version}`);
      await tx.creature.update({ where: { id: row.id }, data: { ...L.columnsOf(data), data, version } });
      await audit({ actorId: req.user.id, action: 'campaign.creature.restore', entityType: 'Creature', entityId: row.id, source: 'WEB', campaignRef: ctx.c.id, before: { version: row.version, name: row.name }, after: { version, from: old.version, name: data.name } }, tx);
    });
    res.json({ ref: `db:${row.id}` });
  }));

  router.delete('/:ref/creatures/:cref', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    ROLES.requireAdvanced(req.user);
    const row = await ownRow(ctx, req.params.cref);
    await prisma.$transaction(async (tx) => {
      await tx.creature.update({ where: { id: row.id }, data: { deletedAt: new Date() } });
      await audit({ actorId: req.user.id, action: 'campaign.creature.delete', entityType: 'Creature', entityId: row.id, source: 'WEB', campaignRef: ctx.c.id, before: { name: row.name } }, tx);
    });
    res.status(204).end();
  }));

  // ─────────────── Sesiones de juego ───────────────

  const presentSession = (s) => s && ({ id: s.id, number: s.number, startedAt: s.startedAt, endedAt: s.endedAt, summary: s.summary, startedBy: s.startedBy?.username });

  /** Lo que muestra el Home: sesión abierta, cantidad jugada y la última. */
  async function sessionsInfo(c) {
    const [open, held, last] = await Promise.all([
      prisma.gameSession.findFirst({ where: { campaignId: c.id, endedAt: null }, include: { startedBy: { select: { username: true } } } }),
      prisma.gameSession.count({ where: { campaignId: c.id, endedAt: { not: null } } }),
      prisma.gameSession.findFirst({ where: { campaignId: c.id, endedAt: { not: null } }, orderBy: { number: 'desc' }, include: { startedBy: { select: { username: true } } } })
    ]);
    return { current: presentSession(open), held, last: presentSession(last) };
  }

  router.get('/:ref/sessions', handle(async (req, res) => {
    const ctx = await access(req);
    const rows = await prisma.gameSession.findMany({ where: { campaignId: ctx.c.id }, orderBy: { number: 'desc' }, take: 100, include: { startedBy: { select: { username: true } } } });
    res.json({ ...(await sessionsInfo(ctx.c)), sessions: rows.map(presentSession) });
  }));

  router.post('/:ref/sessions/start', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const s = await prisma.$transaction(async (tx) => {
      if (await tx.gameSession.findFirst({ where: { campaignId: ctx.c.id, endedAt: null } })) throw new HttpError(409, 'Ya hay una sesión en curso.');
      const n = (await tx.gameSession.aggregate({ where: { campaignId: ctx.c.id }, _max: { number: true } }))._max.number || 0;
      const row = await tx.gameSession.create({ data: { campaignId: ctx.c.id, number: n + 1, startedById: req.user.id } });
      await audit({ actorId: req.user.id, action: 'campaign.session.start', entityType: 'GameSession', entityId: row.id, source: 'WEB', campaignRef: ctx.c.id, after: { number: row.number } }, tx);
      return row;
    });
    tableChanged(req, ctx.c, { session: 'start' });
    res.status(201).json(await sessionsInfo(ctx.c));
  }));

  router.post('/:ref/sessions/end', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const summary = str(req.body?.summary, 2000) || null;
    await prisma.$transaction(async (tx) => {
      const open = await tx.gameSession.findFirst({ where: { campaignId: ctx.c.id, endedAt: null } });
      if (!open) throw new HttpError(409, 'No hay una sesión en curso.');
      await tx.gameSession.update({ where: { id: open.id }, data: { endedAt: new Date(), summary } });
      await audit({ actorId: req.user.id, action: 'campaign.session.end', entityType: 'GameSession', entityId: open.id, source: 'WEB', campaignRef: ctx.c.id, after: { number: open.number } }, tx);
    });
    tableChanged(req, ctx.c, { session: 'end' });
    res.json(await sessionsInfo(ctx.c));
  }));

  // ─────────────── Notas privadas del DM ───────────────

  const presentNote = (n) => ({ id: n.id, title: n.title, body: n.body, pinned: n.pinned, author: n.author?.username, createdAt: n.createdAt, updatedAt: n.updatedAt });
  function cleanNote(b, partial) {
    const out = {}, errors = [];
    if (!partial || b?.title !== undefined) { out.title = str(b?.title, 120); if (out.title.length < 2) errors.push('La nota necesita un título.'); }
    if (!partial || b?.body !== undefined) { out.body = str(b?.body, 10000); if (!out.body) errors.push('La nota está vacía.'); }
    if (b?.pinned !== undefined) out.pinned = !!b.pinned;
    if (errors.length) throw new HttpError(400, errors[0], { errors });
    return out;
  }

  router.get('/:ref/dm-notes', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const rows = await prisma.dmNote.findMany({ where: { campaignId: ctx.c.id, deletedAt: null }, include: { author: { select: { username: true } } }, orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }], take: 200 });
    res.json(rows.map(presentNote));
  }));

  router.post('/:ref/dm-notes', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const data = cleanNote(req.body, false);
    const row = await prisma.$transaction(async (tx) => {
      const n = await tx.dmNote.create({ data: { ...data, campaignId: ctx.c.id, authorId: req.user.id }, include: { author: { select: { username: true } } } });
      // El contenido no va al AuditLog: solo queda que existe.
      await audit({ actorId: req.user.id, action: 'campaign.dmnote.create', entityType: 'DmNote', entityId: n.id, source: 'WEB', campaignRef: ctx.c.id }, tx);
      return n;
    });
    res.status(201).json(presentNote(row));
  }));

  async function noteOf(ctx, id) {
    const n = await prisma.dmNote.findFirst({ where: { id: String(id), campaignId: ctx.c.id, deletedAt: null } });
    if (!n) throw new HttpError(404, 'Nota no encontrada.');
    return n;
  }

  router.patch('/:ref/dm-notes/:id', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const n = await noteOf(ctx, req.params.id);
    const data = cleanNote(req.body, true);
    const row = await prisma.$transaction(async (tx) => {
      const r = await tx.dmNote.update({ where: { id: n.id }, data, include: { author: { select: { username: true } } } });
      await audit({ actorId: req.user.id, action: 'campaign.dmnote.update', entityType: 'DmNote', entityId: n.id, source: 'WEB', campaignRef: ctx.c.id }, tx);
      return r;
    });
    res.json(presentNote(row));
  }));

  router.delete('/:ref/dm-notes/:id', handle(async (req, res) => {
    const ctx = await access(req, 'dm');
    const n = await noteOf(ctx, req.params.id);
    await prisma.$transaction(async (tx) => {
      await tx.dmNote.update({ where: { id: n.id }, data: { deletedAt: new Date() } });
      await audit({ actorId: req.user.id, action: 'campaign.dmnote.delete', entityType: 'DmNote', entityId: n.id, source: 'WEB', campaignRef: ctx.c.id }, tx);
    });
    res.status(204).end();
  }));

  return { resolve, sessionsInfo };
};
