// Mesa virtual · Etapa 3: reglas puras del combate (iniciativa, orden, economía del turno, rondas).
// Sin base de datos: las rutas (routes/campaigns.js) leen, llaman a estas funciones y guardan.
'use strict';

const T = require('./sheet/table');

const TURN_KEYS = { action: 'Acción', bonus: 'Acción adicional', reaction: 'Reacción', move: 'Movimiento' };

/** Uso del turno recién empezado. La reacción se recupera al empezar tu propio turno. */
const freshTurn = () => ({ action: false, bonus: false, reaction: false, move: 0 });

function turnOf(raw) {
  const t = raw && typeof raw === 'object' ? raw : {};
  return { action: !!t.action, bonus: !!t.bonus, reaction: !!t.reaction, move: Math.max(0, Math.min(999, Math.trunc(Number(t.move) || 0))) };
}

/** Tirada de iniciativa: 1d20 + modificador. */
function rollInitiative(mod, rng) {
  const die = rng(20);
  const m = Math.trunc(Number(mod) || 0);
  return { die, mod: m, total: die + m };
}

/**
 * Ordena de mayor a menor iniciativa y aplica el desempate de la campaña.
 * `list`: [{ id, kind, initiative, initMod, order, tie? }]. Quien no tiró queda al final.
 * Devuelve [{ id, order, tie: { by, value } | null }] (tie solo en los empatados).
 * Con 'dado' tira 1d20 para los empatados (se guarda para no volver a tirar);
 * 'manual' respeta el orden que había y deja marcado el empate para que lo resuelva el DM.
 */
function orderCombatants(list, tiebreak, rng) {
  const rows = list.map((c) => ({ ...c, tieValue: c.tie && typeof c.tie.value === 'number' ? c.tie.value : null }));
  const groups = new Map();
  for (const r of rows) if (r.initiative != null) {
    const k = r.initiative;
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  const tied = new Set();
  for (const g of groups.values()) if (g.length > 1) for (const r of g) tied.add(r.id);
  if (tiebreak === 'dado') for (const r of rows) if (tied.has(r.id) && r.tieValue == null) r.tieValue = rng(20);
  const cmpTie = (a, b) => {
    if (tiebreak === 'manual') return a.order - b.order;
    if (tiebreak === 'pj' && a.kind !== b.kind) return a.kind === 'PJ' ? -1 : 1;
    if (tiebreak === 'dado') return (b.tieValue || 0) - (a.tieValue || 0) || a.order - b.order;
    return (b.initMod || 0) - (a.initMod || 0) || (a.kind !== b.kind ? (a.kind === 'PJ' ? -1 : 1) : 0) || a.order - b.order;
  };
  rows.sort((a, b) => {
    if (a.initiative == null || b.initiative == null) return a.initiative == null ? (b.initiative == null ? a.order - b.order : 1) : -1;
    return b.initiative - a.initiative || cmpTie(a, b);
  });
  return rows.map((r, i) => ({
    id: r.id, order: i,
    tie: tied.has(r.id) ? { by: tiebreak, value: tiebreak === 'dado' ? r.tieValue : tiebreak === 'mod' ? r.initMod || 0 : null } : null
  }));
}

/**
 * Siguiente o anterior participante activo. `ids`: orden actual (sin retirados).
 * Devuelve { currentId, round } con la ronda ajustada al dar la vuelta.
 */
function step(ids, currentId, round, dir = 1) {
  if (!ids.length) return { currentId: null, round };
  let i = ids.indexOf(currentId);
  if (i < 0) return { currentId: ids[0], round: Math.max(1, round) };
  i += dir;
  if (i >= ids.length) return { currentId: ids[0], round: round + 1 };
  if (i < 0) return round > 1 ? { currentId: ids[ids.length - 1], round: round - 1 } : { currentId: ids[0], round: 1 };
  return { currentId: ids[i], round };
}

/**
 * Como `step`, pero saltea a quienes no pueden actuar (`skip(id)` → true: criaturas caídas).
 * Si todos están caídos, se queda en el paso simple.
 */
function stepActive(ids, currentId, round, dir, skip) {
  let r = step(ids, currentId, round, dir);
  for (let n = 0; n < ids.length && skip(r.currentId) && r.currentId !== currentId; n++) r = step(ids, r.currentId, r.round, dir);
  return skip(r.currentId) ? step(ids, currentId, round, dir) : r;
}

/** Categoría de la consola → casillero del turno (las especiales y pasivas no consumen). */
const slotOf = (cat) => (['action', 'bonus', 'reaction'].includes(cat) ? cat : null);

/**
 * ¿Puede usar algo de esta categoría ahora? Acción y adicional solo en su turno; la reacción, una por ronda
 * (se recupera al empezar su turno). Devuelve el texto del problema o null.
 */
function useProblem(turn, cat, { isTurn }) {
  const k = slotOf(cat);
  if (!k) return null;
  if (k !== 'reaction' && !isTurn) return `No es tu turno: la ${TURN_KEYS[k].toLowerCase()} se usa en tu turno.`;
  if (turn[k]) return k === 'reaction' ? 'Ya usaste tu reacción: se recupera al empezar tu próximo turno.' : `Ya usaste tu ${TURN_KEYS[k].toLowerCase()} en este turno.`;
  return null;
}

/** ¿Esta acción necesita la aprobación del DM según la campaña? */
function needsApproval(mode, { spent = [] } = {}) {
  if (mode === 'todas') return true;
  if (mode === 'recursos') return spent.length > 0;
  return false;
}

/** Lo que quedó sin usar al terminar el turno (para avisar antes de cerrarlo). */
function leftovers(turn, speed) {
  const out = [];
  if (!turn.action) out.push('Acción');
  if (!turn.bonus) out.push('Acción adicional');
  if (speed > 0 && turn.move < speed) out.push(`Movimiento (${speed - turn.move} pies)`);
  return out;
}

/**
 * Fin del turno de un participante: las condiciones «por rondas» bajan una ronda y vencen en 0;
 * las de salvación generan un recordatorio. Devuelve { conditions, expired, reminders }.
 */
function tickConditions(conditions) {
  const expired = [], reminders = [], out = [];
  for (const c of conditions || []) {
    const name = T.CONDITIONS[c.id] || c.name || c.id;
    if (c.removal === 'rondas' && Number.isInteger(c.rounds)) {
      const rounds = c.rounds - 1;
      if (rounds <= 0) { expired.push(name); continue; }
      out.push({ ...c, rounds });
      continue;
    }
    if (c.removal === 'salvacion') reminders.push(`${name}: ${c.save || 'salvación para quitarla'}`);
    out.push(c);
  }
  return { conditions: out, expired, reminders };
}

/** Vida aproximada para los jugadores. */
function lifeBand(hp, max) {
  if (hp <= 0) return 'Caído';
  if (hp >= max) return 'Ileso';
  return hp * 2 > max ? 'Herido' : 'Malherido';
}

/** Estado de una criatura en el encuentro. */
function creatureState(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const hpMax = Math.max(1, Math.min(9999, Math.trunc(Number(s.hpMax) || 1)));
  const hp = Number.isFinite(Number(s.hp)) ? Math.max(0, Math.min(hpMax, Math.trunc(Number(s.hp)))) : hpMax;
  return {
    hp, hpMax,
    temp: Math.max(0, Math.trunc(Number(s.temp) || 0)),
    ac: Math.max(0, Math.min(40, Math.trunc(Number(s.ac) || 10))),
    conditions: Array.isArray(s.conditions) ? s.conditions.filter((c) => c && typeof c.id === 'string').slice(0, 20) : [],
    turn: turnOf(s.turn)
  };
}

module.exports = { TURN_KEYS, freshTurn, turnOf, rollInitiative, orderCombatants, step, stepActive, slotOf, useProblem, needsApproval, leftovers, tickConditions, lifeBand, creatureState };
