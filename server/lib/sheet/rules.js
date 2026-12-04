// Reglas de la ficha de personaje: atributos, competencias, conjuros, valores derivados y
// validación de una ficha Cripta de entrada (nivel 1). Funciones puras, sin DOM ni DB.
// Módulo compartido: backend (require) y navegador (window.CriptaSheet). La copia de
// js/character/sheet/ se genera con `node server/scripts/sync-sheet.js`.
// Reglas basadas en el SRD 5.1 (Wizards of the Coast LLC, CC-BY-4.0).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./catalog'), require('./spells'));
  else root.CriptaSheet = factory(root.CriptaCatalog, root.CriptaSpells);
})(typeof self !== 'undefined' ? self : this, function (C, SP) {
  'use strict';

  const WIZARD_VERSION = 2;
  const { ABILITIES, SKILLS, ALL_SKILLS } = C;

  // ─────────────── Utilidades ───────────────
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const mod = (score) => Math.floor((score - 10) / 2);
  const profBonus = (level) => Math.ceil(level / 4) + 1;
  const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);
  const clampLevel = (l) => Math.min(20, Math.max(1, Number.isInteger(l) ? l : 1));
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const uniq = (a) => [...new Set(a)];

  const findRace = (name) => C.RACES.find((r) => r.name === name) || null;
  const findBackground = (name) => C.BACKGROUNDS.find((b) => b.name === name) || null;
  const findClass = (key) => (key && Object.prototype.hasOwnProperty.call(C.CLASSES, key) ? C.CLASSES[key] : null);

  // ─────────────── Atributos ───────────────
  const POINT_BUY_BUDGET = 27;
  const POINT_BUY_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
  const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

  function pointBuyCost(base) {
    let total = 0;
    for (const a of ABILITIES) {
      const c = POINT_BUY_COST[base?.[a]];
      if (c === undefined) return null;
      total += c;
    }
    return total;
  }

  const ABILITY_CODE = { fue: 'FUE', str: 'FUE', des: 'DES', dez: 'DES', dex: 'DES', con: 'CON', int: 'INT', sab: 'SAB', wis: 'SAB', car: 'CAR', cha: 'CAR' };

  /**
   * Bonos raciales del texto del asistente: "+2Des/+1Int", "+2/+1", "+1 en todo", "+2Car/+1"...
   * @returns {{ fixed: object, choices: number[] }} fixed: bonos fijos; choices: bonos a repartir
   * en características distintas entre sí y de las fijas.
   */
  function parseRaceBonuses(text) {
    const t = norm(text);
    const fixed = {};
    const choices = [];
    if (/en todo/.test(t)) {
      const n = parseInt((t.match(/\+(\d)/) || [])[1] || '1', 10);
      for (const a of ABILITIES) fixed[a] = n;
      return { fixed, choices };
    }
    const twoOf = t.match(/\+(\d) en dos/);
    if (twoOf) return { fixed, choices: [Number(twoOf[1]), Number(twoOf[1])] };
    for (const part of t.split('/')) {
      const m = part.trim().match(/^\+(\d)\s*([a-z]{3})?/);
      if (!m) continue;
      const code = m[2] && ABILITY_CODE[m[2]];
      if (code) fixed[code] = (fixed[code] || 0) + Number(m[1]);
      else choices.push(Number(m[1]));
    }
    return { fixed, choices: choices.sort((a, b) => b - a) };
  }

  /** Errores de un reparto de bonos raciales ({ DES: 2, INT: 1 }). */
  function racialChoiceErrors(race, chosen) {
    const { fixed, choices } = parseRaceBonuses(race?.bonuses);
    const errors = [];
    const entries = Object.entries(isObj(chosen) ? chosen : {});
    if (entries.some(([a, v]) => !ABILITIES.includes(a) || !Number.isInteger(v))) return ['Bonos raciales inválidos'];
    if (entries.some(([a]) => fixed[a])) errors.push('Un bono racial a elección no puede ir a una característica que ya tiene bono fijo');
    const given = entries.map(([, v]) => v).sort((a, b) => b - a);
    if (given.join(',') !== choices.join(',')) {
      errors.push(choices.length
        ? `Tenés que repartir los bonos raciales ${choices.map((c) => `+${c}`).join(', ')} en características distintas`
        : 'Esta raza no tiene bonos raciales a elección');
    }
    return errors;
  }

  function racialBonuses(race, chosen) {
    const { fixed } = parseRaceBonuses(race?.bonuses);
    const out = Object.fromEntries(ABILITIES.map((a) => [a, fixed[a] || 0]));
    for (const [a, v] of Object.entries(isObj(chosen) ? chosen : {})) if (a in out && Number.isInteger(v)) out[a] += v;
    return out;
  }

  function finalAbilities(build, race) {
    const bonus = racialBonuses(race, build?.abilities?.racial);
    return Object.fromEntries(ABILITIES.map((a) => [a, (Number(build?.abilities?.base?.[a]) || 10) + bonus[a]]));
  }

  // ─────────────── Competencias en habilidades ───────────────
  function skillKey(token) {
    const t = norm(token).replace(/^\+\d+\s*/, '');
    return C.SKILL_ALIASES[t] || null;
  }

  /**
   * Lee un texto de competencias: "Percepción", "Escoger: Acro/Atle", "+2 a escojer",
   * "+1 escoger: Arc/His", "Atletismo +1 escoger", "Perspicacia/Religion".
   * @returns {{ fixed: string[], choose: {count:number, from:string[]|null}[], unknown: string[] }}
   */
  function parseSkillGrant(text) {
    const out = { fixed: [], choose: [], unknown: [] };
    let t = norm(text);
    if (!t) return out;
    const listOf = (s) => {
      const s2 = norm(s);
      if (!s2 || /entre todos/.test(s2)) return null;
      const keys = [];
      for (const tok of s2.split('/')) {
        const k = skillKey(tok);
        if (k) keys.push(k); else if (tok.trim()) out.unknown.push(tok.trim());
      }
      return uniq(keys);
    };
    // "Atletismo +1 escoger": fijo + elección libre
    const mixed = t.match(/^(.+?)\s*\+(\d+)\s*(?:a\s+)?(?:escojer|escoger|elegir)\s*:?\s*(.*)$/);
    if (mixed && !/^\+/.test(t)) {
      out.fixed.push(...(listOf(mixed[1]) || []));
      out.choose.push({ count: Number(mixed[2]), from: listOf(mixed[3]) });
      return out;
    }
    const counted = t.match(/^\+(\d+)\s*(?:a\s+)?(?:escojer|escoger|elegir)\s*:?\s*(.*)$/);
    if (counted) {
      out.choose.push({ count: Number(counted[1]), from: listOf(counted[2]) });
      return out;
    }
    const single = t.match(/^(?:escojer|escoger|elegir)\s*:?\s*(.*)$/);
    if (single) {
      out.choose.push({ count: 1, from: listOf(single[1]) });
      return out;
    }
    out.fixed.push(...(listOf(t) || []));
    return out;
  }

  /** Lo que da cada fuente y cuántos reemplazos libres hay por competencias fijas repetidas. */
  function skillSources(raceName, backgroundName, classKey) {
    const race = parseSkillGrant(findRace(raceName)?.skills);
    const background = parseSkillGrant(findBackground(backgroundName)?.skills);
    const cls = findClass(classKey);
    const fixedAll = [...race.fixed, ...background.fixed];
    const duplicates = fixedAll.length - uniq(fixedAll).length;
    return {
      race, background,
      class: cls ? cls.skills : { count: 0, from: [] },
      fixed: uniq(fixedAll),
      replacements: duplicates
    };
  }

  /** Errores de las elecciones de habilidades. chosen: { class, race, background, replacement, expertise } */
  function skillErrors(build) {
    const errors = [];
    const s = isObj(build?.skills) ? build.skills : {};
    const src = skillSources(build?.race, build?.background, build?.class);
    const valid = (list) => arr(list).every((k) => ALL_SKILLS.includes(k));
    const checkGroup = (label, list, groups) => {
      const picks = arr(list);
      if (!valid(picks)) return errors.push(`Habilidad desconocida en ${label}`);
      const need = groups.reduce((n, g) => n + g.count, 0);
      if (picks.length !== need) return errors.push(`${label}: elegí ${need} habilidad${need === 1 ? '' : 'es'} (tenés ${picks.length})`);
      // Cada grupo con lista cerrada debe poder cubrirse con las elecciones
      let pool = [...picks];
      for (const g of groups.filter((x) => x.from)) {
        for (let i = 0; i < g.count; i++) {
          const idx = pool.findIndex((k) => g.from.includes(k));
          if (idx === -1) return errors.push(`${label}: hay habilidades que no están en su lista`);
          pool.splice(idx, 1);
        }
      }
    };
    const cls = findClass(build?.class);
    checkGroup('Habilidades de clase', s.class, cls ? [cls.skills] : []);
    checkGroup('Habilidades de raza', s.race, src.race.choose);
    checkGroup('Habilidades de trasfondo', s.background, src.background.choose);
    checkGroup('Habilidades de reemplazo', s.replacement, src.replacements ? [{ count: src.replacements, from: null }] : []);

    const all = [...src.fixed, ...arr(s.class), ...arr(s.race), ...arr(s.background), ...arr(s.replacement)];
    if (uniq(all).length !== all.length) errors.push('Hay habilidades repetidas: elegí otras');

    const expertiseCount = cls?.expertise || 0;
    const exp = arr(s.expertise);
    if (exp.length !== expertiseCount) {
      if (expertiseCount) errors.push(`Pericia: elegí ${expertiseCount} habilidades`);
      else errors.push('Tu clase no tiene pericia a nivel 1');
    } else if (exp.some((k) => !all.includes(k)) || uniq(exp).length !== exp.length) {
      errors.push('Pericia: solo en habilidades en las que seas competente, sin repetir');
    }
    return errors;
  }

  function proficientSkills(build) {
    const s = isObj(build?.skills) ? build.skills : {};
    const src = skillSources(build?.race, build?.background, build?.class);
    return uniq([...src.fixed, ...arr(s.class), ...arr(s.race), ...arr(s.background), ...arr(s.replacement)].filter((k) => SKILLS[k]));
  }

  // ─────────────── Conjuros ───────────────
  const FULL_SLOTS = [
    [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
    [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]
  ];

  /** Espacios de conjuro: [{ level, total }] y, para brujos, si son de pacto. */
  function spellSlots(caster, level) {
    if (!caster) return { slots: [], pact: false };
    const L = clampLevel(level);
    if (caster.kind === 'pact') {
      const count = L >= 17 ? 4 : L >= 11 ? 3 : L >= 2 ? 2 : 1;
      const slotLevel = Math.min(5, Math.ceil(L / 2));
      return { slots: [{ level: slotLevel, total: count }], pact: true };
    }
    let row = [];
    if (caster.kind === 'full') row = FULL_SLOTS[L - 1];
    else if (caster.kind === 'artificer') row = FULL_SLOTS[Math.ceil(L / 2) - 1];
    else if (caster.kind === 'half') row = L >= 2 ? FULL_SLOTS[Math.ceil(L / 2) - 1] : [];
    return { slots: row.map((total, i) => ({ level: i + 1, total })), pact: false };
  }

  function maxSpellLevel(caster, level) {
    const L = clampLevel(level);
    if (!caster) return 0;
    if (caster.kind === 'full') return Math.min(9, Math.ceil(L / 2));
    if (caster.kind === 'pact') return Math.min(5, Math.ceil(L / 2));
    if (caster.kind === 'artificer') return Math.min(5, Math.ceil(L / 4));
    if (caster.kind === 'half') return L < 2 ? 0 : Math.min(5, Math.ceil(L / 4));
    return 0;
  }

  /** Límites de conjuros de la clase para un nivel y unas características. */
  function spellLimits(classKey, level, abilities) {
    const cls = findClass(classKey);
    const caster = cls?.caster || null;
    const L = clampLevel(level);
    const none = { caster: null, cantrips: 0, known: 0, prepared: 0, spellbook: 0, maxLevel: 0 };
    if (!caster) return none;
    const abilityMod = mod(abilities?.[caster.ability] ?? 10);
    const maxLevel = maxSpellLevel(caster, L);
    let prepared = 0;
    if (caster.prepared === 'level') prepared = Math.max(1, abilityMod + L);
    if (caster.prepared === 'halfLevel') prepared = maxLevel ? Math.max(1, abilityMod + Math.floor(L / 2)) : 0;
    return {
      caster,
      cantrips: caster.cantrips ? caster.cantrips[L - 1] : 0,
      known: caster.known ? caster.known[L - 1] : 0,
      prepared,
      spellbook: caster.spellbook ? caster.spellbook + 2 * (L - 1) : 0,
      maxLevel
    };
  }

  /** Conjuros de la lista de la clase (más la lista ampliada de la subclase SRD). */
  function classSpells(classKey, subclass) {
    const extra = C.SUBCLASSES[subclass]?.expandedSpells || [];
    return SP.SPELLS.filter((s) => s.classes.includes(classKey) || extra.includes(s.id));
  }

  const RACIAL_WIZARD_CANTRIP = /truco de mago a eleccion/;
  const raceGrantsCantrip = (race) => RACIAL_WIZARD_CANTRIP.test(norm(race?.spells));

  function spellErrors(build, abilities) {
    const errors = [];
    const sp = isObj(build?.spells) ? build.spells : {};
    const lim = spellLimits(build?.class, build?.level || 1, abilities);
    const list = classSpells(build?.class, build?.subclass);
    const inList = (id, lvl) => list.some((s) => s.id === id && (lvl === 0 ? s.level === 0 : s.level >= 1 && s.level <= lim.maxLevel));
    const cantrips = arr(sp.cantrips), known = arr(sp.known), book = arr(sp.spellbook);
    const alwaysPrepared = C.SUBCLASSES[build?.subclass]?.alwaysPrepared || [];
    const prepared = arr(sp.prepared).filter((id) => !alwaysPrepared.includes(id));

    const exact = (label, picks, n) => {
      if (picks.length > n) errors.push(`${label}: elegiste ${picks.length} y el máximo es ${n}`);
      else if (picks.length < n) errors.push(`${label}: te faltan ${n - picks.length}`);
      if (uniq(picks).length !== picks.length) errors.push(`${label}: hay conjuros repetidos`);
    };

    exact('Trucos', cantrips, lim.cantrips);
    if (cantrips.some((id) => !inList(id, 0))) errors.push('Trucos: hay alguno que no está en la lista de tu clase');

    exact('Conjuros conocidos', known, lim.known);
    if (known.some((id) => !inList(id, 1))) errors.push('Conjuros conocidos: hay alguno fuera de tu lista o de un nivel que todavía no podés lanzar');

    exact('Libro de conjuros', book, lim.spellbook);
    if (book.some((id) => !inList(id, 1))) errors.push('Libro de conjuros: hay alguno fuera de la lista de mago o de un nivel que todavía no podés lanzar');

    if (prepared.length > lim.prepared) errors.push(`Conjuros preparados: elegiste ${prepared.length} y el máximo es ${lim.prepared}`);
    if (lim.prepared && prepared.length === 0) errors.push('Conjuros preparados: prepará al menos uno');
    if (uniq(prepared).length !== prepared.length) errors.push('Conjuros preparados: hay conjuros repetidos');
    if (lim.spellbook) {
      if (prepared.some((id) => !book.includes(id))) errors.push('Conjuros preparados: un mago solo prepara conjuros de su libro');
    } else if (prepared.some((id) => !inList(id, 1))) {
      errors.push('Conjuros preparados: hay alguno fuera de tu lista o de un nivel que todavía no podés lanzar');
    }

    const race = findRace(build?.race);
    if (raceGrantsCantrip(race)) {
      const rc = sp.racialCantrip;
      const wizardCantrips = classSpells('Mago').filter((s) => s.level === 0).map((s) => s.id);
      if (!rc) errors.push('Tu raza te da un truco de mago: elegilo');
      else if (!wizardCantrips.includes(rc)) errors.push('El truco racial tiene que ser de la lista de mago');
      else if (cantrips.includes(rc)) errors.push('El truco racial no puede repetir uno de tus trucos de clase');
    } else if (sp.racialCantrip) {
      errors.push('Tu raza no da un truco a elección');
    }
    return errors;
  }

  // ─────────────── Validación de la ficha de entrada ───────────────
  /**
   * Valida la ficha que arma el asistente (sheet.build).
   * - CRIPTA: ficha legal de entrada, estricta.
   * - LIBRE: solo que la estructura sea coherente.
   * @param {object} sheet  sheet del personaje
   * @param {{ mode: 'CRIPTA'|'LIBRE', race?, class?, background? }} ctx  campos del personaje
   * @returns {string[]} errores (vacío = válida)
   */
  function validateBuild(sheet, ctx = {}) {
    const errors = [];
    const b = sheet?.build;
    if (!isObj(b)) return ['La ficha no tiene las elecciones del asistente (estadísticas, competencias y conjuros). Creala de nuevo con el asistente.'];
    if (ctx.mode !== 'CRIPTA') {
      const base = b.abilities?.base;
      if (!isObj(base) || ABILITIES.some((a) => !Number.isInteger(base[a]) || base[a] < 1 || base[a] > 30)) errors.push('Características inválidas');
      return errors;
    }

    const race = findRace(b.race), bg = findBackground(b.background), cls = findClass(b.class);
    if (!race) errors.push('Raza desconocida');
    if (!bg) errors.push('Trasfondo desconocido');
    if (!cls) errors.push('Clase desconocida');
    if (errors.length) return errors;
    for (const f of ['race', 'class', 'background']) {
      if (ctx[f] !== undefined && ctx[f] !== null && ctx[f] !== b[f]) errors.push('La raza, clase o trasfondo de la ficha no coinciden con el personaje');
    }
    if (b.level !== 1) errors.push('Un personaje Cripta empieza en nivel 1');

    // Características
    const ab = isObj(b.abilities) ? b.abilities : {};
    const base = isObj(ab.base) ? ab.base : {};
    if (ABILITIES.some((a) => !Number.isInteger(base[a]))) {
      errors.push('Faltan características');
    } else if (ab.method === 'pointbuy') {
      const cost = pointBuyCost(base);
      if (cost === null) errors.push('Compra de puntos: cada característica va de 8 a 15 antes de los bonos raciales');
      else if (cost > POINT_BUY_BUDGET) errors.push(`Compra de puntos: gastaste ${cost} de ${POINT_BUY_BUDGET} puntos`);
    } else if (ab.method === 'standard') {
      const sorted = ABILITIES.map((a) => base[a]).sort((x, y) => y - x);
      if (sorted.join(',') !== STANDARD_ARRAY.join(',')) errors.push(`Arreglo estándar: usá exactamente ${STANDARD_ARRAY.join(', ')}`);
    } else if (ab.method === 'roll') {
      errors.push('En modo Cripta no se tiran dados: usá compra de puntos o arreglo estándar');
    } else {
      errors.push('Método de características inválido');
    }
    errors.push(...racialChoiceErrors(race, ab.racial));
    const scores = finalAbilities(b, race);
    if (ABILITIES.some((a) => scores[a] > 20)) errors.push('Ninguna característica puede pasar de 20');

    // Competencias, subclase, estilo
    errors.push(...skillErrors(b));
    if (cls.subclass) {
      if (!b.subclass) errors.push(`Elegí ${cls.subclass.label.toLowerCase()}`);
      else if (b.subclass === 'otra') {
        if (!(typeof b.subclassName === 'string' && b.subclassName.trim().length >= 3 && b.subclassName.length <= 60)) errors.push('Escribí el nombre de tu subclase');
      } else if (!cls.subclass.options.includes(b.subclass)) errors.push('Subclase inválida para tu clase');
    } else if (b.subclass) {
      errors.push('Tu clase no elige subclase a nivel 1');
    }
    if (cls.fightingStyle) {
      if (!C.FIGHTING_STYLES[b.fightingStyle]) errors.push('Elegí un estilo de combate');
    } else if (b.fightingStyle) {
      errors.push('Tu clase no tiene estilo de combate a nivel 1');
    }

    // Conjuros
    errors.push(...spellErrors(b, scores));
    return uniq(errors);
  }

  // ─────────────── Equipo ───────────────
  const WEAPON_RE = C.WEAPONS.map((w) => [w, new RegExp(w.match)]);
  const ARMOR_RE = C.ARMORS.map((a) => [a, new RegExp(a.match)]);
  const SHIELD_RE = new RegExp(C.SHIELD.match);

  function classifyItem(text) {
    const t = norm(text);
    const weapons = WEAPON_RE.filter(([, re]) => re.test(t)).map(([w]) => w);
    const armor = (ARMOR_RE.find(([, re]) => re.test(t)) || [])[0] || null;
    return { weapons, armor, shield: SHIELD_RE.test(t) };
  }


  // ─────────────── Peso y carga ───────────────
  const NUM_WORDS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, veinte: 20, cincuenta: 50 };
  /** Cantidad y peso (lb por unidad, null si no se conoce) de una línea de equipo inicial. */
  function gearWeight(text) {
    const t = norm(text);
    const m = t.match(/^(\d+|[a-z]+)/);
    const qty = m ? (/^\d+$/.test(m[1]) ? Number(m[1]) : NUM_WORDS[m[1]] || 1) : 1;
    const { weapons, armor, shield } = classifyItem(text);
    const id = armor?.id || weapons[0]?.id || (shield ? 'escudo' : null);
    if (id && C.ITEM_WEIGHT[id] != null) return { qty, lb: C.ITEM_WEIGHT[id] };
    const hit = C.GEAR_WEIGHT.find(([re]) => re.test(t));
    return { qty, lb: hit ? hit[1] : null };
  }
  /** Capacidad de carga (SRD 5.1): FUE × 15 lb; empujar, arrastrar o levantar: FUE × 30 lb. */
  const carrying = (str) => ({ capacity: str * 15, pushDragLift: str * 30 });

  // ─────────────── Valores derivados ───────────────
  const dieOf = (dice) => {
    const m = String(dice).match(/^(\d+)d(\d+)/);
    return m ? { n: Number(m[1]), d: Number(m[2]) } : null;
  };
  const withMod = (dice, m) => (m ? `${dice}${signed(m)}` : dice);
  const scaleCantrip = (dice, level) => {
    const k = level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
    const d = dieOf(dice);
    return d ? `${d.n * k}d${d.d}` : dice;
  };
  const beams = (level) => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);

  function raceSpeed(raceName) {
    const hit = C.RACE_SPEED.find(([re]) => re.test(raceName || ''));
    return hit ? hit[1] : 9;
  }

  /**
   * Ficha completa calculada a partir del personaje guardado.
   * @param {{ level, race, class, background, sheet }} character
   */
  function deriveSheet(character) {
    const sheet = isObj(character?.sheet) ? character.sheet : {};
    const b = sheet.build;
    if (!isObj(b)) return { legacy: true };

    const level = clampLevel(character.level || b.level || 1);
    const race = findRace(b.race) || { name: b.race || '—' };
    const bg = findBackground(b.background) || { name: b.background || '—' };
    const cls = findClass(b.class);
    const sub = C.SUBCLASSES[b.subclass] || null;
    const special = C.RACE_SPECIAL[race.name] || {};
    const prof = profBonus(level);

    // Atributos
    const scores = finalAbilities(b, race);
    const mods = Object.fromEntries(ABILITIES.map((a) => [a, mod(scores[a])]));
    const saves = ABILITIES.map((a) => {
      const proficient = !!cls?.saves.includes(a);
      return { ability: a, name: C.ABILITY_NAMES[a], proficient, bonus: mods[a] + (proficient ? prof : 0) };
    });

    // Habilidades
    const profSkills = proficientSkills(b);
    const expertise = arr(b.skills?.expertise);
    const skills = ALL_SKILLS.map((k) => {
      const proficient = profSkills.includes(k);
      const expert = proficient && expertise.includes(k);
      const s = SKILLS[k];
      return { key: k, name: s.name, ability: s.ability, proficient, expert, bonus: mods[s.ability] + (proficient ? prof * (expert ? 2 : 1) : 0) };
    }).sort((x, y) => x.name.localeCompare(y.name, 'es'));
    const perception = skills.find((s) => s.key === 'percepcion');

    // Competencias de armas y armaduras
    const armorProf = uniq([...(cls?.armor || []), ...(sub?.armor || [])]);
    const canWear = (type) => armorProf.some((p) => p.startsWith(type));
    const weaponProf = (w) => !!cls && (cls.weapons.categories.includes(w.cat) || cls.weapons.extra.includes(w.id));

    // Equipo
    const equipment = arr(sheet.equipment).map((e) => {
      const item = typeof e === 'string' ? e : String(e?.item || '');
      return { item, source: e?.source || '', ...classifyItem(item) };
    });
    const ownedWeapons = uniq(equipment.flatMap((e) => e.weapons));
    const ownedArmor = equipment.map((e) => e.armor).filter(Boolean);
    const hasShield = equipment.some((e) => e.shield) && canWear('escudos');

    // CA: el mejor conjunto que el personaje puede usar con su equipo
    const dex = mods.DES;
    const options = [];
    const shieldBonus = hasShield ? C.SHIELD.bonus : 0;
    const styleDefense = b.fightingStyle === 'defensa' ? 1 : 0;
    if (special.flatArmor) {
      options.push({ ac: special.flatArmor + shieldBonus, detail: `Caparazón ${special.flatArmor}${hasShield ? ' + escudo 2' : ''}` });
    } else {
      options.push({ ac: 10 + dex + shieldBonus, detail: `10 + Des${hasShield ? ' + escudo' : ''}` });
      if (cls?.unarmored === 'CON') options.push({ ac: 10 + dex + mods.CON + shieldBonus, detail: `Defensa sin armadura: 10 + Des + Con${hasShield ? ' + escudo' : ''}` });
      if (cls?.unarmored === 'SAB') options.push({ ac: 10 + dex + mods.SAB, detail: 'Defensa sin armadura: 10 + Des + Sab' });
      if (sub?.unarmoredBase) options.push({ ac: sub.unarmoredBase + dex + shieldBonus, detail: `Resistencia dracónica: 13 + Des${hasShield ? ' + escudo' : ''}` });
      if (special.naturalArmor) options.push({ ac: special.naturalArmor + dex + shieldBonus, detail: `Armadura natural: 13 + Des${hasShield ? ' + escudo' : ''}` });
      for (const a of ownedArmor) {
        if (!canWear(a.type)) continue;
        const d = a.dexMax === null ? dex : a.dexMax === 0 ? 0 : Math.min(dex, a.dexMax);
        options.push({
          ac: a.base + d + shieldBonus + styleDefense,
          detail: `${a.name} ${a.base}${a.dexMax === 0 ? '' : a.dexMax ? ' + Des (máx. 2)' : ' + Des'}${hasShield ? ' + escudo 2' : ''}${styleDefense ? ' + Defensa 1' : ''}`,
          armor: a.name
        });
      }
    }
    const armorClass = options.reduce((best, o) => (o.ac > best.ac ? o : best), options[0]);

    // Puntos de golpe
    const hitDie = cls?.hitDie || 8;
    const hpPerLevel = (special.hpPerLevel || 0) + (sub?.hpPerLevel || 0);
    let hp = hitDie + mods.CON + hpPerLevel;
    for (let l = 2; l <= level; l++) hp += Math.max(1, hitDie / 2 + 1 + mods.CON) + hpPerLevel;
    hp = Math.max(1, hp);

    // Conjuros
    const caster = cls?.caster || null;
    const lim = spellLimits(b.class, level, scores);
    const slots = spellSlots(caster, level);
    const castMod = caster ? mods[caster.ability] : 0;
    const spellDC = 8 + prof + castMod;
    const spellAttack = prof + castMod;
    const sp = isObj(b.spells) ? b.spells : {};
    const byId = (id) => SP.BY_ID[id];
    const always = (sub?.alwaysPrepared || []).map(byId).filter(Boolean);
    const cantrips = [...arr(sp.cantrips), ...(sp.racialCantrip ? [sp.racialCantrip] : [])].map(byId).filter(Boolean);
    let leveled = [];
    if (lim.spellbook) leveled = arr(sp.spellbook).map((id) => ({ ...byId(id), prepared: arr(sp.prepared).includes(id) }));
    else if (caster?.known) leveled = arr(sp.known).map((id) => ({ ...byId(id), prepared: true }));
    else leveled = arr(sp.prepared).map((id) => ({ ...byId(id), prepared: true }));
    leveled = leveled.filter((s) => s.id);
    leveled = leveled.filter((s) => !always.some((a) => a.id === s.id));
    for (const s of always) leveled.push({ ...s, prepared: true, always: true });

    const spellsByLevel = [];
    if (cantrips.length) spellsByLevel.push({ level: 0, label: 'Trucos', spells: cantrips });
    const levels = uniq(leveled.map((s) => s.level)).sort((x, y) => x - y);
    for (const l of levels) spellsByLevel.push({ level: l, label: `Nivel ${l}`, spells: leveled.filter((s) => s.level === l) });

    // Ataques
    const attacks = [];
    const archery = b.fightingStyle === 'tiro' ? 2 : 0;
    const dueling = b.fightingStyle === 'duelo' ? 2 : 0;
    const monkDie = cls?.martialArts ? cls.martialArts[level - 1] : 0;
    for (const w of ownedWeapons) {
      const proficient = weaponProf(w);
      const monkWeapon = !!monkDie && (w.id === 'espadaCorta' || (w.cat === 'simple' && !w.ranged && !w.props.some((p) => /pesada|a dos manos/.test(p))));
      const ability = w.ranged ? 'DES' : (w.finesse || monkWeapon) && mods.DES > mods.FUE ? 'DES' : 'FUE';
      const m = mods[ability];
      const twoHanded = w.props.some((p) => /a dos manos/.test(p));
      let dice = w.dice;
      if (monkWeapon) { const d = dieOf(dice); if (d && d.n * d.d < monkDie) dice = `1d${monkDie}`; }
      attacks.push({
        name: w.name, kind: w.ranged ? 'A distancia' : 'Cuerpo a cuerpo', ability, proficient,
        toHit: m + (proficient ? prof : 0) + (w.ranged ? archery : 0),
        damage: withMod(dice, m + (!w.ranged && !twoHanded ? dueling : 0)), damageType: w.type, props: w.props
      });
    }
    // Golpe sin armas y armas naturales
    const unarmedDie = cls?.unarmedDie || monkDie || 0;
    const unarmedAbility = unarmedDie && mods.DES > mods.FUE ? 'DES' : 'FUE';
    attacks.push({
      name: 'Golpe sin armas', kind: 'Cuerpo a cuerpo', ability: unarmedAbility, proficient: true,
      toHit: mods[unarmedAbility] + prof,
      damage: unarmedDie ? withMod(`1d${unarmedDie}`, mods[unarmedAbility]) : String(Math.max(1, 1 + mods.FUE)),
      damageType: 'contundente', props: []
    });
    for (const nw of C.NATURAL_WEAPONS) {
      if (nw.match.test(race.extras || '') && !attacks.some((a) => a.name === nw.name)) {
        if (nw.name === 'Garras' && /garras de gato/i.test(race.extras || '')) continue;
        attacks.push({ name: nw.name, kind: 'Cuerpo a cuerpo', ability: 'FUE', proficient: true, toHit: mods.FUE + prof, damage: withMod(nw.dice, mods.FUE), damageType: nw.type, props: ['arma natural'] });
      }
    }
    // Trucos y conjuros con tirada
    const castable = [...cantrips, ...leveled.filter((s) => s.prepared)];
    const spellActions = castable.filter((s) => s.attack || s.save?.dice || s.heal || s.auto).map((s) => {
      const isCantrip = s.level === 0;
      const scaled = (dice) => (isCantrip && s.scale === 'cantrip' ? scaleCantrip(dice, level) : dice);
      const out = { id: s.id, name: s.name, level: s.level, time: s.time, range: s.range };
      if (s.attack) {
        out.toHit = spellAttack;
        out.damage = scaled(s.attack.dice);
        out.damageType = s.attack.type;
        out.note = s.scale === 'beams' && beams(level) > 1 ? `${beams(level)} rayos` : s.attack.kind;
      } else if (s.save?.dice) {
        out.save = { ability: s.save.ability, dc: spellDC };
        out.damage = scaled(s.save.dice);
        out.damageType = s.save.type;
        out.note = s.save.half ? 'mitad si supera' : 'nada si supera';
      } else if (s.heal) {
        out.heal = s.heal.temp ? s.heal.dice : withMod(s.heal.dice, castMod);
        out.note = s.heal.temp ? 'PG temporales' : 'curación';
      } else if (s.auto) {
        out.damage = s.auto.dice;
        out.damageType = s.auto.type;
        out.note = `${s.auto.count} dardos, impactan siempre`;
      }
      return out;
    });

    // Acciones de rasgos
    const featureActions = [];
    for (const f of [...(cls?.features || [])]) if (f.action) featureActions.push({ ...f.action, text: f.text, roll: f.action.roll ? f.action.roll.replace('NIVEL', String(level)) : null });
    const extras = norm(race.extras);
    if (/aliento de dragon/.test(extras)) {
      featureActions.push({ kind: 'action', label: 'Aliento de dragón (1/descanso corto)', text: `Línea o cono según tu ancestro. Salvación CD ${8 + mods.CON + prof}.`, roll: level >= 16 ? '5d6' : level >= 11 ? '4d6' : level >= 6 ? '3d6' : '2d6' });
    } else if (/ataque de aliento/.test(extras)) {
      featureActions.push({ kind: 'action', label: 'Ataque de aliento', text: `Reemplaza un ataque. Salvación CD ${8 + mods.CON + prof}. Usos: ${prof} por descanso largo.`, roll: level >= 17 ? '4d10' : level >= 11 ? '3d10' : level >= 5 ? '2d10' : '1d10' });
    }

    const standardActions = [
      ['Atacar', 'Un ataque con arma o golpe sin armas.'], ['Lanzar un conjuro', 'Con tiempo de lanzamiento de 1 acción.'],
      ['Correr', 'Movimiento adicional igual a tu velocidad.'], ['Destrabarse', 'Tu movimiento no provoca ataques de oportunidad este turno.'],
      ['Esquivar', 'Los ataques contra vos tienen desventaja y tenés ventaja en salvaciones de Destreza.'], ['Ayudar', 'Un aliado tiene ventaja en su próxima prueba o ataque.'],
      ['Esconderse', 'Prueba de Destreza (Sigilo).'], ['Prepararse', 'Preparás una acción para un desencadenante.'],
      ['Buscar', 'Prueba de Sabiduría (Percepción) o Inteligencia (Investigación).'], ['Usar un objeto', 'Interactuar con un segundo objeto o usar uno que lo requiera.']
    ];
    const reactions = [{ label: 'Ataque de oportunidad', text: 'Cuando una criatura hostil sale de tu alcance, le hacés un ataque cuerpo a cuerpo.' }];
    for (const s of castable) if (s.time === 'reaction') reactions.push({ label: s.name, text: s.text, spell: true });
    const bonusActions = featureActions.filter((a) => a.kind === 'bonus');
    for (const s of castable) if (s.time === 'bonus') bonusActions.push({ label: s.name, text: s.text, spell: true });

    // Rasgos
    const raceTraits = [];
    if (race.bonuses) raceTraits.push({ name: 'Mejora de características', text: race.bonuses });
    raceTraits.push({ name: 'Velocidad', text: `${String(raceSpeed(race.name)).replace('.', ',')} m` });
    if (race.extras) raceTraits.push({ name: 'Rasgos especiales', text: race.extras });
    if (special.trait) raceTraits.push({ name: 'Particularidad', text: special.trait });
    if (race.spells) raceTraits.push({ name: 'Conjuros raciales', text: race.spells });
    const classTraits = [...(cls?.features || []).map(({ name, text }) => ({ name, text }))];
    if (sub) classTraits.push(...sub.features.map((f) => ({ ...f, name: `${f.name} (${sub.name})` })));
    else if (b.subclass === 'otra' && b.subclassName) classTraits.push({ name: b.subclassName, text: 'Subclase fuera del SRD: sus rasgos los revisa un DM.' });
    if (b.fightingStyle && C.FIGHTING_STYLES[b.fightingStyle]) {
      const fs = C.FIGHTING_STYLES[b.fightingStyle];
      classTraits.push({ name: `Estilo de combate: ${fs.name}`, text: fs.text });
    }
    const backgroundTraits = [];
    if (bg.skills) backgroundTraits.push({ name: 'Habilidades', text: bg.skills });
    if (bg.tools) backgroundTraits.push({ name: 'Herramientas', text: bg.tools });

    // Compañeros: los guardados y los que sugieren conjuros y equipo
    const companions = arr(sheet.companions).filter(isObj);
    const suggestions = [];
    if (leveled.some((s) => s.companion === 'familiar') && !companions.some((c) => c.kind === 'familiar')) {
      suggestions.push({ kind: 'familiar', name: 'Familiar', text: `Encontrar familiar: elegí una forma (${C.FAMILIARS.slice(0, 6).join(', ')}…).` });
    }
    if (equipment.some((e) => /\brata\b/.test(norm(e.item))) && !companions.some((c) => /rata/i.test(c.type || c.name || ''))) {
      suggestions.push({ kind: 'mascota', name: 'Rata', text: 'La rata de tu trasfondo puede ser tu mascota.' });
    }

    return {
      legacy: false,
      level, proficiencyBonus: prof,
      race: race.name, background: bg.name, className: cls?.name || b.class, classKey: b.class,
      subclass: sub ? sub.name : b.subclass === 'otra' ? b.subclassName : null,
      abilities: ABILITIES.map((a) => ({ key: a, name: C.ABILITY_NAMES[a], score: scores[a], mod: mods[a], base: b.abilities?.base?.[a] })),
      method: b.abilities?.method,
      saves, skills,
      passivePerception: 10 + (perception ? perception.bonus : mods.SAB),
      initiative: mods.DES,
      speed: raceSpeed(race.name),
      armorClass,
      hp, hitDice: `${level}d${hitDie}`,
      proficiencies: {
        armor: armorProf, weapons: cls ? [...cls.weapons.categories.map((c) => (c === 'simple' ? 'armas sencillas' : 'armas marciales')), ...cls.weapons.extra.map((id) => C.WEAPONS.find((w) => w.id === id)?.name).filter(Boolean)] : [],
        tools: [cls?.tools, race.tools, bg.tools].filter(Boolean),
        languages: arr(sheet.languages)
      },
      spellcasting: caster ? {
        ability: caster.ability, abilityName: C.ABILITY_NAMES[caster.ability], dc: spellDC, attack: spellAttack,
        slots: slots.slots, pact: slots.pact, limits: lim, byLevel: spellsByLevel
      } : (cantrips.length ? { ability: 'INT', abilityName: 'Inteligencia', dc: 8 + prof + mods.INT, attack: prof + mods.INT, slots: [], pact: false, limits: lim, byLevel: spellsByLevel } : null),
      racialSpells: race.spells || '',
      equipment: equipment.map((e) => ({ item: e.item, source: e.source, ...gearWeight(e.item), tags: [...(e.armor ? ['armadura'] : []), ...(e.shield ? ['escudo'] : []), ...(e.weapons.length ? ['arma'] : [])] })),
      carry: carrying(scores.FUE),
      attacks, spellActions, featureActions, bonusActions, reactions,
      standardActions: standardActions.map(([label, text]) => ({ label, text })),
      traits: { race: raceTraits, class: classTraits, background: backgroundTraits },
      companions, companionSuggestions: suggestions
    };
  }

  return {
    WIZARD_VERSION, POINT_BUY_BUDGET, POINT_BUY_COST, STANDARD_ARRAY,
    norm, mod, profBonus, signed,
    findRace, findBackground, findClass,
    pointBuyCost, parseRaceBonuses, racialChoiceErrors, racialBonuses, finalAbilities,
    parseSkillGrant, skillSources, skillErrors, proficientSkills,
    spellSlots, maxSpellLevel, spellLimits, classSpells, raceGrantsCantrip, spellErrors,
    validateBuild, classifyItem, gearWeight, carrying, deriveSheet
  };
});
