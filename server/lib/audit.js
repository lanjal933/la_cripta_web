const prisma = require('./prisma');

/**
 * Registra una acción en el AuditLog (solo anexado).
 * Pasá `tx` cuando la acción ocurre dentro de una transacción, así el registro
 * se confirma o se revierte junto con el cambio.
 *
 * @param {object} entry
 * @param {string|null} entry.actorId
 * @param {string} entry.action       ej. 'character.approve'
 * @param {string} entry.entityType   ej. 'Character'
 * @param {string} entry.entityId
 * @param {'WEB'|'BOT'|'VTT'|'SYSTEM'} entry.source
 * @param {object} [entry.before]
 * @param {object} [entry.after]
 * @param {string} [entry.reason]
 * @param {string} [entry.sessionRef]
 * @param {string} [entry.campaignRef]
 * @param {string} [entry.result]
 * @param {import('@prisma/client').Prisma.TransactionClient} [tx]
 */
function audit(entry, tx = prisma) {
  return tx.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: String(entry.entityId),
      source: entry.source,
      before: entry.before ?? undefined,
      after: entry.after ?? undefined,
      reason: entry.reason ?? null,
      sessionRef: entry.sessionRef ?? null,
      campaignRef: entry.campaignRef ?? null,
      result: entry.result ?? 'OK'
    }
  });
}

module.exports = { audit };
