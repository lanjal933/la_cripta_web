// Mesa virtual: fórmulas de dados, permisos de auto-gestión y estado de juego de un PJ en una campaña.
// Módulo compartido (UMD): el servidor tira y valida; el navegador arma la fórmula y la muestra.
// Se copia a js/character/sheet/ con `node server/scripts/sync-sheet.js`.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CriptaTable = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DICE = [4, 6, 8, 10, 12, 20, 100];
  const LIMITS = { maxDice: 50, maxSides: 100, maxMod: 100, maxLength: 60, maxTerms: 12 };

  /**
   * "2d6 + 1d4 - 1" → { terms, errors }. Acepta "d20" (= 1d20), espacios y signos.
   * Solo dados de 2 a 100 caras y modificadores enteros: nada de funciones ni expresiones libres.
   */
  function parseFormula(input) {
    const raw = String(input == null ? '' : input).trim().toLowerCase().replace(/\s+/g, '');
    const errors = [];
    if (!raw) return { terms: [], errors: ['Escribí una tirada, por ejemplo 1d20+4.'] };
    if (raw.length > LIMITS.maxLength) return { terms: [], errors: [`La fórmula es demasiado larga (máx. ${LIMITS.maxLength} caracteres).`] };
    if (!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(raw)) {
      return { terms: [], errors: ['Fórmula inválida. Usá dados y números, por ejemplo 2d6+3 o 1d8+1d4+2.'] };
    }
    const terms = [];
    const re = /([+-]?)(\d*d\d+|\d+)/g;
    let m, dice = 0;
    while ((m = re.exec(raw))) {
      const sign = m[1] === '-' ? -1 : 1;
      if (m[2].includes('d')) {
        const [c, s] = m[2].split('d');
        const count = c === '' ? 1 : Number(c);
        const sides = Number(s);
        if (count < 1) errors.push('Cada dado necesita al menos 1 unidad.');
        if (sides < 2 || sides > LIMITS.maxSides) errors.push(`Los dados van de 2 a ${LIMITS.maxSides} caras (d${sides} no existe).`);
        dice += count;
        terms.push({ kind: 'dice', count, sides, sign });
      } else {
        const value = Number(m[2]) * sign;
        if (Math.abs(value) > LIMITS.maxMod) errors.push(`El modificador va de −${LIMITS.maxMod} a +${LIMITS.maxMod}.`);
        terms.push({ kind: 'mod', value });
      }
    }
    if (!terms.some((t) => t.kind === 'dice')) errors.push('La tirada tiene que incluir al menos un dado.');
    if (dice > LIMITS.maxDice) errors.push(`Como máximo ${LIMITS.maxDice} dados por tirada.`);
    if (terms.length > LIMITS.maxTerms) errors.push(`Como máximo ${LIMITS.maxTerms} términos.`);
    return { terms: errors.length ? [] : terms, errors: [...new Set(errors)] };
  }

  /** Fórmula canónica: "1d20 + 4", "2d6 − 1" (para mostrar y guardar). */
  function formatTerms(terms) {
    return terms.map((t, i) => {
      const neg = t.kind === 'dice' ? t.sign < 0 : t.value < 0;
      const body = t.kind === 'dice' ? `${t.count}d${t.sides}` : String(Math.abs(t.value));
      return i === 0 ? (neg ? `-${body}` : body) : `${neg ? '-' : '+'} ${body}`;
    }).join(' ');
  }

  /** Arma una fórmula desde la selección de dados del constructor (dados grandes primero): { 20: 1, 6: 2 }, mod 3 → "1d20 + 2d6 + 3". */
  function buildFormula(counts, mod) {
    const terms = DICE.slice().reverse().filter((s) => counts && counts[s] > 0).map((s) => ({ kind: 'dice', count: counts[s], sides: s, sign: 1 }));
    const v = Math.trunc(Number(mod) || 0);
    if (v) terms.push({ kind: 'mod', value: v });
    return formatTerms(terms);
  }

  /**
   * Tira con el generador dado (rng(sides) → entero 1..sides). El servidor pasa crypto.randomInt.
   * Devuelve { formula, terms (con results), total, modifier }.
   */
  function roll(input, rng) {
    const { terms, errors } = parseFormula(input);
    if (errors.length) return { errors };
    let total = 0, modifier = 0;
    const out = terms.map((t) => {
      if (t.kind === 'mod') { total += t.value; modifier += t.value; return { ...t }; }
      const results = [];
      for (let i = 0; i < t.count; i++) results.push(rng(t.sides));
      const sum = results.reduce((a, b) => a + b, 0);
      total += t.sign * sum;
      return { ...t, results, sum };
    });
    return { errors: [], formula: formatTerms(terms), terms: out, total, modifier };
  }

  // ─────────────── Auto-gestión ───────────────
  // Qué puede tocar el jugador de su propio PJ en la mesa. El DM siempre puede todo.
  const SELF_FIELDS = {
    hp: 'Vida actual',
    temp: 'Puntos de golpe temporales',
    conditions: 'Condiciones',
    hands: 'Objetos en las manos',
    slots: 'Espacios de conjuro',
    resources: 'Recursos de clase y usos'
  };
  const DEFAULT_SETTINGS = {
    selfManage: { hp: false, temp: false, conditions: false, hands: true, slots: true, resources: true },
    defaultVisibility: 'PUBLICA',
    allowPrivateRolls: true,     // jugador + DM
    multiCharacter: false,       // ¿un jugador puede tener varios PJ activos a la vez?
    // Etapa 3 · combate
    approval: 'recursos',        // ninguna | recursos (las que gastan espacios, cargas o usos) | todas
    tiebreak: 'mod',             // mod (mayor modificador) | pj (jugadores primero) | dado (desempate con d20) | manual
    pcInitiative: 'PUBLICA',     // PUBLICA | PRIVADA (jugador + DM)
    creatureInitiative: 'DM',    // DM (oculta) | PUBLICA
    hiddenMode: 'anonimo',       // anonimo («Participante no identificado») | oculto (no aparece)
    creatureLife: 'banda',       // banda (Ileso/Herido/Malherido/Caído) | numeros | oculta
    // Etapa 4 · campaña
    diaryPersonalToDm: false,    // ¿el DM puede leer los diarios personales? (configuración explícita, 9.2)
    nextSession: null            // { at: 'YYYY-MM-DDTHH:MM', note } próxima sesión programada
  };
  const COMBAT_OPTIONS = {
    approval: { ninguna: 'Sin aprobación: todo se registra solo', recursos: 'Solo las que gastan espacios, cargas o usos', todas: 'Todas las acciones del combate' },
    tiebreak: { mod: 'Mayor modificador de iniciativa', pj: 'Los jugadores primero', dado: 'Desempate con 1d20', manual: 'Lo resuelve el DM' },
    pcInitiative: { PUBLICA: 'Pública', PRIVADA: 'Solo el jugador y el DM' },
    creatureInitiative: { DM: 'Oculta (solo el DM)', PUBLICA: 'Pública' },
    hiddenMode: { anonimo: 'Como «Participante no identificado»', oculto: 'No aparecen en la línea' },
    creatureLife: { banda: 'Aproximada (Ileso, Herido…)', numeros: 'Puntos de golpe exactos', oculta: 'Oculta' }
  };

  function settingsOf(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const self = { ...DEFAULT_SETTINGS.selfManage };
    for (const k of Object.keys(self)) if (s.selfManage && typeof s.selfManage[k] === 'boolean') self[k] = s.selfManage[k];
    return {
      selfManage: self,
      defaultVisibility: ['PUBLICA', 'PRIVADA'].includes(s.defaultVisibility) ? s.defaultVisibility : DEFAULT_SETTINGS.defaultVisibility,
      allowPrivateRolls: typeof s.allowPrivateRolls === 'boolean' ? s.allowPrivateRolls : DEFAULT_SETTINGS.allowPrivateRolls,
      multiCharacter: typeof s.multiCharacter === 'boolean' ? s.multiCharacter : DEFAULT_SETTINGS.multiCharacter,
      ...Object.fromEntries(Object.keys(COMBAT_OPTIONS).map((k) => [k, Object.prototype.hasOwnProperty.call(COMBAT_OPTIONS[k], s[k]) ? s[k] : DEFAULT_SETTINGS[k]])),
      diaryPersonalToDm: typeof s.diaryPersonalToDm === 'boolean' ? s.diaryPersonalToDm : DEFAULT_SETTINGS.diaryPersonalToDm,
      nextSession: nextSessionOf(s.nextSession)
    };
  }

  /** Próxima sesión: fecha y hora locales «YYYY-MM-DDTHH:MM» y una nota corta. Cualquier otra cosa → null. */
  function nextSessionOf(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.at !== 'string') return null;
    const at = raw.at.trim().slice(0, 16);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) || isNaN(new Date(at))) return null;
    const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 200) : '';
    return { at, note };
  }

  /** ¿Qué tiradas puede pedir este rol? El DM elige cualquiera; el jugador, pública o (si se permite) privada. */
  function allowedVisibility(visibility, { isDm, settings }) {
    const v = visibility || (isDm ? 'PUBLICA' : settings.defaultVisibility);
    if (isDm) return ['PUBLICA', 'DM', 'PRIVADA'].includes(v) ? v : null;
    if (v === 'PUBLICA') return v;
    if (v === 'PRIVADA' && settings.allowPrivateRolls) return v;
    return null;
  }

  /** ¿Quién ve una tirada? */
  function canSeeRoll(roll, { userId, isDm }) {
    if (isDm || roll.visibility === 'PUBLICA') return true;
    return roll.visibility === 'PRIVADA' && roll.userId === userId;
  }

  // ─────────────── Estado de juego ───────────────
  const CONDITIONS = {
    envenenado: 'Envenenado', derribado: 'Derribado', asustado: 'Asustado', agarrado: 'Agarrado',
    paralizado: 'Paralizado', cegado: 'Cegado', ensordecido: 'Ensordecido', aturdido: 'Aturdido',
    invisible: 'Invisible', concentracion: 'Concentración', apresado: 'Apresado', hechizado: 'Hechizado',
    incapacitado: 'Incapacitado', petrificado: 'Petrificado', inconsciente: 'Inconsciente', agotamiento: 'Agotamiento'
  };

  /**
   * Qué afecta cada condición (resumen de las reglas del SRD 5.1). `blocks`: categorías de acción
   * que la condición impide; `attack`: ventaja o desventaja en tus ataques; `speed0`: velocidad 0.
   * La plataforma avisa, no decide: el DM tiene la última palabra.
   */
  const CONDITION_EFFECTS = {
    envenenado: { text: 'Desventaja en tiradas de ataque y pruebas de característica.', attack: 'desventaja' },
    derribado: { text: 'Desventaja en tus ataques; levantarte cuesta la mitad de tu movimiento.', attack: 'desventaja' },
    asustado: { text: 'Desventaja en ataques y pruebas mientras veas la fuente del miedo; no podés acercarte a ella.', attack: 'desventaja' },
    agarrado: { text: 'Tu velocidad es 0.', speed0: true },
    apresado: { text: 'Velocidad 0 y desventaja en tus ataques y en salvaciones de Destreza.', attack: 'desventaja', speed0: true },
    paralizado: { text: 'Incapacitado: no podés hacer acciones ni reacciones, ni moverte ni hablar.', blocks: ['action', 'bonus', 'reaction'], speed0: true },
    aturdido: { text: 'Incapacitado: no podés hacer acciones ni reacciones ni moverte.', blocks: ['action', 'bonus', 'reaction'], speed0: true },
    petrificado: { text: 'Incapacitado y sin poder moverte.', blocks: ['action', 'bonus', 'reaction'], speed0: true },
    inconsciente: { text: 'Incapacitado, sin poder moverte y tumbado.', blocks: ['action', 'bonus', 'reaction'], speed0: true },
    incapacitado: { text: 'No podés hacer acciones ni reacciones.', blocks: ['action', 'bonus', 'reaction'] },
    cegado: { text: 'Fallás las pruebas que dependen de la vista y tenés desventaja en tus ataques.', attack: 'desventaja' },
    ensordecido: { text: 'Fallás las pruebas que dependen del oído.' },
    invisible: { text: 'Ventaja en tus ataques; los ataques contra vos tienen desventaja.', attack: 'ventaja' },
    hechizado: { text: 'No podés atacar a quien te hechizó.' },
    concentracion: { text: 'Si recibís daño: salvación de Constitución (CD 10 o la mitad del daño) para mantener el conjuro.' },
    agotamiento: { text: 'Penalizadores según el nivel de agotamiento.' }
  };
  const REMOVALS = { manual: 'La quita el DM', rondas: 'Al pasar las rondas indicadas', salvacion: 'Con una salvación', descanso: 'Con un descanso' };

  /** Avisos de las condiciones para una categoría de acción (action, bonus, reaction, move) o para todo. */
  function conditionWarnings(conditions, category) {
    const out = [];
    for (const c of conditions || []) {
      const fx = CONDITION_EFFECTS[c.id];
      if (!fx) { if (c.note) out.push({ id: c.id, name: c.name || c.id, text: c.note, blocks: false }); continue; }
      const blocks = !!(category && fx.blocks && fx.blocks.includes(category)) || (category === 'move' && !!fx.speed0);
      const relevant = !category || blocks || (fx.attack && ['action', 'bonus', 'reaction'].includes(category)) || category === 'move' && fx.speed0;
      if (relevant) out.push({ id: c.id, name: CONDITIONS[c.id] || c.name || c.id, text: fx.text, blocks });
    }
    return out;
  }

  const int = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : NaN);

  /** { clave: entero ≥ 0 } con claves válidas (máx. 60). */
  function counters(raw, keyRe) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [k, v] of Object.entries(raw).slice(0, 60)) {
      const n = int(v);
      if (keyRe.test(k) && Number.isFinite(n) && n > 0) out[k] = Math.min(9999, n);
    }
    return out;
  }

  /** Estado normalizado: vida actual (null = llena), temporales, condiciones, manos y salvaciones de muerte. */
  function normState(raw, hpMax) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const max = Math.max(1, int(hpMax) || 1);
    const hp = Number.isFinite(int(s.hp)) ? Math.min(max, Math.max(0, int(s.hp))) : max;
    const ds = s.deathSaves && typeof s.deathSaves === 'object' ? s.deathSaves : {};
    return {
      hp, hpMax: max,
      temp: Math.max(0, int(s.temp) || 0),
      conditions: Array.isArray(s.conditions) ? s.conditions.filter((c) => c && typeof c === 'object' && typeof c.id === 'string').slice(0, 20) : [],
      hands: { main: typeof s.hands?.main === 'string' ? s.hands.main : null, off: typeof s.hands?.off === 'string' ? s.hands.off : null },
      deathSaves: { ok: Math.min(3, Math.max(0, int(ds.ok) || 0)), fail: Math.min(3, Math.max(0, int(ds.fail) || 0)), dead: !!ds.dead || (int(ds.fail) || 0) >= 3 },
      // Etapa 2: espacios de conjuro usados por nivel, recursos usados por id y última reacción
      slots: counters(s.slots, /^[1-9]$/),
      res: counters(s.res, /^[a-z0-9:_-]{1,80}$/i),
      reactionAt: typeof s.reactionAt === 'string' ? s.reactionAt.slice(0, 40) : null
    };
  }

  /** Vivo / inconsciente / muerto. */
  function lifeStatus(st) {
    if (st.deathSaves.dead) return { id: 'muerto', label: 'Muerto' };
    if (st.hp <= 0) return { id: 'inconsciente', label: 'Inconsciente' };
    return { id: 'vivo', label: 'Vivo' };
  }

  /**
   * Aplica un cambio de vida: { op: 'damage'|'heal'|'set'|'temp', amount }.
   * El daño consume primero los temporales; curar desde 0 reinicia las salvaciones de muerte.
   * Devuelve { state, error }.
   */
  function applyHp(state, change) {
    const st = JSON.parse(JSON.stringify(state));
    const op = change && change.op;
    const n = int(change && change.amount);
    if (!['damage', 'heal', 'set', 'temp'].includes(op)) return { error: 'Operación de vida desconocida.' };
    if (!Number.isFinite(n) || n < 0 || n > 9999) return { error: 'La cantidad va de 0 a 9999.' };
    if (op === 'damage') {
      const fromTemp = Math.min(st.temp, n);
      st.temp -= fromTemp;
      st.hp = Math.max(0, st.hp - (n - fromTemp));
    } else if (op === 'heal') {
      if (st.deathSaves.dead) return { error: 'El personaje está muerto: la curación normal no alcanza.' };
      if (st.hp === 0 && n > 0) st.deathSaves = { ok: 0, fail: 0, dead: false };
      st.hp = Math.min(st.hpMax, st.hp + n);
    } else if (op === 'set') {
      st.hp = Math.min(st.hpMax, n);
      if (st.hp > 0) st.deathSaves = { ok: 0, fail: 0, dead: false };
    } else {
      st.temp = n; // los temporales no se suman: queda el valor nuevo
    }
    return { state: st };
  }

  /** Campo de auto-gestión que corresponde a cada operación. */
  const OP_FIELD = { damage: 'hp', heal: 'hp', set: 'hp', temp: 'temp' };

  return {
    DICE, LIMITS, parseFormula, formatTerms, buildFormula, roll,
    SELF_FIELDS, DEFAULT_SETTINGS, settingsOf, allowedVisibility, canSeeRoll,
    CONDITIONS, normState, lifeStatus, applyHp, OP_FIELD,
    COMBAT_OPTIONS, CONDITION_EFFECTS, REMOVALS, conditionWarnings
  };
});
