// Mesa virtual · Etapa 4: Home de la campaña (resumen y actividad) y diario (personal, compartido, oficial).
// Se monta sobre el router de campañas (routes/campaigns.js), que le pasa sus ayudantes.
// Quién ve qué se decide acá y en lib/campaignDiary.js, nunca en el navegador.
'use strict';

const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const D = require('../lib/campaignDiary');
const { HttpError } = require('../lib/httpError');

const ENTRY_INCLUDE = { author: { select: { id: true, username: true } } };

/** Texto corto de un cambio del AuditLog para la actividad reciente. */
function activityText(a, names) {
  const pj = names[a.entityId] || 'un personaje';
  const b = a.before || {}, n = a.after || {};
  if (a.action.startsWith('table.hp.')) return `cambió la vida de ${pj}${b.hp != null && n.hp != null ? ` (${b.hp} → ${n.hp}${n.temp ? `, +${n.temp} temporales` : ''})` : ''}`;
  if (a.action === 'table.conditions') return `cambió las condiciones de ${pj}${Array.isArray(n.conditions) ? `: ${n.conditions.length ? n.conditions.join(', ') : 'ninguna'}` : ''}`;
  if (a.action === 'table.hands') return `cambió lo que ${pj} tiene en las manos`;
  if (a.action === 'vtt.rest.corto') return `registró un descanso corto de ${pj}`;
  if (a.action === 'vtt.rest.largo') return `registró un descanso largo de ${pj}`;
  if (a.action === 'vtt.resources') return `ajustó recursos de ${pj}`;
  if (a.action === 'campaign.character.link') return `sumó a ${pj}${n.status === 'PENDIENTE' ? ' (espera aprobación)' : ''}`;
  if (a.action === 'campaign.character.review') return `${n.status === 'APROBADO' ? 'aprobó' : 'rechazó'} a ${pj}`;
  if (a.action === 'campaign.character.remove') return `retiró a ${pj} de la campaña`;
  if (a.action === 'inventory.grant') return `entregó ${n.item || 'un objeto'} a ${pj}`;
  if (a.action === 'inventory.remove') return `retiró ${b.item || 'un objeto'} a ${pj}`;
  if (a.action.startsWith('trait.')) return `${{ create: 'creó', update: 'modificó', delete: 'borró' }[a.action.split('.')[1]]} el rasgo ${(n.name || b.name) ? `«${n.name || b.name}»` : ''}`.trim();
  if (a.action.startsWith('item.')) return `${{ create: 'creó', update: 'modificó', delete: 'borró' }[a.action.split('.')[1]]} el objeto ${(n.name || b.name) ? `«${n.name || b.name}»` : ''}`.trim();
  if (a.action === 'campaign.join') return n.status === 'PENDIENTE' ? 'pidió entrar a la campaña' : 'entró a la campaña';
  if (a.action === 'campaign.member.status') return n.status === 'ACTIVO' ? 'aceptó un ingreso' : 'retiró a un participante';
  if (a.action === 'campaign.invite.create') return 'creó un enlace de invitación';
  if (a.action === 'campaign.invite.revoke') return 'revocó un enlace de invitación';
  if (a.action === 'campaign.update') return 'cambió los datos o la configuración de la campaña';
  if (a.action === 'campaign.diary.create') return n.kind === 'PERSONAL' ? null : `escribió «${n.title || 'una entrada'}» en el ${n.kind === 'OFICIAL' ? 'registro oficial' : 'diario compartido'}`;
  if (a.action === 'vtt.combat.create') return `preparó el combate «${n.name || 'Combate'}»`;
  if (a.action === 'vtt.combat.start') return 'empezó un combate';
  if (a.action === 'vtt.combat.end') return 'terminó un combate';
  if (a.action === 'campaign.session.start') return `empezó la sesión ${n.number ?? ''}`.trim();
  if (a.action === 'campaign.session.end') return `terminó la sesión ${n.number ?? ''}`.trim();
  if (a.action === 'campaign.creature.create') return `creó la criatura «${n.name || 'sin nombre'}»`;
  if (a.action === 'campaign.creature.duplicate') return `duplicó la criatura «${n.name || 'sin nombre'}»`;
  if (a.action === 'campaign.creature.update') return `modificó la criatura «${n.name || b.name || 'sin nombre'}»`;
  if (a.action === 'campaign.creature.delete') return `borró la criatura «${b.name || 'sin nombre'}»`;
  return null;
}

// Cambios que van a la actividad (vtt.act y los ajustes finos del combate ya quedan en el historial de la mesa).
const CHARACTER_TYPES = ['CampaignCharacter', 'Character'];

module.exports = function mountDiary(router, h) {
  const { handle, access, tableChanged, sessionsInfo } = h;

  const viewerOf = (req, ctx) => ({ userId: req.user.id, isDm: ctx.isDm, settings: ctx.settings });

  async function linkNames(c) {
    const links = await prisma.campaignCharacter.findMany({ where: { campaignId: c.id }, select: { id: true, userId: true, status: true, characterId: true, character: { select: { name: true, portrait: true, shortId: true } } } });
    const names = {};
    for (const l of links) { names[l.id] = l.character.name; names[l.characterId] = l.character.name; }
    return { links, names };
  }

  function present(e, viewer, names) {
    return {
      id: e.id, kind: e.kind, kindLabel: D.KINDS[e.kind], title: e.title, body: e.body,
      date: e.date.toISOString().slice(0, 10), time: e.time, tags: e.tags, place: e.place,
      characters: e.characterIds.map((id) => ({ linkId: id, name: names[id] || 'Personaje retirado' })),
      author: { id: e.author.id, username: e.author.username }, mine: e.authorId === viewer.userId,
      canEdit: D.canEdit(e, viewer), createdAt: e.createdAt, updatedAt: e.updatedAt
    };
  }

  // ─────────────── Home ───────────────

  router.get('/:ref/home', handle(async (req, res) => {
    const ctx = await access(req);
    const { c, isDm } = ctx;
    const viewer = viewerOf(req, ctx);
    const { links, names } = await linkNames(c);
    const myLinkIds = links.filter((l) => l.userId === req.user.id).map((l) => l.id);
    const myCharIds = links.filter((l) => l.userId === req.user.id).map((l) => l.characterId);
    // El jugador ve los cambios de sus propios PJ; el DM, toda la actividad de la campaña.
    const activityWhere = isDm
      ? { campaignRef: c.id, AND: [{ NOT: { action: { in: ['vtt.act', 'campaign.diary.update', 'campaign.diary.delete'] } } }, { OR: [{ NOT: { action: { startsWith: 'vtt.combat.' } } }, { action: { in: ['vtt.combat.create', 'vtt.combat.start', 'vtt.combat.end'] } }] }] }
      : { campaignRef: c.id, entityType: { in: CHARACTER_TYPES }, entityId: { in: [...myLinkIds, ...myCharIds] }, NOT: { action: 'vtt.act' } };
    const [players, diaryCount, diary, activity, combat, dm, sessions, dmNotes] = await Promise.all([
      prisma.campaignMember.count({ where: { campaignId: c.id, status: 'ACTIVO', role: 'PLAYER' } }),
      prisma.diaryEntry.count({ where: { campaignId: c.id, ...D.readableWhere(viewer) } }),
      prisma.diaryEntry.findMany({ where: { campaignId: c.id, ...D.readableWhere(viewer) }, include: ENTRY_INCLUDE, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }], take: 5 }),
      prisma.auditLog.findMany({ where: activityWhere, include: { actor: { select: { username: true } } }, orderBy: { createdAt: 'desc' }, take: 15 }),
      prisma.encounter.findFirst({ where: { campaignId: c.id, status: { in: ['PREPARANDO', 'ACTIVO'] }, round: { gte: 0 } }, select: { name: true, status: true, round: true } }),
      prisma.user.findUnique({ where: { id: c.dmId }, select: { username: true } }),
      sessionsInfo(c),
      isDm ? prisma.dmNote.findMany({ where: { campaignId: c.id, deletedAt: null }, orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }], take: 3, select: { id: true, title: true, pinned: true, updatedAt: true } }) : null
    ]);
    const approved = links.filter((l) => l.status === 'APROBADO');
    res.json({
      campaign: { shortId: c.shortId, name: c.name, description: c.description, cover: c.cover, status: c.status, createdAt: c.createdAt, dm: dm?.username, rules: c.rules },
      isDm,
      summary: {
        players, characters: approved.length,
        active: (await prisma.campaignCharacter.count({ where: { campaignId: c.id, status: 'APROBADO', active: true } })),
        pending: isDm ? links.filter((l) => l.status === 'PENDIENTE').length : undefined,
        diaryEntries: diaryCount, nextSession: ctx.settings.nextSession, combat, sessions
      },
      dmNotes: dmNotes || undefined,
      diary: diary.map((e) => present(e, viewer, names)),
      activity: activity.map((a) => ({ at: a.createdAt, by: a.actor?.username || 'Sistema', text: activityText(a, names), reason: a.reason || null, character: CHARACTER_TYPES.includes(a.entityType) })).filter((a) => a.text)
    });
  }));

  // ─────────────── Diario ───────────────

  router.get('/:ref/diary', handle(async (req, res) => {
    const ctx = await access(req);
    const viewer = viewerOf(req, ctx);
    const { links, names } = await linkNames(ctx.c);
    const where = { campaignId: ctx.c.id, AND: [D.readableWhere(viewer), D.filterWhere(req.query)] };
    const rows = await prisma.diaryEntry.findMany({ where, include: ENTRY_INCLUDE, orderBy: [{ date: 'desc' }, { time: 'desc' }, { createdAt: 'desc' }], take: 200 });
    // Para los filtros: autores y etiquetas que este usuario puede ver (no se filtra nada de lo privado ajeno)
    const visible = await prisma.diaryEntry.findMany({ where: { campaignId: ctx.c.id, ...D.readableWhere(viewer) }, select: { tags: true, author: { select: { id: true, username: true } } } });
    const authors = [...new Map(visible.map((v) => [v.author.id, v.author.username])).entries()].map(([id, username]) => ({ id, username }));
    res.json({
      entries: rows.map((e) => present(e, viewer, names)),
      filters: {
        authors, tags: [...new Set(visible.flatMap((v) => v.tags))].sort(),
        characters: links.filter((l) => l.status === 'APROBADO').map((l) => ({ linkId: l.id, name: l.character.name })),
        kinds: D.KINDS
      },
      canWrite: D.allowedKinds(viewer),
      personalToDm: ctx.settings.diaryPersonalToDm
    });
  }));

  async function validIds(c) {
    const links = await prisma.campaignCharacter.findMany({ where: { campaignId: c.id, status: 'APROBADO' }, select: { id: true } });
    return links.map((l) => l.id);
  }

  router.post('/:ref/diary', handle(async (req, res) => {
    const ctx = await access(req);
    const viewer = viewerOf(req, ctx);
    const { data, errors } = D.cleanEntry(req.body, { isDm: ctx.isDm, validCharacterIds: await validIds(ctx.c) });
    if (errors.length) throw new HttpError(400, errors[0], { errors });
    const row = await prisma.$transaction(async (tx) => {
      const e = await tx.diaryEntry.create({ data: { ...data, campaignId: ctx.c.id, authorId: req.user.id }, include: ENTRY_INCLUDE });
      // Lo personal no va al AuditLog con su contenido: solo queda que existe.
      await audit({ actorId: req.user.id, action: 'campaign.diary.create', entityType: 'DiaryEntry', entityId: e.id, source: 'WEB', campaignRef: ctx.c.id, after: e.kind === 'PERSONAL' ? { kind: e.kind } : { kind: e.kind, title: e.title } }, tx);
      return e;
    });
    if (row.kind !== 'PERSONAL') tableChanged(req, ctx.c, { diary: true });
    const { names } = await linkNames(ctx.c);
    res.status(201).json(present(row, viewer, names));
  }));

  async function editable(req, ctx) {
    const e = await prisma.diaryEntry.findFirst({ where: { id: String(req.params.id), campaignId: ctx.c.id, deletedAt: null }, include: ENTRY_INCLUDE });
    const viewer = viewerOf(req, ctx);
    // Lo que no se puede leer, no existe para quien pregunta
    if (!e || !D.canRead(e, viewer)) throw new HttpError(404, 'Esa entrada no existe.');
    if (!D.canEdit(e, viewer)) throw new HttpError(403, e.kind === 'OFICIAL' ? 'El registro oficial solo lo edita el DM.' : 'Solo el autor puede editar su entrada.');
    return { e, viewer };
  }

  router.patch('/:ref/diary/:id', handle(async (req, res) => {
    const ctx = await access(req);
    const { e, viewer } = await editable(req, ctx);
    const { data, errors } = D.cleanEntry(req.body, { isDm: ctx.isDm, validCharacterIds: await validIds(ctx.c), partial: true });
    if (errors.length) throw new HttpError(400, errors[0], { errors });
    // Un jugador no puede convertir su entrada en oficial; el DM no puede pasar una oficial a personal ajena.
    if (data.kind === 'OFICIAL' && e.authorId !== req.user.id && e.kind !== 'OFICIAL') throw new HttpError(403, 'No podés publicar como oficial la entrada de otra persona.');
    const row = await prisma.$transaction(async (tx) => {
      const out = await tx.diaryEntry.update({ where: { id: e.id }, data, include: ENTRY_INCLUDE });
      await audit({ actorId: req.user.id, action: 'campaign.diary.update', entityType: 'DiaryEntry', entityId: e.id, source: 'WEB', campaignRef: ctx.c.id, before: { kind: e.kind, title: e.kind === 'PERSONAL' ? undefined : e.title }, after: { kind: out.kind, title: out.kind === 'PERSONAL' ? undefined : out.title } }, tx);
      return out;
    });
    if (row.kind !== 'PERSONAL' || e.kind !== 'PERSONAL') tableChanged(req, ctx.c, { diary: true });
    const { names } = await linkNames(ctx.c);
    res.json(present(row, viewer, names));
  }));

  router.delete('/:ref/diary/:id', handle(async (req, res) => {
    const ctx = await access(req);
    const { e } = await editable(req, ctx);
    await prisma.$transaction(async (tx) => {
      await tx.diaryEntry.update({ where: { id: e.id }, data: { deletedAt: new Date() } });
      await audit({ actorId: req.user.id, action: 'campaign.diary.delete', entityType: 'DiaryEntry', entityId: e.id, source: 'WEB', campaignRef: ctx.c.id, before: { kind: e.kind, title: e.kind === 'PERSONAL' ? undefined : e.title } }, tx);
    });
    if (e.kind !== 'PERSONAL') tableChanged(req, ctx.c, { diary: true });
    res.json({ ok: true });
  }));

  return { activityText };
};
