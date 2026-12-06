const test = require('node:test');
const assert = require('node:assert');
const BE = require('../lib/bookEntries');
const B = require('../lib/books');

test('entradas de libro: un rasgo activo queda listo para la consola', () => {
  const { name, data } = BE.clean('rasgo', { name: ' Golpe certero ', activation: 'ADICIONAL', uses: '2', recovery: 'corto', roll: '1d8+3', level: '3' });
  assert.equal(name, 'Golpe certero');
  assert.equal(data.activation, 'ADICIONAL');
  assert.equal(data.uses, 2);
  assert.equal(data.recovery, 'corto');
  assert.equal(data.level, 3);
});

test('entradas de libro: datos inválidos se rechazan', () => {
  assert.throws(() => BE.clean('rasgo', { name: 'X', activation: 'RARO' }), /activación/);
  assert.throws(() => BE.clean('rasgo', { name: 'X', activation: 'ACCION', roll: 'abc' }), /fórmula/);
  assert.throws(() => BE.clean('rasgo', { name: 'X', activation: 'ACCION', level: 40 }), /nivel/);
  assert.throws(() => BE.clean('objeto', { name: 'Espada', itemType: 'arma' }), /daño/);
  assert.throws(() => BE.clean('magia', { name: 'X' }), /desconocido/);
  assert.throws(() => BE.clean('raza', { name: '' }), /nombre/);
});

test('entradas de libro: un objeto con acciones las conserva', () => {
  const { data } = BE.clean('objeto', { name: 'Varita', itemType: 'objeto-magico', charges: 3, actions: [{ name: 'Rayo', activation: 'ACCION', roll: '2d6', charges: 1 }] });
  assert.equal(data.properties.actions[0].name, 'Rayo');
  assert.equal(data.properties.charges, 3);
});

test('entradas de libro: un grupo solo reparte rasgos y objetos del mismo libro', () => {
  const sib = [{ id: 'r1', kind: 'rasgo' }, { id: 'o1', kind: 'objeto' }, { id: 'c1', kind: 'clase' }];
  const { data } = BE.clean('subclase', { name: 'Danza', parent: 'Monje', grants: [{ entry: 'r1', level: 3 }, { entry: 'o1' }] }, sib);
  assert.deepEqual(data.grants, [{ entry: 'r1', level: 3 }, { entry: 'o1', level: null }]);
  assert.equal(data.parent, 'Monje');
  assert.throws(() => BE.clean('clase', { name: 'Y', grants: [{ entry: 'c1' }] }, sib), /rasgos y objetos/);
  assert.throws(() => BE.clean('clase', { name: 'Y', grants: [{ entry: 'nope' }] }, sib), /rasgos y objetos/);
  assert.equal(BE.clean('raza', { name: 'Elfo', parent: 'x' }).data.parent, null);
});

test('entradas de libro: el jugador solo ve la descripción', () => {
  const b = { id: 'b', title: 'T', sections: [], creatures: [], _count: {}, entries: [{ id: 'e', kind: 'rasgo', name: 'Secreto', data: { description: 'visible', effect: 'oculto' } }] };
  const player = JSON.stringify(B.detail(b, false));
  assert.ok(player.includes('visible') && !player.includes('oculto'));
  assert.ok(JSON.stringify(B.detail(b, true)).includes('oculto'));
});
