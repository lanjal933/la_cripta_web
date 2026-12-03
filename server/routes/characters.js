const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { auth, requireRole, requireBot } = require('../middleware/auth');
const rules = require('../lib/characterRules');
const { HttpError } = require('../lib/httpError');
const { changeBlines, validBlinesAmount, MAX_BLINES_CHANGE } = require('../lib/economy');

const router = express.Router();
router.use(auth);

const MAX_ACTIVE_CHARACTERS = 30;

// Campos que devolvemos (sin relaciones pesadas)
const CHARACTER_SELECT = {
  id: true, shortId: true, ownerId: true, mode: true, status: true, campaignId: true,
  name: true, race: true, class: true, background: true, level: true, xp: true,
  portrait: true, sheet: true, copiedFromId: true, approvedById: true, approvedAt: true,
  createdAt: true, updatedAt: true,
  owner: { select: { id: true, username: true, discordId: true } },
  copiedFrom: { select: { id: true, shortId: true, name: true } },
  wallet: { select: { balance: true } }
};

const isUniqueViolation = (e) => e?.code === 'P2002';

// Busca por id interno o por DNI Cripta (CR-XXXXXX)
const whereRef = (ref) =>
  rules.SHORT_ID_RE.test(String(ref).toUpperCase()) ? { shortId: String(ref).toUpperCase() } : { id: String(ref) };

// El dueño y los DM+ pueden ver una ficha; al resto le respondemos 404.
const canView = (user, c) => c.ownerId === user.id || rules.atLeast(user, 'DM');
// Ver (solo lectura): además, cualquier usuario puede ver un personaje Cripta aprobado.
const canSee = (user, c) => canView(user, c) || (c.mode === 'CRIPTA' && c.status === 'APROBADO');

const hasReason = (r) => typeof r === 'string' && r.trim().length >= 3;

// Envuelve handlers async: HttpError → respuesta; P2002 → 409; el resto al manejador global.
const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    if (isUniqueViolation(e)) return res.status(409).json({ error: 'Esta operación ya se aplicó', duplicate: true });
    next(e);
  }
};

const INVENTORY_SELECT = {
  id: true, quantity: true, equipped: true, equipSlot: true, origin: true, sessionRef: true, createdAt: true,
  item: { select: { id: true, slug: true, name: true, type: true, rarity: true, weight: true, value: true } }
};

async function nextVersion(tx, characterId) {
  const agg = await tx.characterVersion.aggregate({ where: { characterId }, _max: { version: true } });
  return (agg._max.version || 0) + 1;
}

async function saveVersion(tx, character, reason, userId) {
  return tx.characterVersion.create({
    data: {
      characterId: character.id,
      version: await nextVersion(tx, character.id),
      snapshot: rules.snapshotOf(character),
      reason,
      createdById: userId
    }
  });
}

// Reintenta si el DNI generado ya existe (colisión muy improbable).
async function withUniqueShortId(fn) {
  for (let i = 0; i < 5; i++) {
    try {
      return await fn(rules.generateShortId());
    } catch (e) {
      if (!(isUniqueViolation(e) && String(e.meta?.target).includes('shortId'))) throw e;
    }
  }
  throw new Error('No se pudo generar un DNI único');
}

async function assertUnderLimit(userId) {
  const active = await prisma.character.count({ where: { ownerId: userId, status: { not: 'ARCHIVADO' } } });
  return active < MAX_ACTIVE_CHARACTERS;
}

// ─────────────── Listados ───────────────

// Mis personajes
router.get('/', async (req, res, next) => {
  try {
    const where = { ownerId: req.user.id };
    if (typeof req.query.mode === 'string') where.mode = req.query.mode;
    if (typeof req.query.status === 'string') where.status = req.query.status;
    else where.status = { not: 'ARCHIVADO' };
    const list = await prisma.character.findMany({ where, select: CHARACTER_SELECT, orderBy: { updatedAt: 'desc' } });
    res.json(list);
  } catch (error) {
    next(error);
  }
});

// Cola de aprobación (DM+)
router.get('/review/pending', requireRole('DM'), async (req, res, next) => {
  try {
    const list = await prisma.character.findMany({
      where: { status: 'PENDIENTE', mode: 'CRIPTA' },
      select: CHARACTER_SELECT,
      orderBy: { updatedAt: 'asc' }
    });
    res.json(list);
  } catch (error) {
    next(error);
  }
});

// Personajes de un usuario de Discord (para el bot y para ver perfiles).
// El dueño y los DM+ ven todos (menos archivados); el resto solo los Cripta aprobados.
router.get('/by-discord/:discordId', handle(async (req, res) => {
  if (!/^\d{15,21}$/.test(req.params.discordId)) throw new HttpError(400, 'Discord ID inválido');
  const owner = await prisma.user.findUnique({ where: { discordId: req.params.discordId }, select: { id: true } });
  if (!owner) return res.json([]);
  const full = owner.id === req.user.id || rules.atLeast(req.user, 'DM');
  const list = await prisma.character.findMany({
    where: { ownerId: owner.id, ...(full ? { status: { not: 'ARCHIVADO' } } : { mode: 'CRIPTA', status: 'APROBADO' }) },
    select: CHARACTER_SELECT,
    orderBy: { updatedAt: 'desc' }
  });
  res.json(list);
}));

// ─────────────── Crear ───────────────

router.post('/', async (req, res, next) => {
  try {
    const { mode } = req.body || {};
    if (mode === 'CAMPANA') {
      return res.status(400).json({ error: 'Los personajes de campaña llegan con el sistema de campañas (Fase 4)' });
    }
    if (!['CRIPTA', 'LIBRE'].includes(mode)) return res.status(400).json({ error: 'Modo inválido' });

    // En CRIPTA nadie elige nivel ni XP: se empieza en 1 y progresa por recompensas.
    const allowed = mode === 'LIBRE'
      ? ['name', 'race', 'class', 'background', 'portrait', 'sheet', 'level', 'xp']
      : ['name', 'race', 'class', 'background', 'portrait', 'sheet'];
    const parsed = rules.pickValid({ ...req.body, mode: undefined }, allowed);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    if (!parsed.data.name) return res.status(400).json({ error: 'El nombre es obligatorio' });

    if (!(await assertUnderLimit(req.user.id))) {
      return res.status(400).json({ error: `Máximo ${MAX_ACTIVE_CHARACTERS} personajes activos` });
    }

    const character = await withUniqueShortId((shortId) =>
      prisma.$transaction(async (tx) => {
        const c = await tx.character.create({
          data: {
            ...parsed.data,
            shortId,
            mode,
            ownerId: req.user.id,
            status: 'BORRADOR',
            ...(mode === 'CRIPTA' ? { wallet: { create: {} } } : {})
          }
        });
        await saveVersion(tx, c, 'Creación', req.user.id);
        await audit({
          actorId: req.user.id, action: 'character.create', entityType: 'Character', entityId: c.id,
          source: req.source || 'WEB', after: rules.snapshotOf(c)
        }, tx);
        return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
      })
    );

    res.status(201).json(character);
  } catch (error) {
    next(error);
  }
});

// ─────────────── Ver ───────────────

router.get('/:ref', async (req, res, next) => {
  try {
    const c = await prisma.character.findUnique({ where: whereRef(req.params.ref), select: CHARACTER_SELECT });
    if (!c || !canSee(req.user, c)) return res.status(404).json({ error: 'Personaje no encontrado' });
    res.json({ ...c, editable: rules.editableFields(c, req.user) });
  } catch (error) {
    next(error);
  }
});

// ─────────────── Editar ───────────────

router.patch('/:ref', async (req, res, next) => {
  try {
    const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
    if (!current || !canView(req.user, current)) return res.status(404).json({ error: 'Personaje no encontrado' });

    if (current.ownerId !== req.user.id && !rules.atLeast(req.user, 'ADMIN')) {
      return res.status(403).json({ error: 'Solo el dueño o un admin pueden editar esta ficha' });
    }
    const { fields, narrativeOnly } = rules.editableFields(current, req.user);
    if (!fields.length) return res.status(409).json({ error: `No se puede editar en estado ${current.status}` });

    const { reason, ...body } = req.body || {};
    const parsed = rules.pickValid(body, fields);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const data = parsed.data;
    if (!Object.keys(data).length) return res.status(400).json({ error: 'Nada para actualizar' });

    // Personaje aprobado: solo se toca sheet.narrative, el resto de la ficha queda intacto.
    if (narrativeOnly && data.sheet) {
      const keys = Object.keys(data.sheet);
      if (keys.some((k) => k !== 'narrative')) {
        return res.status(400).json({ error: 'En un personaje aprobado solo podés editar la narrativa' });
      }
      data.sheet = { ...(current.sheet || {}), narrative: data.sheet.narrative };
    }

    // Una corrección de un admin sobre ficha ajena exige motivo.
    const adminOverride = current.ownerId !== req.user.id;
    if (adminOverride && !(typeof reason === 'string' && reason.trim().length >= 3)) {
      return res.status(400).json({ error: 'El motivo es obligatorio para corregir una ficha ajena' });
    }
    if (data.xp !== undefined && data.level === undefined) data.level = rules.levelForXp(data.xp);

    const updated = await prisma.$transaction(async (tx) => {
      // Bloqueo optimista: si el estado cambió entre lectura y escritura, no pisamos.
      const r = await tx.character.updateMany({ where: { id: current.id, status: current.status }, data });
      if (r.count === 0) return null;
      const c = await tx.character.findUnique({ where: { id: current.id } });
      await saveVersion(tx, c, adminOverride ? `Corrección: ${reason.trim()}` : 'Edición', req.user.id);
      await audit({
        actorId: req.user.id,
        action: adminOverride ? 'character.admin_edit' : 'character.edit',
        entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
        before: Object.fromEntries(Object.keys(data).map((k) => [k, current[k]])),
        after: data,
        reason: adminOverride ? reason.trim() : null
      }, tx);
      return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
    });

    if (!updated) return res.status(409).json({ error: 'El personaje cambió mientras editabas. Recargá e intentá de nuevo.' });
    res.json(updated);
  } catch (error) {
    if (isUniqueViolation(error)) return res.status(409).json({ error: 'Edición simultánea, reintentá' });
    next(error);
  }
});

// ─────────────── Cambios de estado ───────────────

const ACTION_LOG = {
  submit: 'character.submit',
  withdraw: 'character.withdraw',
  approve: 'character.approve',
  reject: 'character.reject',
  suspend: 'character.suspend',
  reactivate: 'character.reactivate',
  archive: 'character.archive',
  unarchive: 'character.unarchive'
};

router.post('/:ref/:action(submit|withdraw|approve|reject|suspend|reactivate|archive|unarchive)', async (req, res, next) => {
  try {
    const { action } = req.params;
    const reason = req.body?.reason;
    const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
    if (!current || !canView(req.user, current)) return res.status(404).json({ error: 'Personaje no encontrado' });

    const check = rules.checkTransition(action, current, req.user, reason);
    if (!check.ok) return res.status(check.status).json({ error: check.error });

    if (action === 'unarchive' && !(await assertUnderLimit(current.ownerId))) {
      return res.status(400).json({ error: `Máximo ${MAX_ACTIVE_CHARACTERS} personajes activos` });
    }

    const data = { status: check.to };
    if (action === 'approve') Object.assign(data, { approvedById: req.user.id, approvedAt: new Date() });
    // Al volver a borrador se pierde la aprobación previa.
    if (check.to === 'BORRADOR') Object.assign(data, { approvedById: null, approvedAt: null });

    const updated = await prisma.$transaction(async (tx) => {
      const r = await tx.character.updateMany({ where: { id: current.id, status: current.status }, data });
      if (r.count === 0) return null;
      const c = await tx.character.findUnique({ where: { id: current.id } });
      await saveVersion(tx, c, `Estado: ${current.status} → ${check.to}`, req.user.id);
      await audit({
        actorId: req.user.id, action: ACTION_LOG[action], entityType: 'Character', entityId: c.id,
        source: req.source || 'WEB', before: { status: current.status }, after: { status: check.to },
        reason: typeof reason === 'string' ? reason.trim() : null
      }, tx);
      if (['approve', 'reject', 'suspend', 'reactivate'].includes(action) && c.ownerId !== req.user.id) {
        const msg = {
          approve: ['Personaje aprobado', `${c.name} (${c.shortId}) ya puede participar en el West Marches.`],
          reject: ['Personaje rechazado', `${c.name} (${c.shortId}) volvió a borrador. Motivo: ${reason}`],
          suspend: ['Personaje suspendido', `${c.name} (${c.shortId}) fue suspendido. Motivo: ${reason}`],
          reactivate: ['Personaje reactivado', `${c.name} (${c.shortId}) fue reactivado.`]
        }[action];
        await tx.notification.create({
          data: { userId: c.ownerId, type: ACTION_LOG[action], title: msg[0], message: msg[1] }
        });
      }
      return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
    });

    if (!updated) return res.status(409).json({ error: 'El personaje cambió de estado. Recargá e intentá de nuevo.' });
    res.json(updated);
  } catch (error) {
    if (isUniqueViolation(error)) return res.status(409).json({ error: 'Operación simultánea, reintentá' });
    next(error);
  }
});

// ─────────────── Copiar ───────────────
// La copia: ID y DNI nuevos, procedencia registrada, SIN_APROBAR,
// sin inventario ni blines (la economía no se duplica).
router.post('/:ref/copy', async (req, res, next) => {
  try {
    const src = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
    if (!src || !canView(req.user, src)) return res.status(404).json({ error: 'Personaje no encontrado' });
    if (src.ownerId !== req.user.id && !rules.atLeast(req.user, 'ADMIN')) {
      return res.status(403).json({ error: 'Solo podés copiar tus propios personajes' });
    }
    if (src.mode === 'CAMPANA') return res.status(400).json({ error: 'Los personajes de campaña no se copian' });
    if (!(await assertUnderLimit(src.ownerId))) {
      return res.status(400).json({ error: `Máximo ${MAX_ACTIVE_CHARACTERS} personajes activos` });
    }

    const copy = await withUniqueShortId((shortId) =>
      prisma.$transaction(async (tx) => {
        const c = await tx.character.create({
          data: {
            shortId,
            ownerId: src.ownerId,
            mode: src.mode,
            status: 'SIN_APROBAR',
            name: `${src.name} (copia)`.slice(0, 60),
            race: src.race, class: src.class, background: src.background,
            level: src.level, xp: src.xp, portrait: src.portrait, sheet: src.sheet,
            copiedFromId: src.id,
            ...(src.mode === 'CRIPTA' ? { wallet: { create: {} } } : {})
          }
        });
        await saveVersion(tx, c, `Copia de ${src.shortId}`, req.user.id);
        await audit({
          actorId: req.user.id, action: 'character.copy', entityType: 'Character', entityId: c.id,
          source: req.source || 'WEB', after: { copiedFrom: src.shortId, shortId: c.shortId }
        }, tx);
        return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
      })
    );
    res.status(201).json(copy);
  } catch (error) {
    next(error);
  }
});

// ─────────────── Versiones ───────────────

router.get('/:ref/versions', async (req, res, next) => {
  try {
    const c = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
    if (!c || !canView(req.user, c)) return res.status(404).json({ error: 'Personaje no encontrado' });
    const versions = await prisma.characterVersion.findMany({
      where: { characterId: c.id },
      orderBy: { version: 'desc' },
      take: 100
    });
    res.json(versions);
  } catch (error) {
    next(error);
  }
});

// Restaurar crea una versión nueva; nunca se borra historial.
// Solo se restauran los campos que el usuario puede editar en el estado actual.
router.post('/:ref/versions/:version/restore', async (req, res, next) => {
  try {
    const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
    if (!current || !canView(req.user, current)) return res.status(404).json({ error: 'Personaje no encontrado' });

    const { fields, narrativeOnly } = rules.editableFields(current, req.user);
    if (!fields.length || narrativeOnly) {
      return res.status(409).json({ error: `No se puede restaurar en estado ${current.status}` });
    }
    const version = parseInt(req.params.version, 10);
    const v = await prisma.characterVersion.findUnique({
      where: { characterId_version: { characterId: current.id, version } }
    });
    if (!v) return res.status(404).json({ error: 'Versión no encontrada' });

    const data = Object.fromEntries(fields.filter((f) => f in v.snapshot).map((f) => [f, v.snapshot[f]]));

    const updated = await prisma.$transaction(async (tx) => {
      const r = await tx.character.updateMany({ where: { id: current.id, status: current.status }, data });
      if (r.count === 0) return null;
      const c = await tx.character.findUnique({ where: { id: current.id } });
      await saveVersion(tx, c, `Restaurada versión ${version}`, req.user.id);
      await audit({
        actorId: req.user.id, action: 'character.restore', entityType: 'Character', entityId: c.id,
        source: req.source || 'WEB', before: rules.snapshotOf(current), after: rules.snapshotOf(c), reason: `v${version}`
      }, tx);
      return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
    });

    if (!updated) return res.status(409).json({ error: 'El personaje cambió. Recargá e intentá de nuevo.' });
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

// ─────────────── XP (DM+) ───────────────
// body: { amount, reason, sessionRef?, idempotencyKey? }
// Con idempotencyKey, un reintento (p. ej. del bot) no suma la XP dos veces.
router.post('/:ref/xp', requireRole('DM'), async (req, res, next) => {
  try {
    const { amount, reason, sessionRef, idempotencyKey } = req.body || {};
    if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 100000) {
      return res.status(400).json({ error: 'amount debe ser un entero distinto de 0 (máx. ±100000)' });
    }
    if (!(typeof reason === 'string' && reason.trim().length >= 3)) {
      return res.status(400).json({ error: 'El motivo es obligatorio' });
    }
    if (idempotencyKey !== undefined && !(typeof idempotencyKey === 'string' && idempotencyKey.length <= 128)) {
      return res.status(400).json({ error: 'idempotencyKey inválida' });
    }

    const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
    if (!current) return res.status(404).json({ error: 'Personaje no encontrado' });
    if (current.mode !== 'CRIPTA' || current.status !== 'APROBADO') {
      return res.status(409).json({ error: 'Solo se otorga XP a personajes Cripta aprobados' });
    }

    const result = await prisma.$transaction(async (tx) => {
      if (idempotencyKey) await tx.idempotencyKey.create({ data: { key: `xp:${idempotencyKey}`, scope: 'character.xp' } });
      const fresh = await tx.character.findUnique({ where: { id: current.id } });
      const xp = Math.max(0, fresh.xp + amount);
      const level = rules.levelForXp(xp);
      const c = await tx.character.update({ where: { id: current.id }, data: { xp, level } });
      await saveVersion(tx, c, `XP ${amount > 0 ? '+' : ''}${amount}: ${reason.trim()}`, req.user.id);
      await audit({
        actorId: req.user.id, action: 'character.xp', entityType: 'Character', entityId: c.id,
        source: req.source || 'WEB', before: { xp: fresh.xp, level: fresh.level }, after: { xp, level },
        reason: reason.trim(), sessionRef: typeof sessionRef === 'string' ? sessionRef : null
      }, tx);
      return { character: c, levelBefore: fresh.level };
    });

    res.json({
      shortId: result.character.shortId,
      xp: result.character.xp,
      level: result.character.level,
      levelChanged: result.character.level !== result.levelBefore
    });
  } catch (error) {
    if (isUniqueViolation(error) && String(error.meta?.target).includes('key')) {
      return res.status(409).json({ error: 'Esta operación ya se aplicó', duplicate: true });
    }
    next(error);
  }
});

// ─────────────── Verificación desde Discord ───────────────
// /verificar_personaje en el bot: el bot ya comprobó el rol de verificador y el canal;
// acá se sella el personaje (queda APROBADO y se abre la Cripta completa en la web).
const VERIFIABLE = ['BORRADOR', 'PENDIENTE', 'SIN_APROBAR'];

router.post('/verify-by-dni', requireBot, handle(async (req, res) => {
  const dni = String(req.body?.dni || '').trim().toUpperCase();
  if (!rules.SHORT_ID_RE.test(dni)) throw new HttpError(400, 'DNI inválido: tiene que ser como CR-7K3P9Q');
  const result = await prisma.$transaction(async (tx) => {
    const c = await tx.character.findUnique({ where: { shortId: dni }, include: { owner: { select: { id: true, username: true, discordId: true } } } });
    if (!c) throw new HttpError(404, `No existe un personaje con DNI ${dni}`);
    if (c.mode !== 'CRIPTA') throw new HttpError(409, `${c.name} no es un personaje Cripta (es ${c.mode === 'LIBRE' ? 'Libre' : 'de campaña'})`);
    if (c.status === 'APROBADO') throw new HttpError(409, `${c.name} ya está verificado`);
    if (!VERIFIABLE.includes(c.status)) throw new HttpError(409, `${c.name} está ${c.status.toLowerCase()} y no se puede verificar`);
    if (c.ownerId === req.user.id && !rules.atLeast(req.user, 'ADMIN')) throw new HttpError(403, 'No podés verificar tu propio personaje');

    const r = await tx.character.updateMany({
      where: { id: c.id, status: c.status },
      data: { status: 'APROBADO', approvedById: req.user.id, approvedAt: new Date() }
    });
    if (r.count === 0) throw new HttpError(409, 'El personaje cambió mientras se verificaba, probá de nuevo');
    const updated = await tx.character.findUnique({ where: { id: c.id } });
    await saveVersion(tx, updated, 'Verificado en Discord', req.user.id);
    await audit({
      actorId: req.user.id, action: 'character.approve', entityType: 'Character', entityId: c.id, source: 'BOT',
      before: { status: c.status }, after: { status: 'APROBADO' }, reason: 'Verificado con /verificar_personaje'
    }, tx);
    await tx.notification.create({
      data: { userId: c.ownerId, type: 'character.approve', title: 'Personaje verificado',
              message: `${c.name} (${c.shortId}) fue verificado: ya tenés la Cripta completa.` }
    });
    return { shortId: c.shortId, name: c.name, previousStatus: c.status, owner: c.owner };
  });
  res.json(result);
}));

// ─────────────── Blines (DM+) ───────────────
// body: { amount (con signo), reason, sessionRef?, idempotencyKey? }
router.post('/:ref/blines', requireRole('DM'), handle(async (req, res) => {
  const { amount, reason, sessionRef, idempotencyKey } = req.body || {};
  if (!validBlinesAmount(amount)) {
    throw new HttpError(400, `amount debe ser un entero distinto de 0 (máx. ±${MAX_BLINES_CHANGE.toLocaleString('es-AR')})`);
  }
  if (!hasReason(reason)) throw new HttpError(400, 'El motivo es obligatorio');
  if (idempotencyKey !== undefined && !(typeof idempotencyKey === 'string' && idempotencyKey.length <= 128)) {
    throw new HttpError(400, 'idempotencyKey inválida');
  }
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!c) throw new HttpError(404, 'Personaje no encontrado');
  if (c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(409, 'Solo personajes Cripta aprobados manejan blines');

  const r = await prisma.$transaction((tx) => changeBlines(tx, {
    characterId: c.id, amount, type: amount > 0 ? 'REWARD' : 'ADMIN_ADJUST', reason: reason.trim(),
    actorId: req.user.id, sessionRef: typeof sessionRef === 'string' ? sessionRef : null,
    idempotencyKey: idempotencyKey ? `blines:${idempotencyKey}` : null, source: req.source || 'WEB'
  }));
  res.json({ shortId: c.shortId, name: c.name, balance: r.balance });
}));

// ─────────────── Inventario ───────────────

router.get('/:ref/inventory', handle(async (req, res) => {
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref), include: { wallet: true } });
  if (!c || !canSee(req.user, c)) throw new HttpError(404, 'Personaje no encontrado');
  const entries = await prisma.inventoryEntry.findMany({
    where: { characterId: c.id }, select: INVENTORY_SELECT, orderBy: { createdAt: 'asc' }
  });
  res.json({
    character: { id: c.id, shortId: c.shortId, name: c.name, mode: c.mode, status: c.status },
    balance: c.wallet?.balance ?? 0,
    entries,
    // Objetos sueltos que venían del bot y todavía no tienen ficha de objeto
    legacy: c.sheet?.legacy?.inventario || []
  });
}));

// Quitar objetos (DM+). body: { quantity?, reason }
router.post('/:ref/inventory/:entryId/remove', requireRole('DM'), handle(async (req, res) => {
  const { reason } = req.body || {};
  const quantity = req.body?.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new HttpError(400, 'Cantidad inválida');
  if (!hasReason(reason)) throw new HttpError(400, 'El motivo es obligatorio');
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!c) throw new HttpError(404, 'Personaje no encontrado');

  const result = await prisma.$transaction(async (tx) => {
    const e = await tx.inventoryEntry.findFirst({ where: { id: req.params.entryId, characterId: c.id }, include: { item: true } });
    if (!e) throw new HttpError(404, 'Ese objeto no está en el inventario');
    if (quantity > e.quantity) throw new HttpError(409, `Solo tiene ${e.quantity}`);
    if (quantity === e.quantity) await tx.inventoryEntry.delete({ where: { id: e.id } });
    else await tx.inventoryEntry.update({ where: { id: e.id }, data: { quantity: { decrement: quantity } } });
    await audit({
      actorId: req.user.id, action: 'inventory.remove', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
      before: { item: e.item.slug, quantity: e.quantity }, after: { quantity: e.quantity - quantity }, reason: reason.trim()
    }, tx);
    return { item: e.item.name, removed: quantity, left: e.quantity - quantity };
  });
  res.json(result);
}));

module.exports = router;
