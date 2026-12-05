const test = require('node:test');
const assert = require('node:assert');
const W = require('../lib/sheet/world');

const valid = () => ({
  name: 'Brena Tallapiedra', race: 'enano', age: 'maduro', build: 'robusto', height: 'bajo',
  features: ['cicatriz'], traits: ['grunon', 'leal'], attitude: 'recelosa', city: 'fuerte-norte', job: 'cantero',
  summary: 'Cantera vieja que conoce cada túnel bajo Fuerte Norte.',
  description: 'Brena trabajó cuarenta años en las canteras del norte. Habla poco, pero puede guiar a quien respete la piedra.',
  archetype: 'experto', tier: 'veterano', scores: { fue: 15, des: 12, con: 15, int: 8, sab: 13, car: 8 },
  skills: ['atletismo', 'percepcion', 'supervivencia', 'historia'], motive: 'ciudad', secret: '', items: []
});

test('residencia: solo Cripta aprobado, nivel 5+ y con ciudad puede alistarse', () => {
  const base = { mode: 'CRIPTA', status: 'APROBADO', level: 5, residenceCity: 'avarus' };
  assert.equal(W.canEnlist(base).ok, true);
  assert.equal(W.canEnlist({ ...base, level: 4 }).ok, false);
  assert.equal(W.canEnlist({ ...base, residenceCity: null }).ok, false);
  assert.equal(W.canEnlist({ ...base, status: 'PENDIENTE' }).ok, false);
  assert.equal(W.canEnlist({ ...base, mode: 'LIBRE' }).ok, false);
});

test('NPC válido pasa sin errores', () => {
  const { errors, value } = W.validateNpc(valid());
  assert.deepEqual(errors, []);
  assert.equal(value.city, 'fuerte-norte');
});

test('el oficio tiene que ser de la lista y de su ciudad', () => {
  assert.match(W.validateNpc({ ...valid(), job: 'presidente-de-mordicuis' }).errors.join(), /oficio/);
  assert.match(W.validateNpc({ ...valid(), job: 'joyero' }).errors.join(), /oficio/); // joyero es de Avarus
  assert.deepEqual(W.validateNpc({ ...valid(), city: 'avarus', job: 'joyero' }).errors, []);
  assert.deepEqual(W.validateNpc({ ...valid(), city: null, job: 'herrero' }).errors, []);
});

test('el nombre no admite títulos de poder ni números', () => {
  for (const name of ['Presidente Brena', 'Capitán Rojo', 'Lady Mara', 'Rey', 'Brena 2']) {
    assert.ok(W.validateNpc({ ...valid(), name }).errors.length, name);
  }
  assert.deepEqual(W.validateNpc({ ...valid(), name: 'Reynaldo Pérez' }).errors, []);
});

test('reparto de 27 puntos y habilidades según arquetipo', () => {
  assert.match(W.validateNpc({ ...valid(), scores: { ...valid().scores, int: 15 } }).errors.join(), /27 puntos/);
  assert.match(W.validateNpc({ ...valid(), scores: { ...valid().scores, fue: 16 } }).errors.join(), /8 a 15/);
  assert.match(W.validateNpc({ ...valid(), skills: ['atletismo'] }).errors.join(), /habilidades/);
});

test('como máximo 5 objetos y textos con largo acotado', () => {
  assert.match(W.validateNpc({ ...valid(), items: ['a', 'b', 'c', 'd', 'e', 'f'] }).errors.join(), /5 objetos/);
  assert.match(W.validateNpc({ ...valid(), summary: 'corto' }).errors.join(), /resumen/);
  assert.match(W.validateNpc({ ...valid(), description: 'x'.repeat(1501) }).errors.join(), /descripción/);
  assert.equal(W.validateNpc({ ...valid(), summary: '<b>Hola</b> mundo con etiquetas largas' }).value.summary.includes('<'), false);
});

test('bloque de estadísticas', () => {
  const s = W.statBlock(valid());
  assert.equal(s.level, 3);
  assert.equal(s.hp, 21); // 3 × (4 + 1 + 2)
  assert.equal(s.ac, 13);
  assert.equal(s.passivePerception, 13);
  assert.ok(s.attacks[0].extra); // ataque furtivo desde veterano
});

test('la parte pública no incluye lo oculto', () => {
  const { pub, hidden } = W.splitNpc({ ...valid(), secret: 'algo', id: 'x', shortId: 'NP-ABCDEF' });
  assert.equal(pub.jobName, 'Cantero');
  assert.equal(pub.cityName, 'Fuerte Norte');
  for (const k of ['secret', 'motive', 'items', 'stats', 'scores']) assert.equal(pub[k], undefined, k);
  assert.equal(hidden.secret, 'algo');
});

test('cupo mensual en hora de Argentina', () => {
  const { monthWindow } = require('../routes/npcs');
  // 1 de enero 01:00 UTC = 31 de diciembre 22:00 en Argentina → todavía es diciembre
  const w = monthWindow(new Date(Date.UTC(2027, 0, 1, 1)));
  assert.equal(w.start.toISOString(), '2026-12-01T03:00:00.000Z');
  assert.equal(w.next.toISOString(), '2027-01-01T03:00:00.000Z');
});
