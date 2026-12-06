#!/usr/bin/env node
/**
 * Importa los personajes del bot (Bot_Cat/data/users.json) a la base de Cripta20.
 *
 *   node scripts/import-bot-characters.js <ruta/a/users.json> [--apply]
 *
 * Sin --apply solo muestra lo que haría (simulación). Es idempotente: cada personaje
 * se registra con una clave `import:<discordId>:<nick>` y no se importa dos veces.
 *
 * - Usuario de Discord sin cuenta → se crea como PLAYER (el nombre se actualiza
 *   cuando la persona entre a la web o use el bot).
 * - Personaje → modo CRIPTA, estado APROBADO (ya fue registrado por un registrador del server).
 * - XP: si tiene nivel > 1 y 0 XP, toma la XP mínima de su nivel (misma regla que el bot).
 * - Blines → billetera con un movimiento MIGRATION.
 * - Inventario, edad, estatura, frase, link y añadidos → quedan en sheet.legacy
 *   hasta que exista el catálogo de objetos (Tanda 6).
 */
require('dotenv').config();
const fs = require('fs');
const prisma = require('../lib/prisma');
const { generateShortId, snapshotOf } = require('../lib/characterRules');
const { CATALOG, slugify } = require('../lib/loot');

// Categoría del catálogo de cofres para un nombre de objeto (o 'legado' si no está)
const categoryOf = (name) => Object.entries(CATALOG).find(([, names]) => names.includes(name))?.[0] || 'legado';

const DISCORD_ID_RE = /^\d{15,21}$/;
// Saldos por encima de esto no se importan: quedan en sheet.legacy para revisión de un admin.
const MAX_IMPORT_BLINES = 1_000_000;
// XP total para alcanzar cada nivel 1-20 (misma tabla que Bot_Cat/services/xp_service.py)
const XP_BY_LEVEL = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
const clean = (v, max = 60) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

function planFrom(data) {
  const plan = [];
  const skipped = [];
  const flagged = [];
  for (const [discordId, u] of Object.entries(data)) {
    if (!DISCORD_ID_RE.test(discordId)) { skipped.push(`${discordId}: no es un Discord ID`); continue; }
    for (const [nick, pj] of Object.entries(u.personajes || {})) {
      const name = clean(pj.nombre) || clean(nick);
      if (!name) { skipped.push(`${discordId}/${nick}: sin nombre`); continue; }
      const nivel = Math.min(20, Math.max(1, parseInt(pj.nivel, 10) || 1));
      const xp = Math.max(0, parseInt(pj.xp, 10) || 0) || XP_BY_LEVEL[nivel - 1];
      // Claves con caracteres dañados (p. ej. "A�adidos") se toleran
      const rawBlines = Math.max(0, parseInt(pj.blines, 10) || 0);
      const suspicious = rawBlines > MAX_IMPORT_BLINES;
      if (suspicious) flagged.push(`${name} (${discordId}): ${rawBlines.toLocaleString('es-AR')} blines → importado con 0`);
      const addedKey = Object.keys(pj).find((k) => k.toLowerCase().startsWith('a') && k.toLowerCase().endsWith('adidos'));
      plan.push({
        key: `import:${discordId}:${nick}`,
        discordId,
        character: {
          name,
          race: clean(pj.raza),
          class: clean(pj.clase),
          level: nivel,
          xp,
          sheet: {
            legacy: {
              source: 'Bot_Cat/users.json',
              nick,
              edad: pj.edad ?? null,
              estatura: pj.estatura ?? null,
              frase: pj.frase ?? null,
              link: pj.link ?? null,
              anadidos: addedKey && Array.isArray(pj[addedKey]) ? pj[addedKey] : [],
              ...(suspicious ? { blinesOriginal: String(rawBlines), revisar: 'Saldo de blines anómalo en el bot' } : {})
            }
          }
        },
        blines: suspicious ? 0 : rawBlines,
        // Los objetos del bot pasan a ser objetos reales del inventario
        inventory: (Array.isArray(pj.inventario) ? pj.inventario : [])
          .filter((i) => typeof i === 'string' && i.trim())
          .map((i) => i.trim().slice(0, 100))
      });
    }
  }
  return { plan, skipped, flagged };
}

async function importOne(item) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        // Si la clave ya existe, este personaje ya se importó: P2002 y salimos.
        await tx.idempotencyKey.create({ data: { key: item.key, scope: 'import.bot_character' } });

        let user = await tx.user.findUnique({ where: { discordId: item.discordId } });
        if (!user) {
          user = await tx.user.create({
            data: { discordId: item.discordId, username: `Discord ${item.discordId.slice(-4)}`, settings: { create: {} } }
          });
        }
        const c = await tx.character.create({
          data: {
            ...item.character,
            shortId: generateShortId(),
            ownerId: user.id,
            mode: 'CRIPTA',
            status: 'APROBADO',
            approvedAt: new Date(),
            wallet: { create: { balance: item.blines } }
          },
          include: { wallet: true }
        });
        if (item.blines) {
          await tx.transaction.create({
            data: {
              walletId: c.wallet.id, amount: item.blines, balanceAfter: item.blines, type: 'MIGRATION',
              reason: 'Saldo importado del bot', idempotencyKey: `${item.key}:blines`
            }
          });
        }
        for (const name of item.inventory) {
          const slug = slugify(name) || `objeto-${Date.now()}`;
          const it = await tx.item.upsert({
            where: { slug }, update: {},
            create: { slug, name, type: categoryOf(name) === 'legado' ? 'legado' : categoryOf(name).replace(/s$/, '') }
          });
          const existing = await tx.inventoryEntry.findFirst({ where: { characterId: c.id, itemId: it.id } });
          if (existing) await tx.inventoryEntry.update({ where: { id: existing.id }, data: { quantity: { increment: 1 } } });
          else await tx.inventoryEntry.create({ data: { characterId: c.id, itemId: it.id, quantity: 1, origin: 'MIGRATION' } });
        }
        await tx.characterVersion.create({
          data: { characterId: c.id, version: 1, snapshot: snapshotOf(c), reason: 'Importado del bot de Discord' }
        });
        await tx.auditLog.create({
          data: {
            action: 'character.import', entityType: 'Character', entityId: c.id, source: 'SYSTEM',
            after: { shortId: c.shortId, discordId: item.discordId, nick: item.character.sheet.legacy.nick, blines: item.blines, items: item.inventory.length },
            reason: 'Migración desde Bot_Cat'
          }
        });
        return { status: 'imported', shortId: c.shortId };
      });
    } catch (e) {
      if (e?.code !== 'P2002') throw e;
      const target = String(e.meta?.target || '');
      if (target.includes('shortId')) continue; // colisión de DNI: reintentar
      return { status: 'already' };
    }
  }
  throw new Error(`No se pudo generar un DNI único para ${item.key}`);
}

async function main() {
  const file = process.argv[2];
  const apply = process.argv.includes('--apply');
  if (!file || !fs.existsSync(file)) {
    console.error('Uso: node scripts/import-bot-characters.js <ruta/a/users.json> [--apply]');
    process.exit(1);
  }
  const { plan, skipped, flagged } = planFrom(JSON.parse(fs.readFileSync(file, 'utf8')));
  const users = new Set(plan.map((p) => p.discordId)).size;
  console.log(`${plan.length} personajes de ${users} usuarios. Omitidos: ${skipped.length}`);
  skipped.forEach((s) => console.log(`  - omitido: ${s}`));
  if (flagged.length) {
    console.log(`
⚠ ${flagged.length} saldo(s) anómalo(s) para revisar (sheet.legacy.blinesOriginal):`);
    flagged.forEach((f) => console.log(`  - ${f}`));
    console.log('');
  }

  if (!apply) {
    plan.slice(0, 10).forEach((p) => console.log(`  ${p.character.name} · Nv ${p.character.level} (${p.character.xp} XP) · ${p.blines} blines · ${p.inventory.length} objetos`));
    const withItems = plan.filter((p) => p.inventory.length);
    if (withItems.length) console.log(`  Con inventario: ${withItems.map((p) => `${p.character.name} (${p.inventory.length})`).join(', ')}`);
    if (plan.length > 10) console.log(`  … y ${plan.length - 10} más`);
    console.log('\nSimulación: no se escribió nada. Agregá --apply para importar.');
    return;
  }

  const result = { imported: 0, already: 0 };
  for (const item of plan) {
    const r = await importOne(item);
    result[r.status]++;
    if (r.status === 'imported') console.log(`  ✓ ${item.character.name} → ${r.shortId}`);
  }
  console.log(`\nImportados: ${result.imported}. Ya existían: ${result.already}.`);
}

if (require.main === module) {
  main()
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}

module.exports = { planFrom };
