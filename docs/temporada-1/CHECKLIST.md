# Checklist de la Primera Tanda (20/12/2026)

Estado: código hecho en la rama `temporada-1` (web: `web_cripta_t1`, bot: `Bot_Cat`). **Nada publicado.** 251 tests del servidor en verde.
Leyenda: ✅ hecho y probado con tests · 🟡 hecho pero sin probar contra la base real/Discord · ❌ falta

## Crafteo
- ✅ 4 tipos × 8 materias primas con su rareza (32)
- ✅ Taller General: 20 % del valor, descuento marcado en rojo (facción; Hogares = 0 por ahora)
- 🟡 Página Crafteos dentro de Mercado: grilla, saquito, recetas con buscador (probada con API simulada)
- 🟡 `/ver_inventario_materiales`
- 🟡 `/buscar_componentes_mision` (máx. 8 h, 50 % nada / 50 % ítem, máx. 5 por sesión, aprobación del DM + hilo del mercader)
- ❌ Que los DM puedan dar materiales y artefactos con `/dar_item` y `/massdar_item` (hoy esos comandos, en `backend_repo`, son de objetos del Mercado)
- ❌ Actividades: botón con horas (1 a 8), probabilidad de robo, aviso de 10 minutos al rol 1583752837064564837, elegir blines o materiales

## Facciones
- ✅ Afiliarse desde nivel 3, facción de ciudad o privada, PF al azar por partida (10 000 en 20–40 partidas)
- ✅ Recompensa cada 500 PF (menor) y cada 1000 PF (3 opciones, escalando), 20 niveles por facción
- ✅ Ventajas: descuento de crafteo y venta más cara según especialidad
- 🟡 Sección Facciones dentro de La Cripta
- 🟡 Los PF se suman al cerrar una expedición (`routes/expeditions.js`)
- ❌ Los textos y premios finales de cada facción: "el archivo aparte" se cargó como borrador, hay que revisarlos

## Mercado
- ✅ `/dar_blines` y `/dar_item` (con destinatario DM que elimina el ítem)
- ✅ Tragaperras de blines (botón en el canal de blines)
- ✅ Venta a facciones: 30 % a -5 %, arancel 50–200 si no es tu facción
- ✅ Mercado vivo semanal ±20 % (azar, compras, ventas, cofres)
- ✅ Pociones nuevas, Ziidov fuera, cofres = tienda
- ❌ Cron semanal del mercado vivo en Render (no lo creé)
- ❌ Baratijas mágicas nuevas: el Excel venía vacío
- ❌ "Mejora de CEO": el PDF no la define

## Lore
- 🟡 Sección Resumen en La Cripta
- (Lore por nivel del PJ: el PDF lo deja para después)

## Extra que se pidió después
- 🟡 Gremios (crear con 1000, líder/colíder, bandera, miembros, guerra, H.O. visible desde nivel 5)
- 🟡 Mapa de Hogares y Talleres (no publicado)
- ❌ De los gremios: comandos del bot, producción semanal del H.O., cuotas mensuales

## Para poder mandarlo (nada de esto está hecho)
1. Portar todo a `backend_repo` (`benjaroccoar-tech/backend`): es lo que se despliega, no `Bot_Cat` ni `web_cripta/server`.
2. Aplicar en la base: `migracion-tanda-1.sql`, `migracion-gremios.sql` y el SQL de hogares; luego `prisma generate`.
3. Correr `seed-temporada-1.js --apply`.
4. Probar una vez de punta a punta contra una base real (hoy solo hay tests con datos simulados).
5. Resincronizar Render → Supabase y cambiar la clave de la base de Render.
