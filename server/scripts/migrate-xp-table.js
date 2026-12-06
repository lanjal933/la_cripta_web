#!/usr/bin/env node
/**
 * Pasa la XP de los personajes de la escala vieja (D&D 5e, 20 niveles) a la tabla del servidor (12 niveles).
 *
 *   node scripts/migrate-xp-table.js [--apply]
 *
 * Cada personaje conserva su nivel (máximo 12) y su XP pasa a ser la mínima de ese nivel.
 * Sin --apply solo muestra lo que haría. Es idempotente.
 */
require('dotenv').config();
const prisma = require('../lib/prisma');
const { PROGRESSION, MAX_SERVER_LEVEL } = require('../lib/sheet/rules');

(async () => {
  const apply = process.argv.includes('--apply');
  const chars = await prisma.character.findMany({ select: { id: true, name: true, level: true, xp: true } });
  let changed = 0;
  for (const c of chars) {
    const level = Math.min(MAX_SERVER_LEVEL, Math.max(1, c.level));
    const xp = PROGRESSION[level - 1].xp;
    if (level === c.level && xp === c.xp) continue;
    changed++;
    console.log(`${c.name}: nivel ${c.level} / ${c.xp} XP → nivel ${level} / ${xp} XP`);
    if (apply) await prisma.character.update({ where: { id: c.id }, data: { level, xp } });
  }
  console.log(`${changed} de ${chars.length} personajes ${apply ? 'actualizados' : 'a actualizar (simulación, usá --apply)'}.`);
  await prisma.$disconnect();
})();
