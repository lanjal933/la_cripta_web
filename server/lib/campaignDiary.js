// Mesa virtual · Etapa 4: reglas del diario de campaña (quién ve, quién edita, validación).
// Sin base de datos: routes/campaignDiary.js lee, llama a estas funciones y guarda.
'use strict';

const KINDS = { PERSONAL: 'Diario personal', COMPARTIDO: 'Diario compartido', OFICIAL: 'Registro oficial' };
const LIMITS = { title: 120, body: 20000, place: 120, tag: 30, tags: 12, characters: 20 };

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/**
 * ¿Puede `viewer` leer la entrada? Personal: solo su autor, o el DM si la campaña lo permite
 * de forma explícita (diaryPersonalToDm). Compartido y oficial: todos los participantes.
 * viewer: { userId, isDm, settings }
 */
function canRead(entry, viewer) {
  if (entry.deletedAt) return false;
  if (entry.kind !== 'PERSONAL') return true;
  if (entry.authorId === viewer.userId) return true;
  return !!(viewer.isDm && viewer.settings?.diaryPersonalToDm);
}

/** Cláusula `where` de Prisma con lo que el viewer puede leer (el filtro va en la consulta, no en el front). */
function readableWhere(viewer) {
  const or = [{ kind: { in: ['COMPARTIDO', 'OFICIAL'] } }, { kind: 'PERSONAL', authorId: viewer.userId }];
  if (viewer.isDm && viewer.settings?.diaryPersonalToDm) or.push({ kind: 'PERSONAL' });
  return { deletedAt: null, OR: or };
}

/**
 * ¿Puede editar o borrar? Cada uno edita sus entradas; nadie edita las de otro (el DM tampoco toca
 * el diario de un jugador). El registro oficial lo editan solo DM y co-DM.
 */
function canEdit(entry, viewer) {
  if (entry.deletedAt) return false;
  if (entry.kind === 'OFICIAL') return !!viewer.isDm;
  return entry.authorId === viewer.userId;
}

/** ¿Qué tipos puede elegir? El jugador no publica en el registro oficial. */
const allowedKinds = ({ isDm }) => (isDm ? Object.keys(KINDS) : ['PERSONAL', 'COMPARTIDO']);

function cleanTags(raw) {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  const out = [];
  for (const t of list) {
    const v = str(String(t), LIMITS.tag).replace(/^#/, '').toLowerCase();
    if (v && !out.includes(v)) out.push(v);
    if (out.length >= LIMITS.tags) break;
  }
  return out;
}

/**
 * Valida y limpia una entrada. `partial` para PATCH (solo lo que vino).
 * `characterIds` se filtra contra los vínculos de la campaña (`validCharacterIds`).
 * Devuelve { data, errors }.
 */
function cleanEntry(body, { isDm, validCharacterIds = [], partial = false } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const data = {}, errors = [];
  const has = (k) => !partial || b[k] !== undefined;
  if (has('title')) {
    data.title = str(b.title, LIMITS.title);
    if (data.title.length < 2) errors.push('El título necesita al menos 2 caracteres.');
  }
  if (has('body')) {
    data.body = str(b.body, LIMITS.body);
    if (!data.body) errors.push('Escribí el contenido de la entrada.');
  }
  if (has('kind')) {
    data.kind = b.kind || 'PERSONAL';
    if (!allowedKinds({ isDm }).includes(data.kind)) errors.push(data.kind === 'OFICIAL' ? 'Solo el DM publica en el registro oficial.' : 'Tipo de entrada desconocido.');
  }
  if (has('date')) {
    const d = typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? new Date(`${b.date}T00:00:00Z`) : null;
    if (!d || isNaN(d)) errors.push('La fecha tiene que tener el formato AAAA-MM-DD.');
    else data.date = d;
  }
  if (has('time')) {
    const t = str(b.time, 5);
    if (t && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) errors.push('La hora tiene que tener el formato HH:MM.');
    else data.time = t || null;
  }
  if (has('tags')) data.tags = cleanTags(b.tags);
  if (has('place')) data.place = str(b.place, LIMITS.place) || null;
  if (has('characterIds')) {
    const ids = Array.isArray(b.characterIds) ? b.characterIds.map(String) : [];
    data.characterIds = [...new Set(ids.filter((id) => validCharacterIds.includes(id)))].slice(0, LIMITS.characters);
  }
  return { data, errors };
}

/** Filtros de la línea temporal (query string) → `where` de Prisma. */
function filterWhere(q = {}) {
  const where = {};
  const day = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : null);
  const from = day(q.from), to = day(q.to);
  if (from || to) where.date = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
  if (q.kind && KINDS[q.kind]) where.kind = q.kind;
  if (typeof q.author === 'string' && q.author) where.authorId = q.author;
  if (typeof q.tag === 'string' && q.tag.trim()) where.tags = { has: q.tag.trim().replace(/^#/, '').toLowerCase() };
  if (typeof q.character === 'string' && q.character) where.characterIds = { has: q.character };
  return where;
}

module.exports = { KINDS, LIMITS, canRead, readableWhere, canEdit, allowedKinds, cleanTags, cleanEntry, filterWhere };
