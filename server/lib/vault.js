// Bóveda de blines y llaves. Siempre dentro de una transacción de Prisma (`tx`).
const { audit } = require('./audit');
const { HttpError } = require('./httpError');
const { changeBlines } = require('./economy');

const walletOf = async (tx, characterId) =>
  (await tx.wallet.findUnique({ where: { characterId } })) || tx.wallet.create({ data: { characterId } });

/** Suma blines a la bóveda (no a la cartera). */
async function depositVault(tx, { characterId, amount, reason, actorId = null, source = 'BOT', sessionRef = null }) {
  if (!Number.isInteger(amount) || amount <= 0) throw new HttpError(400, 'Monto inválido para la bóveda');
  const w = await walletOf(tx, characterId);
  const u = await tx.wallet.update({ where: { id: w.id }, data: { vault: { increment: amount } } });
  await audit({
    actorId, action: 'vault.deposit', entityType: 'Wallet', entityId: w.id, source,
    before: { vault: u.vault - amount }, after: { vault: u.vault }, reason, sessionRef
  }, tx);
  return u.vault;
}

/** Suma llaves de bóveda. */
async function grantKeys(tx, { characterId, count, reason, actorId = null, source = 'BOT', sessionRef = null }) {
  if (!Number.isInteger(count) || count <= 0) throw new HttpError(400, 'Cantidad de llaves inválida');
  const w = await walletOf(tx, characterId);
  const u = await tx.wallet.update({ where: { id: w.id }, data: { vaultKeys: { increment: count } } });
  await audit({
    actorId, action: 'vault.keys', entityType: 'Wallet', entityId: w.id, source,
    before: { vaultKeys: u.vaultKeys - count }, after: { vaultKeys: u.vaultKeys }, reason, sessionRef
  }, tx);
  return u.vaultKeys;
}

/** Gasta 1 llave y pasa TODA la bóveda a la cartera. */
async function openVault(tx, { characterId, actorId, source = 'BOT' }) {
  const w = await walletOf(tx, characterId);
  if (w.vaultKeys < 1) throw new HttpError(409, 'No tenés llaves de bóveda');
  if (w.vault < 1) throw new HttpError(409, 'La bóveda está vacía: no gastaste la llave');
  // Optimista: si cambió la bóveda entre la lectura y la escritura, no pisa nada.
  const r = await tx.wallet.updateMany({
    where: { id: w.id, vault: w.vault, vaultKeys: { gte: 1 } },
    data: { vault: 0, vaultKeys: { decrement: 1 } }
  });
  if (r.count === 0) throw new HttpError(409, 'La bóveda cambió mientras la abrías, probá de nuevo');
  const moved = await changeBlines(tx, {
    characterId, amount: w.vault, type: 'VAULT_OPEN', reason: 'Apertura de bóveda', actorId, source
  });
  await audit({
    actorId, action: 'vault.open', entityType: 'Wallet', entityId: w.id, source,
    before: { vault: w.vault, vaultKeys: w.vaultKeys }, after: { vault: 0, vaultKeys: w.vaultKeys - 1, balance: moved.balance }
  }, tx);
  return { moved: w.vault, balance: moved.balance, keysLeft: w.vaultKeys - 1 };
}

module.exports = { walletOf, depositVault, grantKeys, openVault };
