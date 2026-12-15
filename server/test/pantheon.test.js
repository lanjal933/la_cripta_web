const test = require('node:test');
const assert = require('node:assert');
const P = require('../lib/pantheon');

const now = new Date('2026-12-11T12:00:00Z');
const open = { pantheonTitle: 'mision', pantheonPaid: 'mision', pantheonUntil: new Date('2027-01-05T00:00:00Z') };

test('un plan nuevo dura un mes y entrega todo', () => {
  const r = P.assign({}, 'region', now);
  assert.equal(r.until.toISOString(), '2027-01-11T12:00:00.000Z');
  assert.deepEqual(r.grant, { blines: 220, xp: 5, tokens: 4, vaultKeys: 1 });
});

test('repetir el comando no vuelve a entregar, tampoco tras quitar el título', () => {
  for (const c of [open, { ...open, pantheonTitle: null }]) {
    assert.deepEqual(P.assign(c, 'mision', now).grant, { blines: 0, xp: 0, tokens: 0, vaultKeys: 0 });
  }
});

test('subir de plan entrega la diferencia y no mueve el vencimiento', () => {
  const r = P.assign(open, 'ejercito', now);
  assert.deepEqual(r.grant, { blines: 50, xp: 1, tokens: 1, vaultKeys: 0 });
  assert.equal(r.until.getTime(), open.pantheonUntil.getTime());
});

test('renovar sobre el final suma un mes al vencimiento', () => {
  const r = P.assign(open, 'mision', new Date('2027-01-04T00:00:00Z'));
  assert.equal(r.until.toISOString(), '2027-02-05T00:00:00.000Z');
  assert.equal(r.grant.blines, 100);
});

test('las pociones se eligen del propio plan o de los de abajo', () => {
  assert.ok(P.potionAllowed('mision', 'curacion'));
  assert.ok(!P.potionAllowed('mision', 'heroismo'));
  assert.ok(P.potionAllowed('region', 'curacion') && P.potionAllowed('region', 'vuelo'));
  assert.ok(!P.potionAllowed('region', '__proto__') && !P.potionAllowed('x', 'curacion'));
});

test('el cupo extra de PJ arranca en el nivel 3 con la XP de la tabla', () => {
  assert.equal(P.SLOT_START_LEVEL, 3);
  assert.equal(P.SLOT_START_XP, 3);
  assert.deepEqual(Object.values(P.PLANS).map((p) => p.slots), [1, 2, 2]);
});

test('vencido no cuenta, y fin de mes no se pasa de largo', () => {
  assert.equal(P.extraPriority(open, new Date('2027-02-01T00:00:00Z')), 0);
  assert.equal(P.extraPriority(open, now), 1);
  assert.equal(P.addMonth(new Date('2027-01-31T00:00:00Z')).toISOString(), '2027-02-28T00:00:00.000Z');
});
