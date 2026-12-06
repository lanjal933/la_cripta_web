// Etapa 8 · Libros: validación de datos y forma pública.
'use strict';

const { HttpError } = require('./httpError');
const BE = require('./bookEntries');

const MAX_BOOKS = 50, MAX_SECTIONS = 60, MAX_CREATURES = 150, MAX_BODY = 20000;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function link(v, label) {
  const u = str(v, 500);
  if (u && !/^https:\/\/[^\s"'<>]+$/i.test(u)) throw new HttpError(400, `${label} tiene que empezar con https://`);
  return u || null;
}
function cleanBook(body = {}, partial = false) {
  const out = {};
  const has = (k) => !partial || body[k] !== undefined;
  if (has('title')) { out.title = str(body.title, 120); if (out.title.length < 2) throw new HttpError(400, 'El libro necesita un título.'); }
  if (has('description')) out.description = str(body.description, 2000) || null;
  if (has('coverUrl')) out.coverUrl = link(body.coverUrl, 'La portada');
  if (has('refUrl')) out.refUrl = link(body.refUrl, 'El enlace de consulta');
  return out;
}
function cleanSections(list) {
  if (!Array.isArray(list)) throw new HttpError(400, 'Faltan los capítulos.');
  if (list.length > MAX_SECTIONS) throw new HttpError(400, `Un libro admite hasta ${MAX_SECTIONS} capítulos.`);
  return list.map((s, order) => {
    const title = str(s?.title, 120), body = str(s?.body, MAX_BODY);
    if (!title) throw new HttpError(400, `El capítulo ${order + 1} necesita un título.`);
    return { title, body, order };
  });
}
const summary = (b) => ({
  id: b.id, title: b.title, description: b.description, coverUrl: b.coverUrl, refUrl: b.refUrl, status: b.status, statusNote: b.statusNote,
  shareCode: b.shareCode, author: b.owner?.username, updatedAt: b.updatedAt,
  sections: b._count?.sections ?? 0, creatures: b._count?.creatures ?? 0, campaigns: b._count?.campaigns ?? 0, entries: b._count?.entries ?? 0
});
/** full = dueño o DM: incluye las criaturas. Un jugador solo recibe los capítulos. */
function detail(b, full) {
  const { shareCode, statusNote, ...s } = summary(b);
  const out = { ...s, chapters: b.sections.map((x) => ({ title: x.title, body: x.body })), entries: (b.entries || []).map((e) => BE.present(e, full)) };
  if (!full) { delete out.creatures; return out; }
  return { ...out, shareCode, statusNote, creatureList: b.creatures.filter((c) => !c.creature.deletedAt).map((c) => ({ id: c.creatureId, ref: `db:${c.creatureId}`, name: c.creature.name, cr: c.creature.cr })) };
}

module.exports = { MAX_BOOKS, MAX_SECTIONS, MAX_CREATURES, cleanBook, cleanSections, summary, detail };
