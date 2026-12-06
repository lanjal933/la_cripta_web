// Carga (o actualiza) los libros "SRD 5.1": razas, clases y subclases con sus rasgos, y los 319 conjuros.
// Uso: node scripts/seed-srd-books.js [--owner <usuario>] [--dry]
// Es idempotente: cada libro se identifica por su código para compartir y se reconstruye entero.
// Los DM lo suman a su campaña con el botón "Sumar el SRD 5.1" y lo entregan desde ahí.
'use strict';
require('dotenv').config();
const prisma = require('../lib/prisma');
const BE = require('../lib/bookEntries');
const S = require('../lib/srdBook');

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const BOOKS = {
  [S.CODES.rules]: { title: 'SRD 5.1 · Razas, clases y subclases', description: `Razas, subrazas, clases y subclases del SRD 5.1 con sus rasgos por nivel. ${S.ATTRIBUTION}` },
  [S.CODES.spells]: { title: 'SRD 5.1 · Conjuros', description: `Los 319 conjuros del SRD 5.1. ${S.ATTRIBUTION}` }
};

async function owner() {
  const name = arg('--owner');
  const u = name ? await prisma.user.findFirst({ where: { username: name } }) : await prisma.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } });
  if (!u) throw new Error(name ? `No existe el usuario ${name}.` : 'No hay ningún ADMIN: pasá --owner <usuario>.');
  return u;
}

async function book(tx, code, ownerId) {
  const data = BOOKS[code];
  const old = await tx.book.findFirst({ where: { shareCode: code } });
  if (old) {
    await tx.bookEntry.deleteMany({ where: { bookId: old.id } });
    return tx.book.update({ where: { id: old.id }, data: { ...data, status: 'ACTIVE', deletedAt: null } });
  }
  return tx.book.create({ data: { ...data, ownerId, shareCode: code } });
}

async function main() {
  const own = await owner();
  const groups = S.buildRules();
  const spells = S.buildSpells();
  console.log(`Dueño: ${own.username} · ${groups.length} grupos, ${groups.reduce((n, g) => n + g.traits.length + g.spells.length, 0)} rasgos/conjuros propios, ${spells.length} conjuros`);
  if (process.argv.includes('--dry')) return;

  await prisma.$transaction(async (tx) => {
    const rules = await book(tx, S.CODES.rules, own.id);
    let order = 0;
    for (const g of groups) {
      const { name, data } = BE.clean(g.kind, g, []);
      const row = await tx.bookEntry.create({ data: { bookId: rules.id, kind: g.kind, name, data, order: order++ } });
      const grants = [];
      for (const [kind, list] of [['rasgo', g.traits], ['conjuro', g.spells]]) {
        for (const c of list) {
          const k = BE.clean(kind, c, []);
          const kid = await tx.bookEntry.create({ data: { bookId: rules.id, kind, name: k.name, data: { ...k.data, owner: row.id }, order: order++ } });
          grants.push({ entry: kid.id, level: kind === 'rasgo' ? k.data.level : k.data.from });
        }
      }
      await tx.bookEntry.update({ where: { id: row.id }, data: { data: { ...data, grants } } });
    }
    const sp = await book(tx, S.CODES.spells, own.id);
    await tx.bookEntry.createMany({ data: spells.map((s, i) => { const k = BE.clean('conjuro', s, []); return { bookId: sp.id, kind: 'conjuro', name: k.name, data: k.data, order: i }; }) });
  }, { timeout: 120000, maxWait: 20000 });
  console.log('Listo: libros del SRD 5.1 cargados.');
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
