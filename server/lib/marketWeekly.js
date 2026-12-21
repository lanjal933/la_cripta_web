// Cambio semanal del Mercado vivo: lee la demanda de los últimos 7 días (compras, ventas a facciones y cofres que
// aparecieron) y mueve el valor de cada objeto de la tienda entre -20% y +20%. Una sola vez por semana por objeto.
const { nextWeekValue, clampToBase, parseTradeReason, chestAppearances } = require('./marketLive');
const { weekKey } = require('./guilds');

/**
 * @param prisma  cliente (o transacción) de Prisma
 * @param opts.apply  false = simulacro (no escribe)
 * @param opts.rng    fuente de azar en [0,1), inyectable para tests
 * @param opts.now    fecha de referencia
 * @returns {{ week:string, changes:{slug,name,from,to,changePct,stats}[], alreadyApplied:number }}
 */
async function runWeeklyMarket(prisma, { apply = false, rng = Math.random, now = new Date() } = {}) {
  const week = weekKey(now);
  const since = new Date(now.getTime() - 7 * 86400000);
  const [items, tx, rolls] = await Promise.all([
    prisma.item.findMany({ where: { forSale: true, active: true, kind: 'item' }, select: { id: true, slug: true, name: true, value: true, properties: true } }),
    prisma.transaction.findMany({ where: { createdAt: { gte: since }, type: { in: ['PURCHASE', 'SALE'] } }, select: { reason: true } }),
    prisma.lootRoll.findMany({ where: { createdAt: { gte: since } }, select: { results: true } })
  ]);

  const byName = new Map();
  for (const t of tx) {
    const p = parseTradeReason(t.reason);
    if (!p) continue;
    const s = byName.get(p.name) || { bought: 0, sold: 0 };
    s[p.kind]++;
    byName.set(p.name, s);
  }
  const chests = chestAppearances(rolls);

  const changes = [];
  let alreadyApplied = 0;
  for (const it of items) {
    const props = it.properties || {};
    if (props.marketWeek === week) { alreadyApplied++; continue; }
    const base = props.baseValue ?? it.value;
    const stats = { ...(byName.get(it.name) || { bought: 0, sold: 0 }), chestsFound: chests.get(it.slug) || 0 };
    const raw = nextWeekValue(it.value, stats, rng);
    const value = clampToBase(raw.value, base);
    const changePct = it.value ? Math.round(((value - it.value) / it.value) * 1000) / 10 : 0;
    changes.push({ slug: it.slug, name: it.name, from: it.value, to: value, changePct, stats });
    if (apply) {
      await prisma.item.update({
        where: { id: it.id },
        data: { value, properties: { ...props, baseValue: base, marketWeek: week, lastChangePct: changePct } }
      });
    }
  }
  return { week, changes, alreadyApplied };
}

module.exports = { runWeeklyMarket };
