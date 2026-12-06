// Libros de contenido de los DM: rasgos, objetos y grupos (raza, subraza, clase, subclase) que reparten
// rasgos y objetos. Se arman en el libro y se entregan a un personaje desde la campaña; lo entregado se
// copia como Rasgo / Objeto de la campaña, así que funciona igual en la consola (acciones, reacciones, usos…).
'use strict';

const { HttpError } = require('./httpError');
const F = require('./contentForms');

const KINDS = ['rasgo', 'objeto', 'raza', 'subraza', 'clase', 'subclase'];
const GROUPS = ['raza', 'subraza', 'clase', 'subclase'];
const LABEL = { rasgo: 'Rasgo', objeto: 'Objeto', raza: 'Raza', subraza: 'Subraza', clase: 'Clase', subclase: 'Subclase' };
const MAX_ENTRIES = 300, MAX_GRANTS = 60;

/** Valida una entrada. `siblings` = entradas del libro [{id, kind}] para comprobar lo que reparte un grupo. */
function clean(kind, body = {}, siblings = []) {
  if (!KINDS.includes(kind)) throw new HttpError(400, 'Tipo de contenido desconocido.');
  const name = F.str(body.name, 80);
  if (!name) throw new HttpError(400, `${LABEL[kind]} necesita un nombre.`);
  if (kind === 'rasgo') {
    const lvl = body.level === '' || body.level == null ? null : F.intIn(body.level, 1, 20);
    if (body.level !== '' && body.level != null && lvl == null) throw new HttpError(400, 'El nivel va de 1 a 20.');
    return { name, data: { ...F.traitData({ ...body, name, kind: F.str(body.kindLabel ?? body.kind, 60) || 'Rasgo de libro' }), level: lvl } };
  }
  if (kind === 'objeto') {
    const d = F.itemData({ ...body, name });
    return { name, data: { ...d, weight: Number(d.weight) } };
  }
  const grants = (Array.isArray(body.grants) ? body.grants : []).slice(0, MAX_GRANTS).map((g) => {
    const entry = String(g?.entry || '');
    const target = siblings.find((s) => s.id === entry);
    if (!target || !['rasgo', 'objeto'].includes(target.kind)) throw new HttpError(400, 'Solo se pueden repartir rasgos y objetos de este mismo libro.');
    const level = g?.level === '' || g?.level == null ? null : F.intIn(g.level, 1, 20);
    return { entry, level };
  });
  return { name, data: { description: F.str(body.description, 4000) || null, parent: GROUPS.includes(kind) && (kind === 'subraza' || kind === 'subclase') ? F.str(body.parent, 80) || null : null, grants } };
}

const present = (e, full = true) => (full ? { id: e.id, kind: e.kind, name: e.name, data: e.data }
  : { id: e.id, kind: e.kind, name: e.name, data: { description: e.data?.description || null } });

module.exports = { KINDS, GROUPS, LABEL, MAX_ENTRIES, clean, present };
