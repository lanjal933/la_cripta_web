// Puerta de fecha de la Temporada 1 "La Plaga Mortífera".
// Lanzamiento: 20/12/2026 00:00 hora de Argentina (UTC-3) = 2026-12-20T03:00:00Z
// (fecha del documento "Primera Tanda de Contenido"; antes era 03/01/2027).
// Todo endpoint de la temporada (facciones, gremios, propiedades, H.O., mercado vivo, fabricación)
// debe pasar por `requireSeasonStarted`. La fecha la decide SIEMPRE el servidor, nunca el front ni el bot.
// Para probar antes de tiempo: SEASON_OVERRIDE_START=<fecha ISO> (nunca en producción).
const SEASON_1_START = new Date('2026-12-20T00:00:00-03:00');

function seasonStart(env = process.env) {
  const o = env.SEASON_OVERRIDE_START;
  if (o && env.NODE_ENV !== 'production') {
    const d = new Date(o);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return SEASON_1_START;
}

const hasSeasonStarted = (now = new Date(), env = process.env) => now.getTime() >= seasonStart(env).getTime();

// Antes de la fecha responde 404, como si la ruta no existiera.
function requireSeasonStarted(req, res, next) {
  if (!hasSeasonStarted()) return res.status(404).json({ error: 'Not found' });
  next();
}

// Claves de semana (lunes a domingo, UTC-3) para topes semanales: guerras, producción, mercado.
function weekKey(date = new Date()) {
  const ar = new Date(date.getTime() - 3 * 3600 * 1000);
  const d = new Date(Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), ar.getUTCDate()));
  const day = (d.getUTCDay() + 6) % 7; // lunes = 0
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

module.exports = { SEASON_1_START, seasonStart, hasSeasonStarted, requireSeasonStarted, weekKey };
