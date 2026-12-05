const test = require('node:test');
const assert = require('node:assert');
const S = require('../lib/creatures/sources');
const L = require('../lib/creatures/library');

const approved = { name: 'Bestiario X', kind: 'EXTERNAL_AUTHORIZED', license: 'CC BY 4.0', attribution: 'Bestiario X, de Fulana, CC BY 4.0', url: 'https://ejemplo.org', status: 'APPROVED' };
const sheet = () => JSON.parse(JSON.stringify(L.BY_REF.get('srd:osgo').data));

test('registro de fuentes: validación de datos', () => {
  const s = S.cleanSource({ name: '  Bestiario de las Ciénagas ', kind: 'EXTERNAL_AUTHORIZED', license: 'Permiso escrito', url: 'https://x.org/libro' });
  assert.equal(s.name, 'Bestiario de las Ciénagas');
  assert.equal(s.key, 'bestiario-de-las-cienagas');
  assert.throws(() => S.cleanSource({ name: 'X', kind: 'EXTERNAL_AUTHORIZED', license: 'CC BY' }), /nombre/);
  assert.throws(() => S.cleanSource({ name: 'Libro', kind: 'DM_CUSTOM', license: 'CC BY' }), /Tipo de fuente/);
  assert.throws(() => S.cleanSource({ name: 'Libro', kind: 'SRD_5_2_1', license: '' }), /licencia/);
  assert.throws(() => S.cleanSource({ name: 'Libro', kind: 'SRD_5_2_1', license: 'CC BY 4.0', url: 'javascript:alert(1)' }), /https/);
  assert.deepEqual(S.cleanSource({ notes: 'x' }, true), { notes: 'x' }, 'en una edición solo cambia lo que vino');
  assert.ok(S.needsAttribution('CC BY 4.0') && S.needsAttribution('Creative Commons') && !S.needsAttribution('Permiso escrito'));
});

test('validación antes de publicar', () => {
  assert.equal(S.validateCreature(sheet(), approved).ok, true);
  const pend = S.validateCreature(sheet(), { ...approved, status: 'PENDING' });
  assert.equal(pend.ok, false);
  assert.match(pend.errors.join(' '), /no está aprobada/);
  assert.match(S.validateCreature(sheet(), { ...approved, attribution: null }).errors.join(' '), /exige atribución/);
  assert.match(S.validateCreature(sheet(), null).errors.join(' '), /fuente/);
  const bare = S.validateCreature({ ...sheet(), actions: [], description: '', image: 'https://x.org/a.png' }, approved);
  assert.match(bare.errors.join(' '), /acciones/);
  assert.ok(bare.warnings.some((w) => /descripción/.test(w)) && bare.warnings.some((w) => /ilustración/.test(w)));
});

test('etiquetas de procedencia y filtro', () => {
  assert.equal(S.labelOf({ origin: 'srd' }).text, 'SRD 5.1');
  assert.equal(S.labelOf({ origin: 'cripta' }).text, 'Cripta20 Original');
  assert.equal(S.labelOf({ origin: 'campaign' }).text, 'Personalizado por DM');
  assert.equal(S.labelOf({ origin: 'global', review: 'PENDING', sourceKind: 'EXTERNAL_AUTHORIZED' }).text, 'Pendiente de revisión');
  assert.equal(S.labelOf({ origin: 'global', review: 'APPROVED', sourceKind: 'EXTERNAL_AUTHORIZED' }).text, 'Fuente externa autorizada');
  const f = L.cleanFilters({ label: 'CRIPTA_ORIGINAL' });
  const hits = L.BUILTIN.filter((e) => L.matches(e, f));
  assert.ok(hits.length >= 5 && hits.every((e) => e.origin === 'cripta'));
  assert.equal(L.cleanFilters({ label: 'NADA' }).label, null);
  const row = { id: 'x', campaignId: null, data: sheet(), source: 'Bestiario X', review: 'PENDING', sourceRef: approved, version: 2 };
  const e = L.fromRow(row, null);
  assert.equal(e.label.key, 'PENDING');
  assert.equal(e.attribution, approved.attribution);
});

test('el catálogo SRD cubre los desafíos altos', () => {
  for (const ref of ['srd:fantasma', 'srd:hidra', 'srd:golemPiedra', 'srd:vampiro', 'srd:lich']) assert.ok(L.BY_REF.get(ref), ref);
  assert.equal(L.BY_REF.get('srd:lich').data.cr, '21');
  assert.equal(L.BY_REF.get('srd:vampiro').data.legendary.actions.length, 3);
});
