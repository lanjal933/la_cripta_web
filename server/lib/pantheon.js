// Planes del Panteón (Patreon). Duran un mes. Las habilidades se describen en la web (js/core/pantheon.js).
// Los valores son totales: cada plan ya incluye lo del anterior.
const PLANS = {
  mision: { name: 'Líder de Misión', rank: 1, blines: 100, xp: 3, vaultKeys: 0, extraPriority: 1 },
  ejercito: { name: 'Líder de Ejército', rank: 2, blines: 150, xp: 4, vaultKeys: 0, extraPriority: 2 },
  region: { name: 'Líder de Región', rank: 3, blines: 220, xp: 5, vaultKeys: 1, extraPriority: 2 }
};
// Lo que el sistema no entrega solo: el bot se lo recuerda a quien asigna el plan.
const MANUAL = {
  mision: [],
  ejercito: ['A elección: montura especial del Mercado o arma especial de hasta 2.500 blines', '+1 llave de cofre del mes', '+1 espacio para personajes'],
  region: ['Un objeto, montura o plano de la tienda a elección', '+1 llave de cofre del mes', '+1 espacio para personajes', 'Canal de texto y canal de voz exclusivos']
};
// Se puede renovar desde unos días antes del vencimiento.
const RENEW_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const isTitle = (id) => typeof id === 'string' && Object.hasOwn(PLANS, id);
const isActive = (c, now = new Date()) => isTitle(c?.pantheonTitle) && !!c.pantheonUntil && new Date(c.pantheonUntil) > now;
const extraPriority = (c, now) => (isActive(c, now) ? PLANS[c.pantheonTitle].extraPriority : 0);

/** El mismo día del mes siguiente (o el último, si ese mes es más corto). */
function addMonth(date) {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d;
}

const NOTHING = { blines: 0, xp: 0, vaultKeys: 0 };
const minus = (a, b) => ({ blines: a.blines - b.blines, xp: a.xp - b.xp, vaultKeys: a.vaultKeys - b.vaultKeys });

/**
 * Qué pasa al asignar el plan `title` a un personaje. Con un mes ya pagado en curso no se vuelve a
 * entregar nada (solo la diferencia si sube de plan), así repetir el comando no duplica premios.
 */
function assign(c, title, now = new Date()) {
  const until = c.pantheonUntil ? new Date(c.pantheonUntil) : null;
  const paid = isTitle(c.pantheonPaid) ? c.pantheonPaid : null;
  if (paid && until && until - now > RENEW_WINDOW_MS) {
    const upgrade = PLANS[title].rank > PLANS[paid].rank;
    const { blines, xp, vaultKeys } = upgrade ? minus(PLANS[title], PLANS[paid]) : NOTHING;
    return { until, paid: upgrade ? title : paid, grant: { blines, xp, vaultKeys }, manual: upgrade ? MANUAL[title] : [], newMonth: false };
  }
  const { blines, xp, vaultKeys } = PLANS[title];
  return { until: addMonth(until > now ? until : now), paid: title, grant: { blines, xp, vaultKeys }, manual: MANUAL[title], newMonth: true };
}

module.exports = { PLANS, isTitle, isActive, extraPriority, addMonth, assign };
