const test = require('node:test');
const assert = require('node:assert');
const B = require('../lib/books');

test('libros: validación de datos y enlaces', () => {
  assert.equal(B.cleanBook({ title: ' Mi bestiario ' }).title, 'Mi bestiario');
  assert.throws(() => B.cleanBook({ title: 'x' }), /título/);
  assert.throws(() => B.cleanBook({ title: 'Libro', refUrl: 'javascript:alert(1)' }), /https/);
  assert.deepEqual(B.cleanBook({ description: 'x' }, true), { description: 'x' });
  assert.deepEqual(B.cleanSections([{ title: 'Uno', body: 'a' }]), [{ title: 'Uno', body: 'a', order: 0 }]);
  assert.throws(() => B.cleanSections([{ body: 'a' }]), /capítulo 1/);
});

test('libros: el jugador no recibe criaturas ni el código para compartir', () => {
  const b = { id: 'b', title: 'T', shareCode: 'secreto', sections: [{ title: 'A', body: 'x' }], creatures: [{ creatureId: 'c', creature: { name: 'Bicho', cr: '1' } }], _count: { creatures: 1 } };
  const player = JSON.stringify(B.detail(b, false));
  assert.ok(!player.includes('secreto') && !player.includes('Bicho'));
  assert.equal(B.detail(b, true).creatureList.length, 1);
});
