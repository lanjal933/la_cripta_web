-- Primera tanda de la Temporada 1: SOLO se corre el día del lanzamiento (no ahora).
-- Dos valores nuevos de enumeración. Es el único cambio de esquema de esta tanda.
alter type "TransactionType" add value if not exists 'CRAFT';
alter type "ItemOrigin" add value if not exists 'CRAFT';
