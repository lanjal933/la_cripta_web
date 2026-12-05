// Libros de contenido activados por un admin. Sin fila en la base = activado.
const prisma = require('./prisma');
const Books = require('./sheet/books');

let cache = null;
let cachedAt = 0;
const TTL_MS = 30 * 1000;

/** Estado de todos los libros: [{ ...libro, enabled }] */
async function listBooks() {
  const rows = await prisma.contentBook.findMany();
  const state = Object.fromEntries(rows.map((r) => [r.id, r.enabled]));
  return Books.BOOKS.map((b) => ({ ...b, enabled: state[b.id] !== false }));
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
 * Errores si la raza, clase o trasfondo salen de un libro desactivado.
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
      if (!Books.allowed(kind, v, enabled)) {
        const book = Books.byId[Books.bookOf(kind, v)];
        errors.push(`${LABEL[kind]} "${v}" sale de "${book?.name || 'un libro'}", que está desactivado en La Cripta`);
      }
    }
  }
  return errors;
}

module.exports = { listBooks, enabledBookIds, invalidate, disabledChoiceErrors };
