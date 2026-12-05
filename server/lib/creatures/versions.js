// Etapa 7 · Historial de cambios de las criaturas guardadas (16: «historial de cambios»).
// Cada versión guarda la ficha completa, quién la hizo y por qué.
'use strict';

/** Primera versión de una criatura recién creada. */
function recordInitial(tx, row, userId, note = 'Creación') {
  return tx.creatureVersion.create({ data: { creatureId: row.id, version: row.version || 1, name: row.name, data: row.data, changedById: userId, note } });
}

/**
 * Guarda una versión nueva (data) y devuelve su número. Si la criatura es anterior al historial,
 * primero guarda su estado actual como versión de partida.
 */
async function recordVersion(tx, row, data, userId, note = null) {
  const has = await tx.creatureVersion.findFirst({ where: { creatureId: row.id }, select: { id: true } });
  if (!has) await recordInitial(tx, row, row.authorId, 'Estado anterior al historial');
  const version = (row.version || 1) + 1;
  await tx.creatureVersion.create({ data: { creatureId: row.id, version, name: data.name, data, changedById: userId, note } });
  return version;
}

/** Lista para mostrar (sin la ficha completa). */
async function list(prisma, creatureId) {
  const rows = await prisma.creatureVersion.findMany({ where: { creatureId }, orderBy: { version: 'desc' }, take: 100, include: { changedBy: { select: { username: true } } } });
  return rows.map((v) => ({ version: v.version, name: v.name, note: v.note, by: v.changedBy?.username || '—', at: v.createdAt, cr: v.data?.cr, hp: v.data?.hp, ac: v.data?.ac }));
}

module.exports = { recordInitial, recordVersion, list };
