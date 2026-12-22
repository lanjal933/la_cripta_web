# Mercado · Temporada 1

Rama `temporada-1`. Nada de esto está publicado: las rutas `/api/t1/*` responden 404 antes del 20/12/2026 y las pociones solo entran a la tienda cuando se corra `seed-temporada-1.js --apply`.

## Qué pide el PDF y dónde está
| Pedido | Estado | Dónde |
|---|---|---|
| Crafteos dentro de Mercado (Taller General, 20 %, descuentos en rojo) | Hecho | `pages/crafteo.html`, `lib/crafting.js`; el Mercado enlaza a Crafteos |
| `/dar_blines` y `/dar_item` (también a un DM para "eliminar" el ítem) | Hecho en API | `POST /api/bot/t1/gift/*`; comandos del bot en la rama `temporada-1` de Bot_Cat |
| Tragaperras de blines | Hecho en API | `POST /api/bot/t1/slots/play` (`lib/slots.js`) |
| Vender a facciones (30 % a -5 %, arancel 50–200 si no es la tuya) | Hecho | `/api/t1/factions/sell`, página Facciones; el Mercado enlaza ahí |
| **Mercado vivo** (±20 % por semana según azar, compras, ventas y cofres) | **Hecho ahora** | `lib/marketLive.js`, `lib/marketWeekly.js`, `scripts/mercado-vivo-semanal.js` |
| **Pociones nuevas** | **Hecho ahora** | `data/season1/potions.json` (11 objetos) |
| **Sacar los Ziidov de la tienda** | **Hecho ahora** | `lib/marketSeed.js` ya no los carga y los oculta si estaban; también salieron de los cofres |
| **Cofres = tienda** | **Hecho ahora** | Las pociones están en `data/loot-items.json` con el mismo nombre → mismo slug |
| Descripciones de todos los objetos | Ya estaban | 174 de 174 objetos tienen descripción |

## Mercado vivo
- Cada semana, `node scripts/mercado-vivo-semanal.js --apply` mueve el valor de cada objeto de la tienda entre -20 % y +20 %.
- Entra la demanda de los últimos 7 días: **compras** (`PURCHASE`), **ventas a facciones** (`SALE`) y **cofres en que apareció** el objeto (`LootRoll`). Más compras → sube; más ventas o más cofres → baja.
- Es idempotente: cada objeto guarda `marketWeek`; correrlo dos veces la misma semana no cambia nada la segunda vez.
- El valor base se guarda la primera vez (`baseValue`) y **nunca se baja de la mitad ni se sube del doble** (PROPUESTA, `tuning.json`).
- La tienda muestra una flecha con el cambio de la semana (rojo = subió, verde = bajó). Las ventas a facciones y el Taller General usan el valor vivo.
- **Falta programarlo**: hay que crear un cron semanal en Render (lunes 03:00 UTC) que corra ese script. No lo creé.

## Pociones (PROPUESTA: precios y efectos del SRD 5.1, 1 PO = 1 Blin)
Curación 50 · Curación mayor 150 · Curación superior 500 · Curación suprema 1500 · Heroísmo 180 · Resistencia 300 · Trepar 75 · Respirar bajo el agua 180 · Aliento ígneo 150 · Fuerza de gigante de las colinas 400 · Antitoxina 50.
Salen en los cofres mediano y grande como una opción más, y en el gigante como cualquier otro objeto. Se cambian en `potions.json`.

## Sigue sin hacerse
- Descuento de Hogares en el crafteo (queda en 0 hasta que existan los hogares, está en `craftDiscountPct`).
- "Mejora de CEO": el PDF no la define.
- Actividades del bot (botón con horas, probabilidad de robo, aviso de 10 minutos). Es del bot, no del servidor.
- El Excel de Baratijas Mágicas venía vacío: no se agregó ninguna baratija nueva.
- Los 3 ids de Discord (canal de materiales, canal de blines y rol de mercader) siguen siendo los del PDF a confirmar.
