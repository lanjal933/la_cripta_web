// Planes del Panteón (Patreon). Duran un mes. Las habilidades se describen en la web (js/core/pantheon.js).
// Los valores son totales: cada plan ya incluye lo del anterior.
// tokens = fichas semanales que se suman por mes (suben de nivel más rápido). slots = cupos extra de PJ.
const PLANS = {
  mision: { name: 'Líder de Misión', rank: 1, blines: 100, xp: 3, tokens: 2, vaultKeys: 0, extraPriority: 1, slots: 1 },
  ejercito: { name: 'Líder de Ejército', rank: 2, blines: 150, xp: 4, tokens: 3, vaultKeys: 0, extraPriority: 2, slots: 2 },
  region: { name: 'Líder de Región', rank: 3, blines: 220, xp: 5, tokens: 4, vaultKeys: 1, extraPriority: 2, slots: 2 }
};
// Los PJ de cupo extra arrancan en este nivel: se llega con la XP de la tabla (nivel 3 = 3 XP, sin fichas).
const SLOT_START_LEVEL = 3;
const SLOT_START_XP = 3;

// Poción del mes a elección. Cada plan elige entre las suyas y las de los planes de abajo.
const POTIONS = {
  curacion: { name: 'Poción de curación', plan: 'mision' },
  trepar: { name: 'Poción de trepar', plan: 'mision' },
  agua: { name: 'Poción de respirar bajo el agua', plan: 'mision' },
  resistencia: { name: 'Poción de resistencia', plan: 'mision' },
  'curacion-mayor': { name: 'Poción de curación mayor', plan: 'ejercito' },
  heroismo: { name: 'Poción de heroísmo', plan: 'ejercito' },
  'fuerza-gigante': { name: 'Poción de fuerza de gigante', plan: 'ejercito' },
  velocidad: { name: 'Poción de velocidad', plan: 'ejercito' },
  'curacion-superior': { name: 'Poción de curación superior', plan: 'region' },
  invisibilidad: { name: 'Poción de invisibilidad', plan: 'region' },
  vuelo: { name: 'Poción de vuelo', plan: 'region' },
  'forma-gaseosa': { name: 'Poción de forma gaseosa', plan: 'region' }
};

// Lo que el sistema no entrega solo: el bot se lo recuerda a quien asigna el plan.
const SLOT_NOTE = (n) => `Cupos extra de personaje: ${n}, con inicio en nivel ${SLOT_START_LEVEL} (al aprobar el nuevo, darle ${SLOT_START_XP} XP)`;
const MANUAL = {
  mision: [SLOT_NOTE(1)],
  ejercito: [SLOT_NOTE(2), 'A elección: montura especial del Mercado o arma especial de hasta 2.500 blines', '+1 llave de cofre del mes'],
  region: [SLOT_NOTE(2), 'Un objeto, montura o plano de la tienda a elección', '+1 llave de cofre del mes', 'Canal de texto y canal de voz exclusivos']
};
// Se puede renovar desde unos días antes del vencimiento.
const RENEW_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const isTitle = (id) => typeof id === 'string' && Object.hasOwn(PLANS, id);
const isPotion = (id) => typeof id === 'string' && Object.hasOwn(POTIONS, id);
/** ¿Puede ese plan elegir esa poción? Las de planes superiores no. */
const potionAllowed = (title, id) => isTitle(title) && isPotion(id) && PLANS[POTIONS[id].plan].rank <= PLANS[title].rank;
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

const GRANT_KEYS = ['blines', 'xp', 'tokens', 'vaultKeys'];
const pick = (p) => Object.fromEntries(GRANT_KEYS.map((k) => [k, p[k]]));
const NOTHING = pick({ blines: 0, xp: 0, tokens: 0, vaultKeys: 0 });
const minus = (a, b) => Object.fromEntries(GRANT_KEYS.map((k) => [k, a[k] - b[k]]));

/**
 * Qué pasa al asignar el plan `title` a un personaje. Con un mes ya pagado en curso no se vuelve a
 * entregar nada (solo la diferencia si sube de plan), así repetir el comando no duplica premios.
 */
function assign(c, title, now = new Date()) {
  const until = c.pantheonUntil ? new Date(c.pantheonUntil) : null;
  const paid = isTitle(c.pantheonPaid) ? c.pantheonPaid : null;
  if (paid && until && until - now > RENEW_WINDOW_MS) {
    const upgrade = PLANS[title].rank > PLANS[paid].rank;
    return { until, paid: upgrade ? title : paid, grant: upgrade ? minus(PLANS[title], PLANS[paid]) : NOTHING, manual: upgrade ? MANUAL[title] : [], newMonth: false };
  }
  return { until: addMonth(until > now ? until : now), paid: title, grant: pick(PLANS[title]), manual: MANUAL[title], newMonth: true };
}

module.exports = { PLANS, POTIONS, SLOT_START_LEVEL, SLOT_START_XP, isTitle, isPotion, potionAllowed, isActive, extraPriority, addMonth, assign };
