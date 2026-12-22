// Reglas de la ficha de personaje: atributos, competencias, conjuros, valores derivados y
// validación de una ficha Cripta de entrada (nivel 1). Funciones puras, sin DOM ni DB.
// Módulo compartido: backend (require) y navegador (window.CriptaSheet). La copia de
// js/character/sheet/ se genera con `node server/scripts/sync-sheet.js`.
// Reglas basadas en el SRD 5.1 (Wizards of the Coast LLC, CC-BY-4.0).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./catalog'), require('./spells'), require('./features'), require('./feats'));
  else root.CriptaSheet = factory(root.CriptaCatalog, root.CriptaSpells, root.CriptaFeatures, root.CriptaFeats);
})(typeof self !== 'undefined' ? self : this, function (C, SP, F, FE) {
  'use strict';

  // ─────────────── Conjuros raciales ───────────────
  // Texto libre de la raza ("Luces danzantes int/car/sab, Fuego Feérico Niv-3 car/int/sab") → lista de conjuros.
  // Niv-N: nivel de personaje en que se desbloquea; sin Niv es un truco (a voluntad). Se lanzan sin espacio, una vez por descanso largo.
  const RACIAL_ALIAS = {
    enmaranar: 'entangle', 'piel robliza': 'barkskin', 'crear llamas': 'produce-flame', 'hoja de fuego': 'flame-blade', 'pasar sin rastro': 'pass-without-trace',
    'mano de mag': 'mage-hand', 'agradar/reducir': 'enlarge-reduce', 'caida de pluma agua': 'feather-fall', 'represion infernal': 'hellish-rebuke',
    'rayo debilitador': 'ray-of-enfeeblement', 'disco flotante de tenser': 'floating-disk', cerradura: 'arcane-lock', 'castigo marcador': 'branding-smite',
    'nube de oscurocimiento': 'fog-cloud', 'encantar animal': 'animal-friendship', 'fuego feerico': 'faerie-fire', 'ilusion menor': 'minor-illusion',
    'luces danzantes': 'dancing-lights', 'saber druidico': 'druidcraft', 'oscuridad': 'darkness'
  };
  const RACIAL_ABILITY = { int: 'INT', car: 'CAR', sab: 'SAB', char: 'CAR' };
  function parseRacialSpells(text) {
    const out = [];
    for (let part of String(text || '').split(',')) {
      part = part.trim();
      if (!part || /a eleccion|dotes| o /i.test(norm(part))) continue; // elecciones: el truco elegido va en la ficha
      const unlock = Number((part.match(/niv-(\d+)/i) || [])[1]) || 0;
      const abilities = uniq((part.match(/\b(int|char|car|sab)\b/gi) || []).map((a) => RACIAL_ABILITY[a.toLowerCase()]));
      const name = part.replace(/niv-\d+/i, '').replace(/\b(int|char|car|sab)\b(\/(int|char|car|sab))*/gi, '').replace(/\s+/g, ' ').replace(/\/\s*$/, '').trim();
      if (!name) continue;
      const key = norm(name);
      const spell = SP.SPELLS.find((s) => norm(s.name) === key) || SP.BY_ID[RACIAL_ALIAS[key]] || null;
      out.push({ name, id: spell ? spell.id : null, unlock, abilities });
    }
    return out;
  }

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
    const feats = FE.featBonuses(build?.feats);
    return Object.fromEntries(ABILITIES.map((a) => {
      const score = (Number(build?.abilities?.base?.[a]) || 10) + bonus[a];
      // Las dotes nunca llevan una característica por encima de 20
      return [a, feats[a] ? Math.max(score, Math.min(20, score + feats[a])) : score];
    }));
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

  /**
   * Conjuros de la lista de la clase (más la lista ampliada de la subclase SRD).
   * Los que entran solo por la lista opcional de Tasha van marcados con `optional: 'tasha'`.
   */
  function classSpells(classKey, subclass) {
    const extra = C.SUBCLASSES[subclass]?.expandedSpells || [];
    const tasha = SP.TASHA_LISTS[classKey] || [];
    return SP.SPELLS.flatMap((s) => {
      if (s.classes.includes(classKey) || extra.includes(s.id)) return [s];
      return tasha.includes(s.id) ? [{ ...s, optional: 'tasha' }] : [];
    });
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

  // ─────────────── Opciones de clase: estilo de combate y rasgos opcionales ───────────────
  /** Qué puede elegir este personaje con los libros activos (null en `books` = todos). null = su clase no tiene nada. */
  function classOptions(build, level, books) {
    const key = build?.class;
    const on = (book) => !book || !books || books.has(book);
    const styles = C.STYLE_LEVEL[key] && level >= C.STYLE_LEVEL[key]
      ? Object.entries(C.FIGHTING_STYLES).filter(([, s]) => s.classes.includes(key) && on(s.book)).map(([id, s]) => ({ id, ...s }))
      : [];
    const optional = on('tasha') ? (C.OPTIONAL_FEATURES[key] || []).filter((f) => level >= f.level) : [];
    const companions = on('tasha') && build?.subclass === 'senor-bestias' && level >= 3
      ? Object.entries(C.PRIMAL_COMPANIONS).map(([id, c]) => ({ id, ...c })) : [];
    return styles.length || optional.length || companions.length ? { styles, optional, companions } : null;
  }

  /**
   * Aplica lo elegido sobre la ficha. body: { fightingStyle, styleCantrips, optional: [ids], canny, companion }.
   * fixed = true (Cripta ya enviada): lo que ya estaba elegido no se cambia, solo se agrega.
   * @returns {{ build?: object, error?: string }}
   */
  function applyClassOptions(build, level, body, books, fixed) {
    const opts = classOptions(build, level, books);
    if (!opts) return { error: 'Tu clase no tiene opciones para elegir en este nivel' };
    const next = { ...build };
    const keep = (prev, value) => (fixed && prev ? prev : value);

    const styleId = keep(build.fightingStyle, String(body?.fightingStyle || '') || null);
    if (styleId && styleId !== build.fightingStyle && !opts.styles.some((s) => s.id === styleId)) return { error: 'Ese estilo de combate no está disponible' };
    next.fightingStyle = styleId;
    const from = C.FIGHTING_STYLES[styleId]?.cantrips;
    if (from) {
      const picks = uniq(keep(build.styleCantrips?.length, null) ? build.styleCantrips : arr(body?.styleCantrips).map(String));
      const list = classSpells(from).filter((s) => s.level === 0).map((s) => s.id);
      if (picks.length !== 2 || picks.some((id) => !list.includes(id))) return { error: 'Elegí dos trucos distintos para tu estilo' };
      next.styleCantrips = picks;
    } else delete next.styleCantrips;

    const allowed = new Set(opts.optional.map((f) => f.id));
    const wanted = arr(body?.optional).map(String);
    if (wanted.some((id) => !allowed.has(id))) return { error: 'Ese rasgo opcional no está disponible' };
    next.optional = uniq([...(fixed ? arr(build.optional) : []), ...wanted]);

    if (next.optional.includes('exploradorDiestro')) {
      const canny = keep(build.canny, String(body?.canny || ''));
      if (!proficientSkills(build).includes(canny)) return { error: 'Explorador diestro: elegí una habilidad en la que ya seas competente' };
      next.canny = canny;
    } else delete next.canny;

    const companion = keep(build.primalCompanion, String(body?.companion || '') || null);
    if (companion && companion !== build.primalCompanion && !opts.companions.some((c) => c.id === companion)) return { error: 'Ese compañero no está disponible' };
    next.primalCompanion = companion;
    return { build: next };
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
    const subclassIds = new Set([...(cls.subclass?.options || []), ...F.subclassesOf(b.class).map((x) => x.id)]);
    if (cls.subclass) {
      if (!b.subclass) errors.push(`Elegí ${cls.subclass.label.toLowerCase()}`);
      else if (b.subclass === 'otra') {
        if (!(typeof b.subclassName === 'string' && b.subclassName.trim().length >= 3 && b.subclassName.length <= 60)) errors.push('Escribí el nombre de tu subclase');
      } else if (!subclassIds.has(b.subclass)) errors.push('Subclase inválida para tu clase');
    } else if (b.subclass) {
      // Las clases que eligen subclase en el nivel 2 o 3 la suman al subir de nivel (POST /characters/:ref/subclass)
      if (b.subclass === 'otra') {
        if (!(typeof b.subclassName === 'string' && b.subclassName.trim().length >= 3 && b.subclassName.length <= 60)) errors.push('Escribí el nombre de tu subclase');
      } else if (!subclassIds.has(b.subclass)) errors.push('Subclase inválida para tu clase');
      else if ((F.CHOICE[b.class]?.level || 1) > (ctx.level || 1) && !ctx.allowLaterSubclass) errors.push(`Tu clase elige subclase en el nivel ${F.CHOICE[b.class].level}`);
    }
    const style = C.FIGHTING_STYLES[b.fightingStyle];
    if (cls.fightingStyle) {
      if (!style?.classes.includes(b.class)) errors.push('Elegí un estilo de combate');
    } else if (b.fightingStyle) {
      // Paladín y explorador lo eligen en el nivel 2, desde la ficha
      if (!style?.classes.includes(b.class)) errors.push('Ese estilo de combate no es de tu clase');
      else if ((ctx.level || 1) < C.STYLE_LEVEL[b.class] && !ctx.allowLaterSubclass) errors.push(`Tu clase elige estilo de combate en el nivel ${C.STYLE_LEVEL[b.class]}`);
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

  // ─────────────── Partes libres de la ficha (narrativa, equipo propio, equipado) ───────────────
  const NARRATIVE_KEYS = ['personalidad', 'ideales', 'vinculos', 'defectos', 'apariencia', 'historia', 'notas', 'aliados',
    'alineamiento', 'edad', 'altura', 'peso', 'ojos', 'pelo', 'piel', 'especialidad', 'rasgoTrasfondo', 'retrato'];
  const NARRATIVE_LONG = ['historia', 'notas', 'aliados', 'apariencia', 'rasgoTrasfondo', 'personalidad', 'ideales', 'vinculos', 'defectos'];
  const ITEM_FIELDS = { id: 40, name: 80, category: 20, subcategory: 60, base: 40, desc: 4000, icon: 300, price: 40, dice: 10, damageType: 30,
    versatile: 10, armorType: 10, weaponCat: 10, proficiency: 10 };
  // ─────────────── Equipo a elegir: "(a) X o (b) Y" ───────────────
  const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  /** Opciones de un texto de equipo con "(a) … o (b) …"; null si no es una elección. */
  function equipmentOptions(text) {
    const s = String(text || '').replace(/^\s*-\s*/, '').replace(/^\s*a elegir entre:?\s*/i, '');
    if (!/\(a\)/i.test(s) || !/\(b\)/i.test(s)) return null;
    const opts = s.split(/\(\s*[a-z]\s*\)/i).slice(1)
      .map((o) => o.trim().replace(/\s*(,|\bo\b|\bO\b)\s*$/, '').replace(/[.;]\s*$/, '').trim())
      .filter(Boolean).map(capFirst);
    return opts.length >= 2 ? opts : null;
  }

  /** Divide un texto de equipo en objetos fijos (separados por coma) y elecciones "(a)/(b)". */
  function splitEquipmentText(text) {
    const fixed = [], choices = [];
    String(text || '').split(/\.\s+|\.$|\n/).map((x) => x.trim()).filter(Boolean).forEach((part) => {
      const opts = equipmentOptions(part);
      if (opts) choices.push(opts);
      else part.split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => fixed.push(x));
    });
    return { fixed, choices };
  }

  /**
   * Con el personaje aprobado solo se puede resolver una elección del equipo inicial:
   * misma lista, y cada cambio tiene que ser una de las opciones del texto original.
   */
  function equipmentPickErrors(before, after) {
    const b = arr(before), a = arr(after);
    const text = (e) => (typeof e === 'string' ? e : String(e?.item || ''));
    const src = (e) => (typeof e === 'string' ? '' : String(e?.source || ''));
    if (a.length !== b.length) return ['No se pueden agregar ni quitar objetos del equipo inicial.'];
    const errors = [];
    a.forEach((e, i) => {
      if (text(e) === text(b[i]) && src(e) === src(b[i])) return;
      const opts = equipmentOptions(text(b[i]));
      if (!opts || !opts.includes(text(e)) || src(e) !== src(b[i])) errors.push(`Objeto ${i + 1}: solo podés quedarte con una de sus opciones.`);
    });
    return errors;
  }

  // ─────────────── Progresión del servidor (XP + fichas semanales) ───────────────
  // Para llegar al nivel N hace falta tener esa XP y gastar esas fichas semanales.
  const PROGRESSION = [
    { level: 1, tier: 'I', xp: 0, tokens: 0 }, { level: 2, tier: 'I', xp: 1, tokens: 0 },
    { level: 3, tier: 'II', xp: 3, tokens: 0 }, { level: 4, tier: 'II', xp: 7, tokens: 1 },
    { level: 5, tier: 'III', xp: 13, tokens: 1 }, { level: 6, tier: 'III', xp: 21, tokens: 2 },
    { level: 7, tier: 'IV', xp: 31, tokens: 2 }, { level: 8, tier: 'IV', xp: 42, tokens: 3 },
    { level: 9, tier: 'V', xp: 54, tokens: 3 }, { level: 10, tier: 'V', xp: 68, tokens: 4 },
    { level: 11, tier: 'VI', xp: 83, tokens: 4 }, { level: 12, tier: 'VI', xp: 100, tokens: 3 }
  ];
  const MAX_SERVER_LEVEL = PROGRESSION[PROGRESSION.length - 1].level;
  const tierOf = (level) => (PROGRESSION.find((p) => p.level === level) || PROGRESSION[PROGRESSION.length - 1]).tier;

  /** ¿Puede subir de nivel? { next, ok, missingXp, missingTokens, reason } */
  // Modo libre: la tabla de XP normal de 5e (índice 0 = nivel 1). Es una referencia: se sube de nivel igual.
  const LIBRE_XP = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
  const libreXpFor = (level) => LIBRE_XP[Math.max(1, Math.min(LIBRE_XP.length, level || 1)) - 1];

  function levelUpStatus({ level, xp, weeklyTokens }) {
    const next = PROGRESSION.find((p) => p.level === level + 1);
    if (!next) return { next: null, ok: false, missingXp: 0, missingTokens: 0, reason: `El nivel ${level} es el máximo del servidor.` };
    const missingXp = Math.max(0, next.xp - (xp || 0));
    const missingTokens = Math.max(0, next.tokens - (weeklyTokens || 0));
    const ok = !missingXp && !missingTokens;
    const parts = [missingXp ? `${missingXp} XP` : '', missingTokens ? `${missingTokens} ${missingTokens === 1 ? 'ficha semanal' : 'fichas semanales'}` : ''].filter(Boolean);
    return { next, ok, missingXp, missingTokens, reason: ok ? '' : `Para el nivel ${next.level} te ${parts.length === 1 && /^1 /.test(parts[0]) ? 'falta' : 'faltan'} ${parts.join(' y ')}.` };
  }

  /**
   * Errores en sheet.narrative, sheet.items y sheet.equipped. En Cripta los objetos vienen del Mercado,
   * así que sheet.items tiene que estar vacío.
   */
  function sheetExtrasErrors(sheet, mode) {
    const errors = [];
    if (!isObj(sheet)) return errors;
    if (sheet.narrative !== undefined) {
      if (!isObj(sheet.narrative)) errors.push('La narrativa tiene que ser un objeto.');
      else for (const [k, v] of Object.entries(sheet.narrative)) {
        if (!NARRATIVE_KEYS.includes(k)) errors.push(`Campo de narrativa desconocido: ${k}.`);
        else if (typeof v !== 'string') errors.push(`El campo ${k} tiene que ser texto.`);
        else if (v.length > (NARRATIVE_LONG.includes(k) ? 20000 : 300)) errors.push(`El campo ${k} es demasiado largo.`);
      }
    }
    if (sheet.equipped !== undefined && sheet.equipped !== null) {
      if (!Array.isArray(sheet.equipped) || sheet.equipped.length > 300 || sheet.equipped.some((k) => typeof k !== 'string' || k.length > 60)) {
        errors.push('La lista de objetos equipados no es válida.');
      }
    }
    if (sheet.hands !== undefined && sheet.hands !== null) {
      const ok = isObj(sheet.hands) && Object.keys(sheet.hands).every((k) => k === 'main' || k === 'off')
        && Object.values(sheet.hands).every((v) => v === null || (typeof v === 'string' && v.length <= 60));
      if (!ok) errors.push('Las manos no son válidas.');
    }
    if (sheet.items !== undefined) {
      if (!Array.isArray(sheet.items)) errors.push('Los objetos propios tienen que ser una lista.');
      else if (mode === 'CRIPTA' && sheet.items.length) errors.push('En modo Cripta los objetos se consiguen en el Mercado, no se crean a mano.');
      else if (sheet.items.length > 200) errors.push('Máximo 200 objetos propios.');
      else sheet.items.forEach((it, i) => {
        if (!isObj(it) || typeof it.id !== 'string' || !it.id || typeof it.name !== 'string' || !it.name.trim()) { errors.push(`Objeto ${i + 1}: falta id o nombre.`); return; }
        for (const [k, max] of Object.entries(ITEM_FIELDS)) {
          if (it[k] !== undefined && it[k] !== null && (typeof it[k] !== 'string' || it[k].length > max)) errors.push(`Objeto ${i + 1}: ${k} no válido.`);
        }
        for (const k of ['qty', 'weight', 'magic', 'acBonus', 'acBase']) {
          if (it[k] !== undefined && it[k] !== null && it[k] !== '' && !Number.isFinite(Number(it[k]))) errors.push(`Objeto ${i + 1}: ${k} tiene que ser un número.`);
        }
      });
    }
    return errors;
  }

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

  const toNum = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
  const listEs = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
  /** "Común/Élfico/+1" → "común, élfico y un idioma más a tu elección" */
  function languageText(spec) {
    const parts = String(spec || '').split('/').map((x) => x.trim()).filter(Boolean);
    const named = parts.filter((x) => !/^\+?\d/.test(x)).map((x) => x.toLowerCase());
    const extra = parts.map((x) => x.match(/^\+?(\d+)/)).filter(Boolean).reduce((t, m) => t + Number(m[1]), 0);
    if (extra) named.push(extra === 1 ? 'un idioma más a tu elección' : `${extra} idiomas más a tu elección`);
    return listEs(named);
  }

  /** Efectos de conjuros que cambian la CA (se activan desde la ficha). */
  const AC_EFFECTS = {
    'mage-armor': { name: 'Armadura de mago', value: 0, text: 'Sin armadura, tu CA base pasa a 13 + Destreza.' },
    'shield-of-faith': { name: 'Escudo de fe', value: 2, text: '+2 a la CA mientras dure (concentración).' },
    shield: { name: 'Escudo (conjuro)', value: 5, text: '+5 a la CA hasta el inicio de tu próximo turno.' }
  };

  /** Objeto propio del modo libre (sheet.items) en el mismo formato que el resto del equipo. */
  function customItem(it) {
    const str = (v, n) => String(v ?? '').slice(0, n);
    const cat = ['arma', 'armadura', 'escudo', 'equipo'].includes(it.category) ? it.category : 'equipo';
    const out = {
      key: `item:${str(it.id, 40)}`, origin: 'item', custom: true, category: cat, base: str(it.base, 40),
      name: str(it.name, 80) || 'Objeto', desc: str(it.desc, 4000), icon: str(it.icon, 300), subcategory: str(it.subcategory, 60),
      qty: Math.max(1, Math.min(9999, Math.floor(Number(it.qty) || 1))), lb: toNum(it.weight), price: str(it.price, 40),
      magic: Math.max(-5, Math.min(5, Math.trunc(Number(it.magic) || 0))), acBonus: 0,
      proficiency: ['si', 'no'].includes(it.proficiency) ? it.proficiency : 'auto',
      weapons: [], armor: null, shield: cat === 'escudo'
    };
    const baseW = C.WEAPONS.find((w) => w.id === it.base);
    if (cat === 'arma' || it.attack) {
      const w = baseW || { id: 'propia', cat: it.weaponCat === 'martial' || it.weaponCat === 'marcial' ? 'martial' : 'simple', ranged: false, dice: '1d4', type: 'contundente', props: [] };
      const props = [...w.props];
      if (it.versatile && !props.some((x) => /vers[aá]til/.test(x))) props.push(`versátil (${str(it.versatile, 10)})`);
      if (it.ammo && !props.some((x) => /munici/.test(x))) props.push('munición');
      if (it.finesse && !props.includes('sutil')) props.push('sutil');
      if (it.thrown && !props.some((x) => /arrojadiza/.test(x))) props.push('arrojadiza');
      out.weapons = [{
        ...w, name: w.name || out.name,
        dice: /^\d+d\d+$/.test(String(it.dice || '')) ? it.dice : w.dice,
        type: str(it.damageType, 30) || w.type, props,
        ranged: it.ranged === undefined ? !!w.ranged : !!it.ranged,
        finesse: !!(w.finesse || it.finesse),
        versatile: /^\d+d\d+$/.test(String(it.versatile || '')) ? it.versatile : null
      }];
    }
    if (cat === 'armadura') {
      const baseA = C.ARMORS.find((a) => a.id === it.base);
      const type = ['ligera', 'media', 'pesada'].includes(it.armorType) ? it.armorType : baseA?.type || 'ligera';
      const dexMax = type === 'ligera' ? null : type === 'media' ? 2 : 0;
      out.armor = { ...(baseA || { id: 'propia', name: out.name }), type, base: Math.max(0, Math.min(30, Math.trunc(Number(it.acBase) || baseA?.base || 11))), dexMax: baseA && baseA.type === type ? baseA.dexMax : dexMax };
    }
    if (it.protection && cat !== 'armadura' && cat !== 'escudo') out.acBonus = Math.max(-5, Math.min(10, Math.trunc(Number(it.acBonus) || 0)));
    return out;
  }

  /** Tabla Markdown de la clase (niveles 1–20); el nivel actual va en negrita y marcado. */
  function progressionTable(prog, current) {
    const head = ['Nivel', 'Comp.', 'Rasgos', ...prog.cols.map(([n]) => n)];
    const rows = prog.levels.map((feat, i) => {
      const l = i + 1;
      const cells = [l === current ? `**${l} ◆**` : String(l), signed(profBonus(l)), feat || '—', ...prog.cols.map(([, f]) => String(f(l)))]
        .map((c) => c.replace(/\|/g, '\\|'));
      return `| ${(l === current ? cells.map((c, k) => (k && c !== '—' ? `**${c}**` : c)) : cells).join(' | ')} |`;
    });
    return [
      `Estás en el **nivel ${current}** (◆). Los rasgos de subclase dependen de la que elijas.`, '',
      `| ${head.join(' | ')} |`, `|${head.map((_, k) => (k === 2 ? ' --- ' : ' :---: ')).join('|')}|`, ...rows
    ].join('\n');
  }

  function raceSpeed(raceName) {
    const hit = C.RACE_SPEED.find(([re]) => re.test(raceName || ''));
    return hit ? hit[1] : 30; // pies
  }

  /**
   * Ficha completa calculada a partir del personaje guardado.
   * @param {{ level, race, class, background, sheet }} character
   * @param {{ inventory?: Array<{id, name, slug?, icon?, type?, rarity?, qty?, weight?, description?, properties?}>, effects?: string[] }} [opts]
   *   inventory: objetos del backend (/characters/:ref/inventory); effects: conjuros activos que cambian la CA.
   */
  function deriveSheet(character, opts) {
    opts = isObj(opts) ? opts : {};
    const sheet = isObj(character?.sheet) ? character.sheet : {};
    const b = sheet.build;
    if (!isObj(b)) return { legacy: true };

    const level = clampLevel(character.level || b.level || 1);
    const race = findRace(b.race) || { name: b.race || '—' };
    const bg = findBackground(b.background) || { name: b.background || '—' };
    const cls = findClass(b.class);
    const sub = C.SUBCLASSES[b.subclass] || null;
    const subExt = F.SUBCLASSES[b.subclass] && F.SUBCLASSES[b.subclass].classKey === b.class ? F.SUBCLASSES[b.subclass] : null;
    const choice = F.CHOICE[b.class] || null;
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
    const optionalOn = new Set(arr(b.optional));
    const optionalFeatures = (C.OPTIONAL_FEATURES[b.class] || []).filter((f) => optionalOn.has(f.id) && level >= f.level);
    const expertise = [...arr(b.skills?.expertise), ...(optionalOn.has('exploradorDiestro') && b.canny ? [b.canny] : [])];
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

    // Equipo unificado: inicial (start:i), propio de modo libre (item:id) e inventario del backend (inv:id)
    const items = [];
    arr(sheet.equipment).forEach((e, i) => {
      const name = typeof e === 'string' ? e : String(e?.item || '');
      const c = classifyItem(name);
      const w = gearWeight(name);
      items.push({ key: `start:${i}`, origin: 'start', name, options: equipmentOptions(name), source: e?.source || '', qty: w.qty, lb: w.lb, ...c, magic: 0, acBonus: 0 });
    });
    for (const it of arr(sheet.items).filter(isObj)) items.push(customItem(it));
    for (const it of arr(opts.inventory).filter(isObj)) {
      const c = classifyItem(it.name);
      const p = isObj(it.properties) ? it.properties : {};
      const entry = {
        key: `inv:${it.id}`, origin: 'inv', name: String(it.name || ''), slug: it.slug, icon: it.icon, type: it.type, rarity: it.rarity,
        desc: it.description || '', qty: Number(it.qty) || 1, lb: toNum(it.weight), ...c,
        magic: toNum(p.magic) || 0, acBonus: toNum(p.acBonus ?? p.ac) || 0
      };
      // Objeto creado por el DM de una campaña: su daño y propiedades vienen de properties
      if (p.campaign) {
        entry.dm = p;
        if (/^\d+d\d+$/.test(String(p.damage || ''))) {
          const props = arr(p.weaponProps).map(String).slice(0, 10);
          entry.weapons = [{ id: 'propia', name: entry.name, cat: p.weaponCat === 'martial' ? 'martial' : 'simple', dice: p.damage, type: String(p.damageType || 'contundente').slice(0, 30),
            props, ranged: !!p.ranged, finesse: !!p.finesse || props.includes('sutil'), versatile: null }];
          entry.proficiency = p.proficient === false ? 'no' : 'si';
        }
        if (p.itemType === 'escudo') entry.shield = true;
      }
      items.push(entry);
    }
    for (const it of items) {
      it.kind = it.armor ? 'armadura' : it.shield ? 'escudo' : it.weapons.length ? 'arma' : it.acBonus ? 'proteccion' : 'equipo';
      it.equippable = it.kind !== 'equipo';
    }

    // CA: armadura (o la mejor defensa sin armadura) + Destreza + escudo + objetos + efectos
    const dex = mods.DES;
    const styleDefense = b.fightingStyle === 'defensa' ? 1 : 0;
    const shieldProf = canWear('escudos');
    const effects = new Set(arr(opts.effects).map(String).filter((id) => AC_EFFECTS[id]));
    const total = (parts) => parts.reduce((t, p) => t + p.value, 0);
    function acWith(armorIt, shieldIt, bonusIts) {
      const parts = [];
      if (special.flatArmor) {
        parts.push({ label: 'Caparazón', value: special.flatArmor });
      } else if (armorIt) {
        const a = armorIt.armor;
        parts.push({ label: armorIt.name, value: a.base });
        if (a.dexMax !== 0) parts.push({ label: a.dexMax ? `Destreza (máx. ${a.dexMax})` : 'Destreza', value: a.dexMax ? Math.min(dex, a.dexMax) : dex });
        if (armorIt.magic) parts.push({ label: 'Bonificador mágico', value: armorIt.magic });
        if (styleDefense) parts.push({ label: 'Estilo de combate: Defensa', value: 1 });
      } else {
        const D = { label: 'Destreza', value: dex };
        const cands = [[{ label: 'Sin armadura', value: 10 }, D]];
        if (effects.has('mage-armor')) cands.push([{ label: 'Armadura de mago', value: 13 }, D]);
        if (cls?.unarmored === 'CON') cands.push([{ label: 'Defensa sin armadura', value: 10 }, D, { label: 'Constitución', value: mods.CON }]);
        if (cls?.unarmored === 'SAB' && !shieldIt) cands.push([{ label: 'Defensa sin armadura', value: 10 }, D, { label: 'Sabiduría', value: mods.SAB }]);
        if (sub?.unarmoredBase) cands.push([{ label: 'Resistencia dracónica', value: sub.unarmoredBase }, D]);
        if (special.naturalArmor) cands.push([{ label: 'Armadura natural', value: special.naturalArmor }, D]);
        parts.push(...cands.reduce((x, y) => (total(y) > total(x) ? y : x)));
      }
      if (shieldIt) {
        parts.push({ label: shieldIt.name || 'Escudo', value: C.SHIELD.bonus });
        if (shieldIt.magic) parts.push({ label: 'Escudo mágico', value: shieldIt.magic });
      }
      for (const it of bonusIts) if (it.acBonus) parts.push({ label: it.name, value: it.acBonus });
      for (const id of effects) if (AC_EFFECTS[id].value) parts.push({ label: AC_EFFECTS[id].name, value: AC_EFFECTS[id].value, effect: true });
      return { ac: total(parts), parts };
    }
    const armorItems = items.filter((it) => it.armor);
    const shieldItems = items.filter((it) => it.shield);
    const bonusItems = items.filter((it) => !it.armor && !it.shield && it.acBonus);
    const explicit = Array.isArray(sheet.equipped);
    let wornArmor = null, wornShield = null, wornBonus = [];
    if (explicit) {
      const on = new Set(sheet.equipped.map(String));
      const pick = (list) => list.filter((it) => on.has(it.key));
      const armors = pick(armorItems);
      wornArmor = armors.reduce((best, it) => (!best || acWith(it, null, []).ac > acWith(best, null, []).ac ? it : best), null);
      wornShield = pick(shieldItems)[0] || null;
      wornBonus = pick(bonusItems);
      for (const it of items) it.equipped = on.has(it.key);
    } else {
      // Sin elección del jugador: el mejor conjunto que puede usar con competencia
      const shieldOpts = [null, ...(shieldProf && shieldItems.length ? [shieldItems[0]] : [])];
      let best = null;
      for (const a of [null, ...armorItems.filter((it) => canWear(it.armor.type))]) {
        for (const sh of shieldOpts) {
          const r = acWith(a, sh, bonusItems);
          if (!best || r.ac > best.r.ac) best = { a, sh, r };
        }
      }
      wornArmor = best.a; wornShield = best.sh; wornBonus = bonusItems;
      for (const it of items) it.equipped = it === wornArmor || it === wornShield || bonusItems.includes(it) || it.kind === 'arma';
    }
    const ac = acWith(wornArmor, wornShield, wornBonus);
    const acWarnings = [];
    if (special.flatArmor && wornArmor) acWarnings.push(`${race.name}: tu caparazón no admite armadura; ${wornArmor.name} no suma.`);
    if (wornArmor && !canWear(wornArmor.armor.type)) acWarnings.push(`Sin competencia con armadura ${wornArmor.armor.type}: desventaja en pruebas, salvaciones y ataques de Fuerza o Destreza, y no podés lanzar conjuros.`);
    if (wornArmor?.armor.strength && scores.FUE < wornArmor.armor.strength) acWarnings.push(`${wornArmor.name} pide Fuerza ${wornArmor.armor.strength}: tu velocidad baja 10 pies.`);
    if (wornShield && !shieldProf) acWarnings.push('Sin competencia con escudos: desventaja en pruebas, salvaciones y ataques de Fuerza o Destreza, y no podés lanzar conjuros.');
    if (wornShield && cls?.unarmored === 'SAB') acWarnings.push('Con escudo perdés la Defensa sin armadura del monje.');
    if (explicit && armorItems.filter((it) => it.equipped).length > 1) acWarnings.push('Solo cuenta una armadura a la vez: se usa la mejor.');
    const armorClass = {
      ac: ac.ac, parts: ac.parts, detail: ac.parts.map((p) => `${p.label} ${p.value >= 0 ? p.value : `−${-p.value}`}`).join(' + '),
      armor: wornArmor?.name || null, shield: !!wornShield, auto: !explicit, warnings: acWarnings,
      effects: Object.entries(AC_EFFECTS).map(([id, e]) => ({ id, ...e, active: effects.has(id) }))
    };
    const equipment = items.filter((it) => it.origin === 'start');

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
    // Conjuros extra de los rasgos opcionales y trucos del estilo de combate: siempre disponibles
    for (const f of optionalFeatures) for (const [at, id] of f.spells || []) if (level >= at && byId(id)) always.push(byId(id));
    for (const id of arr(b.styleCantrips)) if (byId(id) && !cantrips.some((c) => c.id === id)) cantrips.push({ ...byId(id), always: true });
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
    const seen = new Set();
    for (const it of items.filter((x) => x.weapons.length && (x.equipped || !explicit))) {
      for (const w of it.weapons) {
      const tag = `${w.name}|${it.magic}`;
      if (seen.has(tag)) continue;
      seen.add(tag);
      const proficient = it.proficiency === 'si' ? true : it.proficiency === 'no' ? false : weaponProf(w);
      const monkWeapon = !!monkDie && (w.id === 'espadaCorta' || (w.cat === 'simple' && !w.ranged && !w.props.some((p) => /pesada|a dos manos/.test(p))));
      const ability = w.ranged ? 'DES' : (w.finesse || monkWeapon) && mods.DES > mods.FUE ? 'DES' : 'FUE';
      const m = mods[ability];
      const twoHanded = w.props.some((p) => /a dos manos/.test(p));
      let dice = w.dice;
      if (monkWeapon) { const d = dieOf(dice); if (d && d.n * d.d < monkDie) dice = `1d${monkDie}`; }
      attacks.push({
        name: it.custom || it.magic ? it.name : w.name, kind: w.ranged ? 'A distancia' : 'Cuerpo a cuerpo', ability, proficient, item: it.key,
        toHit: m + (proficient ? prof : 0) + (w.ranged ? archery : 0) + it.magic,
        damage: withMod(dice, m + (!w.ranged && !twoHanded ? dueling : 0) + it.magic), damageType: w.type, props: w.props,
        versatile: w.versatile ? withMod(w.versatile, m + it.magic) : null
      });
      }
    }
    // Shillelagh: el garrote o el bastón pega con la característica de lanzamiento
    if (caster && cantrips.some((c) => c.id === 'shillelagh')) {
      for (const a of attacks.filter((x) => /^(Bastón|Garrote)$/.test(x.name))) {
        attacks.push({ ...a, name: `${a.name} (Shillelagh)`, ability: caster.ability, toHit: spellAttack, damage: withMod('1d8', castMod + dueling), versatile: null });
      }
    }
    const primal = C.PRIMAL_COMPANIONS[b.primalCompanion];
    if (primal && b.subclass === 'senor-bestias' && level >= 3) {
      attacks.push({ name: `Compañero: ${primal.attack}`, kind: primal.name, ability: 'SAB', proficient: true, toHit: spellAttack, damage: withMod(primal.dice, primal.bonus + prof), damageType: primal.name === 'Bestia del mar' ? 'contundente' : 'cortante', props: [] });
    }
    // Golpe sin armas y armas naturales
    const unarmedDie = cls?.unarmedDie || monkDie || (b.fightingStyle === 'sinArmas' ? 6 : 0);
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
    // Conjuros raciales: se muestran como cualquier conjuro de la ficha, con su característica propia
    const racialSpellList = parseRacialSpells(race.spells).map((r) => {
      const ab = (caster && r.abilities.includes(caster.ability) ? caster.ability : r.abilities[0]) || 'CAR';
      const spell = r.id ? SP.BY_ID[r.id] : null;
      const unlocked = r.unlock <= level;
      const uses = r.unlock ? 'Una vez por descanso largo, sin gastar espacio de conjuro' : 'A voluntad';
      return { ...(spell || { name: r.name, level: r.unlock ? 2 : 0, plain: true }), racial: true, racialUnlock: r.unlock, unlocked, uses, castAbility: ab, castAbilityName: C.ABILITY_NAMES[ab], resolved: !!spell,
        _ab: { dc: 8 + prof + mods[ab], atk: prof + mods[ab], mod: mods[ab] } };
    });
    // Trucos y conjuros con tirada
    const castable = [...cantrips, ...leveled.filter((s) => s.prepared), ...racialSpellList.filter((s) => s.resolved && s.unlocked && !cantrips.some((c) => c.id === s.id))];
    const spellActions = castable.filter((s) => s.attack || s.save?.dice || s.heal || s.auto).map((s) => {
      const isCantrip = s.level === 0;
      const scaled = (dice) => (isCantrip && s.scale === 'cantrip' ? scaleCantrip(dice, level) : dice);
      const out = { id: s.id, name: s.name, level: s.level, time: s.time, range: s.range };
      if (s.attack) {
        out.toHit = s._ab ? s._ab.atk : spellAttack;
        out.damage = scaled(s.attack.dice);
        out.damageType = s.attack.type;
        out.note = s.scale === 'beams' && beams(level) > 1 ? `${beams(level)} rayos` : s.attack.kind;
      } else if (s.save?.dice) {
        out.save = { ability: s.save.ability, dc: s._ab ? s._ab.dc : spellDC };
        out.damage = scaled(s.save.dice);
        out.damageType = s.save.type;
        out.note = s.save.half ? 'mitad si supera' : 'nada si supera';
      } else if (s.heal) {
        out.heal = s.heal.temp ? s.heal.dice : withMod(s.heal.dice, s._ab ? s._ab.mod : castMod);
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

    // Rasgos: frases completas para que se entiendan sin el manual
    const raceTraits = [];
    const bonus = racialBonuses(race, b.abilities?.racial);
    const ups = ABILITIES.filter((a) => bonus[a]).map((a) => `**${C.ABILITY_NAMES[a]}** +${bonus[a]}`);
    if (ups.length) raceTraits.push({ name: 'Mejora de características', text: `Tu raza suma ${listEs(ups)} a tus puntuaciones de característica.` });
    const speed = raceSpeed(race.name);
    raceTraits.push({ name: 'Velocidad', text: `Tu velocidad base a pie es de **${speed} pies** (${Math.round(speed / 5)} casillas por turno).` });
    if (race.languages) raceTraits.push({ name: 'Idiomas', text: `Hablás, leés y escribís ${languageText(race.languages)}.` });
    if (race.skills) raceTraits.push({ name: 'Competencia en habilidades', text: `Tu raza te da competencia en: ${race.skills}.` });
    if (race.tools) raceTraits.push({ name: 'Herramientas', text: `Competencia racial con herramientas: ${race.tools}.` });
    const known = new Set(raceTraits.map((t) => norm(t.name)));
    for (const [re, not, list] of C.RACE_TRAITS) {
      if (!re.test(race.name) || (not && not.test(race.name))) continue;
      for (const t of list) if (!known.has(norm(t.name))) { known.add(norm(t.name)); raceTraits.push({ srd: true, ...t }); }
    }
    if (special.trait && !raceTraits.some((t) => special.trait.startsWith(t.name))) raceTraits.push({ name: 'Particularidad', text: special.trait });
    if (race.extras) raceTraits.push({ name: 'Rasgos especiales', text: `Tu raza tiene además: ${race.extras}. Los detalles los confirma tu DM.` });
    if (race.spells) {
      const notes = [];
      if (/niv-\d/i.test(race.spells)) notes.push('"Niv-3" o "Niv-5" es el nivel de personaje en el que se desbloquea ese conjuro, que se lanza una vez por descanso largo sin gastar espacios.');
      if (/(int|sab|car)/i.test(race.spells)) notes.push('Las abreviaturas (int, sab, car) son la característica con la que lo lanzás.');
      raceTraits.push({ name: 'Conjuros raciales', text: [`**${race.spells}.**`, ...notes].join(' ') });
    }

    const classTraits = [];
    if (cls) {
      classTraits.push({ name: 'Puntos de golpe', text: `Dado de golpe **d${cls.hitDie}** por nivel. En nivel 1 tenés ${cls.hitDie} + Constitución; en cada nivel siguiente sumás 1d${cls.hitDie} (o ${cls.hitDie / 2 + 1}) + Constitución.` });
      const wp = [...cls.weapons.categories.map((c) => (c === 'simple' ? 'armas sencillas' : 'armas marciales')), ...cls.weapons.extra.map((id) => C.WEAPONS.find((w) => w.id === id)?.name.toLowerCase()).filter(Boolean)];
      classTraits.push({ name: 'Competencias de clase', text: [
        `**Armaduras:** ${armorProf.length ? listEs(armorProf) : 'ninguna'}.`,
        `**Armas:** ${wp.length ? listEs(wp) : 'ninguna'}.`,
        cls.tools ? `**Herramientas:** ${cls.tools}.` : '',
        `**Salvaciones:** ${listEs(cls.saves.map((a) => C.ABILITY_NAMES[a]))}.`
      ].filter(Boolean).join('\n') });
    }
    classTraits.push(...(cls?.features || []).map(({ name, text }) => ({ name, text })));
    if (sub) classTraits.push(...sub.features.map((f) => ({ ...f, name: `${f.name} (${sub.name})` })));
    else if (b.subclass === 'otra' && b.subclassName) classTraits.push({ name: b.subclassName, text: 'Subclase propia: no tiene efectos automáticos en la ficha. Anotá sus rasgos en tus notas.' });
    else if (subExt && !subExt.features.length) classTraits.push({ name: subExt.name, text: 'Sus rasgos se suman a tu ficha a medida que subís de nivel.' });
    // Rasgos que se ganan al subir de nivel (nivel 2 en adelante) y rasgos de la subclase
    const subLabel = sub || subExt;
    const upto = cls && C.CLASS_PROGRESSION[cls.name] ? F.classFeaturesUpTo(b.class, C.CLASS_PROGRESSION[cls.name].levels, level) : [];
    classTraits.push(...upto.map((f) => ({ name: `${f.name} (nivel ${f.level})`, text: f.text, level: f.level })));
    if (subLabel) classTraits.push(...F.subclassFeaturesUpTo(b.subclass, level).filter((f) => subExt || f.level > 1).map((f) => ({ name: `${f.name} (${subLabel.name}, nivel ${f.level})`, text: f.text, level: f.level })));
    const chosenFeats = (Array.isArray(b.feats) ? b.feats : []).filter((f) => isObj(f) && f.name);
    const featTraits = chosenFeats.map((f) => {
      const up = Object.entries(FE.featBonuses([f])).map(([a, n]) => `+${n} ${C.ABILITY_NAMES[a]}`);
      const text = String(f.summary || 'Los detalles están en el libro de la dote.');
      return { name: String(f.name), text: up.length ? `${text} **${listEs(up)}.**` : text };
    });
    const featTotal = FE.featSlots(race, b.class, level);
    const featChoice = { total: featTotal, used: chosenFeats.length, pending: chosenFeats.length < featTotal };
    const subclassChoice = choice && !b.subclass && level >= choice.level
      ? { pending: true, level: choice.level, label: choice.label, classKey: b.class } : null;
    if (subclassChoice) classTraits.push({ name: `Elegí tu ${choice.label.toLowerCase()}`, text: `Desde el nivel ${choice.level} tu clase elige subclase. Hacelo desde el botón de la ficha.`, level: choice.level });
    if (b.fightingStyle && C.FIGHTING_STYLES[b.fightingStyle]) {
      const fs = C.FIGHTING_STYLES[b.fightingStyle];
      classTraits.push({ name: `Estilo de combate: ${fs.name}`, text: fs.text });
    }
    // Rasgos opcionales: sacan al que reemplazan (y sus mejoras) y se suman con su nombre
    if (optionalFeatures.length) {
      const gone = optionalFeatures.map((f) => f.replaces);
      const replaced = (name) => {
        const base = name.split(' (')[0];
        if (gone.includes(base)) return true;
        const upgrade = /^Mejoras? de (.+)$/.exec(base);
        return !!upgrade && upgrade[1].split(' y ').every((n) => gone.includes(n));
      };
      for (let i = classTraits.length - 1; i >= 0; i--) if (replaced(classTraits[i].name)) classTraits.splice(i, 1);
      classTraits.push(...optionalFeatures.map((f) => ({ name: `${f.name} (opcional)`, text: f.text, level: f.level })));
    }
    if (arr(b.styleCantrips).length) classTraits.push({ name: 'Trucos del estilo', text: `${listEs(arr(b.styleCantrips).map((id) => byId(id)?.name).filter(Boolean))}.` });
    if (primal && b.subclass === 'senor-bestias' && level >= 3) {
      classTraits.push({ name: `Compañero primigenio: ${primal.name}`, level: 3,
        text: `CA ${13 + prof}, ${primal.hp + primal.hp * level} puntos de golpe, velocidad ${primal.speed}. ${primal.attack}: ${signed(spellAttack)} para impactar, ${withMod(primal.dice, primal.bonus + prof)} de daño. Actúa en tu turno; con tu acción adicional le ordenás atacar.` });
    }
    const prog = cls && C.CLASS_PROGRESSION[cls.name];
    if (prog) classTraits.push({ name: 'Progresión por nivel', text: progressionTable(prog, level), wide: true, level });
    const backgroundTraits = [];
    if (bg.skills) backgroundTraits.push({ name: 'Competencia en habilidades', text: `Tu trasfondo te da competencia en ${listEs(String(bg.skills).split('/').map((x) => x.trim()).filter(Boolean))}.` });
    if (bg.tools) backgroundTraits.push({ name: 'Herramientas', text: `Competencia con: ${bg.tools}.` });
    if (bg.languages && /\d/.test(bg.languages)) backgroundTraits.push({ name: 'Idiomas', text: `Aprendés ${languageText(bg.languages)}.` });
    if (bg.equipment) backgroundTraits.push({ name: 'Equipo de trasfondo', text: `Empezás con: ${bg.equipment}.` });
    if (C.BACKGROUND_FEATURES[bg.name]) backgroundTraits.push({ ...C.BACKGROUND_FEATURES[bg.name], name: `Rasgo: ${C.BACKGROUND_FEATURES[bg.name].name}`, srd: true });

    // Compañeros: los guardados y los que sugieren conjuros y equipo
    const companions = arr(sheet.companions).filter(isObj);
    const suggestions = [];
    if (leveled.some((s) => s.companion === 'familiar') && !companions.some((c) => c.kind === 'familiar')) {
      suggestions.push({ kind: 'familiar', name: 'Familiar', text: `Encontrar familiar: elegí una forma (${C.FAMILIARS.slice(0, 6).join(', ')}…).` });
    }
    if (items.some((e) => /\brata\b/.test(norm(e.name))) && !companions.some((c) => /rata/i.test(c.type || c.name || ''))) {
      suggestions.push({ kind: 'mascota', name: 'Rata', text: 'La rata de tu trasfondo puede ser tu mascota.' });
    }

    const options = classOptions(b, level, null);
    const classChoice = options ? { stylePending: options.styles.length > 0 && !b.fightingStyle } : null;

    return {
      legacy: false,
      classChoice,
      level, proficiencyBonus: prof,
      race: race.name, background: bg.name, className: cls?.name || b.class, classKey: b.class,
      subclass: sub ? sub.name : subExt ? subExt.name : b.subclass === 'otra' ? b.subclassName : null,
      subclassChoice,
      abilities: ABILITIES.map((a) => ({ key: a, name: C.ABILITY_NAMES[a], score: scores[a], mod: mods[a], base: b.abilities?.base?.[a] })),
      method: b.abilities?.method,
      saves, skills,
      passivePerception: 10 + (perception ? perception.bonus : mods.SAB),
      initiative: mods.DES,
      speed: raceSpeed(race.name) + (optionalOn.has('exploradorDiestro') && level >= 6 ? 5 : 0),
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
      racialSpellList: racialSpellList.map(({ _ab, ...s }) => ({ ...s, dc: _ab.dc, attack: _ab.atk })),
      equipment: equipment.map((e) => ({ item: e.name, options: equipmentOptions(e.name), source: e.source, qty: e.qty, lb: e.lb, key: e.key, equipped: e.equipped, tags: [...(e.armor ? ['armadura'] : []), ...(e.shield ? ['escudo'] : []), ...(e.weapons.length ? ['arma'] : [])] })),
      items: items.map(({ weapons, armor, ...it }) => ({ ...it, weapon: weapons[0] ? { id: weapons[0].id, name: weapons[0].name, dice: weapons[0].dice, type: weapons[0].type, props: weapons[0].props, ranged: !!weapons[0].ranged } : null, armorInfo: armor ? { id: armor.id, type: armor.type, base: armor.base, dexMax: armor.dexMax, strength: armor.strength || null } : null })),
      equippedExplicit: explicit,
      carry: carrying(scores.FUE),
      attacks, spellActions, featureActions, bonusActions, reactions,
      standardActions: standardActions.map(([label, text]) => ({ label, text })),
      featChoice,
      traits: { race: raceTraits, class: classTraits, background: backgroundTraits, feat: featTraits },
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
    SUBCLASS_CHOICE: F.CHOICE, parseRacialSpells, validateBuild, classifyItem, gearWeight, carrying, deriveSheet,
    sheetExtrasErrors, NARRATIVE_KEYS, AC_EFFECTS,
    equipmentOptions, splitEquipmentText, equipmentPickErrors,
    PROGRESSION, MAX_SERVER_LEVEL, tierOf, levelUpStatus, LIBRE_XP, libreXpFor, classOptions, applyClassOptions
  };
});
