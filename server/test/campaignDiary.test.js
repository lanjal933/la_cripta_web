const test = require('node:test');
const assert = require('node:assert');
const D = require('../lib/campaignDiary');
const T = require('../lib/sheet/table');

const player = { userId: 'p1', isDm: false, settings: T.settingsOf({}) };
const other = { userId: 'p2', isDm: false, settings: T.settingsOf({}) };
const dm = { userId: 'dm', isDm: true, settings: T.settingsOf({}) };
const dmAllowed = { ...dm, settings: T.settingsOf({ diaryPersonalToDm: true }) };

test('el diario personal es solo del autor; el DM lo lee solo con permiso explícito', () => {
  const e = { kind: 'PERSONAL', authorId: 'p1' };
  assert.equal(D.canRead(e, player), true);
  assert.equal(D.canRead(e, other), false);
  assert.equal(D.canRead(e, dm), false, 'el DM no entra a los diarios privados por defecto');
  assert.equal(D.canRead(e, dmAllowed), true);
  assert.equal(D.canRead({ kind: 'COMPARTIDO', authorId: 'p1' }, other), true);
  assert.equal(D.canRead({ kind: 'OFICIAL', authorId: 'dm' }, other), true);
  assert.equal(D.canRead({ kind: 'COMPARTIDO', authorId: 'p1', deletedAt: new Date() }, player), false);
});

test('la consulta filtra lo que no se puede leer', () => {
  assert.equal(D.readableWhere(dm).OR.length, 2);
  assert.deepEqual(D.readableWhere(dmAllowed).OR[2], { kind: 'PERSONAL' });
  assert.deepEqual(D.readableWhere(player).OR[1], { kind: 'PERSONAL', authorId: 'p1' });
});

test('cada uno edita lo suyo; el registro oficial solo el DM', () => {
  assert.equal(D.canEdit({ kind: 'COMPARTIDO', authorId: 'p1' }, player), true);
  assert.equal(D.canEdit({ kind: 'COMPARTIDO', authorId: 'p1' }, dm), false, 'el DM no reescribe el diario de un jugador');
  assert.equal(D.canEdit({ kind: 'OFICIAL', authorId: 'dm' }, player), false);
  assert.equal(D.canEdit({ kind: 'OFICIAL', authorId: 'otro-dm' }, dm), true);
});

test('validación de entradas', () => {
  const ok = D.cleanEntry({ title: 'La torre', body: 'Entramos.', date: '2026-12-05', time: '21:15', tags: '#Misión, pista, misión', characterIds: ['a', 'zz'], kind: 'COMPARTIDO' }, { validCharacterIds: ['a'] });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.data.tags, ['misión', 'pista']);
  assert.deepEqual(ok.data.characterIds, ['a'], 'solo PJ de la campaña');
  assert.equal(ok.data.date.toISOString().slice(0, 10), '2026-12-05');
  const bad = D.cleanEntry({ title: 'x', body: '', date: '5/12', time: '25:00', kind: 'OFICIAL' }, {});
  assert.equal(bad.errors.length, 5);
  assert.match(bad.errors.join(' '), /Solo el DM publica/);
  const part = D.cleanEntry({ place: ' Puente ' }, { partial: true });
  assert.deepEqual(part, { data: { place: 'Puente' }, errors: [] });
});

test('filtros de la línea temporal', () => {
  const w = D.filterWhere({ from: '2026-01-01', to: '2026-02-01', kind: 'OFICIAL', tag: '#Pista', character: 'L1', author: 'u1', basura: 1 });
  assert.equal(w.date.gte.toISOString().slice(0, 10), '2026-01-01');
  assert.deepEqual(w.tags, { has: 'pista' });
  assert.equal(w.kind, 'OFICIAL');
  assert.deepEqual(D.filterWhere({ kind: 'NADA', from: 'ayer' }), {});
});

test('próxima sesión en la configuración', () => {
  assert.deepEqual(T.settingsOf({ nextSession: { at: '2026-12-12T20:30', note: ' Traer dados ' } }).nextSession, { at: '2026-12-12T20:30', note: 'Traer dados' });
  assert.equal(T.settingsOf({ nextSession: { at: '12/12' } }).nextSession, null);
  assert.equal(T.settingsOf({}).diaryPersonalToDm, false);
});
