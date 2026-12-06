// Panel ADMIN · Biblioteca global de criaturas (Etapa 6) e integración de contenido (Etapa 7):
// registro de fuentes y licencias, revisión y validación antes de publicar, e historial de versiones.
// Se monta dentro de routes/admin.js, que ya exige la cuenta ADMIN en cada ruta.
'use strict';

const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { HttpError } = require('../lib/httpError');
const F = require('../lib/creatures/format');
const L = require('../lib/creatures/library');
const S = require('../lib/creatures/sources');
const V = require('../lib/creatures/versions');

const ROW_INCLUDE = { author: { select: { username: true } }, sourceRef: true };

module.exports = function mountContent(router, { handle, str }) {
  const globalRow = async (id) => {
    const row = await prisma.creature.findFirst({ where: { id: String(id), campaignId: null, deletedAt: null, bookEntries: { none: {} } }, include: ROW_INCLUDE });
    if (!row) throw new HttpError(404, 'Esa criatura no está en la biblioteca global.');
    return row;
  };
  const dbRef = (ref) => {
    if (!String(ref).startsWith('db:')) throw new HttpError(400, 'El bestiario incluido no se modifica: pasalo a la biblioteca global y editá la copia.');
    return String(ref).slice(3);
  };
  function cleanSheet(body) {
    const { data, errors } = F.normalize(body?.data);
    if (errors.length) throw new HttpError(400, errors[0], { errors });
    return data;
  }
  /** Fuente elegida para una criatura global: de la tabla, o null = Cripta20 Original. */
  async function sourceFor(id) {
    if (!id || id === 'builtin:cripta-original') return null;
    if (id === 'builtin:srd-5.1') return { id: null, ...S.BUILTIN_SOURCES[0] };
    const s = await prisma.contentSource.findUnique({ where: { id: String(id) } });
    if (!s) throw new HttpError(400, 'Esa fuente no está registrada.');
    if (s.status === 'REJECTED') throw new HttpError(400, `La fuente «${s.name}» fue rechazada: no se puede usar.`);
    return s;
  }
  const builtinCripta = S.BUILTIN_SOURCES[1];
  const reviewOf = (src) => (src && S.REVIEWED_KINDS.includes(src.kind) ? 'PENDING' : 'APPROVED');
  const sourceColumns = (src) => (src ? { sourceId: src.id || null, source: src.name, license: src.license } : { sourceId: null, source: 'La Cripta', license: 'Original de La Cripta' });
  /** Fuente efectiva de una fila (para validar). */
  const effectiveSource = (row) => row.sourceRef || (row.basedOn?.startsWith('srd:') || row.source === S.BUILTIN_SOURCES[0].name ? S.BUILTIN_SOURCES[0] : builtinCripta);

  // ─────────────── Biblioteca global de criaturas ───────────────

  router.get('/creatures', handle(async (req, res) => {
    const f = L.cleanFilters(req.query);
    const rows = await prisma.creature.findMany({ where: { campaignId: null, deletedAt: null, bookEntries: { none: {} } }, include: ROW_INCLUDE, orderBy: { name: 'asc' } });
    const all = [...rows.map((r) => L.fromRow(r, null)), ...L.BUILTIN];
    const items = all.filter((e) => L.matches(e, f)).sort(L.sortEntries);
    res.json({ items: items.map(L.listItem), total: all.length, attribution: L.SRD_ATTRIBUTION });
  }));

  router.get('/creatures/:cref', handle(async (req, res) => {
    const ref = String(req.params.cref);
    if (ref.startsWith('db:')) {
      const row = await globalRow(ref.slice(3));
      return res.json({ ...L.fromRow(row, null), editable: true, validation: S.validateCreature(row.data, effectiveSource(row)) });
    }
    const e = L.BY_REF.get(ref);
    if (!e) throw new HttpError(404, 'Criatura no encontrada.');
    res.json(e);
  }));

  router.post('/creatures', handle(async (req, res) => {
    const data = cleanSheet(req.body);
    const src = await sourceFor(req.body?.sourceId);
    const review = reviewOf(src);
    const row = await prisma.$transaction(async (tx) => {
      const r = await tx.creature.create({ data: { ...L.columnsOf(data), data, campaignId: null, authorId: req.user.id, ...sourceColumns(src), review } });
      await V.recordInitial(tx, r, req.user.id);
      await audit({ actorId: req.user.id, action: 'admin.creature.create', entityType: 'Creature', entityId: r.id, source: 'WEB', after: { name: r.name, cr: r.cr, fuente: r.source, revision: review } }, tx);
      return r;
    });
    res.status(201).json({ ref: `db:${row.id}`, review });
  }));

  // Pasar a la biblioteca global una criatura del bestiario o de una campaña (se copia; la original no cambia)
  router.post('/creatures/promote', handle(async (req, res) => {
    const ref = String(req.body?.ref || '');
    let src, from;
    if (ref.startsWith('db:')) {
      const row = await prisma.creature.findFirst({ where: { id: ref.slice(3), deletedAt: null } });
      if (!row) throw new HttpError(404, 'Criatura no encontrada.');
      if (row.campaignId == null) throw new HttpError(409, 'Ya está en la biblioteca global.');
      src = { data: F.normalize(row.data).data, source: row.source, license: row.license, basedOn: row.basedOn || ref, sourceId: row.sourceId };
      from = { campaignRef: row.campaignId };
    } else {
      const e = L.BY_REF.get(ref);
      if (!e) throw new HttpError(404, 'Criatura no encontrada.');
      src = { data: e.data, source: e.source, license: e.license, basedOn: ref, sourceId: null };
      from = {};
    }
    const data = cleanSheet({ data: { ...src.data, name: str(req.body?.name, 80) || src.data.name } });
    const row = await prisma.$transaction(async (tx) => {
      const r = await tx.creature.create({ data: { ...L.columnsOf(data), data, campaignId: null, authorId: req.user.id, source: src.source, license: src.license, basedOn: src.basedOn, sourceId: src.sourceId || null } });
      await V.recordInitial(tx, r, req.user.id, `Copiada de ${ref}`);
      await audit({ actorId: req.user.id, action: 'admin.creature.promote', entityType: 'Creature', entityId: r.id, source: 'WEB', ...from, after: { name: r.name, from: ref } }, tx);
      return r;
    });
    res.status(201).json({ ref: `db:${row.id}` });
  }));

  router.patch('/creatures/:cref', handle(async (req, res) => {
    const row = await globalRow(dbRef(req.params.cref));
    const upd = {};
    if (req.body?.data !== undefined) { const data = cleanSheet(req.body); Object.assign(upd, L.columnsOf(data), { data }); }
    if (req.body?.sourceId !== undefined) {
      const src = await sourceFor(req.body.sourceId);
      Object.assign(upd, sourceColumns(src));
      // Cambiar a una fuente que pide revisión la vuelve a dejar pendiente
      if (reviewOf(src) === 'PENDING') Object.assign(upd, { review: 'PENDING', reviewedById: null, reviewedAt: null });
    }
    if (!Object.keys(upd).length) throw new HttpError(400, 'No hay cambios para guardar.');
    await prisma.$transaction(async (tx) => {
      if (upd.data) upd.version = await V.recordVersion(tx, row, upd.data, req.user.id, str(req.body?.note, 200) || null);
      await tx.creature.update({ where: { id: row.id }, data: upd });
      await audit({ actorId: req.user.id, action: 'admin.creature.update', entityType: 'Creature', entityId: row.id, source: 'WEB', before: { name: row.name, cr: row.cr, version: row.version, fuente: row.source }, after: { name: upd.name ?? row.name, cr: upd.cr ?? row.cr, version: upd.version ?? row.version, fuente: upd.source ?? row.source } }, tx);
    });
    res.json({ ref: `db:${row.id}` });
  }));

  router.delete('/creatures/:cref', handle(async (req, res) => {
    const row = await globalRow(dbRef(req.params.cref));
    await prisma.$transaction(async (tx) => {
      await tx.creature.update({ where: { id: row.id }, data: { deletedAt: new Date() } });
      await audit({ actorId: req.user.id, action: 'admin.creature.delete', entityType: 'Creature', entityId: row.id, source: 'WEB', before: { name: row.name } }, tx);
    });
    res.status(204).end();
  }));

  // ─────────────── Historial de versiones ───────────────

  router.get('/creatures/:cref/versions', handle(async (req, res) => {
    const row = await globalRow(dbRef(req.params.cref));
    res.json({ current: row.version, versions: await V.list(prisma, row.id) });
  }));

  router.post('/creatures/:cref/versions/:v/restore', handle(async (req, res) => {
    const row = await globalRow(dbRef(req.params.cref));
    const old = await prisma.creatureVersion.findUnique({ where: { creatureId_version: { creatureId: row.id, version: Number(req.params.v) || 0 } } });
    if (!old) throw new HttpError(404, 'Esa versión no existe.');
    const data = cleanSheet({ data: old.data });
    await prisma.$transaction(async (tx) => {
      const version = await V.recordVersion(tx, row, data, req.user.id, `Restaurada la versión ${old.version}`);
      await tx.creature.update({ where: { id: row.id }, data: { ...L.columnsOf(data), data, version } });
      await audit({ actorId: req.user.id, action: 'admin.creature.restore', entityType: 'Creature', entityId: row.id, source: 'WEB', before: { version: row.version }, after: { version, from: old.version } }, tx);
    });
    res.json({ ref: `db:${row.id}` });
  }));

  // ─────────────── Revisión y validación ───────────────

  // Cola: criaturas globales pendientes (o rechazadas, con ?status=REJECTED), con el resultado de la validación
  router.get('/review', handle(async (req, res) => {
    const status = ['PENDING', 'REJECTED'].includes(req.query.status) ? req.query.status : 'PENDING';
    const rows = await prisma.creature.findMany({ where: { campaignId: null, deletedAt: null, bookEntries: { none: {} }, review: status }, include: ROW_INCLUDE, orderBy: { updatedAt: 'desc' }, take: 100 });
    res.json(rows.map((r) => ({ ...L.listItem(L.fromRow(r, null)), author: r.author?.username, updatedAt: r.updatedAt, reviewNote: r.reviewNote, sourceName: r.sourceRef?.name || r.source, validation: S.validateCreature(r.data, effectiveSource(r)) })));
  }));

  router.post('/creatures/:cref/review', handle(async (req, res) => {
    const row = await globalRow(dbRef(req.params.cref));
    const status = req.body?.status;
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) throw new HttpError(400, 'Estado de revisión desconocido.');
    const note = str(req.body?.note, 500);
    if (status === 'REJECTED' && note.length < 3) throw new HttpError(400, 'Escribí por qué se rechaza.');
    if (status === 'APPROVED') {
      const v = S.validateCreature(row.data, effectiveSource(row));
      if (!v.ok) throw new HttpError(409, `No se puede aprobar: ${v.errors.join(' ')}`, { validation: v });
    }
    await prisma.$transaction(async (tx) => {
      await tx.creature.update({ where: { id: row.id }, data: { review: status, reviewNote: note || null, reviewedById: req.user.id, reviewedAt: new Date() } });
      await audit({ actorId: req.user.id, action: 'admin.creature.review', entityType: 'Creature', entityId: row.id, source: 'WEB', reason: note || null, before: { revision: row.review }, after: { revision: status, name: row.name } }, tx);
    });
    res.json({ ok: true, review: status });
  }));

  // ─────────────── Registro de fuentes y licencias ───────────────

  async function sourcesWithCounts() {
    const [rows, counts] = await Promise.all([
      prisma.contentSource.findMany({ orderBy: [{ status: 'asc' }, { name: 'asc' }], include: { createdBy: { select: { username: true } } } }),
      prisma.creature.groupBy({ by: ['sourceId'], where: { campaignId: null, deletedAt: null, bookEntries: { none: {} } }, _count: { _all: true } })
    ]);
    const n = Object.fromEntries(counts.map((c) => [c.sourceId || '', c._count._all]));
    // Las globales sin fuente registrada son del SRD si se copiaron de él; si no, originales de Cripta20
    const loose = await prisma.creature.findMany({ where: { campaignId: null, deletedAt: null, bookEntries: { none: {} }, sourceId: null }, select: { basedOn: true, source: true } });
    const looseSrd = loose.filter((r) => effectiveSource(r).kind === 'SRD_5_1').length;
    const builtinCount = { 'srd-5.1': L.BUILTIN.filter((e) => e.origin === 'srd').length + looseSrd, 'cripta-original': L.BUILTIN.filter((e) => e.origin === 'cripta').length + loose.length - looseSrd };
    return [
      ...S.BUILTIN_SOURCES.map((s) => ({ ...s, kindLabel: S.KIND_LABEL[s.kind], creatures: builtinCount[s.key] })),
      ...rows.map((s) => ({ ...s, createdBy: s.createdBy?.username, kindLabel: S.KIND_LABEL[s.kind], creatures: n[s.id] || 0 }))
    ];
  }

  router.get('/sources', handle(async (req, res) => {
    res.json({ sources: await sourcesWithCounts(), kinds: Object.fromEntries(S.SOURCE_KINDS.map((k) => [k, S.KIND_LABEL[k]])) });
  }));

  router.post('/sources', handle(async (req, res) => {
    const data = S.cleanSource(req.body);
    if (await prisma.contentSource.findUnique({ where: { key: data.key } })) throw new HttpError(409, 'Ya hay una fuente con ese nombre.');
    if (S.BUILTIN_SOURCES.some((b) => b.key === data.key)) throw new HttpError(409, 'Esa fuente ya está incluida.');
    const s = await prisma.$transaction(async (tx) => {
      const r = await tx.contentSource.create({ data: { ...data, status: 'PENDING', createdById: req.user.id } });
      await audit({ actorId: req.user.id, action: 'admin.source.create', entityType: 'ContentSource', entityId: r.id, source: 'WEB', after: { name: r.name, tipo: S.KIND_LABEL[r.kind], licencia: r.license, url: r.url } }, tx);
      return r;
    });
    res.status(201).json(s);
  }));

  const sourceRow = async (id) => {
    const s = await prisma.contentSource.findUnique({ where: { id: String(id) } });
    if (!s) throw new HttpError(404, String(id).startsWith('builtin:') ? 'Las fuentes incluidas no se modifican.' : 'Fuente no encontrada.');
    return s;
  };

  router.patch('/sources/:id', handle(async (req, res) => {
    const s = await sourceRow(req.params.id);
    const data = S.cleanSource(req.body, true);
    if (!Object.keys(data).length) throw new HttpError(400, 'No hay cambios para guardar.');
    // Cambiar la licencia o el tipo de una fuente aprobada la vuelve a revisión
    const relevant = ['kind', 'license', 'attribution', 'url'].some((k) => data[k] !== undefined && data[k] !== s[k]);
    if (relevant && s.status === 'APPROVED') Object.assign(data, { status: 'PENDING', reviewedById: null, reviewedAt: null });
    const r = await prisma.$transaction(async (tx) => {
      const u = await tx.contentSource.update({ where: { id: s.id }, data });
      const pick = (o) => Object.fromEntries(Object.keys(data).map((k) => [k, o[k]]));
      await audit({ actorId: req.user.id, action: 'admin.source.update', entityType: 'ContentSource', entityId: s.id, source: 'WEB', before: pick(s), after: pick(u) }, tx);
      return u;
    });
    res.json(r);
  }));

  router.put('/sources/:id/status', handle(async (req, res) => {
    const s = await sourceRow(req.params.id);
    const status = req.body?.status;
    if (!['APPROVED', 'REJECTED', 'PENDING'].includes(status)) throw new HttpError(400, 'Estado desconocido.');
    const reason = str(req.body?.reason, 500);
    if (reason.length < 3) throw new HttpError(400, 'Escribí el motivo (queda en la auditoría).');
    if (status === 'APPROVED') {
      if (!s.license) throw new HttpError(409, 'La fuente no tiene licencia registrada.');
      if (S.needsAttribution(s.license) && !s.attribution) throw new HttpError(409, 'La licencia exige atribución: cargala antes de aprobar la fuente.');
    }
    await prisma.$transaction(async (tx) => {
      await tx.contentSource.update({ where: { id: s.id }, data: { status, reviewedById: req.user.id, reviewedAt: new Date() } });
      // Si se rechaza la fuente, sus criaturas aprobadas dejan de verse en las campañas
      if (status === 'REJECTED') await tx.creature.updateMany({ where: { sourceId: s.id, campaignId: null, review: 'APPROVED' }, data: { review: 'PENDING', reviewNote: 'La fuente fue rechazada.' } });
      await audit({ actorId: req.user.id, action: 'admin.source.status', entityType: 'ContentSource', entityId: s.id, source: 'WEB', reason, before: { estado: s.status }, after: { estado: status, name: s.name } }, tx);
    });
    res.json({ ok: true, status });
  }));
};
