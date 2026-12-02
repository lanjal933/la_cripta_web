// Reglas de expediciones del West Marches. Funciones puras, sin DB.
const { atLeast } = require('./characterRules');

const ACTIVE_SIGNUP = ['PENDIENTE', 'CONFIRMADO', 'ESPERA'];
const VISIBLE_STATUSES = ['ABIERTA', 'CERRADA', 'EN_CURSO', 'FINALIZADA', 'CANCELADA'];

// Límites de recompensa por asistente en un cierre
const MAX_XP_REWARD = 50000;
const MAX_BLINES_REWARD = 100000;

// ─────────────── Máquina de estados ───────────────
const TRANSITIONS = {
  publish:  { from: ['BORRADOR'], to: 'ABIERTA' },
  close:    { from: ['ABIERTA'], to: 'CERRADA' },
  reopen:   { from: ['CERRADA'], to: 'ABIERTA' },
  start:    { from: ['ABIERTA', 'CERRADA'], to: 'EN_CURSO' },
  cancel:   { from: ['BORRADOR', 'ABIERTA', 'CERRADA'], to: 'CANCELADA', reasonRequired: true },
  finish:   { from: ['ABIERTA', 'CERRADA', 'EN_CURSO'], to: 'FINALIZADA' }
};

const isManager = (user, exp) => exp.dmId === user.id || atLeast(user, 'ADMIN');

function checkTransition(action, exp, user, reason) {
  const t = TRANSITIONS[action];
  if (!t) return { ok: false, status: 400, error: 'Acción desconocida' };
  if (!isManager(user, exp)) return { ok: false, status: 403, error: 'Solo el DM de la expedición o un admin' };
  if (!t.from.includes(exp.status)) {
    return { ok: false, status: 409, error: `No se puede ${action} una expedición en estado ${exp.status}` };
  }
  if (t.reasonRequired && !(typeof reason === 'string' && reason.trim().length >= 3)) {
    return { ok: false, status: 400, error: 'El motivo es obligatorio' };
  }
  return { ok: true, to: t.to };
}

// ─────────────── Validación de datos ───────────────
const text = (v, max, required = false) =>
  v === undefined ? !required : (v === null && !required) || (typeof v === 'string' && v.trim().length > 0 && v.length <= max);

const FIELDS = {
  title: (v) => text(v, 100, true),
  description: (v) => text(v, 4000, true),
  objective: (v) => text(v, 500),
  region: (v) => text(v, 80),
  style: (v) => text(v, 40),
  requirements: (v) => text(v, 500),
  startsAt: (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v)),
  durationMin: (v) => Number.isInteger(v) && v >= 30 && v <= 720,
  slots: (v) => Number.isInteger(v) && v >= 1 && v <= 12,
  minLevel: (v) => Number.isInteger(v) && v >= 1 && v <= 20,
  maxLevel: (v) => Number.isInteger(v) && v >= 1 && v <= 20,
  selectionMode: (v) => v === 'AUTO' || v === 'MANUAL'
};
const REQUIRED_ON_CREATE = ['title', 'description', 'startsAt', 'durationMin', 'slots'];

/**
 * Valida datos de creación (partial=false) o edición (partial=true).
 * @param {object} body
 * @param {{ partial?: boolean, current?: object, now?: Date }} opts
 */
function validateExpeditionInput(body, { partial = false, current = null, now = new Date() } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'Body inválido' };
  const data = {};
  for (const [k, valid] of Object.entries(FIELDS)) {
    if (!(k in body)) continue;
    if (!valid(body[k])) return { ok: false, error: `Valor inválido para "${k}"` };
    data[k] = typeof body[k] === 'string' && k !== 'startsAt' ? body[k].trim() : body[k];
  }
  if (!partial) {
    const missing = REQUIRED_ON_CREATE.filter((k) => data[k] === undefined);
    if (missing.length) return { ok: false, error: `Faltan campos: ${missing.join(', ')}` };
  }
  if (data.startsAt !== undefined) {
    data.startsAt = new Date(data.startsAt);
    if (data.startsAt.getTime() < now.getTime() - 5 * 60 * 1000) return { ok: false, error: 'La fecha no puede estar en el pasado' };
  }
  const minL = data.minLevel ?? current?.minLevel ?? 1;
  const maxL = data.maxLevel ?? current?.maxLevel ?? 20;
  if (minL > maxL) return { ok: false, error: 'El nivel mínimo no puede superar al máximo' };
  return { ok: true, data };
}

// ─────────────── Inscripción ───────────────

/** ¿Puede este personaje anotarse a esta expedición? (sin mirar cupos ni solapamientos) */
function checkSignupEligibility(exp, character, user) {
  if (exp.status !== 'ABIERTA') return { ok: false, status: 409, error: 'La inscripción no está abierta' };
  if (exp.dmId === user.id) return { ok: false, status: 400, error: 'No podés anotarte a tu propia expedición' };
  if (!character || character.ownerId !== user.id) return { ok: false, status: 404, error: 'Personaje no encontrado' };
  if (character.mode !== 'CRIPTA' || character.status !== 'APROBADO') {
    return { ok: false, status: 400, error: 'Solo personajes Cripta aprobados participan del West Marches' };
  }
  if (character.level < exp.minLevel || character.level > exp.maxLevel) {
    return { ok: false, status: 400, error: `Esta expedición es para niveles ${exp.minLevel}–${exp.maxLevel}` };
  }
  return { ok: true };
}

/** Estado inicial de una inscripción nueva según modo y cupos ocupados. */
function initialSignupStatus(exp, confirmedCount) {
  if (exp.selectionMode === 'MANUAL') return 'PENDIENTE';
  return confirmedCount < exp.slots ? 'CONFIRMADO' : 'ESPERA';
}

const endOf = (e) => new Date(new Date(e.startsAt).getTime() + e.durationMin * 60000);

/** ¿Se superponen dos expediciones en el tiempo? */
function overlaps(a, b) {
  return new Date(a.startsAt) < endOf(b) && new Date(b.startsAt) < endOf(a);
}

// ─────────────── Cierre ───────────────

/**
 * Valida el cuerpo de cierre.
 * attendees: [{ signupId, attended: boolean, xp?: int, blines?: int }]
 * Solo se pueden marcar inscripciones CONFIRMADAS; cada una una sola vez.
 */
function validateFinish(body, confirmedSignupIds) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Body inválido' };
  const { summary, worldChanges, attendees } = body;
  if (!text(summary, 4000, true)) return { ok: false, error: 'El resumen es obligatorio' };
  if (!text(worldChanges, 4000)) return { ok: false, error: 'Cambios del mundo inválidos' };
  if (!Array.isArray(attendees)) return { ok: false, error: 'attendees debe ser una lista' };

  const valid = new Set(confirmedSignupIds);
  const seen = new Set();
  const list = [];
  for (const a of attendees) {
    if (!a || typeof a.signupId !== 'string' || !valid.has(a.signupId)) {
      return { ok: false, error: 'Inscripción inválida en la lista de asistentes' };
    }
    if (seen.has(a.signupId)) return { ok: false, error: 'Inscripción repetida' };
    seen.add(a.signupId);
    const attended = a.attended === true;
    const xp = a.xp ?? 0;
    const blines = a.blines ?? 0;
    if (!Number.isInteger(xp) || xp < 0 || xp > MAX_XP_REWARD) return { ok: false, error: `XP inválida (0–${MAX_XP_REWARD})` };
    if (!Number.isInteger(blines) || blines < 0 || blines > MAX_BLINES_REWARD) {
      return { ok: false, error: `Blines inválidos (0–${MAX_BLINES_REWARD})` };
    }
    if (!attended && (xp || blines)) return { ok: false, error: 'Un ausente no recibe recompensas' };
    list.push({ signupId: a.signupId, attended, xp, blines });
  }
  // Toda inscripción confirmada debe quedar marcada como asistió o ausente.
  if (seen.size !== valid.size) return { ok: false, error: 'Marcá asistencia de todos los confirmados' };
  return {
    ok: true,
    data: {
      summary: summary.trim(),
      worldChanges: typeof worldChanges === 'string' && worldChanges.trim() ? worldChanges.trim() : null,
      attendees: list
    }
  };
}

module.exports = {
  ACTIVE_SIGNUP,
  VISIBLE_STATUSES,
  MAX_XP_REWARD,
  MAX_BLINES_REWARD,
  TRANSITIONS,
  isManager,
  checkTransition,
  validateExpeditionInput,
  checkSignupEligibility,
  initialSignupStatus,
  overlaps,
  validateFinish
};
