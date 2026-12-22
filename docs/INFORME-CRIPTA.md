# Informe de La Cripta: web, backend y bot (17/12/2026)

## 1. Qué es
Comunidad de D&D 5e (2014) en formato West Marches: un mundo persistente compartido entre muchas mesas. Tres piezas, una sola fuente de verdad (el backend):

| Pieza | Tecnología | Dónde vive |
|---|---|---|
| **Web** (portal) | HTML estático + Tailwind CDN + JS vanilla (34 páginas) | GitHub Pages (`lanjal933.github.io/la_cripta_web`) |
| **Backend / API** | Node + Express + Prisma + Socket.IO, 20 archivos de rutas, ~9.300 líneas | Render (Web Service) |
| **Base de datos** | PostgreSQL, 44 modelos Prisma | Render PostgreSQL |
| **Bot de Discord** | Python, discord.py 2.7, ~7.600 líneas, ~42 comandos slash | Otro Render (Worker, rama `main`) |

El bot **no guarda el estado del juego**: habla con la API con `X-Bot-Key` + `X-Discord-User`, y los permisos salen del rol en la base, no de Discord.

## 2. Funciones de la web
- **Acceso**: login con Discord OAuth2 (con `state`), registro/login por email con verificación, JWT con revocación (cerrar sesión o cambiar rol invalida todo).
- **Personajes**: asistente de creación (raza, clase, trasfondo, idiomas, equipo), importación desde PDF de Nivel20, ficha completa con reglas SRD, multiclase, versiones con restauración, estados (borrador → pendiente → aprobado / suspendido / archivado), DNI Cripta (`CR-XXXXXX`), modo CRIPTA (validado) y LIBRE.
- **Mundo (se desbloquea con personaje aprobado)**: mapa, ciudades, facciones, lore, ubicaciones, NPCs, eventos, libros.
- **Economía**: blines, Market con 177 objetos (compra transaccional e idempotente), cofres, loot semanal con tiradas, trabajos, planes del Panteón (Plateado US$3, Dorado US$4, Esmeralda US$4,99).
- **Expediciones**: crear, inscribir, cerrar con recompensas, XP, listas de espera, asistencia.
- **Campañas / mesa (VTT en construcción)**: campañas, miembros e invitaciones, combate por turnos, criaturas con versiones, diario, tiradas de dados, rasgos, notas del DM, perfil de DM y beneficios.
- **Aventuras y minijuegos**: editor y reproductor de aventuras, minijuego de contrahechizo, combate.
- **Admin**: aprobaciones, gestión de roles (con motivo obligatorio), contenido, auditoría append-only.
- **Legal**: privacidad, términos, licencias.

## 3. Funciones del bot (comandos)
- **Personajes**: `/registrar_pj`, `/editar_pj`, `/ver_pj`, `/aprobar_pj`, `/verificar_personaje`, `/inventario`, `/empezar`.
- **Expediciones**: `/expediciones`, `/expedicion_crear|editar|estado|finalizar|inscripcion`, `/revision_iniciada|terminada`, `/sesion`.
- **Matchmaking / LFG**: `/buscar_partida`, `/sacar_de_busqueda`, `/panel_busqueda`.
- **Economía**: `/dar_blines`, `/quitar_blines`, `/dar_xp`, `/quitar_xp`, `/trabajar`, `/reclamar_trabajo`, `/cofre`, `/baul_booster`, `/loot_semanal`, `/retirar_item`, `/abrir_mi_boveda`, `/tirar`.
- **DM**: `/registrar_dm`, `/perfil_dm`, `/tienda_dm`, `/dar_pddm`, `/canjear_pddm_blines|recompensa`, `/retirar_pddm`.
- **Comunidad**: `/campanas`, `/libro`, `/titulo_panteon`, `/promocion`, `/ayuda`, `/sincronizar_rangos`, bienvenida y rangos automáticos.

## 4. Datos que hoy NO están en la base principal
1. **Estado del bot en SQLite**: `matchmaking.db` (94 KB), `lfg.db`, `mesa.db`, más `recompensas` (SQLite local con `reward`, `mark`, `chestlog`, `lobby`). En Render se pierden si el disco no es persistente.
2. **Mundo del bot en JSON** (`data/world`, `grupos.json`, `sesiones.json`, `items.json`).
3. **Contenido de la web en archivos** (`content/`, `pages/`, `images/` con ~2.000 imágenes): público y sin control de acceso. El gating del mundo es solo del lado del cliente (lo aceptado en PRODUCT.md).

## 5. Seguridad: estado actual
Bien resuelto: OAuth con `state`, JWT revocable, roles validados en backend, auditoría append-only, `helmet`, CORS restringido, rate limit (120/min; 30/15 min en login), body máx. 100 KB, idempotencia en economía, `.env` ignorado por git.

Puntos a mejorar:
- **Contenido "privado" público**: las páginas de mundo y las imágenes se pueden bajar sin cuenta.
- **Token en el hash de la URL** tras el login: aceptable, pero queda en el historial.
- **Estado del bot en SQLite/JSON** sin respaldo ni transacciones compartidas con la web.
- **Una sola clave compartida** (`BOT_API_KEY`) para el bot: si se filtra, hay acceso total de bot. Conviene poder rotarla sin cortar el servicio.
- **Sin RLS**: hoy no importa (solo Prisma toca la base), pero en Supabase las tablas quedan expuestas por la Data API si no se activa RLS.
- **Backups**: depende del plan de Render.

## 6. Plan de despliegue en Supabase
Buena noticia: **ya es PostgreSQL + Prisma**, así que la migración es de datos, no de código.

### Qué trae Supabase y para qué lo usaríamos
| Pieza de Supabase | Uso |
|---|---|
| Postgres administrado + backups (PITR en planes de pago) | Reemplaza Render PostgreSQL |
| RLS | Defensa en profundidad: aunque se filtre una clave pública, no se lee nada |
| Storage (buckets privados + URLs firmadas) | Mundo/lore/mapas solo para personajes aprobados, retratos, adjuntos |
| Auth (opcional) | **No lo migramos ahora**: el login Discord/JWT propio ya funciona y migrarlo rompe sesiones |
| Realtime (opcional) | Candidato para la mesa/VTT en lugar de Socket.IO, más adelante |

### Principios de seguridad
1. **El backend sigue siendo el único que habla con la base** (Prisma con el rol `postgres` por el pooler). La web y el bot nunca reciben claves de la base.
2. **RLS activado en las 44 tablas, sin políticas para `anon` ni `authenticated`** (denegar todo). Prisma conecta como dueño y no se ve afectado; la Data API queda inútil para un atacante. Se revoca además `USAGE` sobre `public` a `anon`/`authenticated`.
3. **Dos URLs**: `DATABASE_URL` (pooler transaccional, puerto 6543, `?pgbouncer=true`) para la app y `DIRECT_URL` (puerto 5432) solo para migraciones. Se agrega `directUrl` al `schema.prisma`.
4. **Migraciones versionadas** (`prisma migrate`) en lugar de `db push` en producción.
5. **Storage privado**: buckets sin acceso público; el backend emite URLs firmadas de corta duración tras comprobar el personaje aprobado.
6. **Secretos** solo en variables de entorno de Render; se rotan `JWT_SECRET` y `BOT_API_KEY` tras la migración.
7. **Región** `sa-east-1` (São Paulo) por latencia con Argentina, salvo que el costo lo desaconseje.

### Pasos
1. Crear proyecto Supabase dedicado (hoy hay dos: *Lirium* y *Crysantem_Website*, que no se tocan).
2. Aplicar el esquema con migración Prisma + script SQL de RLS.
3. Volcado de la base de Render (`pg_dump`) y carga en Supabase en una ventana corta de mantenimiento.
4. Cambiar `DATABASE_URL`/`DIRECT_URL` en el Render de la API, redeploy y verificar `/health`.
5. Pasar el estado del bot (SQLite/JSON) a tablas nuevas y exponerlo vía API (así el bot queda sin estado propio).
6. Crear buckets y mover el contenido protegido del mundo.
7. Activar backups/PITR y los avisos de Advisors (seguridad y rendimiento).

### Para soportar la actualización nueva
Pasame la idea y la traduzco a: modelos Prisma nuevos, migración, tablas con RLS, buckets y endpoints. Todo lo nuevo nace con RLS activo y con índices en las columnas de consulta.

## 7. Qué necesito de vos
1. **La idea de la actualización** (qué contenido/funciones nuevas).
2. **OK para crear un proyecto Supabase nuevo** (tiene costo mensual; te muestro el monto antes de crearlo) o decirme si preferís usar uno existente.
3. **Ventana de mantenimiento** aceptable para el corte de base (unos minutos).
