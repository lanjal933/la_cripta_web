// Movimientos de economía (blines y objetos). Siempre dentro de una transacción
// de Prisma (`tx`) para que el cambio, el movimiento y la auditoría vayan juntos.
const { audit } = require('./audit');
const { HttpError } = require('./httpError');
const { CATEGORY } = require('./loot');

const MAX_BLINES_CHANGE = 100000;

/** Valida un monto de blines: entero, distinto de 0 y dentro del tope por operación. */
function validBlinesAmount(amount) {
  return Number.isInteger(amount) && amount !== 0 && Math.abs(amount) <= MAX_BLINES_CHANGE;
}

/**
 * Suma o resta blines a un personaje. Nunca deja el saldo en negativo.
 * @returns {Promise<{ balance: number, transactionId: string }>}
 */
async function changeBlines(tx, { characterId, amount, type, reason, actorId, sessionRef = null, idempotencyKey = null, source }) {
  if (!validBlinesAmount(amount)) throw new HttpError(400, `Monto inválido (entero, distinto de 0, máximo ${MAX_BLINES_CHANGE.toLocaleString('es-AR')})`);
  const wallet = (await tx.wallet.findUnique({ where: { characterId } })) || (await tx.wallet.create({ data: { characterId } }));

  // Descuento condicionado al saldo: si no alcanza, no toca nada.
  const r = await tx.wallet.updateMany({
    where: { id: wallet.id, ...(amount < 0 ? { balance: { gte: -amount } } : {}) },
    data: { balance: { increment: amount } }
  });
  if (r.count === 0) throw new HttpError(409, `No alcanza: tiene ${wallet.balance.toLocaleString('es-AR')} blines`);
  const updated = await tx.wallet.findUnique({ where: { id: wallet.id } });

  const t = await tx.transaction.create({
    data: { walletId: wallet.id, amount, balanceAfter: updated.balance, type, reason, actorId, sessionRef, idempotencyKey }
  });
  await audit({
    actorId, action: amount > 0 ? 'wallet.credit' : 'wallet.debit', entityType: 'Wallet', entityId: wallet.id, source,
    before: { balance: updated.balance - amount }, after: { balance: updated.balance }, reason, sessionRef
  }, tx);
  return { balance: updated.balance, transactionId: t.id };
}

/** Busca el objeto del catálogo por slug o lo crea a partir del loot. */
async function ensureItem(tx, { slug, name, category }) {
  const meta = CATEGORY[category] || { type: category || 'objeto', rarity: 'comun' };
  return tx.item.upsert({
    where: { slug },
    update: {},
    create: { slug, name, type: meta.type, rarity: meta.rarity }
  });
}

/** Agrega un objeto al inventario (apila si ya lo tiene suelto y sin equipar). */
async function addItem(tx, { characterId, item, quantity = 1, origin, sessionRef = null, actorId, source, reason }) {
  const it = await ensureItem(tx, item);
  const existing = await tx.inventoryEntry.findFirst({
    where: { characterId, itemId: it.id, containerId: null, equipped: false }
  });
  const entry = existing
    ? await tx.inventoryEntry.update({ where: { id: existing.id }, data: { quantity: { increment: quantity } } })
    : await tx.inventoryEntry.create({ data: { characterId, itemId: it.id, quantity, origin, sessionRef } });
  await audit({
    actorId, action: 'inventory.add', entityType: 'Character', entityId: characterId, source,
    after: { item: it.slug, quantity, origin }, reason, sessionRef
  }, tx);
  return entry;
}

module.exports = { MAX_BLINES_CHANGE, validBlinesAmount, changeBlines, ensureItem, addItem };
