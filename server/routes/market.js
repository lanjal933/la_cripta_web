const express = require('express');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { HttpError } = require('../lib/httpError');
const { auth } = require('../middleware/auth');
const { changeBlines } = require('../lib/economy');

const router = express.Router();

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
    if (e?.code === 'P2002') return res.status(409).json({ error: 'Esa compra ya se hizo', duplicate: true });
    next(e);
  }
};

const CATEGORIES = [
  { id: 'servicios', name: 'Servicios de ciudad' },
  { id: 'armas', name: 'Armas' },
  { id: 'armaduras', name: 'Armaduras' },
  { id: 'objetos', name: 'Objetos mundanos' },
  { id: 'baratijas', name: 'Baratijas mágicas' },
  { id: 'monturas', name: 'Monturas y vehículos' }
];

const MAX_QTY = 20;

// Catálogo
router.get('/', handle(async (req, res) => {
  const items = await prisma.item.findMany({
    where: { forSale: true, active: true },
    select: { slug: true, name: true, description: true, value: true, weight: true, kind: true, shopCategory: true, shopSubcategory: true, properties: true },
    orderBy: [{ shopCategory: 'asc' }, { value: 'asc' }]
  });
  res.set('Cache-Control', 'public, max-age=60');
  res.json({
    categories: CATEGORIES,
    items: items.map(({ properties, ...i }) => ({
      ...i, price: i.value, weight: Number(i.weight), value: undefined,
      hasFicha: !!properties?.ficha, actions: properties?.ficha?.accionesPorTurno ?? null,
      // Mercado vivo: cuánto cambió el valor la última vez (en %) y el valor base del catálogo; null si nunca se movió.
      trend: properties?.lastChangePct ?? null, basePrice: properties?.baseValue ?? null
    }))
  });
}));

/**
 * Comprar con un personaje Cripta aprobado propio.
 * body: { characterId, slug, quantity?, idempotencyKey? }
 * Descuenta los blines y agrega el objeto al inventario en una sola transacción.
 */
router.post('/buy', auth, handle(async (req, res) => {
  const { characterId, slug, idempotencyKey } = req.body || {};
  const quantity = req.body?.quantity ?? 1;
  if (typeof characterId !== 'string' || typeof slug !== 'string') throw new HttpError(400, 'Elegí personaje y objeto');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY) throw new HttpError(400, `Cantidad entre 1 y ${MAX_QTY}`);
  if (idempotencyKey !== undefined && !(typeof idempotencyKey === 'string' && idempotencyKey.length <= 128)) {
    throw new HttpError(400, 'idempotencyKey inválida');
  }

  const [c, item] = await Promise.all([
    prisma.character.findUnique({ where: { id: characterId } }),
    prisma.item.findUnique({ where: { slug } })
  ]);
  if (!c || c.ownerId !== req.user.id) throw new HttpError(404, 'Personaje no encontrado');
  if (c.mode !== 'CRIPTA' || c.status !== 'APROBADO') throw new HttpError(409, 'Solo los personajes Cripta aprobados compran con blines');
  if (!item || !item.forSale || !item.active) throw new HttpError(404, 'Ese objeto no está a la venta');

  const total = item.value * quantity;
  const source = req.source || 'WEB';
  const reason = `Compra en el Mercado: ${item.name}${quantity > 1 ? ` ×${quantity}` : ''}`;

  const result = await prisma.$transaction(async (tx) => {
    const { balance } = await changeBlines(tx, {
      characterId: c.id, amount: -total, type: 'PURCHASE', reason, actorId: req.user.id, source,
      idempotencyKey: idempotencyKey ? `buy:${req.user.id}:${idempotencyKey}` : null
    });
    if (item.kind !== 'service') {
      const existing = await tx.inventoryEntry.findFirst({ where: { characterId: c.id, itemId: item.id, containerId: null, equipped: false } });
      if (existing) await tx.inventoryEntry.update({ where: { id: existing.id }, data: { quantity: { increment: quantity } } });
      else await tx.inventoryEntry.create({ data: { characterId: c.id, itemId: item.id, quantity, origin: 'SHOP' } });
    }
    await audit({
      actorId: req.user.id, action: 'market.buy', entityType: 'Character', entityId: c.id, source,
      after: { item: item.slug, quantity, total, kind: item.kind }, reason
    }, tx);
    return { balance };
  });

  res.json({
    character: { id: c.id, shortId: c.shortId, name: c.name },
    item: { slug: item.slug, name: item.name, kind: item.kind },
    quantity, total, balance: result.balance
  });
}));

module.exports = router;
