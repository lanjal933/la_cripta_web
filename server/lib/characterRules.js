// Reglas de negocio de personajes. Funciones puras: sin DB, fáciles de testear.
const crypto = require('crypto');
const sheetRules = require('./sheet/rules');

const ROLE_RANK = { PLAYER: 0, DM: 1, DM_AVANZADO: 2, ADMIN: 3 };
const atLeast = (user, role) => ROLE_RANK[user.role] >= ROLE_RANK[role];

// ─────────────── DNI Cripta ───────────────
// Sin caracteres ambiguos (0/O, 1/I/L). 30^6 ≈ 729 millones de combinaciones.
const SHORT_ID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function generateShortId() {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (const b of bytes) out += SHORT_ID_ALPHABET[b % SHORT_ID_ALPHABET.length];
  return `CR-${out}`;
}

const SHORT_ID_RE = /^CR-[2-9A-HJKMNP-Z]{6}$/;

// ─────────────── Progresión del servidor ───────────────
// La XP ya no sube el nivel sola: el jugador sube con "Subir nivel" cuando tiene la XP
// y gasta las fichas semanales que pide la tabla (sheet/rules.js → PROGRESSION).
const { PROGRESSION, MAX_SERVER_LEVEL, levelUpStatus, tierOf, LIBRE_XP, libreXpFor } = sheetRules;

/** Semana ISO ("2026-W49") en hora de Argentina (UTC−3): el loot semanal se reinicia el lunes a las 00:00. */
function lootWeek(date = new Date()) {
  const d = new Date(date.getTime() - 3 * 3600 * 1000);
  const day = (d.getUTCDay() + 6) % 7; // lunes = 0
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const week = 1 + Math.floor((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / (7 * 86400000));
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Próximo reinicio del loot semanal (lunes 00:00 de Argentina) como Date. */
function nextLootReset(date = new Date()) {
  const d = new Date(date.getTime() - 3 * 3600 * 1000);
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 7) + 3 * 3600 * 1000);
}

// ─────────────── Máquina de estados ───────────────
// acción → { from: estados válidos, to: estado final, who: quién puede }
const TRANSITIONS = {
  submit:     { from: ['BORRADOR', 'SIN_APROBAR'], to: 'PENDIENTE', who: 'owner', modes: ['CRIPTA'] },
  withdraw:   { from: ['PENDIENTE'], to: 'BORRADOR', who: 'owner', modes: ['CRIPTA'] },
  approve:    { from: ['PENDIENTE'], to: 'APROBADO', who: 'DM', modes: ['CRIPTA'] },
  reject:     { from: ['PENDIENTE'], to: 'BORRADOR', who: 'DM', modes: ['CRIPTA'], reasonRequired: true },
  suspend:    { from: ['APROBADO'], to: 'SUSPENDIDO', who: 'ADMIN', reasonRequired: true },
  reactivate: { from: ['SUSPENDIDO'], to: 'APROBADO', who: 'ADMIN', reasonRequired: true },
  archive:    { from: ['BORRADOR', 'SIN_APROBAR', 'PENDIENTE', 'APROBADO', 'SUSPENDIDO'], to: 'ARCHIVADO', who: 'ownerOrAdmin' },
  // Desarchivar vuelve a borrador: la aprobación anterior no se recupera sola.
  unarchive:  { from: ['ARCHIVADO'], to: 'BORRADOR', who: 'ownerOrAdmin' }
};

/**
 * Valida una transición de estado.
 * @returns {{ ok: true, to: string } | { ok: false, status: number, error: string }}
 */
function checkTransition(action, character, user, reason) {
  const t = TRANSITIONS[action];
  if (!t) return { ok: false, status: 400, error: 'Acción desconocida' };

  const isOwner = character.ownerId === user.id;
  const allowed =
    (t.who === 'owner' && isOwner) ||
    (t.who === 'ownerOrAdmin' && (isOwner || atLeast(user, 'ADMIN'))) ||
    (t.who === 'DM' && atLeast(user, 'DM')) ||
    (t.who === 'ADMIN' && atLeast(user, 'ADMIN'));
  if (!allowed) return { ok: false, status: 403, error: 'No tenés permiso para esta acción' };

  // Un DM no aprueba ni rechaza su propio personaje (un ADMIN sí puede).
  if ((action === 'approve' || action === 'reject') && isOwner && !atLeast(user, 'ADMIN')) {
    return { ok: false, status: 403, error: 'Otro DM tiene que revisar tu personaje' };
  }
  if (t.modes && !t.modes.includes(character.mode)) {
    return { ok: false, status: 400, error: `Solo aplica a personajes ${t.modes.join('/')}` };
  }
  if (!t.from.includes(character.status)) {
    return { ok: false, status: 409, error: `No se puede ${action} un personaje en estado ${character.status}` };
  }
  if (t.reasonRequired && !(typeof reason === 'string' && reason.trim().length >= 3)) {
    return { ok: false, status: 400, error: 'El motivo es obligatorio' };
  }
  return { ok: true, to: t.to };
}

// ─────────────── Edición ───────────────
const BASIC_FIELDS = ['name', 'race', 'class', 'background', 'portrait', 'sheet'];
const PROGRESSION_FIELDS = ['level', 'xp'];

/**
 * Qué campos puede editar `user` sobre `character` ahora mismo.
 * - LIBRE: el dueño edita todo, incluida la progresión.
 * - CRIPTA borrador/sin aprobar/en revisión: el dueño edita la ficha, nunca nivel/XP
 *   (en revisión puede aplicar lo que le recomiende el DM sin retirarla).
 * - CRIPTA aprobado: el dueño solo edita retrato y narrativa (sheet.narrative).
 * - Suspendido o archivado: bloqueado.
 * - Los ADMIN pueden corregir cualquier campo (queda auditado con motivo).
 * @returns {{ fields: string[], narrativeOnly: boolean }}
 */
function editableFields(character, user) {
  const isOwner = character.ownerId === user.id;
  const none = { fields: [], narrativeOnly: false };

  if (atLeast(user, 'ADMIN') && character.status !== 'ARCHIVADO') {
    return { fields: [...BASIC_FIELDS, ...PROGRESSION_FIELDS], narrativeOnly: false };
  }
  if (!isOwner) return none;

  if (character.mode === 'LIBRE') {
    return ['ARCHIVADO', 'SUSPENDIDO'].includes(character.status)
      ? none
      : { fields: [...BASIC_FIELDS, ...PROGRESSION_FIELDS], narrativeOnly: false };
  }
  if (['BORRADOR', 'SIN_APROBAR', 'PENDIENTE'].includes(character.status)) {
    return { fields: BASIC_FIELDS, narrativeOnly: false };
  }
  if (character.status === 'APROBADO') {
    return { fields: ['portrait', 'sheet'], narrativeOnly: true };
  }
  return none;
}

/** Equipo inicial: con el personaje aprobado solo se resuelven elecciones "(a)/(b)". */
function validateEquipmentPick(before, after) {
  const errors = sheetRules.equipmentPickErrors(before, after);
  return errors.length ? { ok: false, error: errors[0], errors } : { ok: true };
}

// ─────────────── Validación de entrada ───────────────
const MAX_SHEET_BYTES = 64 * 1024;

const isShortText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const VALIDATORS = {
  name: (v) => isShortText(v, 60),
  race: (v) => v === null || isShortText(v, 60),
  class: (v) => v === null || isShortText(v, 60),
  background: (v) => v === null || isShortText(v, 60),
  portrait: (v) => v === null || (typeof v === 'string' && v.length <= 500 && /^https:\/\//.test(v)),
  sheet: (v) => isPlainObject(v) && Buffer.byteLength(JSON.stringify(v)) <= MAX_SHEET_BYTES,
  level: (v) => Number.isInteger(v) && v >= 1 && v <= 20,
  xp: (v) => Number.isInteger(v) && v >= 0 && v <= 10_000_000
};

/**
 * Filtra y valida un body contra los campos permitidos.
 * @returns {{ ok: true, data: object } | { ok: false, error: string }}
 */
function pickValid(body, allowedFields) {
  if (!isPlainObject(body)) return { ok: false, error: 'Body inválido' };
  const data = {};
  for (const key of Object.keys(body)) {
    if (!(key in VALIDATORS)) continue; // campos desconocidos se ignoran
    if (!allowedFields.includes(key)) return { ok: false, error: `No podés editar el campo "${key}"` };
    if (!VALIDATORS[key](body[key])) return { ok: false, error: `Valor inválido para "${key}"` };
    data[key] = typeof body[key] === 'string' ? body[key].trim() : body[key];
  }
  return { ok: true, data };
}

// ─────────────── Ficha legal de entrada (modo Cripta) ───────────────
/**
 * Una ficha Cripta tiene que salir legal del asistente: compra de puntos o arreglo estándar,
 * bonos raciales bien repartidos, competencias y conjuros dentro de los límites de nivel 1.
 * `fields` trae race/class/background del personaje para comprobar que coincidan.
 * @returns {{ ok: true } | { ok: false, error: string, errors: string[] }}
 */
/**
 * Narrativa, objetos propios y equipado (todos los modos).
 * @returns {{ ok: true } | { ok: false, error: string, errors: string[] }}
 */
function validateSheetExtras(sheet, mode) {
  const errors = sheetRules.sheetExtrasErrors(sheet, mode);
  return errors.length ? { ok: false, error: errors[0], errors } : { ok: true };
}

function validateCriptaSheet(sheet, fields = {}) {
  const errors = [...sheetRules.validateBuild(sheet, { mode: 'CRIPTA', ...fields }), ...sheetRules.sheetExtrasErrors(sheet, 'CRIPTA')];
  return errors.length
    ? { ok: false, error: `Ficha Cripta no válida: ${errors[0]}`, errors }
    : { ok: true };
}

// Snapshot que se guarda en CharacterVersion.
const snapshotOf = (c) => ({
  name: c.name, race: c.race, class: c.class, background: c.background,
  level: c.level, xp: c.xp, portrait: c.portrait, sheet: c.sheet,
  mode: c.mode, status: c.status
});

module.exports = {
  generateShortId,
  SHORT_ID_RE,
  PROGRESSION,
  MAX_SERVER_LEVEL,
  levelUpStatus,
  tierOf,
  LIBRE_XP,
  libreXpFor,
  lootWeek,
  nextLootReset,
  TRANSITIONS,
  checkTransition,
  editableFields,
  pickValid,
  validateCriptaSheet,
  validateSheetExtras,
  validateEquipmentPick,
  snapshotOf,
  atLeast
};
