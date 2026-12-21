# Gremios (Temporada 1)

Código: `server/lib/guilds.js` (reglas), `server/lib/guildService.js` (base de datos), `server/routes/guilds.js` (`/api/t1/guilds`, detrás de la fecha), datos en `server/data/season1/guilds.json`, página `pages/gremios.html`. SQL sin aplicar: `docs/temporada-1/migracion-gremios.sql`. Tests: `server/test/guilds.test.js`.

## Lo pedido
- **Crear** cuesta 1000 PO (se toma 1 PO = 1 Blin) y lo paga un personaje a elección.
- **Líder y colíder** se eligen al fundar. Uno tiene que ser de tu cuenta; si el otro es de otra cuenta le llega una invitación (7 días).
- **Bandera**: diseño (7), emblema (18) y de 2 a 4 colores. El primer cambio es gratis, los siguientes cuestan 100 de la bóveda.
- **Miembros**: hasta 20, por invitación (id o DNI `CR-XXXXXX`). Se puede echar, irse, pasar el liderazgo y nombrar colíder.
- **H.O.** en un cuadro libre del mapa (A-J × 1-15, el de "Cuadrillas"): el mar y los cuadros de las ciudades están bloqueados, y un cuadro solo lo ocupa un gremio.
- **Secreto**: el H.O. no se muestra a nadie hasta el **nivel 5**. Antes solo lo ve su propio gremio. Un H.O. oculto tampoco se puede atacar.
- **Guerra**: con H.O. nivel 2+ y 3+ miembros, el líder o colíder ataca a un H.O. a la vista (nivel 5+), 1 a 10 participantes, una guerra por semana. Se resuelve sola con semilla guardada (repetible). El defensor queda 72 h protegido; nadie pierde el H.O.

## Niveles del H.O. (del documento de diseño)
Precios: nivel 1 = 2000, 2 = 500, 3 = 1000, 4 = 1500, 5 = 2000, salen de la bóveda del gremio (se llena con aportes). El nivel 6 no se compra: lo abren 2 miembros con plan Esmeralda o superior; si dejan de estar vuelve a 5.

## Propuestas mías (confirmar)
- 1 PO = 1 Blin.
- Cuadros de mar y de ciudades (`guilds.json` → `map`): sacados a ojo del dibujo, corregir a mano.
- Cuenta de la guerra: poder = 20 + 10 × nivel por participante contra 150 × nivel del H.O. + unidades, tres rondas con ±20 %. Botín 10 % de la bóveda del defensor (tope 500).
- Escudo de 72 h, vencimiento de invitaciones y costo de cambiar la bandera.

## Falta
- Comandos del bot y avisos a Discord.
- Producción semanal, tropas y trampas del H.O. (las tablas existen, no hay lógica).
- Cuota mensual de miembros (`paidUntil`) y bono de nivel 6 (`level6Bonus` está calculado, no se cobra).
- Portar todo a `backend_repo` antes de desplegar.
