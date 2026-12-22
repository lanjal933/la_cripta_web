# Temporada 1 "La Plaga Mortífera": plan de base de datos y despliegue

**Lanzamiento: 03/01/2027 00:00 (hora Argentina, UTC-3). No se despliega nada antes.**
Fuente: "Cripta Servidor | Ideas Temporada 1". Estado: solo diseño. Nada aplicado en Supabase, Render ni `schema.prisma`.

## 1. Reglas de seguridad de la fecha
1. **Nada de esto toca producción hasta el día del lanzamiento.** El borrador SQL vive en `docs/temporada-1/` y NO está en `server/prisma/`: el build de Render corre `prisma db push`, y cualquier modelo nuevo en `schema.prisma` se aplicaría solo en el próximo deploy.
2. **Puerta de fecha en el servidor.** Todo endpoint nuevo comprueba `now() >= Season.startsAt` (la fila `t1-plaga-mortifera` ya trae `2027-01-03T00:00:00-03:00`). El front y el bot nunca deciden la fecha. Antes de esa hora, esos endpoints devuelven 404.
3. **Orden recomendado**: el esquema (tablas vacías, con RLS) puede aplicarse unos días antes en Supabase sin riesgo, porque sin código que lo use no cambia nada visible. El **código** (rutas, comandos del bot, páginas) se mergea a `main` recién el 03/01, con la puerta de fecha como segundo seguro. Esto lo decidís vos.

## 2. Qué cubre el borrador SQL (`migracion-borrador.sql`)
| Módulo del documento | Tablas |
|---|---|
| Temporada y lore | `Season` (+ columnas `seasonId`, `isSeasonal` en `Expedition`) |
| Facciones y reputación | `Faction`, `FactionLevel`, `FactionMembership`, `ReputationEvent`; `Expedition.factionId` marca misiones de facción |
| Gremios | `Guild`, `GuildMember`, `GuildPayment`, `GuildThread` (foro); `Expedition.guildId` para partidas gremiales |
| Propiedades (hogares y talleres) | `Property`, `PropertyTier` (precios editables), `PropertyBuff` |
| Escondites H.O. | `Hideout`, `HideoutTier`, `HideoutStorage`, `HideoutProduction`, `HideoutUnit` |
| Guerras gremiales | `GuildWar` (con semilla de dados y registro privado sala por sala) |
| Mercado vivo | `CityTrade`, `MarketPrice` |
| Fabricación | `Material`, `Recipe`, `RecipeIngredient`, `CraftJob` |

Garantías que da la base y no depende del código:
- Un personaje solo en **una facción activa** y **un gremio** (índices únicos).
- Un cuadro del mapa, un H.O.; una casa por cuadro de ciudad.
- Idempotencia en pagos, reputación y fabricación (`idempotencyKey` único), igual que la economía actual.
- Una producción de H.O. por semana (`UNIQUE hideoutId, weekKey`).
- **RLS activado y permisos de `anon`/`authenticated` revocados en las 24 tablas nuevas.** Prisma entra como dueño y no se afecta.

Las **guerras sin DM** se resuelven en el backend dentro de una transacción, con semilla guardada en `GuildWar.seed`: cualquier resultado se puede reproducir y auditar. Pagos mensuales (hogares, talleres, cuotas de gremio) se cobran con una tarea programada que pregunta por el bot antes de renovar.

## 3. Lo que NO cambia
Login, personajes, economía actual y expediciones siguen igual; solo se agregan columnas opcionales a `Expedition`. El dinero sigue siendo el de `Wallet` por personaje, y todo cobro nuevo debe registrar una `Transaction` (hay que sumar tipos como `GUILD`, `PROPERTY`, `CRAFT` al enum `TransactionType`, o usar `reason`).

## 4. Dudas resueltas (17/12/2026) y cómo quedaron
| Duda | Resolución | En la base |
|---|---|---|
| Tamaño de gremio | 20 miembros | `Guild.maxMembers = 20` (CHECK) |
| Protección 65% | La da la Bóveda Reforzada como habitación | Se guarda en `Property.rooms`; la protección base de cada nivel sigue en `PropertyTier` (40/5/5/5) y la bóveda se aplica en el backend |
| Tipos de propiedad | Hogares, Talleres y H.O. | `Property.kind` = HOME \| WORKSHOP; H.O. en `Hideout` |
| Almacén del H.O. | Error de tipeo: debe crecer por nivel | Propuse 20/30/40/50/**60**/**70** (los dos últimos son míos, a confirmar) |
| Nivel 6 del H.O. | 2 patrons de plan Esmeralda o superior en el gremio suben el nivel; máximo 6 | `HideoutTier.requiredPatrons=2`; 40 blines a todos + 20 por patron extra |
| Mundo y fecha | Expencior; lanzamiento 3/1/2027 (el ataque es el 3/1/227 en el mundo) | `Season.lore` |
| Mercado Negro | Se saca | Sin tabla; descuento del 5% eliminado de los talleres |

**Pendientes: confirmados por el dueño (17/12/2026)**
1. Salas del H.O.: 2 (N1-2), 3 (N3-4), 4 (N5), 5 (N6).
2. Precios del H.O. cargados tal cual del documento.
3. "Esmeralda" = plan más alto del Panteón (`region`, rango 3).
4. Si el gremio queda sin 2 patrons activos, baja a nivel 5 sin perder lo guardado.
5. Almacén del H.O.: 20/30/40/50/60/70.

Diseño cerrado. Falta solo probar el SQL en una rama de Supabase (requiere OK por costo) y escribir el código en una rama aparte.

## 5. Plan de trabajo hasta el 03/01/2027
1. Confirmar los pendientes de la sección 4 (vos).
2. Crear el proyecto Supabase dedicado y mover la base actual (ver `INFORME-CRIPTA.md` §6). Requiere tu OK por el costo.
3. Aplicar el esquema de esta temporada en una **rama de Supabase** (rama de base de datos, aislada de producción) y probarlo con datos de prueba.
4. Escribir endpoints y comandos del bot detrás de la puerta de fecha, en una rama de git aparte (no en `main`).
5. Pruebas de las reglas críticas: guerras (con semilla fija), cobros mensuales, reputación idempotente.
6. 03/01/2027: merge a `main`, deploy de API y bot, verificar `/health`, abrir la temporada.

## 6. Estado del proyecto Supabase (17/12/2026)
- Proyecto de la cuenta **Yunque** (org `yunquie-tech's Org`), id `fccixjbftjziahdknoka`, región us-east-1, Postgres 17. Estaba vacío y no tiene costo nuevo.
- Cargado: esquema actual (44 tablas) + Temporada 1 (24 tablas), 68 en total, todas con RLS y sin acceso para `anon`/`authenticated`. El SQL borrador se validó aplicándolo ahí sin errores.
- **Sin datos reales todavía**: la base de Render no se migró y ninguna app apunta a este proyecto. Producción no cambió.
- Advisors de seguridad: solo el aviso informativo "RLS sin políticas" en las 68 tablas, que es lo buscado (el backend entra por Prisma con el rol dueño).
- Pendiente: pasar `DATABASE_URL`/`DIRECT_URL` del backend a este proyecto (el día del corte), migrar datos con `pg_dump`, y recordar que `prisma db push` no debe correr contra esta base: el esquema Prisma no incluye las tablas de la temporada hasta el 03/01.
