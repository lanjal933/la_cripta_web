const test = require('node:test');
const assert = require('node:assert');
const C = require('../lib/vttCombat');
const T = require('../lib/sheet/table');

const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('iniciativa: d20 + modificador', () => {
  assert.deepEqual(C.rollInitiative(3, () => 14), { die: 14, mod: 3, total: 17 });
});

test('el orden va de mayor a menor y aplica el desempate de la campaña', () => {
  const list = [
    { id: 'goblin', kind: 'CRIATURA', initiative: 15, initMod: 2, order: 0 },
    { id: 'brunilda', kind: 'PJ', initiative: 15, initMod: 1, order: 1 },
    { id: 'taliesin', kind: 'PJ', initiative: 20, initMod: 2, order: 2 },
    { id: 'lobo', kind: 'CRIATURA', initiative: null, initMod: 2, order: 3 }
  ];
  const ids = (o) => o.map((x) => x.id);
  assert.deepEqual(ids(C.orderCombatants(list, 'mod')), ['taliesin', 'goblin', 'brunilda', 'lobo']);
  assert.deepEqual(ids(C.orderCombatants(list, 'pj')), ['taliesin', 'brunilda', 'goblin', 'lobo']);
  const dado = C.orderCombatants(list, 'dado', seq(3, 18));
  assert.deepEqual(ids(dado), ['taliesin', 'brunilda', 'goblin', 'lobo']);
  assert.equal(dado.find((x) => x.id === 'brunilda').tie.value, 18);
  assert.equal(dado.find((x) => x.id === 'taliesin').tie, null, 'sin empate no hay desempate');
  assert.deepEqual(ids(C.orderCombatants(list, 'manual')), ['taliesin', 'goblin', 'brunilda', 'lobo']);
});

test('avanzar y retroceder turnos cambia la ronda al dar la vuelta', () => {
  const ids = ['a', 'b', 'c'];
  assert.deepEqual(C.step(ids, 'b', 1), { currentId: 'c', round: 1 });
  assert.deepEqual(C.step(ids, 'c', 1), { currentId: 'a', round: 2 });
  assert.deepEqual(C.step(ids, 'a', 2, -1), { currentId: 'c', round: 1 });
  assert.deepEqual(C.step(ids, 'a', 1, -1), { currentId: 'a', round: 1 });
  assert.deepEqual(C.step(ids, 'zz', 0), { currentId: 'a', round: 1 }, 'si el actual se retiró arranca del primero');
});

test('economía del turno: acción y adicional en tu turno, una reacción por ronda', () => {
  const t = C.freshTurn();
  assert.equal(C.useProblem(t, 'action', { isTurn: true }), null);
  assert.match(C.useProblem(t, 'bonus', { isTurn: false }), /No es tu turno/);
  assert.equal(C.useProblem(t, 'reaction', { isTurn: false }), null, 'la reacción se usa fuera de tu turno');
  assert.match(C.useProblem({ ...t, bonus: true }, 'bonus', { isTurn: true }), /Ya usaste tu acción adicional/);
  assert.match(C.useProblem({ ...t, reaction: true }, 'reaction', { isTurn: true }), /reacción/);
  assert.equal(C.useProblem(t, 'special', { isTurn: false }), null);
  assert.deepEqual(C.leftovers({ action: true, bonus: false, reaction: false, move: 10 }, 30), ['Acción adicional', 'Movimiento (20 pies)']);
});

test('aprobación según la configuración', () => {
  assert.equal(C.needsApproval('ninguna', { spent: [{}] }), false);
  assert.equal(C.needsApproval('recursos', { spent: [] }), false);
  assert.equal(C.needsApproval('recursos', { spent: [{}] }), true);
  assert.equal(C.needsApproval('todas', {}), true);
});

test('las condiciones por rondas vencen y las de salvación recuerdan', () => {
  const r = C.tickConditions([
    { id: 'aturdido', removal: 'rondas', rounds: 1 },
    { id: 'envenenado', removal: 'rondas', rounds: 3 },
    { id: 'asustado', removal: 'salvacion', save: 'SAB CD 13' },
    { id: 'derribado', removal: 'manual' }
  ]);
  assert.deepEqual(r.expired, ['Aturdido']);
  assert.equal(r.conditions.find((c) => c.id === 'envenenado').rounds, 2);
  assert.deepEqual(r.reminders, ['Asustado: SAB CD 13']);
  assert.equal(r.conditions.length, 3);
});

test('avisos de condiciones y vida aproximada', () => {
  const w = T.conditionWarnings([{ id: 'paralizado' }, { id: 'ensordecido' }], 'action');
  assert.equal(w.length, 1);
  assert.equal(w[0].blocks, true);
  assert.equal(T.conditionWarnings([{ id: 'agarrado' }], 'move')[0].blocks, true);
  assert.equal(C.lifeBand(10, 10), 'Ileso');
  assert.equal(C.lifeBand(6, 10), 'Herido');
  assert.equal(C.lifeBand(5, 10), 'Malherido');
  assert.equal(C.lifeBand(0, 10), 'Caído');
  assert.deepEqual(C.creatureState({ hpMax: 7, hp: 99, ac: 15 }).hp, 7);
});

test('las criaturas caídas no tienen turno', () => {
  const down = new Set(['b', 'c']);
  assert.deepEqual(C.stepActive(['a', 'b', 'c', 'd'], 'a', 1, 1, (id) => down.has(id)), { currentId: 'd', round: 1 });
  assert.deepEqual(C.stepActive(['a', 'b', 'c'], 'a', 1, 1, (id) => down.has(id)), { currentId: 'a', round: 2 }, 'da la vuelta y suma ronda');
  assert.deepEqual(C.stepActive(['a', 'b'], 'a', 1, 1, () => true), { currentId: 'b', round: 1 }, 'si todos están caídos, paso simple');
});
