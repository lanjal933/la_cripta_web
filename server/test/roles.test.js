const test = require('node:test');
const assert = require('node:assert');
const R = require('../lib/roles');

const admin = { id: 'a', role: 'ADMIN' };
const user = (role, id = 'u') => ({ id, role });
const base = { actor: admin, reason: 'pedido del staff', adminCount: 2 };

test('capacidades por rol', () => {
  assert.deepEqual(R.capabilities(user('PLAYER')), { createCampaigns: false, createContent: false, contentTools: true, admin: false });
  assert.deepEqual(R.capabilities(user('DM')), { createCampaigns: true, createContent: false, contentTools: true, admin: false });
  assert.deepEqual(R.capabilities(user('DM_AVANZADO')), { createCampaigns: true, createContent: true, contentTools: true, admin: false });
  assert.deepEqual(R.capabilities(user('ADMIN')), { createCampaigns: true, createContent: true, contentTools: true, admin: true });
  assert.throws(() => R.requireAdvanced(user('DM')), (e) => e.status === 403 && e.extra.needRole === 'DM_AVANZADO');
  assert.doesNotThrow(() => R.requireAdvanced(user('DM_AVANZADO')));
});

test('herramientas de contenido: gratis para todos, de pago con CONTENT_TOOLS_PAID', () => {
  assert.doesNotThrow(() => R.requireContentTools(user('PLAYER')));
  process.env.CONTENT_TOOLS_PAID = '1';
  try {
    assert.throws(() => R.requireContentTools(user('PLAYER')), (e) => e.status === 403);
    assert.doesNotThrow(() => R.requireContentTools(user('DM_AVANZADO')));
  } finally { delete process.env.CONTENT_TOOLS_PAID; }
});

test('cambios de rol: validaciones', () => {
  assert.equal(R.checkRoleChange({ ...base, target: user('PLAYER'), role: 'DM' }), 'DM');
  assert.throws(() => R.checkRoleChange({ ...base, target: user('PLAYER'), role: 'REY' }), /Rol desconocido/);
  assert.throws(() => R.checkRoleChange({ ...base, target: user('DM'), role: 'ADMIN' }), /confirmación explícita/);
  assert.equal(R.checkRoleChange({ ...base, target: user('DM'), role: 'ADMIN', confirmAdmin: true }), 'ADMIN');
  assert.throws(() => R.checkRoleChange({ ...base, reason: ' ', target: user('PLAYER'), role: 'DM' }), /motivo/);
  assert.throws(() => R.checkRoleChange({ ...base, target: admin, role: 'DM' }), /propio rol/);
  assert.throws(() => R.checkRoleChange({ ...base, adminCount: 1, target: user('ADMIN', 'b'), role: 'DM' }), /única cuenta ADMIN/);
  assert.throws(() => R.checkRoleChange({ ...base, target: user('DM'), role: 'DM' }), (e) => e.status === 409);
});

test('filtros de auditoría', () => {
  assert.deepEqual(R.auditWhere({}), {});
  const w = R.auditWhere({ category: 'roles', actor: 'Ana', from: '2026-01-02', to: '2026-01-03', before: '2026-01-03T10:00:00Z', bogus: 'x' });
  assert.deepEqual(w.AND[0], { OR: [{ action: { startsWith: 'user.role.' } }] });
  assert.deepEqual(w.AND[1], { actor: { username: { contains: 'Ana', mode: 'insensitive' } } });
  assert.equal(w.AND[2].createdAt.gte.toISOString(), '2026-01-02T00:00:00.000Z');
  assert.equal(w.AND[3].createdAt.lt.toISOString(), '2026-01-04T00:00:00.000Z', 'el día "hasta" se incluye entero');
  assert.equal(w.AND.length, 5);
  assert.deepEqual(R.auditWhere({ from: '02/01/2026', category: 'nada' }), {}, 'ignora fechas y categorías inválidas');
});
