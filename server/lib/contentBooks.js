// Libros de contenido activados por un admin. Sin fila en la base = activado.
const prisma = require('./prisma');
const Books = require('./sheet/books');
const Spells = require('./sheet/spells');
const sheetRules = require('./sheet/rules');
const Catalog = require('./sheet/catalog');
const Features = require('./sheet/features');

const Feats = require('./sheet/feats');
const { SRD_CREATURES, CRIPTA_CREATURES } = require('./creatures/srd-bestiary');

let cache = null;
let cachedAt = 0;
const TTL_MS = 30 * 1000;

/** Aplica los cambios de libro hechos por un admin. */
async function loadOverrides() {
  const rows = await prisma.contentOverride.findMany();
  const map = Object.fromEntries(rows.map((r) => [r.id, r.bookId]));
  Books.setOverrides(map);
  return map;
}

/** Dotes del catálogo más las cargadas por un admin. */
async function allFeats() {
  const own = await prisma.customFeat.findMany({ orderBy: { name: 'asc' } });
  return Feats.FEATS.concat(own.map((f) => ({ id: `custom:${f.id}`, name: f.name, book: f.bookId, prereq: f.prereq, summary: f.summary, up: [] })));
}

/** Estado de todos los libros: [{ ...libro, enabled }] */
async function listBooks({ contents = false } = {}) {
  const rows = await prisma.contentBook.findMany();
  await loadOverrides();
  const state = Object.fromEntries(rows.map((r) => [r.id, r.enabled]));
  const inside = contents ? contentsByBook(await allFeats()) : null;
  return Books.BOOKS.map((b) => ({ ...b, enabled: state[b.id] !== false, ...(inside ? { contents: inside[b.id] || EMPTY() } : {}) }));
}

const EMPTY = () => ({ races: [], classes: [], subclasses: [], backgrounds: [], feats: [], spells: [], creatures: [] });

/** Qué hay en cada libro: { libro: { races: [{ key, label }], … } }. */
function contentsByBook(feats) {
  const out = {};
  const add = (kind, list, value, key, label) => {
    const id = Books.bookOf(kind, value);
    if (id) (out[id] ||= EMPTY())[list].push({ key, label });
  };
  Catalog.RACES.forEach((r) => add('race', 'races', r.name, r.name, r.name));
  Object.entries(Catalog.CLASSES).forEach(([k, c]) => add('class', 'classes', k, k, c.name));
  Catalog.BACKGROUNDS.forEach((b) => add('background', 'backgrounds', b.name, b.name, b.name));
  Object.entries(Features.SUBCLASSES).forEach(([id, x]) => add('subclass', 'subclasses', { id, book: x.book }, id, `${x.name} (${Catalog.CLASSES[x.classKey]?.name || x.classKey})`));
  feats.filter((f) => f.id !== 'asi').forEach((f) => add('feat', 'feats', f, f.id, f.name));
  Object.values(Spells.BY_ID).forEach((x) => add('spell', 'spells', x, x.id, x.name));
  for (const [prefix, map] of [['srd', SRD_CREATURES], ['cripta', CRIPTA_CREATURES]]) {
    Object.entries(map).forEach(([slug, c]) => add('creature', 'creatures', `${prefix}:${slug}`, `${prefix}:${slug}`, c.name));
  }
  return out;
}

/** Set con los ids de libros activos (cacheado unos segundos). */
async function enabledBookIds() {
  if (cache && Date.now() - cachedAt < TTL_MS) return cache;
  cache = new Set((await listBooks()).filter((b) => b.enabled).map((b) => b.id));
  cachedAt = Date.now();
  return cache;
}

function invalidate() {
  cache = null;
}

/**
 * Errores si la raza, clase, trasfondo o algún conjuro nuevo salen de un libro desactivado.
 * `before` es el personaje actual: lo que ya tenía no se vuelve a revisar, así un PJ viejo sigue funcionando.
 */
async function disabledChoiceErrors(after, before = {}) {
  const enabled = await enabledBookIds();
  const errors = [];
  const LABEL = { race: 'La raza', class: 'La clase', background: 'El trasfondo' };
  for (const kind of ['race', 'class', 'background']) {
    const values = new Set([after?.[kind], after?.sheet?.build?.[kind]].filter(Boolean));
    for (const v of values) {
      if (v === before?.[kind] || v === before?.sheet?.build?.[kind]) continue;
      if (Books.retired(kind, v)) {
        errors.push(`${LABEL[kind]} "${v}" ya no está disponible en La Cripta`);
      } else if (!Books.allowed(kind, v, enabled)) {
        const book = Books.byId[Books.bookOf(kind, v)];
        errors.push(`${LABEL[kind]} "${v}" sale de "${book?.name || 'un libro'}", que está desactivado en La Cripta`);
      }
    }
  }
  // Conjuros nuevos (los que ya tenía la ficha se conservan aunque su libro se apague)
  const spellIds = (c) => {
    const sp = c?.sheet?.build?.spells || {};
    // También los conjuros de las clases secundarias (multiclase)
    const multi = Array.isArray(c?.sheet?.build?.multiclass) ? c.sheet.build.multiclass : [];
    const lists = [sp, ...multi.map((m) => (m && typeof m.spells === 'object' && m.spells) || {})];
    return lists.flatMap((x) => ['cantrips', 'known', 'spellbook', 'prepared'].flatMap((k) => (Array.isArray(x[k]) ? x[k] : [])))
      .concat(sp.racialCantrip ? [sp.racialCantrip] : []).filter((id) => typeof id === 'string');
  };
  const had = new Set(spellIds(before));
  const build = after?.sheet?.build;
  const optional = new Set(enabled.has('tasha') || !build?.class ? []
    : sheetRules.classSpells(build.class, build.subclass).filter((s) => s.optional === 'tasha').map((s) => s.id));
  for (const id of new Set(spellIds(after))) {
    if (had.has(id)) continue;
    const spell = Spells.BY_ID[id];
    if (spell && optional.has(id)) {
      errors.push(`El conjuro "${spell.name}" entra en tu clase por el Caldero de Tasha, que está desactivado en La Cripta`);
      continue;
    }
    if (spell && !Books.allowed('spell', spell, enabled)) {
      const book = Books.byId[Books.bookOf('spell', spell)];
      errors.push(`El conjuro "${spell.name}" sale de "${book?.name || 'un libro'}", que está desactivado en La Cripta`);
    }
  }
  return errors;
}

module.exports = { listBooks, enabledBookIds, invalidate, disabledChoiceErrors, loadOverrides, allFeats };
