/**
 * Mercado vivo: calcula el nuevo valor semanal de cada objeto (-20% a +20% del valor actual).
 * NO SE EJECUTA SOLO. Pensado para correr una vez por semana (cron de Render) recién después del lanzamiento.
 *   node scripts/mercado-vivo-semanal.js          → simulacro: muestra los cambios, no escribe
 *   node scripts/mercado-vivo-semanal.js --apply  → actualiza Item.value
 * Demanda de la semana: compras y ventas salen de las Transaction (PURCHASE/SALE) con "Compra en el Mercado: <objeto>".
 */
const { nextWeekValue } = require('../lib/marketLive');
const { hasSeasonStarted } = require('../lib/season');

const APPLY = process.argv.includes('--apply');

async function main() {
  if (!hasSeasonStarted() && !process.env.SEASON_OVERRIDE_START) { console.log('La temporada todavía no empezó: no se mueve el mercado.'); return; }
  const prisma = require('../lib/prisma');
  const since = new Date(Date.now() - 7 * 86400000);
  const [items, tx] = await Promise.all([
    prisma.item.findMany({ where: { forSale: true, active: true, kind: 'item' }, select: { id: true, slug: true, name: true, value: true, properties: true } }),
    prisma.transaction.findMany({ where: { createdAt: { gte: since }, type: { in: ['PURCHASE', 'SALE'] } }, select: { type: true, reason: true } })
  ]);
  const stats = new Map();
  for (const t of tx) {
    const name = /^(?:Compra en el Mercado|Venta a [^:]+): (.+?)(?: ×\d+| \(|$)/.exec(t.reason || '')?.[1];
    if (!name) continue;
    const s = stats.get(name) || { bought: 0, sold: 0 };
    if (t.type === 'PURCHASE') s.bought++; else s.sold++;
    stats.set(name, s);
  }
  let changed = 0;
  for (const it of items) {
    // El valor base del catálogo se guarda la primera vez para poder volver a él y limitar la deriva.
    const base = it.properties?.baseValue ?? it.value;
    const next = nextWeekValue(it.value, stats.get(it.name) || {});
    if (next.value === it.value) continue;
    changed++;
    console.log(`${it.name}: ${it.value} → ${next.value} (${next.changePct > 0 ? '+' : ''}${next.changePct}%)`);
    if (APPLY) await prisma.item.update({ where: { id: it.id }, data: { value: next.value, properties: { ...(it.properties || {}), baseValue: base } } });
  }
  console.log(`${changed} objetos cambian de valor${APPLY ? '' : ' (simulacro: no se escribió nada)'}.`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
