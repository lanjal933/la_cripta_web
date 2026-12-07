// Reglas puras de trabajo, robo, bóveda y PdDM. Sin DB: se prueban solas.

const WORK = {
  MIN_HOURS: 1,
  MAX_HOURS: 6,
  MAX_HOURS_PER_DAY: 6, // el trabajo es un extra: la plata de verdad sale de jugar
  PER_HOUR_MIN: 5,
  PER_HOUR_MAX: 15,
  THEFT_CHANCE: 0.3,
  THEFT_WINDOW_MS: 5 * 60 * 1000,
  HOUR_MS: 60 * 60 * 1000
};

const VAULT = { EXTRA_KEY_CHANCE: 0.2, MAX_KEYS_PER_CHEST: 2 };

// Escala de riqueza buscada: <5.000 blines clase baja, 8.000 clase media, 20.000+ muy rico.
// Una sesión de 3 h deja unos 300-350 blines (paga + cofre + destacados), y dirigirla, lo mismo en PdDM.
const PLAY = { PER_HOUR: 60, MAX_HOURS: 6 };

// Plus de fin de mesa (van a la bóveda del personaje)
const HIGHLIGHTS = {
  mvp: { label: 'MVP de la Sesión', blines: 100 },
  heal: { label: 'Mayor Curación / Soporte', blines: 60 },
  dice: { label: 'Dado Destacado', blines: 40 },
  damage: { label: 'Mayor Daño en un Turno', blines: 60 },
  roleplay: { label: 'Mejor Roleplay', blines: 60 }
};

const PDDM = { PER_HOUR: 10, NOVICE_BONUS: 5, BLINES_RATE: 10, NOVICE_MAX_LEVEL: 2 };

// XP de una sesión completa según el nivel del personaje (rangos de la Cripta)
const SESSION_XP = [[4, 100], [10, 200], [16, 300], [20, 400]];

const DM_SHOP = {
  1: { id: 1, name: 'Bolsa de Blines de Gremio', cost: 10, kind: 'BLINES', blines: 120, desc: 'Otorga 120 blines a un PJ propio.' },
  2: { id: 2, name: 'Llave Maestra de Bóveda', cost: 15, kind: 'KEY', desc: 'Otorga 1 llave de bóveda a un PJ propio.' },
  3: { id: 3, name: 'Sello de Protagonista', cost: 35, kind: 'SEAL', desc: 'Cupo VIP (salta listas de espera y prioridad) en la próxima Misión Global.' },
  4: { id: 4, name: 'Bono de XP de Veterano', cost: 40, kind: 'XP', desc: 'La XP de una sesión completa de su nivel actual, sin jugarla.' },
  5: { id: 5, name: 'Bendición del Arquitecto', cost: 50, kind: 'BLESSING', desc: 'Ventaja en una tirada clave o consumible épico, solo en una Misión Global.' },
  6: { id: 6, name: 'Forja de Objeto a Medida', cost: 100, kind: 'FORGE', desc: 'Un objeto mágico poco común/raro aprobado para uno de sus PJ.' }
};

const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

/** Blines de una hora de trabajo (5 a 15). */
function hourlyBlines(rng = Math.random) {
  return int(rng, WORK.PER_HOUR_MIN, WORK.PER_HOUR_MAX);
}

function validHours(h) {
  return Number.isInteger(h) && h >= WORK.MIN_HOURS && h <= WORK.MAX_HOURS;
}

/**
 * Avanza un trabajo hasta `now`: acumula las horas cumplidas y decide los robos.
 * `job`: { hours, hoursDone, accrued, startedAt, robbableUntil }
 * Devuelve { hoursDone, accrued, finished, windows: [{ hour, amount }] }.
 * Cada hora completada tiene THEFT_CHANCE de abrir una ventana; solo la última queda abierta.
 */
function advanceJob(job, now, rng = Math.random) {
  const started = new Date(job.startedAt).getTime();
  const due = Math.min(job.hours, Math.floor((now.getTime() - started) / WORK.HOUR_MS));
  let { hoursDone, accrued } = job;
  const windows = [];
  while (hoursDone < due) {
    hoursDone += 1;
    accrued += hourlyBlines(rng);
    if (rng() < WORK.THEFT_CHANCE) {
      windows.push({ hour: hoursDone, at: new Date(started + hoursDone * WORK.HOUR_MS) });
    }
  }
  return { hoursDone, accrued, finished: hoursDone >= job.hours, windows };
}

const stealOpen = (job, now) => Boolean(job.robbableUntil) && new Date(job.robbableUntil).getTime() > now.getTime();

// ─────────── Cofres ───────────

/** Llaves de bóveda de un cofre: 1 garantizada y 20% de una extra (máx. 2). */
function chestKeys(rng = Math.random) {
  return rng() < VAULT.EXTRA_KEY_CHANCE ? VAULT.MAX_KEYS_PER_CHEST : 1;
}

// ─────────── Mesas ───────────

const ARG_OFFSET_MS = -3 * 60 * 60 * 1000;

/** Lunes 00:00 (UTC-3) de la semana de `now`, como Date UTC. */
function weekStart(now) {
  const local = new Date(now.getTime() + ARG_OFFSET_MS);
  const dow = (local.getUTCDay() + 6) % 7; // lunes = 0
  const mondayLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - dow);
  return new Date(mondayLocal - ARG_OFFSET_MS);
}

/** Próximo lunes 00:00 (UTC-3). */
const nextWeekStart = (now) => new Date(weekStart(now).getTime() + 7 * 24 * 60 * 60 * 1000);

/**
 * Orden de la lista de espera: primero los desplazados por una prioridad
 * (el último en ser desplazado queda al frente), luego 🗝️ y después por llegada.
 */
function waitlistOrder(list) {
  const t = (d) => new Date(d).getTime();
  return [...list].sort((a, b) => {
    if (Boolean(a.bumpedAt) !== Boolean(b.bumpedAt)) return a.bumpedAt ? -1 : 1;
    if (a.bumpedAt && b.bumpedAt) return t(b.bumpedAt) - t(a.bumpedAt);
    if (a.priority !== b.priority) return a.priority ? -1 : 1;
    return t(a.createdAt) - t(b.createdAt);
  });
}

/**
 * Decide la inscripción con prioridad. `confirmed` son los titulares actuales.
 * Devuelve { status: 'CONFIRMADO'|'ESPERA', bump: signup|null }.
 * Si la mesa está llena, desplaza al último titular sin prioridad (el que se anotó más tarde).
 */
function placeSignup({ slots, confirmed, priority, vip = false }) {
  if (confirmed.length < slots) return { status: 'CONFIRMADO', bump: null };
  if (!priority && !vip) return { status: 'ESPERA', bump: null };
  let victims = confirmed.filter((s) => !s.priority && !s.vip);
  // El Sello de Protagonista también salta a quienes tienen prioridad
  if (!victims.length && vip) victims = confirmed.filter((s) => !s.vip);
  if (!victims.length) return { status: 'ESPERA', bump: null };
  const last = victims.reduce((a, b) => (new Date(a.createdAt) > new Date(b.createdAt) ? a : b));
  return { status: 'CONFIRMADO', bump: last };
}

// ─────────── DMs ───────────

const levelXp = (level) => (SESSION_XP.find(([max]) => level <= max) || SESSION_XP[SESSION_XP.length - 1])[1];

/** Blines que cobra cada jugador al cerrar la mesa: por hora jugada (de a media hora, tope 6 h). */
function sessionPay(minutes) {
  const hours = Math.min(PLAY.MAX_HOURS, Math.round((minutes / 60) * 2) / 2);
  return Math.floor(hours * PLAY.PER_HOUR);
}

/** PdDM por una sesión: 10 por hora (se redondea a 0,5 h) + 5 si hubo novatos. */
function sessionPddm(minutes, hasNovice) {
  const hours = Math.round((minutes / 60) * 2) / 2;
  return Math.floor(hours * PDDM.PER_HOUR) + (hasNovice && minutes > 0 ? PDDM.NOVICE_BONUS : 0);
}

/**
 * Interpreta "DD/MM/AAAA" o frases como "hace un año", "hace 3 meses", "hace 2 semanas".
 * Devuelve Date o null.
 */
function parseFirstSession(text, now = new Date()) {
  const t = String(text || '').trim().toLowerCase();
  let m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) {
    const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    return d.getUTCMonth() === +m[2] - 1 && d <= now && +m[3] >= 1990 ? d : null;
  }
  m = t.match(/^hace\s+(un|una|\d+)\s*(d[ií]as?|semanas?|mes(?:es)?|a[nñ]os?)$/);
  if (!m) return null;
  const n = /^un/.test(m[1]) ? 1 : +m[1];
  const d = new Date(now);
  if (/^d/.test(m[2])) d.setUTCDate(d.getUTCDate() - n);
  else if (/^s/.test(m[2])) d.setUTCDate(d.getUTCDate() - 7 * n);
  else if (/^m/.test(m[2])) d.setUTCMonth(d.getUTCMonth() - n);
  else d.setUTCFullYear(d.getUTCFullYear() - n);
  return d;
}

/** Antigüedad legible: "1 año y 2 meses". */
function seniority(since, now = new Date()) {
  let months = (now.getUTCFullYear() - since.getUTCFullYear()) * 12 + now.getUTCMonth() - since.getUTCMonth();
  if (now.getUTCDate() < since.getUTCDate()) months -= 1;
  months = Math.max(0, months);
  const y = Math.floor(months / 12);
  const mo = months % 12;
  const parts = [y && `${y} ${y === 1 ? 'año' : 'años'}`, mo && `${mo} ${mo === 1 ? 'mes' : 'meses'}`].filter(Boolean);
  return parts.length ? parts.join(' y ') : 'menos de un mes';
}

module.exports = {
  WORK, VAULT, PLAY, HIGHLIGHTS, PDDM, DM_SHOP, hourlyBlines, validHours, advanceJob, stealOpen, chestKeys,
  weekStart, nextWeekStart, waitlistOrder, placeSignup, levelXp, sessionPay, sessionPddm, parseFirstSession, seniority
};
