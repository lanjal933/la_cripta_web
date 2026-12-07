const test = require('node:test');
const assert = require('node:assert/strict');
const r = require('../lib/workRules');

const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test('hourlyBlines queda entre 5 y 15', () => {
  assert.equal(r.hourlyBlines(() => 0), 5);
  assert.equal(r.hourlyBlines(() => 0.999999), 15);
});

test('validHours: 1 a 6 enteros', () => {
  assert.ok(r.validHours(1) && r.validHours(6));
  assert.ok(!r.validHours(0) && !r.validHours(7) && !r.validHours(2.5));
});

test('advanceJob acumula una hora por hora cumplida y no pasa del total', () => {
  const start = new Date('2026-01-05T10:00:00Z');
  const job = { hours: 3, hoursDone: 0, accrued: 0, startedAt: start };
  const rng = seq(0, 0.9); // 5 blines, sin robo (0.9 >= 0.3)
  const a = r.advanceJob(job, new Date(start.getTime() + 90 * 60000), rng);
  assert.equal(a.hoursDone, 1);
  assert.equal(a.accrued, 5);
  assert.equal(a.finished, false);
  const b = r.advanceJob({ ...job, ...a }, new Date(start.getTime() + 10 * 3600000), seq(0, 0.9));
  assert.equal(b.hoursDone, 3);
  assert.equal(b.finished, true);
});

test('advanceJob abre ventana de robo con 30% de probabilidad', () => {
  const start = new Date('2026-01-05T10:00:00Z');
  const job = { hours: 2, hoursDone: 0, accrued: 0, startedAt: start };
  // hora 1: blines con 0.5, robo con 0.1 (<0.3); hora 2: blines 0.5, sin robo
  const a = r.advanceJob(job, new Date(start.getTime() + 2 * 3600000), seq(0.5, 0.1, 0.5, 0.9));
  assert.equal(a.windows.length, 1);
  assert.equal(a.windows[0].hour, 1);
});

test('stealOpen respeta robbableUntil', () => {
  const now = new Date('2026-01-05T10:00:00Z');
  assert.ok(r.stealOpen({ robbableUntil: new Date(now.getTime() + 1000) }, now));
  assert.ok(!r.stealOpen({ robbableUntil: new Date(now.getTime() - 1000) }, now));
  assert.ok(!r.stealOpen({ robbableUntil: null }, now));
});

test('chestKeys: siempre 1, a veces 2', () => {
  assert.equal(r.chestKeys(() => 0.9), 1);
  assert.equal(r.chestKeys(() => 0.1), 2);
});

test('weekStart es el lunes 00:00 de Argentina', () => {
  // Miércoles 7/1/2026 15:00 UTC → lunes 5/1/2026 00:00 UTC-3 = 03:00 UTC
  assert.equal(r.weekStart(new Date('2026-01-07T15:00:00Z')).toISOString(), '2026-01-05T03:00:00.000Z');
  // Lunes 2:00 UTC todavía es domingo en Argentina → semana anterior
  assert.equal(r.weekStart(new Date('2026-01-05T02:00:00Z')).toISOString(), '2025-12-29T03:00:00.000Z');
  assert.equal(r.nextWeekStart(new Date('2026-01-07T15:00:00Z')).toISOString(), '2026-01-12T03:00:00.000Z');
});

test('waitlistOrder: desplazados, luego prioridad, luego llegada', () => {
  const list = [
    { id: 'a', priority: false, createdAt: '2026-01-01T10:00:00Z' },
    { id: 'b', priority: true, createdAt: '2026-01-01T12:00:00Z' },
    { id: 'c', priority: false, createdAt: '2026-01-01T09:00:00Z', bumpedAt: '2026-01-01T13:00:00Z' },
    { id: 'd', priority: false, createdAt: '2026-01-01T08:00:00Z' }
  ];
  assert.deepEqual(r.waitlistOrder(list).map((s) => s.id), ['c', 'b', 'd', 'a']);
});

test('placeSignup: hay cupo, entra', () => {
  assert.deepEqual(r.placeSignup({ slots: 3, confirmed: [{}, {}], priority: false }), { status: 'CONFIRMADO', bump: null });
});

test('placeSignup: lleno sin prioridad va a espera', () => {
  assert.equal(r.placeSignup({ slots: 1, confirmed: [{ id: 1, priority: false }], priority: false }).status, 'ESPERA');
});

test('placeSignup: la prioridad desplaza al último titular sin prioridad', () => {
  const confirmed = [
    { id: 1, priority: false, createdAt: '2026-01-01T10:00:00Z' },
    { id: 2, priority: true, createdAt: '2026-01-01T11:00:00Z' },
    { id: 3, priority: false, createdAt: '2026-01-01T12:00:00Z' }
  ];
  const p = r.placeSignup({ slots: 3, confirmed, priority: true });
  assert.equal(p.status, 'CONFIRMADO');
  assert.equal(p.bump.id, 3);
});

test('placeSignup: si todos tienen prioridad, espera', () => {
  const confirmed = [{ id: 1, priority: true, createdAt: '2026-01-01T10:00:00Z' }];
  assert.equal(r.placeSignup({ slots: 1, confirmed, priority: true }).status, 'ESPERA');
});

test('placeSignup: el sello VIP desplaza incluso a quien tiene prioridad', () => {
  const confirmed = [{ id: 1, priority: true, createdAt: '2026-01-01T10:00:00Z' }];
  const p = r.placeSignup({ slots: 1, confirmed, priority: false, vip: true });
  assert.equal(p.status, 'CONFIRMADO');
  assert.equal(p.bump.id, 1);
});

test('sessionPay: 60 blines por hora jugada, de a media hora y con tope de 6 h', () => {
  assert.equal(r.sessionPay(180), 180);
  assert.equal(r.sessionPay(100), 90);
  assert.equal(r.sessionPay(0), 0);
  assert.equal(r.sessionPay(900), 360);
});

test('sessionPddm: 10 por hora y 5 extra con novatos', () => {
  assert.equal(r.sessionPddm(180, false), 30);
  assert.equal(r.sessionPddm(180, true), 35);
  assert.equal(r.sessionPddm(0, true), 0);
});

test('levelXp por rango', () => {
  assert.equal(r.levelXp(1), 100);
  assert.equal(r.levelXp(5), 200);
  assert.equal(r.levelXp(20), 400);
});

test('parseFirstSession: fecha exacta y relativa', () => {
  const now = new Date('2026-06-15T00:00:00Z');
  assert.equal(r.parseFirstSession('05/03/2024', now).toISOString().slice(0, 10), '2024-03-05');
  assert.equal(r.parseFirstSession('Hace un año', now).toISOString().slice(0, 10), '2025-06-15');
  assert.equal(r.parseFirstSession('hace 3 meses', now).toISOString().slice(0, 10), '2026-03-15');
  assert.equal(r.parseFirstSession('31/02/2024', now), null);
  assert.equal(r.parseFirstSession('01/01/2099', now), null);
  assert.equal(r.parseFirstSession('cualquier cosa', now), null);
});

test('seniority', () => {
  assert.equal(r.seniority(new Date('2025-04-10T00:00:00Z'), new Date('2026-06-15T00:00:00Z')), '1 año y 2 meses');
  assert.equal(r.seniority(new Date('2026-06-10T00:00:00Z'), new Date('2026-06-15T00:00:00Z')), 'menos de un mes');
});

test('tienda de DM tiene las 6 recompensas con su costo', () => {
  assert.deepEqual(Object.values(r.DM_SHOP).map((s) => s.cost), [10, 15, 35, 40, 50, 100]);
});
