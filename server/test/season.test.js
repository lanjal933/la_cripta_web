const test = require('node:test');
const assert = require('node:assert/strict');
const { SEASON_1_START, hasSeasonStarted, requireSeasonStarted, weekKey } = require('../lib/season');

test('el lanzamiento es el 03/01/2027 00:00 hora Argentina', () => {
  assert.equal(SEASON_1_START.toISOString(), '2027-01-03T03:00:00.000Z');
});

test('antes de la fecha la temporada no empezó; en el instante exacto sí', () => {
  assert.equal(hasSeasonStarted(new Date('2027-01-03T02:59:59Z'), {}), false);
  assert.equal(hasSeasonStarted(new Date('2027-01-03T03:00:00Z'), {}), true);
});

test('la sobreescritura de fecha se ignora en producción', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  assert.equal(hasSeasonStarted(now, { SEASON_OVERRIDE_START: '2026-01-01', NODE_ENV: 'production' }), false);
  assert.equal(hasSeasonStarted(now, { SEASON_OVERRIDE_START: '2026-01-01', NODE_ENV: 'development' }), true);
});

test('requireSeasonStarted responde 404 antes de la fecha', () => {
  const prev = process.env.SEASON_OVERRIDE_START;
  delete process.env.SEASON_OVERRIDE_START;
  let status; let called = false;
  const res = { status(s) { status = s; return this; }, json() { return this; } };
  requireSeasonStarted({}, res, () => { called = true; });
  // Hoy (antes del 03/01/2027) debe bloquear; después, dejar pasar.
  assert.equal(called, hasSeasonStarted());
  if (!called) assert.equal(status, 404);
  if (prev !== undefined) process.env.SEASON_OVERRIDE_START = prev;
});

test('weekKey: la semana empieza el lunes en hora Argentina', () => {
  assert.equal(weekKey(new Date('2027-01-03T12:00:00Z')), '2026-12-28'); // domingo
  assert.equal(weekKey(new Date('2027-01-04T03:00:00Z')), '2027-01-04'); // lunes 00:00 AR
  assert.equal(weekKey(new Date('2027-01-04T02:59:00Z')), '2026-12-28'); // domingo 23:59 AR
});
