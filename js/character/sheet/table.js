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
    if (!/^[+-]?(\d*d\d+(k[hl]\d+)?|\d+)([+-](\d*d\d+(k[hl]\d+)?|\d+))*$/.test(raw)) {
      return { terms: [], errors: ['Fórmula inválida. Usá dados y números, por ejemplo 2d6+3 o 1d8+1d4+2.'] };
    }
    const terms = [];
    const re = /([+-]?)(\d*d\d+(?:k[hl]\d+)?|\d+)/g;
    let m, dice = 0;
    while ((m = re.exec(raw))) {
      const sign = m[1] === '-' ? -1 : 1;
      if (m[2].includes('d')) {
        const [dicePart, keepPart] = m[2].split('k');
        const [c, s] = dicePart.split('d');
        const count = c === '' ? 1 : Number(c);
        const sides = Number(s);
        if (count < 1) errors.push('Cada dado necesita al menos 1 unidad.');
        if (sides < 2 || sides > LIMITS.maxSides) errors.push(`Los dados van de 2 a ${LIMITS.maxSides} caras (d${sides} no existe).`);
        dice += count;
        const term = { kind: 'dice', count, sides, sign };
        if (keepPart) {
          const n = Number(keepPart.slice(1));
          if (n < 1 || n > count) errors.push(`Con ${count}d${sides} podés quedarte entre 1 y ${count} dados.`);
          term.keep = { high: keepPart[0] === 'h', n };
        }
        terms.push(term);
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
      const body = t.kind === 'dice' ? `${t.count}d${t.sides}${t.keep ? `k${t.keep.high ? 'h' : 'l'}${t.keep.n}` : ''}` : String(Math.abs(t.value));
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
      let kept = results, dropped;
      if (t.keep && t.keep.n < results.length) {
        const order = [...results].sort((a, b) => (t.keep.high ? b - a : a - b));
        kept = order.slice(0, t.keep.n); dropped = order.slice(t.keep.n);
      }
      const sum = kept.reduce((a, b) => a + b, 0);
      total += t.sign * sum;
      return dropped ? { ...t, results: kept, dropped, sum } : { ...t, results: kept, sum };
    });
    return { errors: [], formula: formatTerms(terms), terms: out, total, modifier };
  }

  /**
   * Como roll(), pero con ventaja o desventaja sobre el primer 1d20: se tira otro y queda el mejor o el peor.
   * El descartado queda en `dropped` para mostrarlo.
   */
  function rollMode(input, mode, rng) {
    const r = roll(input, rng);
    if (r.errors.length || (mode !== 'ventaja' && mode !== 'desventaja')) return r;
    const d20 = r.terms.find((t) => t.kind === 'dice' && t.sides === 20 && t.count === 1 && t.sign > 0);
    if (!d20) return r;
    const a = d20.results[0], b = rng(20);
    const keep = mode === 'ventaja' ? Math.max(a, b) : Math.min(a, b);
    r.total += keep - a;
    d20.results = [keep]; d20.sum = keep; d20.dropped = [keep === a ? b : a]; d20.mode = mode;
    return r;
  }

  /** Salvación de muerte con 1d20 (`die`). Devuelve { state, outcome, error }. */
  function deathSave(state, die) {
    const st = JSON.parse(JSON.stringify(state));
    const ds = st.deathSaves;
    if (st.hp > 0) return { error: 'Las salvaciones de muerte se tiran con 0 puntos de golpe.' };
    if (ds.dead) return { error: 'El personaje está muerto.' };
    if (ds.ok >= 3) return { error: 'El personaje ya está estable.' };
    let outcome;
    if (die === 20) { st.hp = 1; st.deathSaves = { ok: 0, fail: 0, dead: false }; return { state: st, outcome: 'Recupera 1 PG' }; }
    if (die === 1) { ds.fail = Math.min(3, ds.fail + 2); outcome = 'Dos fallos'; }
    else if (die >= 10) { ds.ok += 1; outcome = ds.ok >= 3 ? 'Queda estable' : 'Éxito'; }
    else { ds.fail += 1; outcome = 'Fallo'; }
    if (ds.fail >= 3) { ds.dead = true; outcome = 'Muere'; }
    return { state: st, outcome };
  }

  // ─────────────── Auto-gestión ───────────────
  // Qué puede tocar el jugador de su propio PJ en la mesa. El DM siempre puede todo.
  const SELF_FIELDS = {
    hp: 'Vida actual',
    temp: 'Puntos de golpe temporales',
    conditions: 'Condiciones',
    hands: 'Objetos en las manos',
    slots: 'Espacios de conjuro',
    resources: 'Recursos de clase y usos',
    portrait: 'Foto del personaje'
  };
  const DEFAULT_SETTINGS = {
    selfManage: { hp: false, temp: false, conditions: false, hands: true, slots: true, resources: true, portrait: true },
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
    // Mesa: qué ven y qué pueden hacer los jugadores (lo configura el DM)
    partyLife: 'numeros',        // vida de los otros PJ: numeros | banda | oculta
    partyDetails: true,          // CA, XP, Blines, equipo y condiciones de los otros PJ
    partyRolls: true,            // ver las tiradas públicas de otros jugadores
    freeRolls: true,             // tirar dados libres (si no: solo pruebas y acciones de su ficha)
    playerVoid: false,           // el jugador anula sus propias tiradas (si no: solo el DM)
    panels: { checks: true, items: true, spells: true, traits: true, resources: true, history: true },
    guide: true,                 // explicaciones para quien juega por primera vez
    dice3d: true,                // animación de los dados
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

  const PARTY_LIFE = { numeros: 'Puntos de golpe exactos', banda: 'Aproximada (Ileso, Herido…)', oculta: 'Oculta' };
  const PANELS = { checks: 'Pruebas', items: 'Objetos', spells: 'Conjuros', traits: 'Rasgos', resources: 'Recursos', history: 'Registro de la mesa' };
  const BOOLS = ['allowPrivateRolls', 'multiCharacter', 'diaryPersonalToDm', 'partyDetails', 'partyRolls', 'freeRolls', 'playerVoid', 'guide', 'dice3d'];

  function lifeBandOf(current, max) {
    if (current <= 0) return 'Caído';
    if (current >= max) return 'Ileso';
    return current > max / 2 ? 'Herido' : 'Malherido';
  }

  /** La tarjeta de un PJ ajeno tal como la puede recibir un jugador. La propia y la del DM no se tocan. */
  function redactCard(card, { isDm, settings }) {
    if (isDm || card.mine) return card;
    let out = card;
    if (settings.partyLife !== 'numeros') {
      const hidden = settings.partyLife === 'oculta';
      out = { ...out, hp: { hidden: true, band: hidden ? null : lifeBandOf(card.hp.current, card.hp.max) }, deathSaves: { ok: 0, fail: 0 } };
      if (hidden) out.life = null;
    }
    if (!settings.partyDetails) {
      out = {
        ...out,
        character: { ...out.character, ac: null, initiative: null, speed: null, xp: null, blines: null, progress: null },
        hands: { main: null, off: null, options: [] }, conditions: [], limited: true
      };
    }
    return out;
  }

  /** Estilo de los avisos de la campaña (los valores posibles están en lib/campaignExtras.js). */
  const lookOf = (raw) => ({
    accent: ['violeta', 'carmesi', 'esmeralda', 'oceano', 'oro', 'abismo'].includes(raw?.accent) ? raw.accent : 'violeta',
    emblem: ['cripta', 'espada', 'dragon', 'calavera', 'corona', 'luna'].includes(raw?.emblem) ? raw.emblem : 'cripta',
    // Fondo del registro y la bandeja: solo se guarda si es un color, una escena de la casa o un enlace https sin caracteres raros
    ...(/^#[0-9a-f]{6}$/i.test(raw?.bg || '') ? { bg: raw.bg.toLowerCase() } : {}),
    ...(/^(taberna|bosque|mazmorra|cripta|puerto|nieve|pantano|guarida|volcan|trono|biblioteca|ciudad|https:\/\/[^\s"'<>\\]{4,500})$/i.test(raw?.image || '') ? { image: raw.image } : {}),
    // Apariencia de las páginas de la campaña: fondo, recuadros, texto, acento propio y tipografía
    ...Object.fromEntries(['page', 'panel', 'text', 'accentHex'].filter((k) => /^#[0-9a-f]{6}$/i.test(raw?.[k] || '')).map((k) => [k, raw[k].toLowerCase()])),
    ...(['serif', 'garamond', 'cinzel', 'medieval', 'mono'].includes(raw?.font) ? { font: raw.font } : {}),
    ...(/^(taberna|bosque|mazmorra|cripta|puerto|nieve|pantano|guarida|volcan|trono|biblioteca|ciudad|https:\/\/[^\s"'<>\\]{4,500})$/i.test(raw?.pageImage || '') ? { pageImage: raw.pageImage } : {})
  });

  function settingsOf(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const panels = { ...DEFAULT_SETTINGS.panels };
    for (const k of Object.keys(panels)) if (s.panels && typeof s.panels[k] === 'boolean') panels[k] = s.panels[k];
    const self = { ...DEFAULT_SETTINGS.selfManage };
    for (const k of Object.keys(self)) if (s.selfManage && typeof s.selfManage[k] === 'boolean') self[k] = s.selfManage[k];
    return {
      selfManage: self,
      defaultVisibility: ['PUBLICA', 'PRIVADA'].includes(s.defaultVisibility) ? s.defaultVisibility : DEFAULT_SETTINGS.defaultVisibility,
      ...Object.fromEntries(BOOLS.map((k) => [k, typeof s[k] === 'boolean' ? s[k] : DEFAULT_SETTINGS[k]])),
      partyLife: Object.prototype.hasOwnProperty.call(PARTY_LIFE, s.partyLife) ? s.partyLife : DEFAULT_SETTINGS.partyLife,
      panels,
      ...Object.fromEntries(Object.keys(COMBAT_OPTIONS).map((k) => [k, Object.prototype.hasOwnProperty.call(COMBAT_OPTIONS[k], s[k]) ? s[k] : DEFAULT_SETTINGS[k]])),
      nextSession: nextSessionOf(s.nextSession),
      look: lookOf(s.look),
      footer: typeof s.footer === 'string' ? s.footer.trim().slice(0, 200) : ''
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

  // Anular una tirada: el DM siempre; el jugador, solo las suyas y si el DM lo habilitó
  function canVoidRoll({ isDm, own, settings }) {
    return !!(isDm || (own && settings?.playerVoid));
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
  /** Foto del PJ en la campaña: imagen chica embebida (la achica el navegador antes de mandarla). */
  const isPicture = (v) => typeof v === 'string' && v.length <= 60000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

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
      reactionAt: typeof s.reactionAt === 'string' ? s.reactionAt.slice(0, 40) : null,
      ...(isPicture(s.pic) ? { pic: s.pic } : {})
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
    DICE, LIMITS, parseFormula, formatTerms, buildFormula, roll, rollMode, deathSave,
    SELF_FIELDS, DEFAULT_SETTINGS, isPicture, PARTY_LIFE, PANELS, redactCard, settingsOf, allowedVisibility, canSeeRoll, canVoidRoll,
    CONDITIONS, normState, lifeStatus, applyHp, OP_FIELD,
    COMBAT_OPTIONS, CONDITION_EFFECTS, REMOVALS, conditionWarnings
  };
});
