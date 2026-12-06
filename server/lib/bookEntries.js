// Libros de contenido: rasgos, conjuros, objetos y grupos (raza, subraza, clase, subclase) que reparten
// rasgos, conjuros y objetos. Se arman en el libro y se entregan a un personaje desde la campaña; lo entregado
// se copia como Rasgo / Objeto de la campaña, así que funciona igual en la consola (acciones, reacciones, usos…).
'use strict';

const { HttpError } = require('./httpError');
const F = require('./contentForms');

const KINDS = ['rasgo', 'conjuro', 'objeto', 'raza', 'subraza', 'clase', 'subclase'];
const GROUPS = ['raza', 'subraza', 'clase', 'subclase'];
const LEAVES = ['rasgo', 'conjuro', 'objeto'];
const LABEL = { rasgo: 'Rasgo', conjuro: 'Conjuro', objeto: 'Objeto', raza: 'Raza', subraza: 'Subraza', clase: 'Clase', subclase: 'Subclase' };
const MAX_ENTRIES = 300, MAX_GRANTS = 80, MAX_CHILDREN = 40;
const SCHOOLS = ['Abjuración', 'Adivinación', 'Conjuración', 'Encantamiento', 'Evocación', 'Ilusión', 'Nigromancia', 'Transmutación'];
const TIMES = ['action', 'bonus', 'reaction', 'special'];
const ABILITIES = ['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'];
const ICON_RE = /^[a-z0-9-]{1,40}\/[a-z0-9-]{1,60}$/;

/** Ícono del catálogo (autor/nombre) o nada. */
const icon = (v) => (typeof v === 'string' && ICON_RE.test(v.trim()) ? v.trim() : null);

/** Usos que dependen del personaje: bono de competencia, nivel o modificador de una característica. */
function usesBy(v) {
  const s = F.str(v, 12);
  if (s === 'prof' || s === 'level') return s;
  const m = /^mod:([A-Z]{3})$/.exec(s);
  return m && ABILITIES.includes(m[1]) ? s : null;
}

const num = (v, max) => (v === '' || v == null ? null : F.intIn(v, 0, max));

/** Reglas de un grupo (raza, clase…): informativas, se entregan como un rasgo pasivo con el resumen. */
function rules(b = {}) {
  const r = {
    abilities: F.str(b.abilities, 120) || null, speed: num(b.speed, 300), size: F.str(b.size, 30) || null, darkvision: num(b.darkvision, 600),
    languages: F.str(b.languages, 200) || null, resistances: F.str(b.resistances, 200) || null,
    proficiencies: F.str(b.proficiencies, 400) || null, hitDie: /^d(6|8|10|12)$/.test(b.hitDie) ? b.hitDie : null,
    saves: F.str(b.saves, 60) || null, notes: F.str(b.notes, 800) || null
  };
  return Object.values(r).some((x) => x != null) ? r : null;
}

/** Texto legible de las reglas de un grupo. */
function rulesText(r) {
  if (!r) return '';
  return [
    r.abilities && `Característica: ${r.abilities}`, r.hitDie && `Dado de golpe: ${r.hitDie}`, r.size && `Tamaño: ${r.size}`,
    r.speed != null && `Velocidad: ${r.speed} pies`, r.darkvision != null && `Visión en la oscuridad: ${r.darkvision} pies`,
    r.saves && `Salvaciones: ${r.saves}`, r.proficiencies && `Competencias: ${r.proficiencies}`, r.languages && `Idiomas: ${r.languages}`,
    r.resistances && `Resistencias: ${r.resistances}`, r.notes
  ].filter(Boolean).join('\n');
}

const levelOpt = (v, what) => {
  if (v === '' || v == null) return null;
  const n = F.intIn(v, 1, 20);
  if (n == null) throw new HttpError(400, `${what} va de 1 a 20.`);
  return n;
};

/** Usos propios de un rasgo o conjuro: fijos o según el personaje. */
function usage(body) {
  const by = usesBy(body.usesBy);
  const n = body.uses === '' || body.uses == null ? null : F.intIn(body.uses, 1, 99);
  if (body.uses !== '' && body.uses != null && n == null) throw new HttpError(400, 'Los usos van de 1 a 99 (vacío = sin límite).');
  const uses = by ? n || 1 : n;
  const recovery = uses ? (F.RECOVERIES.includes(body.recovery) ? body.recovery : 'largo') : null;
  return { uses, usesBy: by, recovery };
}

/** Valida una entrada. `siblings` = entradas del libro [{id, kind}] para comprobar lo que reparte un grupo. */
function clean(kind, body = {}, siblings = []) {
  if (!KINDS.includes(kind)) throw new HttpError(400, 'Tipo de contenido desconocido.');
  const name = F.str(body.name, 80);
  if (!name) throw new HttpError(400, `${LABEL[kind]} necesita un nombre.`);
  const ic = icon(body.icon);

  if (kind === 'rasgo') {
    const u = usage(body);
    const base = F.traitData({ ...body, name, uses: u.uses, recovery: u.recovery, kind: F.str(body.kindLabel ?? body.kind, 60) || 'Rasgo de libro' });
    return { name, data: { ...base, uses: u.uses, usesBy: u.usesBy, recovery: u.recovery, level: levelOpt(body.level, 'El nivel'), icon: ic } };
  }
  if (kind === 'conjuro') {
    const lvl = F.intIn(body.spellLevel, 0, 9);
    if (lvl == null) throw new HttpError(400, 'El nivel del conjuro va de 0 (truco) a 9.');
    const roll = F.str(body.roll, 60);
    if (!F.formulaOk(roll)) throw new HttpError(400, 'La tirada del conjuro no es una fórmula válida (por ejemplo 8d6).');
    const u = usage(body);
    return { name, data: {
      description: F.str(body.description, 4000) || null, spellLevel: lvl, school: SCHOOLS.includes(body.school) ? body.school : 'Evocación',
      time: TIMES.includes(body.time) ? body.time : 'action', range: F.str(body.range, 60) || 'Personal', components: F.str(body.components, 200) || 'V, S',
      duration: F.str(body.duration, 60) || 'Instantánea', conc: !!body.conc, ritual: !!body.ritual, roll: roll || null,
      ...u, from: levelOpt(body.from, 'El nivel en que se obtiene'), icon: ic
    } };
  }
  if (kind === 'objeto') {
    const d = F.itemData({ ...body, name });
    return { name, data: { ...d, weight: Number(d.weight), properties: { ...d.properties, icon: ic }, icon: ic } };
  }
  const grants = (Array.isArray(body.grants) ? body.grants : []).slice(0, MAX_GRANTS).map((g) => {
    const entry = String(g?.entry || '');
    const target = siblings.find((s) => s.id === entry);
    if (!target || !LEAVES.includes(target.kind)) throw new HttpError(400, 'Solo se pueden repartir rasgos, conjuros y objetos de este mismo libro.');
    return { entry, level: levelOpt(g?.level, 'El nivel') };
  });
  return { name, data: {
    description: F.str(body.description, 4000) || null, icon: ic,
    parent: kind === 'subraza' || kind === 'subclase' ? F.str(body.parent, 80) || null : null,
    rules: rules(body.rules || {}), grants
  } };
}

/**
 * Crea o actualiza una entrada. Un grupo también guarda sus rasgos y conjuros propios (body.traits / body.spells):
 * se crean como entradas "hijas" del grupo y se reparten desde él; las que se quitan del formulario se borran.
 * `tx` es el cliente de Prisma de una transacción; `b.entries` las entradas actuales del libro.
 */
async function save(tx, b, kind, body, existing) {
  const siblings = b.entries.filter((e) => !existing || e.id !== existing.id);
  const { name, data } = clean(kind, body, siblings);
  const list = (v) => (Array.isArray(v) ? v.slice(0, MAX_CHILDREN) : []);
  // Sin listas de rasgos/conjuros en el cuerpo (p. ej. un cambio parcial) los propios del grupo quedan como están
  const touch = GROUPS.includes(kind) && (Array.isArray(body.traits) || Array.isArray(body.spells));
  const kids = touch ? [...list(body.traits).map((c) => ['rasgo', c]), ...list(body.spells).map((c) => ['conjuro', c])] : [];
  const cleaned = kids.map(([k, c]) => ({ k, id: String(c?.id || ''), ...clean(k, c, []) }));
  const oldKids = existing ? b.entries.filter((e) => e.data?.owner === existing.id) : [];
  const fresh = cleaned.filter((c) => !oldKids.some((o) => o.id === c.id && o.kind === c.k)).length;
  if (b.entries.length + (existing ? 0 : 1) + fresh > MAX_ENTRIES) throw new HttpError(400, `Un libro admite hasta ${MAX_ENTRIES} entradas.`);

  const manual = touch ? data.grants.filter((g) => !oldKids.some((o) => o.id === g.entry)) : data.grants;
  const row = existing
    ? await tx.bookEntry.update({ where: { id: existing.id }, data: { name, data: { ...data, grants: manual } } })
    : await tx.bookEntry.create({ data: { bookId: b.id, kind, name, data: { ...data, grants: manual }, order: b.entries.length } });
  if (!touch) return row;

  const kept = new Set(), childGrants = [];
  let order = b.entries.length + 1;
  for (const c of cleaned) {
    const old = oldKids.find((o) => o.id === c.id && o.kind === c.k);
    const dat = { ...c.data, owner: row.id };
    const saved = old
      ? await tx.bookEntry.update({ where: { id: old.id }, data: { name: c.name, data: dat } })
      : await tx.bookEntry.create({ data: { bookId: b.id, kind: c.k, name: c.name, data: dat, order: order++ } });
    kept.add(saved.id);
    childGrants.push({ entry: saved.id, level: c.k === 'rasgo' ? c.data.level : c.data.from });
  }
  const drop = oldKids.filter((o) => !kept.has(o.id)).map((o) => o.id);
  if (drop.length) await tx.bookEntry.deleteMany({ where: { id: { in: drop } } });
  return tx.bookEntry.update({ where: { id: row.id }, data: { data: { ...row.data, grants: [...manual, ...childGrants].slice(0, MAX_GRANTS) } } });
}

const present = (e, full = true) => (full ? { id: e.id, kind: e.kind, name: e.name, data: e.data }
  : { id: e.id, kind: e.kind, name: e.name, data: { description: e.data?.description || null, icon: e.data?.icon || null, owner: e.data?.owner || null } });

module.exports = { KINDS, GROUPS, LEAVES, LABEL, SCHOOLS, MAX_ENTRIES, ICON_RE, clean, save, present, rules, rulesText, usesBy, icon };
