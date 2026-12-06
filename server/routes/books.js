// Etapa 8 · Libros: cada DM arma los suyos (capítulos y criaturas), los comparte por enlace
// y los suma a campañas. Privados por defecto; ADMIN puede retirarlos. No importa nada desde enlaces.
'use strict';

const express = require('express');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { auth } = require('../middleware/auth');
const { audit } = require('../lib/audit');
const { HttpError } = require('../lib/httpError');
const rules = require('../lib/characterRules');
const ROLES = require('../lib/roles');
const L = require('../lib/creatures/library');
const F = require('../lib/creatures/format');
const V = require('../lib/creatures/versions');
const B = require('../lib/books');
const BE = require('../lib/bookEntries');
const CF = require('../lib/contentForms');

const handle = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    next(e);
  }
};
const LIVE = { status: 'ACTIVE', deletedAt: null };
const COUNTS = { owner: { select: { username: true } }, _count: { select: { sections: true, creatures: true, campaigns: true, entries: true } } };
const FULL = { ...COUNTS, sections: { orderBy: { order: 'asc' } }, creatures: { include: { creature: true } }, entries: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] } };

const router = express.Router();
router.use(auth);

async function mine(req) {
  const b = await prisma.book.findFirst({ where: { id: String(req.params.id), deletedAt: null }, include: FULL });
  if (!b || (b.ownerId !== req.user.id && !rules.atLeast(req.user, 'ADMIN'))) throw new HttpError(404, 'Libro no encontrado.');
  return b;
}
const log = (req, action, b, extra = {}, tx) => audit({ actorId: req.user.id, action, entityType: 'Book', entityId: b.id, source: 'WEB', ...extra }, tx);

router.get('/', handle(async (req, res) => {
  const rows = await prisma.book.findMany({ where: { ownerId: req.user.id, deletedAt: null }, include: COUNTS, orderBy: { updatedAt: 'desc' } });
  // Fichas propias que se pueden copiar a un libro
  const own = await prisma.creature.findMany({ where: { authorId: req.user.id, deletedAt: null, bookEntries: { none: {} } }, select: { id: true, name: true, cr: true }, orderBy: { name: 'asc' }, take: 300 });
  res.json({
    books: rows.map(B.summary), can: ROLES.capabilities(req.user),
    creatureOptions: [...own.map((c) => ({ ref: `db:${c.id}`, name: c.name, cr: c.cr, mine: true })), ...L.BUILTIN.map((e) => ({ ref: e.ref, name: e.data.name, cr: e.data.cr }))]
  });
}));

router.post('/', handle(async (req, res) => {
  ROLES.requireContentTools(req.user);
  const data = B.cleanBook(req.body);
  if (await prisma.book.count({ where: { ownerId: req.user.id, deletedAt: null } }) >= B.MAX_BOOKS) throw new HttpError(400, `Llegaste al máximo de ${B.MAX_BOOKS} libros.`);
  const b = await prisma.book.create({ data: { ...data, ownerId: req.user.id } });
  await log(req, 'book.create', b, { after: { title: b.title } });
  res.status(201).json({ id: b.id });
}));

// Vista previa de un enlace compartido (antes de sumarlo a una campaña)
router.get('/shared/:code', handle(async (req, res) => {
  const b = await prisma.book.findFirst({ where: { shareCode: String(req.params.code), ...LIVE }, include: COUNTS });
  if (!b) throw new HttpError(404, 'Ese enlace ya no está disponible.');
  const { id, shareCode, ...pub } = B.summary(b);
  res.json(pub);
}));

router.get('/:id', handle(async (req, res) => res.json(B.detail(await mine(req), true))));

router.patch('/:id', handle(async (req, res) => {
  ROLES.requireContentTools(req.user);
  const b = await mine(req);
  const data = B.cleanBook(req.body, true);
  await prisma.book.update({ where: { id: b.id }, data });
  await log(req, 'book.update', b, { after: data });
  res.json({ ok: true });
}));

router.delete('/:id', handle(async (req, res) => {
  const b = await mine(req);
  await prisma.$transaction(async (tx) => {
    await tx.creature.updateMany({ where: { id: { in: b.creatures.map((c) => c.creatureId) } }, data: { deletedAt: new Date() } });
    await tx.campaignBook.deleteMany({ where: { bookId: b.id } });
    await tx.book.update({ where: { id: b.id }, data: { deletedAt: new Date(), shareCode: null } });
    await log(req, 'book.delete', b, { before: { title: b.title } }, tx);
  });
  res.json({ ok: true });
}));

router.put('/:id/sections', handle(async (req, res) => {
  ROLES.requireContentTools(req.user);
  const b = await mine(req);
  const sections = B.cleanSections(req.body?.sections);
  await prisma.$transaction(async (tx) => {
    await tx.bookSection.deleteMany({ where: { bookId: b.id } });
    if (sections.length) await tx.bookSection.createMany({ data: sections.map((s) => ({ ...s, bookId: b.id })) });
    await tx.book.update({ where: { id: b.id }, data: { updatedAt: new Date() } });
    await log(req, 'book.sections', b, { after: { count: sections.length } }, tx);
  });
  res.json({ ok: true });
}));

// Agregar una criatura: se guarda una copia que pertenece al libro (solo bestiario incluido o fichas propias)
router.post('/:id/creatures', handle(async (req, res) => {
  ROLES.requireContentTools(req.user);
  const b = await mine(req);
  if (b.creatures.length >= B.MAX_CREATURES) throw new HttpError(400, `Un libro admite hasta ${B.MAX_CREATURES} criaturas.`);
  const ref = String(req.body?.ref || '');
  let src = L.BY_REF.get(ref);
  if (!src && ref.startsWith('db:')) {
    const row = await prisma.creature.findFirst({ where: { id: ref.slice(3), authorId: req.user.id, deletedAt: null }, include: { sourceRef: true } });
    if (row) src = { ...L.fromRow(row, row.campaignId), row };
  }
  if (!src) throw new HttpError(404, 'Esa criatura no está disponible para copiar.');
  const { data, errors } = F.normalize(src.data);
  if (errors.length) throw new HttpError(400, errors[0], { errors });
  const row = await prisma.$transaction(async (tx) => {
    const r = await tx.creature.create({
      data: {
        ...L.columnsOf(data), data, campaignId: null, authorId: req.user.id, shared: false, review: 'PENDING',
        source: src.origin === 'srd' ? 'SRD 5.1' : src.source || 'Propia', license: src.license || null, basedOn: src.row?.basedOn || ref,
        sourceId: src.row?.sourceId || null, bookEntries: { create: { bookId: b.id } }
      }
    });
    await V.recordInitial(tx, r, req.user.id, `Copiada al libro «${b.title}»`);
    await log(req, 'book.creature.add', b, { after: { name: r.name } }, tx);
    return r;
  });
  res.status(201).json({ ref: `db:${row.id}` });
}));

router.delete('/:id/creatures/:cid', handle(async (req, res) => {
  ROLES.requireContentTools(req.user);
  const b = await mine(req);
  const entry = b.creatures.find((c) => c.creatureId === req.params.cid);
  if (!entry) throw new HttpError(404, 'Esa criatura no está en el libro.');
  await prisma.$transaction(async (tx) => {
    await tx.creature.update({ where: { id: entry.creatureId }, data: { deletedAt: new Date() } });
    await tx.bookCreature.delete({ where: { bookId_creatureId: { bookId: b.id, creatureId: entry.creatureId } } });
    await log(req, 'book.creature.remove', b, { before: { name: entry.creature.name } }, tx);
  });
  res.json({ ok: true });
}));

// ─────────────── Contenido de reglas: rasgos, objetos, razas, subrazas, clases y subclases ───────────────
router.post('/:id/entries', handle(async (req, res) => {
  ROLES.requireContentTools(req.user);
  const b = await mine(req);
  if (b.entries.length >= BE.MAX_ENTRIES) throw new HttpError(400, `Un libro admite hasta ${BE.MAX_ENTRIES} entradas.`);
  const kind = String(req.body?.kind || '');
  const e = await prisma.$transaction((tx) => BE.save(tx, b, kind, req.body, null));
  await log(req, 'book.entry.add', b, { after: { kind, name: e.name } });
  res.status(201).json(BE.present(e));
}));

router.patch('/:id/entries/:eid', handle(async (req, res) => {
  ROLES.requireContentTools(req.user);
  const b = await mine(req);
  const before = b.entries.find((x) => x.id === String(req.params.eid));
  if (!before) throw new HttpError(404, 'Esa entrada no está en el libro.');
  const e = await prisma.$transaction((tx) => BE.save(tx, b, before.kind, { name: before.name, ...before.data, ...req.body }, before));
  await log(req, 'book.entry.update', b, { before: { name: before.name }, after: { name: e.name } });
  res.json(BE.present(e));
}));

router.delete('/:id/entries/:eid', handle(async (req, res) => {
  ROLES.requireContentTools(req.user);
  const b = await mine(req);
  const before = b.entries.find((x) => x.id === String(req.params.eid));
  if (!before) throw new HttpError(404, 'Esa entrada no está en el libro.');
  // Sus rasgos y conjuros propios se van con él; los demás grupos dejan de repartir lo que se borra
  const gone = new Set([before.id, ...b.entries.filter((x) => x.data?.owner === before.id).map((x) => x.id)]);
  await prisma.$transaction(async (tx) => {
    await tx.bookEntry.deleteMany({ where: { id: { in: [...gone] } } });
    for (const g of b.entries.filter((x) => !gone.has(x.id) && BE.GROUPS.includes(x.kind) && (x.data?.grants || []).some((r) => gone.has(r.entry)))) {
      await tx.bookEntry.update({ where: { id: g.id }, data: { data: { ...g.data, grants: g.data.grants.filter((r) => !gone.has(r.entry)) } } });
    }
    await log(req, 'book.entry.remove', b, { before: { kind: before.kind, name: before.name } }, tx);
  });
  res.json({ ok: true });
}));

router.post('/:id/share', handle(async (req, res) => {
  const b = await mine(req);
  if (b.status !== 'ACTIVE') throw new HttpError(409, 'El libro está retirado: no se puede compartir.');
  const shareCode = crypto.randomBytes(12).toString('base64url');
  await prisma.book.update({ where: { id: b.id }, data: { shareCode } });
  await log(req, 'book.share', b);
  res.json({ shareCode });
}));

router.delete('/:id/share', handle(async (req, res) => {
  const b = await mine(req);
  await prisma.book.update({ where: { id: b.id }, data: { shareCode: null } });
  await log(req, 'book.unshare', b);
  res.json({ ok: true });
}));

/** Rutas /api/campaigns/:ref/books */
router.mountCampaign = (r, h) => {
  const linked = async (ctx, bookId) => {
    const l = await prisma.campaignBook.findFirst({ where: { campaignId: ctx.c.id, bookId: String(bookId), book: LIVE, ...(ctx.isDm ? {} : { visibleToPlayers: true }) }, include: { book: { include: FULL } } });
    if (!l) throw new HttpError(404, 'Ese libro no está en la campaña.');
    return l;
  };
  const clog = (req, ctx, action, b, after) => audit({ actorId: req.user.id, action, entityType: 'Book', entityId: b.id, source: 'WEB', campaignRef: ctx.c.id, after });

  r.get('/:ref/books', h.handle(async (req, res) => {
    const ctx = await h.access(req);
    const rows = await prisma.campaignBook.findMany({ where: { campaignId: ctx.c.id, book: LIVE, ...(ctx.isDm ? {} : { visibleToPlayers: true }) }, include: { book: { include: COUNTS } }, orderBy: { createdAt: 'asc' } });
    res.json({ isDm: ctx.isDm, campaign: ctx.c.name, books: rows.map((l) => { const { shareCode, ...s } = B.summary(l.book); return { ...s, visibleToPlayers: l.visibleToPlayers }; }) });
  }));

  r.get('/:ref/books/:bookId', h.handle(async (req, res) => {
    const ctx = await h.access(req);
    const l = await linked(ctx, req.params.bookId);
    res.json(B.detail(l.book, ctx.isDm));
  }));

  r.post('/:ref/books', h.handle(async (req, res) => {
    const ctx = await h.access(req, 'dm');
    const code = String(req.body?.code || '');
    const b = await prisma.book.findFirst({ where: { ...LIVE, ...(code ? { shareCode: code } : { id: String(req.body?.bookId || ''), ownerId: req.user.id }) } });
    if (!b) throw new HttpError(404, code ? 'Ese enlace ya no está disponible.' : 'Libro no encontrado.');
    if (await prisma.campaignBook.findUnique({ where: { campaignId_bookId: { campaignId: ctx.c.id, bookId: b.id } } })) throw new HttpError(409, 'Ese libro ya está en la campaña.');
    await prisma.campaignBook.create({ data: { campaignId: ctx.c.id, bookId: b.id, addedById: req.user.id } });
    await clog(req, ctx, 'campaign.book.add', b, { title: b.title });
    res.status(201).json({ id: b.id });
  }));

  r.patch('/:ref/books/:bookId', h.handle(async (req, res) => {
    const ctx = await h.access(req, 'dm');
    const l = await linked(ctx, req.params.bookId);
    const visibleToPlayers = req.body?.visibleToPlayers === true;
    await prisma.campaignBook.update({ where: { campaignId_bookId: { campaignId: ctx.c.id, bookId: l.bookId } }, data: { visibleToPlayers } });
    await clog(req, ctx, 'campaign.book.visibility', l.book, { visibleToPlayers });
    res.json({ ok: true });
  }));

  // Entrega una entrada del libro a un personaje de la campaña. Un rasgo u objeto se copia como Rasgo/Objeto de la
  // campaña (y aparece en la consola con su activación); un grupo (raza, clase…) reparte lo suyo hasta el nivel del PJ.
  r.post('/:ref/books/:bookId/entries/:eid/grant', h.handle(async (req, res) => {
    const ctx = await h.access(req, 'dm');
    ROLES.requireContentTools(req.user);
    const l = await linked(ctx, req.params.bookId);
    const entry = l.book.entries.find((x) => x.id === String(req.params.eid));
    if (!entry) throw new HttpError(404, 'Esa entrada no está en el libro.');
    const target = await h.targetCharacter(ctx.c, req.body?.linkId);
    if (!target) throw new HttpError(400, 'Elegí a qué personaje se la das.');
    const ch = await prisma.character.findUnique({ where: { id: target.characterId }, select: { level: true } });
    const qty = Math.max(1, Math.min(99, Math.trunc(Number(req.body?.qty)) || 1));
    const isGroup = BE.GROUPS.includes(entry.kind);

    // Qué se entrega: la entrada misma o lo que reparte el grupo (según nivel); el grupo además deja un rasgo con sus reglas
    const leaves = isGroup
      ? (entry.data.grants || []).map((g) => ({ g, e: l.book.entries.find((x) => x.id === g.entry) })).filter(({ g, e }) => e && (g.level ?? e.data?.level ?? e.data?.from ?? 1) <= ch.level).map(({ e }) => e)
      : [entry];
    const done = { traits: [], items: [], skipped: [] };
    const makeTrait = async (tx, e, fields, extra) => {
      const has = await tx.trait.findFirst({ where: { campaignId: ctx.c.id, characterId: target.characterId, deletedAt: null, data: { path: ['entry'], equals: e.id } }, select: { id: true } });
      if (has) { done.skipped.push(e.name); return; }
      await tx.trait.create({ data: { ...fields, campaignId: ctx.c.id, authorId: req.user.id, characterId: target.characterId, source: 'libro', data: { book: l.bookId, entry: e.id, icon: e.data?.icon || null, ...extra } } });
      done.traits.push(e.name);
    };
    await prisma.$transaction(async (tx) => {
      if (isGroup) {
        const text = [entry.data.description, BE.rulesText(entry.data.rules)].filter(Boolean).join('\n\n');
        await makeTrait(tx, entry, { name: entry.name, description: text || null, kind: BE.LABEL[entry.kind], activation: 'PASIVO' }, {});
      }
      for (const e of leaves) {
        const d = e.data || {};
        if (e.kind === 'rasgo') {
          const { level, icon, owner, usesBy, ...fields } = d;
          await makeTrait(tx, e, fields, { usesBy: usesBy || null });
        } else if (e.kind === 'conjuro') {
          const spell = { name: e.name, level: d.spellLevel, school: d.school, time: d.time, range: d.range, components: d.components, duration: d.duration, conc: d.conc, ritual: d.ritual,
            text: d.description || '', roll: d.roll || null, uses: d.uses || null, usesBy: d.usesBy || null, recovery: d.recovery || null };
          await makeTrait(tx, e, { name: e.name, description: d.description, kind: 'Conjuro añadido', activation: 'PASIVO' }, { spells: [spell] });
        } else if (e.kind === 'objeto') {
          let it = await tx.item.findFirst({ where: { campaignId: ctx.c.id, active: true, properties: { path: ['bookEntry'], equals: e.id } }, select: { id: true } });
          if (!it) {
            it = await tx.item.create({ data: { name: d.name, description: d.description, type: d.type, rarity: d.rarity, weight: d.weight, requirements: d.requirements || {},
              properties: { ...d.properties, bookEntry: e.id }, slug: `camp-${ctx.c.shortId.toLowerCase()}-${crypto.randomBytes(4).toString('hex')}`,
              campaignId: ctx.c.id, authorId: req.user.id, source: 'libro', forSale: false, kind: 'item' }, select: { id: true } });
          } else if (isGroup && await tx.inventoryEntry.findFirst({ where: { characterId: target.characterId, itemId: it.id }, select: { id: true } })) {
            done.skipped.push(e.name); continue;
          }
          await tx.inventoryEntry.create({ data: { characterId: target.characterId, itemId: it.id, quantity: isGroup ? 1 : qty, origin: 'CAMPAIGN', sessionRef: ctx.c.shortId } });
          done.items.push(e.name);
        }
      }
      await audit({ actorId: req.user.id, action: 'book.entry.grant', entityType: 'Book', entityId: l.bookId, source: 'VTT', campaignRef: ctx.c.id,
        after: { entry: entry.name, kind: entry.kind, character: target.character.name, ...done } }, tx);
    });
    h.tableChanged(req, ctx.c, { linkId: target.id, content: true });
    res.status(201).json(done);
  }));

  r.delete('/:ref/books/:bookId', h.handle(async (req, res) => {
    const ctx = await h.access(req, 'dm');
    const l = await prisma.campaignBook.findUnique({ where: { campaignId_bookId: { campaignId: ctx.c.id, bookId: String(req.params.bookId) } }, include: { book: true } });
    if (!l) throw new HttpError(404, 'Ese libro no está en la campaña.');
    await prisma.campaignBook.delete({ where: { campaignId_bookId: { campaignId: ctx.c.id, bookId: l.bookId } } });
    await clog(req, ctx, 'campaign.book.remove', l.book, { title: l.book.title });
    res.json({ ok: true });
  }));
};

/** Rutas /api/admin/books (admin.js ya exige ADMIN) */
router.mountAdmin = (r, h) => {
  r.get('/books', h.handle(async (req, res) => {
    const rows = await prisma.book.findMany({ where: { deletedAt: null }, include: COUNTS, orderBy: { updatedAt: 'desc' }, take: 200 });
    res.json(rows.map((b) => { const { shareCode, ...s } = B.summary(b); return { ...s, shared: !!shareCode }; }));
  }));

  r.put('/books/:id/status', h.handle(async (req, res) => {
    const status = req.body?.status;
    if (!['ACTIVE', 'WITHDRAWN'].includes(status)) throw new HttpError(400, 'Estado desconocido.');
    const reason = h.str(req.body?.reason, 500);
    if (status === 'WITHDRAWN' && reason.length < 3) throw new HttpError(400, 'Contá el motivo del retiro.');
    const b = await prisma.book.findFirst({ where: { id: String(req.params.id), deletedAt: null } });
    if (!b) throw new HttpError(404, 'Libro no encontrado.');
    await prisma.book.update({ where: { id: b.id }, data: { status, statusNote: reason || null } });
    await audit({ actorId: req.user.id, action: 'admin.book.status', entityType: 'Book', entityId: b.id, source: 'WEB', before: { status: b.status }, after: { status }, reason: reason || null });
    res.json({ ok: true });
  }));
};

module.exports = router;
