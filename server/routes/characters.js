const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { auth, requireRole, requireBot } = require('../middleware/auth');
const rules = require('../lib/characterRules');
const contentBooks = require('../lib/contentBooks');
const Features = require('../lib/sheet/features');
const Feats = require('../lib/sheet/feats');
const Books = require('../lib/sheet/books');
const Catalog = require('../lib/sheet/catalog');
const { HttpError } = require('../lib/httpError');
const { changeBlines, validBlinesAmount, MAX_BLINES_CHANGE } = require('../lib/economy');
const World = require('../lib/sheet/world');
const expeditions = require('./expeditions');
const sheetRules = require('../lib/sheet/rules');

const router = express.Router();
router.use(auth);

const MAX_ACTIVE_CHARACTERS = 30;

// Campos que devolvemos (sin relaciones pesadas)
const CHARACTER_SELECT = {
  id: true, shortId: true, ownerId: true, mode: true, status: true, campaignId: true,
  name: true, race: true, class: true, background: true, level: true, xp: true,
  weeklyTokens: true, weeklyLootWeek: true, shareToken: true,
  residenceCity: true, enlistedCity: true, enlistedAt: true,
  portrait: true, pantheonTitle: true, pantheonUntil: true, pantheonCollectibles: true, sheet: true, copiedFromId: true, approvedById: true, approvedAt: true,
  createdAt: true, updatedAt: true,
  owner: { select: { id: true, username: true, discordId: true } },
  copiedFrom: { select: { id: true, shortId: true, name: true } },
  wallet: { select: { balance: true, vault: true, vaultKeys: true } }
};

const isUniqueViolation = (e) => e?.code === 'P2002';

// El enlace para compartir solo lo ve el dueño (o un DM+); además se agrega el estado de subida de nivel.
function present(c, user) {
  const { shareToken, ...rest } = c;
  const mine = user && (c.ownerId === user.id || rules.atLeast(user, 'DM'));
  return {
    ...rest,
    ...(mine ? { shareToken } : {}),
    isMine: !!user && c.ownerId === user.id,
    tier: rules.tierOf(c.level),
    // "Guerrero 3 / Mago 2" si es multiclase; si no, el nombre de la clase. `class` sigue siendo la clase inicial.
    classLabel: c.sheet?.build && typeof c.sheet.build === 'object' ? sheetRules.classLabel(c.sheet.build, c.level) || c.class : c.class,
    levelUp: c.mode === 'CRIPTA' ? rules.levelUpStatus(c) : null,
    lootAvailable: c.mode === 'CRIPTA' && c.weeklyLootWeek !== rules.lootWeek(),
    enlist: c.mode === 'CRIPTA' ? World.canEnlist(c) : null
  };
}

// Busca por id interno o por DNI Cripta (CR-XXXXXX)
const whereRef = (ref) =>
  rules.SHORT_ID_RE.test(String(ref).toUpperCase()) ? { shortId: String(ref).toUpperCase() } : { id: String(ref) };

// El dueño y los DM+ pueden ver una ficha; al resto le respondemos 404.
const canView = (user, c) => c.ownerId === user.id || rules.atLeast(user, 'DM');
// Ver (solo lectura): además, cualquier usuario puede ver un personaje Cripta aprobado.
const canSee = (user, c) => canView(user, c) || (c.mode === 'CRIPTA' && c.status === 'APROBADO');

const hasReason = (r) => typeof r === 'string' && r.trim().length >= 3;

// Campos del personaje que la ficha tiene que respetar.
const pickSheetFields = (c) => ({ race: c.race, class: c.class, background: c.background, level: c.level });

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
  item: { select: { id: true, slug: true, name: true, type: true, rarity: true, weight: true, value: true, description: true, properties: true } }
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
    res.json(list.map((c) => present(c, req.user)));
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
    res.json(list.map((c) => present(c, req.user)));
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
  res.json(list.map((c) => present(c, req.user)));
}));

// Buscador de personajes Cripta aprobados (autocompletar del bot). Cualquier usuario ya puede
// ver un personaje aprobado, así que no se expone nada nuevo. Busca por nombre, DNI o dueño.
router.get('/search', handle(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
  const limit = Math.min(25, Math.max(1, parseInt(req.query.limit, 10) || 25));
  const list = await prisma.character.findMany({
    where: {
      mode: 'CRIPTA', status: 'APROBADO',
      ...(q ? { OR: [
        { name: { contains: q, mode: 'insensitive' } },
        { shortId: { contains: q.toUpperCase() } },
        { owner: { username: { contains: q, mode: 'insensitive' } } }
      ] } : {})
    },
    select: { id: true, shortId: true, name: true, race: true, class: true, level: true, owner: { select: { id: true, username: true, discordId: true } } },
    orderBy: [{ updatedAt: 'desc' }],
    take: limit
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

    // Cripta: las dotes se eligen desde la ficha (POST /:ref/feat), no al crear.
    if (mode === 'CRIPTA' && parsed.data.sheet?.build) delete parsed.data.sheet.build.feats;

    // Raza, clase y trasfondo tienen que salir de libros activados por un admin.
    const bookErrors = await contentBooks.disabledChoiceErrors(parsed.data);
    if (bookErrors.length) return res.status(400).json({ error: bookErrors[0], errors: bookErrors });

    // Un personaje Cripta nace con una ficha legal de nivel 1.
    if (mode === 'CRIPTA') {
      const legal = rules.validateCriptaSheet(parsed.data.sheet, pickSheetFields(parsed.data));
      if (!legal.ok) return res.status(400).json({ error: legal.error, errors: legal.errors });
    } else if (parsed.data.sheet) {
      const extras = rules.validateSheetExtras(parsed.data.sheet, mode);
      if (!extras.ok) return res.status(400).json({ error: extras.error, errors: extras.errors });
    }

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
            status: mode === 'LIBRE' ? 'APROBADO' : 'BORRADOR', // modo libre: sin aprobación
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
    res.json({ ...present(c, req.user), editable: rules.editableFields(c, req.user) });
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

    // Personaje aprobado: solo se tocan la narrativa, qué lleva equipado y las elecciones (a)/(b)
    // del equipo inicial; el resto de la ficha queda intacto.
    if (narrativeOnly && data.sheet) {
      const keys = Object.keys(data.sheet);
      if (keys.some((k) => !['narrative', 'equipped', 'equipment', 'hands'].includes(k))) {
        return res.status(400).json({ error: 'En un personaje aprobado solo podés editar la narrativa, el equipo que llevás puesto y las elecciones del equipo inicial' });
      }
      if ('equipment' in data.sheet) {
        const pick = rules.validateEquipmentPick(current.sheet?.equipment, data.sheet.equipment);
        if (!pick.ok) return res.status(400).json({ error: pick.error, errors: pick.errors });
      }
      const patch = {};
      for (const k of keys) patch[k] = data.sheet[k];
      data.sheet = { ...(current.sheet || {}), ...patch };
    }
    // Editar la ficha no borra las dotes ya elegidas; en Cripta solo cambian desde su propia ruta.
    // Si cambian la raza o la clase, se vuelven a elegir.
    if (data.sheet?.build && !(current.mode === 'LIBRE' && data.sheet.build.feats)) {
      const old = current.sheet?.build || {};
      const same = data.sheet.build.race === old.race && data.sheet.build.class === old.class;
      const { feats, ...build } = data.sheet.build;
      data.sheet = { ...data.sheet, build: same && old.feats ? { ...build, feats: old.feats } : build };
    }
    if (!rules.atLeast(req.user, 'ADMIN')) {
      const bookErrors = await contentBooks.disabledChoiceErrors(data, current);
      if (bookErrors.length) return res.status(400).json({ error: bookErrors[0], errors: bookErrors });
    }
    if (data.sheet) {
      const extras = rules.validateSheetExtras(data.sheet, current.mode);
      if (!extras.ok) return res.status(400).json({ error: extras.error, errors: extras.errors });
    }

    // Una corrección de un admin sobre ficha ajena exige motivo.
    const adminOverride = current.ownerId !== req.user.id;
    if (adminOverride && !(typeof reason === 'string' && reason.trim().length >= 3)) {
      return res.status(400).json({ error: 'El motivo es obligatorio para corregir una ficha ajena' });
    }
    // Cripta: si cambia la ficha o su raza/clase/trasfondo, el resultado tiene que seguir siendo legal.
    const touchesBuild = !narrativeOnly && ['sheet', 'race', 'class', 'background'].some((k) => k in data);
    if (current.mode === 'CRIPTA' && touchesBuild) {
      const legal = rules.validateCriptaSheet(data.sheet ?? current.sheet, pickSheetFields({ ...current, ...data }));
      if (!legal.ok) return res.status(400).json({ error: legal.error, errors: legal.errors });
    }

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
    res.json(present(updated, req.user));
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

    // A revisión solo llega una ficha legal (las de versiones viejas del asistente se rehacen).
    if (action === 'submit') {
      const legal = rules.validateCriptaSheet(current.sheet, pickSheetFields(current));
      if (!legal.ok) return res.status(400).json({ error: legal.error, errors: legal.errors });
    }

    if (action === 'unarchive' && !(await assertUnderLimit(current.ownerId))) {
      return res.status(400).json({ error: `Máximo ${MAX_ACTIVE_CHARACTERS} personajes activos` });
    }

    // Un personaje libre no necesita aprobación: al desarchivarlo queda listo para jugar.
    if (action === 'unarchive' && current.mode === 'LIBRE') check.to = 'APROBADO';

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
            status: src.mode === 'LIBRE' ? 'APROBADO' : 'SIN_APROBAR',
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
      const c = await tx.character.update({ where: { id: current.id }, data: { xp } }); // el nivel se sube aparte
      await saveVersion(tx, c, `XP ${amount > 0 ? '+' : ''}${amount}: ${reason.trim()}`, req.user.id);
      await audit({
        actorId: req.user.id, action: 'character.xp', entityType: 'Character', entityId: c.id,
        source: req.source || 'WEB', before: { xp: fresh.xp }, after: { xp },
        reason: reason.trim(), sessionRef: typeof sessionRef === 'string' ? sessionRef : null
      }, tx);
      return { character: c };
    });

    const up = rules.levelUpStatus(result.character);
    res.json({
      shortId: result.character.shortId,
      xp: result.character.xp,
      level: result.character.level,
      weeklyTokens: result.character.weeklyTokens,
      levelChanged: false,
      canLevelUp: up.ok,
      levelUp: up
    });
  } catch (error) {
    if (isUniqueViolation(error) && String(error.meta?.target).includes('key')) {
      return res.status(409).json({ error: 'Esta operación ya se aplicó', duplicate: true });
    }
    next(error);
  }
});

// ─────────────── Subir de nivel ───────────────
// Cripta aprobado: hace falta la XP de la tabla del servidor y se gastan las fichas semanales.
// Libre: el dueño sube cuando quiere (hasta 20), sin costo.
// Multiclase (docs/MULTICLASE.md): body { class: '<clave>', skill? } sube el nivel en esa clase. Sin `class`
// (o con la clase inicial) sube en la clase inicial, como siempre. Entrar en una clase nueva pide 13 en la
// característica principal de todas las clases que ya tiene y de la nueva; el costo de fichas/XP es el mismo.
async function allowedClassKeys() {
  const enabled = await contentBooks.enabledBookIds();
  return new Set(Object.keys(Catalog.CLASSES).filter((k) => Books.allowed('class', k, enabled)));
}

// Opciones para el próximo nivel: en qué clases puede subir y por qué no en las otras.
router.get('/:ref/multiclass-options', handle(async (req, res) => {
  const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!current || !canView(req.user, current)) throw new HttpError(404, 'Personaje no encontrado');
  const build = current.sheet?.build;
  if (!build || typeof build !== 'object') throw new HttpError(409, 'Este personaje no tiene ficha del asistente');
  res.json({
    ...sheetRules.multiclassOptions(build, current.level, { allowed: await allowedClassKeys() }),
    current: sheetRules.classLevels(build, current.level).map((c) => ({ key: c.key, name: c.name, level: c.level, primary: c.primary })),
    label: sheetRules.classLabel(build, current.level)
  });
}));

router.post('/:ref/level-up', handle(async (req, res) => {
  const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!current || !canView(req.user, current)) throw new HttpError(404, 'Personaje no encontrado');
  if (current.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño puede subir de nivel a su personaje');

  // Clase en la que sube: se valida antes de cobrar nada
  const wanted = req.body?.class ? String(req.body.class) : null;
  let nextSheet = null, entered = false;
  if (wanted) {
    const build = current.sheet?.build;
    if (!build || typeof build !== 'object') throw new HttpError(409, 'Este personaje no tiene ficha del asistente: no puede multiclasear');
    if (!Catalog.CLASSES[wanted]) throw new HttpError(400, 'Clase desconocida');
    if (wanted !== build.class) {
      const r = sheetRules.applyMulticlassLevel(build, current.level, wanted, { skill: req.body?.skill }, { allowed: await allowedClassKeys() });
      if (r.error) throw new HttpError(400, r.error);
      nextSheet = { ...current.sheet, build: r.build };
      entered = r.entered;
    }
  }

  let cost = 0;
  if (current.mode === 'CRIPTA') {
    if (current.status !== 'APROBADO') throw new HttpError(409, 'Solo un personaje Cripta aprobado puede subir de nivel');
    const up = rules.levelUpStatus(current);
    if (!up.ok) throw new HttpError(409, up.reason, { levelUp: up });
    cost = up.next.tokens;
  } else if (current.mode === 'LIBRE') {
    if (['ARCHIVADO', 'SUSPENDIDO'].includes(current.status)) throw new HttpError(409, `No se puede subir de nivel en estado ${current.status}`);
    if (current.level >= 20) throw new HttpError(409, 'Nivel 20: no se puede subir más');
  } else {
    throw new HttpError(409, 'Este personaje no sube de nivel desde acá');
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Bloqueo optimista: mismo nivel y fichas suficientes en el momento de escribir.
    // Con multiclase también se exige que la ficha no haya cambiado (updatedAt) para no pisar otra edición.
    const r = await tx.character.updateMany({
      where: { id: current.id, status: current.status, level: current.level, weeklyTokens: { gte: cost }, ...(nextSheet ? { updatedAt: current.updatedAt } : {}) },
      data: { level: { increment: 1 }, weeklyTokens: { decrement: cost }, ...(nextSheet ? { sheet: nextSheet } : {}) }
    });
    if (r.count === 0) throw new HttpError(409, 'El personaje cambió mientras subías de nivel. Recargá e intentá de nuevo.');
    const c = await tx.character.findUnique({ where: { id: current.id } });
    const label = sheetRules.classLabel(c.sheet?.build, c.level);
    const where = nextSheet ? ` en ${Catalog.CLASSES[wanted].name}${entered ? ' (multiclase)' : ''}` : '';
    await saveVersion(tx, c, `Subió a nivel ${c.level}${where}${cost ? ` (−${cost} fichas semanales)` : ''}`, req.user.id);
    await audit({
      actorId: req.user.id, action: 'character.level_up', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
      before: { level: current.level, weeklyTokens: current.weeklyTokens, classes: sheetRules.classLabel(current.sheet?.build, current.level) },
      after: { level: c.level, weeklyTokens: c.weeklyTokens, classes: label, ...(nextSheet ? { class: wanted, multiclassEntered: entered } : {}) }
    }, tx);
    return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
  });
  res.json({ ...present(updated, req.user), editable: rules.editableFields(updated, req.user), spent: cost });
}));

// ─────────────── Pasar de Cripta a Libre (sin vuelta atrás) ───────────────
router.post('/:ref/to-libre', handle(async (req, res) => {
  const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!current || !canView(req.user, current)) throw new HttpError(404, 'Personaje no encontrado');
  if (current.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño puede pasar su personaje a modo libre');
  if (current.mode !== 'CRIPTA') throw new HttpError(409, 'Este personaje no es de la Cripta');
  if (['ARCHIVADO', 'SUSPENDIDO'].includes(current.status)) throw new HttpError(409, `No se puede cambiar un personaje ${current.status.toLowerCase()}`);
  if (req.body?.confirm !== true) throw new HttpError(400, 'Falta confirmar: el cambio es para siempre');

  const updated = await prisma.$transaction(async (tx) => {
    const signups = await tx.expeditionSignup.findMany({
      where: { characterId: current.id, status: { in: ['PENDIENTE', 'CONFIRMADO', 'ESPERA'] }, expedition: { status: { notIn: ['FINALIZADA', 'CANCELADA'] } } },
      include: { expedition: { select: { status: true, title: true } } }
    });
    const running = signups.find((s) => s.expedition.status === 'EN_CURSO');
    if (running) throw new HttpError(409, `Está jugando "${running.expedition.title}". Cambialo cuando termine la expedición.`);

    const r = await tx.character.updateMany({
      where: { id: current.id, mode: 'CRIPTA', status: current.status, level: current.level },
      data: {
        mode: 'LIBRE', status: 'APROBADO', xp: rules.libreXpFor(current.level), weeklyTokens: 0,
        residenceCity: null, enlistedCity: null, enlistedAt: null
      }
    });
    if (r.count === 0) throw new HttpError(409, 'El personaje cambió mientras tanto. Recargá e intentá de nuevo.');

    // Libera sus lugares en expediciones y sube a quien estaba en la lista de espera.
    for (const s of signups) {
      const exp = await expeditions.lockExpedition(tx, s.expeditionId);
      await tx.expeditionSignup.update({ where: { id: s.id }, data: { status: 'RETIRADO' } });
      if (s.status === 'CONFIRMADO') await expeditions.promoteWaitlist(tx, exp);
    }

    const c = await tx.character.findUnique({ where: { id: current.id } });
    await saveVersion(tx, c, 'Pasó de Cripta a Libre', req.user.id);
    await audit({
      actorId: req.user.id, action: 'character.to_libre', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
      before: { mode: 'CRIPTA', status: current.status, xp: current.xp, weeklyTokens: current.weeklyTokens },
      after: { mode: c.mode, status: c.status, xp: c.xp, expeditionsLeft: signups.length }
    }, tx);
    return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
  });
  res.json({ ...present(updated, req.user), editable: rules.editableFields(updated, req.user) });
}));

// ─────────────── Estilo de combate y rasgos opcionales ───────────────
async function ownBuildForOptions(req) {
  const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!current || !canView(req.user, current)) throw new HttpError(404, 'Personaje no encontrado');
  if (current.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño puede elegir las opciones de su personaje');
  if (['ARCHIVADO', 'SUSPENDIDO'].includes(current.status)) throw new HttpError(409, `No se puede cambiar un personaje ${current.status.toLowerCase()}`);
  const build = current.sheet?.build;
  if (!build || typeof build !== 'object') throw new HttpError(409, 'Este personaje no tiene ficha del asistente');
  // Un personaje Cripta ya enviado o aprobado suma elecciones, pero no cambia las que hizo.
  return { current, build, fixed: current.mode === 'CRIPTA' && current.status !== 'BORRADOR', books: await contentBooks.enabledBookIds() };
}

router.get('/:ref/class-options', handle(async (req, res) => {
  const { current, build, fixed, books } = await ownBuildForOptions(req);
  const options = sheetRules.classOptions(build, current.level, books);
  const cantrips = {};
  for (const s of options?.styles || []) {
    if (s.cantrips) cantrips[s.id] = sheetRules.classSpells(s.cantrips).filter((x) => x.level === 0 && Books.allowed('spell', x, books)).map((x) => ({ id: x.id, name: x.name }));
  }
  res.json({
    options, cantrips, fixed,
    skills: sheetRules.proficientSkills(build).map((k) => ({ id: k, name: Catalog.SKILLS[k].name })),
    current: { fightingStyle: build.fightingStyle || null, styleCantrips: build.styleCantrips || [], optional: build.optional || [], canny: build.canny || null, companion: build.primalCompanion || null }
  });
}));

router.post('/:ref/class-options', handle(async (req, res) => {
  const { current, build, fixed, books } = await ownBuildForOptions(req);
  const result = sheetRules.applyClassOptions(build, current.level, req.body, books, fixed);
  if (result.error) throw new HttpError(400, result.error);
  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.character.updateMany({ where: { id: current.id, updatedAt: current.updatedAt }, data: { sheet: { ...current.sheet, build: result.build } } });
    if (r.count === 0) throw new HttpError(409, 'El personaje cambió mientras elegías. Recargá e intentá de nuevo.');
    const c = await tx.character.findUnique({ where: { id: current.id } });
    await saveVersion(tx, c, 'Opciones de clase', req.user.id);
    const pick = (b) => ({ fightingStyle: b.fightingStyle || null, optional: b.optional || [], primalCompanion: b.primalCompanion || null });
    await audit({
      actorId: req.user.id, action: 'character.class_options', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
      before: pick(build), after: pick(result.build)
    }, tx);
    return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
  });
  res.json({ ...present(updated, req.user), editable: rules.editableFields(updated, req.user) });
}));

// ─────────────── Elegir subclase ───────────────
// Las clases que eligen subclase en el nivel 2 o 3 la suman acá cuando llegan a ese nivel (una sola vez).
// body: { subclass: '<id>' | 'otra', subclassName? }. La subclase tiene que ser de un libro activo.
router.post('/:ref/subclass', handle(async (req, res) => {
  const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!current || !canView(req.user, current)) throw new HttpError(404, 'Personaje no encontrado');
  if (current.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño puede elegir la subclase de su personaje');
  if (['ARCHIVADO', 'SUSPENDIDO'].includes(current.status)) throw new HttpError(409, `No se puede cambiar un personaje ${current.status.toLowerCase()}`);
  const build = current.sheet?.build;
  if (!build || typeof build !== 'object') throw new HttpError(409, 'Este personaje no tiene ficha del asistente');
  // body.class: clase secundaria (multiclase) que elige subclase; sin ella, la clase inicial
  const target = sheetRules.classLevels(build, current.level).find((c) => c.key === String(req.body?.class || build.class));
  if (!target) throw new HttpError(400, 'Tu personaje no tiene esa clase');
  const choice = Features.CHOICE[target.key];
  if (!choice) throw new HttpError(409, 'Tu clase no elige subclase');
  if (target.level < choice.level) throw new HttpError(409, `${target.name} elige subclase en el nivel ${choice.level} de esa clase`);
  if (target.subclass) throw new HttpError(409, `Ya elegiste la subclase de ${target.name}`);

  const id = String(req.body?.subclass || '');
  let patch;
  if (id === 'otra') {
    const name = typeof req.body?.subclassName === 'string' ? req.body.subclassName.trim() : '';
    if (name.length < 3 || name.length > 60) throw new HttpError(400, 'Escribí el nombre de tu subclase (3 a 60 letras)');
    patch = { subclass: 'otra', subclassName: name };
  } else {
    const sub = Features.subclassesOf(target.key).find((x) => x.id === id);
    if (!sub) throw new HttpError(400, 'Esa subclase no es de tu clase');
    const enabled = await contentBooks.enabledBookIds();
    if (!enabled.has(Books.bookOf('subclass', sub))) throw new HttpError(400, 'La subclase sale de un libro que está desactivado en La Cripta');
    patch = { subclass: id };
  }
  const sheet = { ...current.sheet, build: target.primary ? { ...build, ...patch }
    : { ...build, multiclass: build.multiclass.map((m, i) => (i === target.index ? { ...m, ...patch } : m)) } };
  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.character.updateMany({ where: { id: current.id, updatedAt: current.updatedAt }, data: { sheet } });
    if (r.count === 0) throw new HttpError(409, 'El personaje cambió mientras elegías. Recargá e intentá de nuevo.');
    const c = await tx.character.findUnique({ where: { id: current.id } });
    await saveVersion(tx, c, `Eligió subclase${target.primary ? '' : ` de ${target.name}`}: ${patch.subclassName || Features.SUBCLASSES[patch.subclass].name}`, req.user.id);
    await audit({
      actorId: req.user.id, action: 'character.subclass', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
      before: { subclass: null }, after: { ...patch, class: target.key }
    }, tx);
    return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
  });
  res.json({ ...present(updated, req.user), editable: rules.editableFields(updated, req.user) });
}));

// Subclases que se pueden elegir con los libros activos: [{ id, name, book, srd, hasText }]
router.get('/subclasses/:classKey', handle(async (req, res) => {
  const enabled = await contentBooks.enabledBookIds();
  res.json({ choice: Features.CHOICE[req.params.classKey] || null,
    options: Features.subclassesOf(req.params.classKey).filter((x) => enabled.has(Books.bookOf('subclass', x))) });
}));

// ─────────────── Dotes ───────────────

async function ownBuild(req) {
  const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!current || !canView(req.user, current)) throw new HttpError(404, 'Personaje no encontrado');
  if (current.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño puede cambiar las dotes de su personaje');
  if (['ARCHIVADO', 'SUSPENDIDO'].includes(current.status)) throw new HttpError(409, `No se puede cambiar un personaje ${current.status.toLowerCase()}`);
  const build = current.sheet?.build;
  if (!build || typeof build !== 'object') throw new HttpError(409, 'Este personaje no tiene ficha del asistente');
  const feats = Array.isArray(build.feats) ? build.feats : [];
  const total = sheetRules.featSlotsFor(build, current.level || 1); // con multiclase, cada clase según su nivel
  return { current, build, feats, total };
}

async function saveFeats(req, current, build, feats, note) {
  const sheet = { ...current.sheet, build: { ...build, feats } };
  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.character.updateMany({ where: { id: current.id, updatedAt: current.updatedAt }, data: { sheet } });
    if (r.count === 0) throw new HttpError(409, 'El personaje cambió mientras elegías. Recargá e intentá de nuevo.');
    const c = await tx.character.findUnique({ where: { id: current.id } });
    await saveVersion(tx, c, note, req.user.id);
    await audit({
      actorId: req.user.id, action: 'character.feat', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
      after: { feats: feats.map((f) => f.name) }
    }, tx);
    return tx.character.findUnique({ where: { id: c.id }, select: CHARACTER_SELECT });
  });
  return { ...present(updated, req.user), editable: rules.editableFields(updated, req.user) };
}

router.get('/:ref/feats', handle(async (req, res) => {
  const { feats, total } = await ownBuild(req);
  const enabled = await contentBooks.enabledBookIds();
  const taken = new Set(feats.map((f) => f.id));
  const options = (await contentBooks.allFeats())
    .filter((f) => (f.id === 'asi' || !taken.has(f.id)) && enabled.has(Books.bookOf('feat', f)))
    .map((f) => ({ ...f, bookName: Books.byId[Books.bookOf('feat', f)]?.name || '' }));
  res.json({ total, used: feats.length, options });
}));

// body: { id, up: ['FUE'] }. La dote tiene que ser de un libro activo y quedar un lugar libre.
router.post('/:ref/feat', handle(async (req, res) => {
  const { current, build, feats, total } = await ownBuild(req);
  if (feats.length >= total) throw new HttpError(409, 'Este personaje no tiene dotes por elegir');
  const enabled = await contentBooks.enabledBookIds();
  const feat = (await contentBooks.allFeats()).find((f) => f.id === String(req.body?.id || ''));
  if (!feat || !enabled.has(Books.bookOf('feat', feat))) throw new HttpError(400, 'Esa dote no está disponible');
  if (feat.id !== 'asi' && feats.some((f) => f.id === feat.id)) throw new HttpError(409, 'Ya tenés esa dote');
  const asked = [...new Set(Array.isArray(req.body?.up) ? req.body.up : [])];
  const max = feat.id === 'asi' ? 2 : feat.up.length ? 1 : 0;
  const up = asked.filter((a) => feat.up.includes(a)).slice(0, max);
  if (max && !up.length) throw new HttpError(400, 'Elegí qué característica mejora');
  const entry = { id: feat.id, name: feat.name, summary: feat.summary, ...(up.length ? { up } : {}) };
  res.json(await saveFeats(req, current, build, [...feats, entry], `Eligió dote: ${feat.name}`));
}));

// Quitar: solo en personajes Libres o en borrador (en un Cripta aprobado queda fija, como la subclase).
router.delete('/:ref/feat/:index', handle(async (req, res) => {
  const { current, build, feats } = await ownBuild(req);
  if (current.mode === 'CRIPTA' && current.status !== 'BORRADOR') throw new HttpError(409, 'En un personaje Cripta la dote queda fija');
  const i = Number(req.params.index);
  if (!Number.isInteger(i) || !feats[i]) throw new HttpError(404, 'No encontramos esa dote');
  res.json(await saveFeats(req, current, build, feats.filter((_, j) => j !== i), `Quitó dote: ${feats[i].name}`));
}));

// ─────────────── Loot semanal: +1 ficha semanal ───────────────
// Una vez por semana (se reinicia el lunes 00:00 de Argentina), lo pide el dueño (bot /loot_semanal o web).
router.post('/:ref/weekly-loot', handle(async (req, res) => {
  const current = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!current || !canView(req.user, current)) throw new HttpError(404, 'Personaje no encontrado');
  if (current.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño puede reclamar el loot semanal de su personaje');
  if (current.mode !== 'CRIPTA' || current.status !== 'APROBADO') {
    throw new HttpError(409, 'El loot semanal es para personajes Cripta aprobados');
  }
  const week = rules.lootWeek();
  const nextReset = rules.nextLootReset().toISOString();
  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.character.updateMany({
      where: { id: current.id, status: 'APROBADO', OR: [{ weeklyLootWeek: null }, { weeklyLootWeek: { not: week } }] },
      data: { weeklyTokens: { increment: 1 }, weeklyLootWeek: week }
    });
    if (r.count === 0) throw new HttpError(409, `${current.name} ya reclamó el loot de esta semana`, { alreadyClaimed: true, nextReset });
    const c = await tx.character.findUnique({ where: { id: current.id } });
    await audit({
      actorId: req.user.id, action: 'character.weekly_loot', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
      before: { weeklyTokens: current.weeklyTokens }, after: { weeklyTokens: c.weeklyTokens, week }
    }, tx);
    return c;
  });
  const up = rules.levelUpStatus(updated);
  res.json({
    id: updated.id, shortId: updated.shortId, name: updated.name, level: updated.level, xp: updated.xp,
    weeklyTokens: updated.weeklyTokens, week, nextReset, canLevelUp: up.ok, levelUp: up
  });
}));

// ─────────────── Residencia y alistamiento ───────────────
// El dueño marca la ciudad donde vive su PJ (o null para ninguna). Mudarse da de baja el alistamiento.
router.post('/:ref/residence', handle(async (req, res) => {
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!c || !canView(req.user, c)) throw new HttpError(404, 'Personaje no encontrado');
  if (c.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño puede elegir dónde vive su personaje');
  if (c.mode !== 'CRIPTA' || c.status === 'ARCHIVADO') throw new HttpError(409, 'La residencia es para personajes Cripta activos');
  const city = req.body?.city ?? null;
  if (city !== null && !World.CITY[city]) throw new HttpError(400, 'Esa ciudad no existe');
  if (city === c.residenceCity) return res.json({ residenceCity: c.residenceCity, enlistedCity: c.enlistedCity, enlistedAt: c.enlistedAt });
  const data = { residenceCity: city, ...(c.enlistedCity && c.enlistedCity !== city ? { enlistedCity: null, enlistedAt: null } : {}) };
  const u = await prisma.character.update({ where: { id: c.id }, data });
  await audit({
    actorId: req.user.id, action: 'character.residence', entityType: 'Character', entityId: c.id, source: req.source || 'WEB',
    before: { residenceCity: c.residenceCity, enlistedCity: c.enlistedCity }, after: { residenceCity: u.residenceCity, enlistedCity: u.enlistedCity }
  });
  res.json({ residenceCity: u.residenceCity, enlistedCity: u.enlistedCity, enlistedAt: u.enlistedAt, enlist: World.canEnlist(u) });
}));

// Alistarse (o darse de baja) en la fuerza de la ciudad de residencia: nivel 5+, Cripta aprobado.
router.post('/:ref/enlist', handle(async (req, res) => {
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!c || !canView(req.user, c)) throw new HttpError(404, 'Personaje no encontrado');
  if (c.ownerId !== req.user.id) throw new HttpError(403, 'Solo el dueño puede alistar a su personaje');
  const join = req.body?.enlisted !== false;
  if (join) {
    const can = World.canEnlist(c);
    if (!can.ok) throw new HttpError(409, can.reason);
  }
  const data = join
    ? (c.enlistedCity === c.residenceCity ? {} : { enlistedCity: c.residenceCity, enlistedAt: new Date() })
    : { enlistedCity: null, enlistedAt: null };
  const u = Object.keys(data).length ? await prisma.character.update({ where: { id: c.id }, data }) : c;
  if (u !== c) {
    await audit({
      actorId: req.user.id, action: join ? 'character.enlist' : 'character.unenlist', entityType: 'Character', entityId: c.id,
      source: req.source || 'WEB', before: { enlistedCity: c.enlistedCity }, after: { enlistedCity: u.enlistedCity }
    });
  }
  res.json({ residenceCity: u.residenceCity, enlistedCity: u.enlistedCity, enlistedAt: u.enlistedAt, force: World.CITY[u.enlistedCity]?.force || null });
}));

// ─────────────── Compartir con enlace ───────────────
// POST crea (o devuelve) el enlace público de solo lectura; DELETE lo revoca.
router.post('/:ref/share', handle(async (req, res) => {
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!c || c.ownerId !== req.user.id) throw new HttpError(404, 'Personaje no encontrado');
  if (c.status === 'ARCHIVADO') throw new HttpError(409, 'Un personaje archivado no se puede compartir');
  let token = c.shareToken;
  if (!token) {
    token = require('crypto').randomBytes(18).toString('base64url');
    await prisma.character.update({ where: { id: c.id }, data: { shareToken: token } });
    await audit({ actorId: req.user.id, action: 'character.share', entityType: 'Character', entityId: c.id, source: req.source || 'WEB' });
  }
  res.json({ shareToken: token });
}));

router.delete('/:ref/share', handle(async (req, res) => {
  const c = await prisma.character.findUnique({ where: whereRef(req.params.ref) });
  if (!c || c.ownerId !== req.user.id) throw new HttpError(404, 'Personaje no encontrado');
  if (c.shareToken) {
    await prisma.character.update({ where: { id: c.id }, data: { shareToken: null } });
    await audit({ actorId: req.user.id, action: 'character.unshare', entityType: 'Character', entityId: c.id, source: req.source || 'WEB' });
  }
  res.json({ shareToken: null });
}));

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
