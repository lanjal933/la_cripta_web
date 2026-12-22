/**
 * Mercado vivo: calcula el nuevo valor semanal de cada objeto (-20% a +20% del valor actual).
 * NO SE EJECUTA SOLO. Pensado para correr una vez por semana (cron de Render) recién después del lanzamiento.
 *   node scripts/mercado-vivo-semanal.js          → simulacro: muestra los cambios, no escribe
 *   node scripts/mercado-vivo-semanal.js --apply  → actualiza Item.value
 * Es seguro correrlo dos veces la misma semana: los objetos que ya cambiaron esa semana se saltan.
 * Demanda: compras (PURCHASE), ventas a facciones (SALE) y cofres que aparecieron (LootRoll) de los últimos 7 días.
 */
const { hasSeasonStarted } = require('../lib/season');
const { runWeeklyMarket } = require('../lib/marketWeekly');

const APPLY = process.argv.includes('--apply');

async function main() {
  if (!hasSeasonStarted() && !process.env.SEASON_OVERRIDE_START) { console.log('La temporada todavía no empezó: no se mueve el mercado.'); return; }
  const prisma = require('../lib/prisma');
  const { week, changes, alreadyApplied } = await runWeeklyMarket(prisma, { apply: APPLY });
  for (const c of changes) console.log(`${c.name}: ${c.from} → ${c.to} (${c.changePct > 0 ? '+' : ''}${c.changePct}%)`);
  console.log(`Semana ${week}: ${changes.length} objetos cambian de valor${APPLY ? '' : ' (simulacro: no se escribió nada)'}; ${alreadyApplied} ya cambiaron esta semana.`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
