const { test } = require('node:test');
const assert = require('node:assert/strict');
const r = require('../lib/expeditionRules');

const dm = { id: 'dm', role: 'DM' };
const otherDm = { id: 'dm2', role: 'DM' };
const admin = { id: 'adm', role: 'ADMIN' };
const player = { id: 'p1', role: 'PLAYER' };
const now = new Date('2026-12-02T12:00:00Z');
const exp = (o = {}) => ({
  dmId: 'dm', status: 'ABIERTA', slots: 4, minLevel: 1, maxLevel: 5, selectionMode: 'AUTO',
  startsAt: '2026-12-05T22:00:00Z', durationMin: 180, ...o
});
const pj = (o = {}) => ({ ownerId: 'p1', mode: 'CRIPTA', status: 'APROBADO', level: 3, ...o });

// ─── Transiciones ───
test('el DM publica su borrador', () => {
  assert.deepEqual(r.checkTransition('publish', exp({ status: 'BORRADOR' }), dm), { ok: true, to: 'ABIERTA' });
});
test('otro DM no gestiona una expedición ajena; un admin sí', () => {
  assert.equal(r.checkTransition('close', exp(), otherDm).status, 403);
  assert.equal(r.checkTransition('close', exp(), admin).ok, true);
});
test('cancelar exige motivo y no aplica a finalizadas', () => {
  assert.equal(r.checkTransition('cancel', exp(), dm).status, 400);
  assert.equal(r.checkTransition('cancel', exp(), dm, 'DM enfermo').ok, true);
  assert.equal(r.checkTransition('cancel', exp({ status: 'FINALIZADA' }), dm, 'x x x').status, 409);
});
test('no se finaliza dos veces', () => {
  assert.equal(r.checkTransition('finish', exp({ status: 'FINALIZADA' }), dm).status, 409);
  assert.equal(r.checkTransition('finish', exp({ status: 'EN_CURSO' }), dm).ok, true);
});

// ─── Validación ───
const base = { title: 'Las criptas de Avarus', description: 'Explorar', startsAt: '2026-12-05T22:00:00Z', durationMin: 180, slots: 5 };
test('crear exige campos obligatorios', () => {
  assert.match(r.validateExpeditionInput({ title: 'x' }, { now }).error, /Faltan campos/);
  assert.equal(r.validateExpeditionInput(base, { now }).ok, true);
});
test('fecha en el pasado rechazada', () => {
  assert.equal(r.validateExpeditionInput({ ...base, startsAt: '2026-11-01T00:00:00Z' }, { now }).ok, false);
});
test('límites de cupos, duración y niveles', () => {
  assert.equal(r.validateExpeditionInput({ ...base, slots: 0 }, { now }).ok, false);
  assert.equal(r.validateExpeditionInput({ ...base, slots: 13 }, { now }).ok, false);
  assert.equal(r.validateExpeditionInput({ ...base, durationMin: 10 }, { now }).ok, false);
  assert.equal(r.validateExpeditionInput({ ...base, minLevel: 6, maxLevel: 3 }, { now }).ok, false);
});
test('edición parcial respeta el nivel actual', () => {
  assert.equal(r.validateExpeditionInput({ minLevel: 8 }, { partial: true, current: { minLevel: 1, maxLevel: 5 }, now }).ok, false);
  assert.equal(r.validateExpeditionInput({ minLevel: 3 }, { partial: true, current: { minLevel: 1, maxLevel: 5 }, now }).ok, true);
});
test('ignora campos que no se pueden editar (status, dmId)', () => {
  const res = r.validateExpeditionInput({ ...base, status: 'FINALIZADA', dmId: 'hack' }, { now });
  assert.equal(res.ok, true);
  assert.equal(res.data.status, undefined);
  assert.equal(res.data.dmId, undefined);
});

// ─── Inscripción ───
test('solo personajes Cripta aprobados', () => {
  assert.equal(r.checkSignupEligibility(exp(), pj({ status: 'PENDIENTE' }), player).ok, false);
  assert.equal(r.checkSignupEligibility(exp(), pj({ mode: 'LIBRE' }), player).ok, false);
  assert.equal(r.checkSignupEligibility(exp(), pj(), player).ok, true);
});
test('respeta el rango de nivel', () => {
  assert.match(r.checkSignupEligibility(exp(), pj({ level: 6 }), player).error, /niveles 1–5/);
});
test('no se anota con personaje ajeno, ni el propio DM, ni si está cerrada', () => {
  assert.equal(r.checkSignupEligibility(exp(), pj({ ownerId: 'otro' }), player).status, 404);
  assert.equal(r.checkSignupEligibility(exp(), pj({ ownerId: 'dm' }), dm).status, 400);
  assert.equal(r.checkSignupEligibility(exp({ status: 'CERRADA' }), pj(), player).status, 409);
});
test('cupos: confirma hasta llenar, después lista de espera', () => {
  assert.equal(r.initialSignupStatus(exp({ slots: 2 }), 1), 'CONFIRMADO');
  assert.equal(r.initialSignupStatus(exp({ slots: 2 }), 2), 'ESPERA');
  assert.equal(r.initialSignupStatus(exp({ selectionMode: 'MANUAL' }), 0), 'PENDIENTE');
});
test('solapamiento de horarios', () => {
  const a = { startsAt: '2026-12-05T22:00:00Z', durationMin: 180 };
  assert.equal(r.overlaps(a, { startsAt: '2026-12-06T00:00:00Z', durationMin: 60 }), true);
  assert.equal(r.overlaps(a, { startsAt: '2026-12-06T01:00:00Z', durationMin: 60 }), false); // empieza justo al terminar
  assert.equal(r.overlaps(a, { startsAt: '2026-12-05T20:00:00Z', durationMin: 120 }), false);
});

// ─── Cierre ───
test('cierre: todos los confirmados marcados, sin repetidos ni extraños', () => {
  const ids = ['s1', 's2'];
  const ok = r.validateFinish({ summary: 'Limpiaron la cripta', attendees: [
    { signupId: 's1', attended: true, xp: 300, blines: 50 },
    { signupId: 's2', attended: false }
  ] }, ids);
  assert.equal(ok.ok, true);
  assert.equal(ok.data.worldChanges, null);
  assert.match(r.validateFinish({ summary: 'x', attendees: [{ signupId: 's1', attended: true }] }, ids).error, /todos los confirmados/);
  assert.match(r.validateFinish({ summary: 'x', attendees: [{ signupId: 's1', attended: true }, { signupId: 's1', attended: true }] }, ids).error, /repetida/);
  assert.match(r.validateFinish({ summary: 'x', attendees: [{ signupId: 'zz', attended: true }] }, ids).error, /inválida/);
});
test('cierre: resumen obligatorio, ausentes sin premio, topes de recompensa', () => {
  assert.match(r.validateFinish({ attendees: [] }, []).error, /resumen/);
  assert.match(r.validateFinish({ summary: 'x', attendees: [{ signupId: 's1', attended: false, xp: 10 }] }, ['s1']).error, /ausente/);
  assert.equal(r.validateFinish({ summary: 'x', attendees: [{ signupId: 's1', attended: true, xp: 50001 }] }, ['s1']).ok, false);
  assert.equal(r.validateFinish({ summary: 'x', attendees: [{ signupId: 's1', attended: true, blines: -5 }] }, ['s1']).ok, false);
});
