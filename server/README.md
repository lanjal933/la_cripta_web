# La Cripta / Cripta20 — Backend

Node.js + Express + Prisma (PostgreSQL) + Socket.IO. Es la fuente de verdad única para web, bot y VTT.

## Instalación local

```bash
npm install
cp .env.example .env        # completar valores (ver abajo)
npx prisma generate
npx prisma db push          # crea las tablas en tu Postgres
npm run dev
```

Servidor en `http://localhost:3000`.

### Variables de entorno

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Postgres. En Render, la *Internal Database URL*. |
| `JWT_SECRET` | ≥ 32 caracteres. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `FRONTEND_URL` | Orígenes permitidos por CORS, separados por coma. |
| `FRONTEND_REDIRECT_URL` | Página a la que vuelve el usuario tras loguearse (por defecto `FRONTEND_URL/index.html`). |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | Developer Portal → tu app → OAuth2. |
| `DISCORD_REDIRECT_URI` | Debe estar registrada en el Developer Portal. Local: `http://localhost:3000/api/auth/discord/callback`. |
| `ADMIN_DISCORD_IDS` | IDs de Discord que reciben rol `ADMIN` al iniciar sesión. |

### Configurar Discord OAuth2

1. https://discord.com/developers/applications → tu aplicación (puede ser la del bot).
2. OAuth2 → *Redirects* → agregar el valor de `DISCORD_REDIRECT_URI`.
3. Copiar *Client ID* y *Client Secret* al `.env`.

## Despliegue en Render

- **Web Service**: Root `server`, Build `npm install && npx prisma generate && npx prisma db push`, Start `node server.js`.
- **PostgreSQL**: crear instancia y usar su URL en `DATABASE_URL`.
- Cargar el resto de variables de la tabla anterior con `NODE_ENV=production`.

## Seguridad incluida

- Login con Discord OAuth2 (con `state` anti-CSRF). El token vuelve al front en el hash de la URL.
- JWT con revocación: `POST /logout` o un cambio de rol invalidan todas las sesiones del usuario.
- Roles `PLAYER` / `DM` / `ADMIN` validados en el backend (`requireRole`, `isOwnerOr`).
- `AuditLog` de solo anexado (`lib/audit.js`), pensado para usarse dentro de transacciones.
- `helmet`, CORS restringido, límite de pedidos (120/min general, 30/15 min en login) y body máx. 100 KB.

## API

### Autenticación
- `GET  /api/auth/discord` — inicia el login con Discord
- `GET  /api/auth/discord/callback` — callback de Discord
- `POST /api/auth/register-email` / `POST /api/auth/login-email`
- `GET  /api/auth/me` — usuario actual (incluye `role`)
- `PUT  /api/auth/profile` — `{ username }`
- `PUT  /api/auth/settings` — solo campos permitidos
- `POST /api/auth/logout` — cierra sesión en todos los dispositivos

### Administración (rol ADMIN)
- `GET /api/admin/users?q=` — buscar usuarios
- `PUT /api/admin/users/:id/role` — `{ role, reason }` (motivo obligatorio, auditado)
- `GET /api/admin/audit?entityType=&entityId=&actorId=&action=&limit=`

### Personajes
`:ref` acepta el id interno o el DNI Cripta (`CR-XXXXXX`).

- `GET  /api/characters` — mis personajes (`?mode=&status=`; oculta archivados por defecto)
- `POST /api/characters` — crear `{ mode: CRIPTA|LIBRE, name, race, class, background, portrait, sheet }`. CRIPTA arranca en nivel 1 con billetera en 0.
- `GET  /api/characters/:ref` — ver (dueño o DM+); incluye `editable` con los campos permitidos
- `PATCH /api/characters/:ref` — editar según reglas; un admin corrigiendo ficha ajena manda `reason`
- `POST /api/characters/:ref/{submit|withdraw|approve|reject|suspend|reactivate|archive|unarchive}` — `{ reason }` cuando aplica
- `POST /api/characters/:ref/copy` — copia SIN_APROBAR, sin inventario ni blines
- `GET  /api/characters/:ref/versions` · `POST /api/characters/:ref/versions/:n/restore`
- `POST /api/characters/:ref/xp` (DM+) — `{ amount, reason, sessionRef?, idempotencyKey? }`
- `GET  /api/characters/review/pending` (DM+) — cola de aprobación

| Modo / estado | Qué puede editar el dueño |
|---|---|
| LIBRE | Todo, incluidos nivel y XP |
| CRIPTA borrador / sin aprobar | Ficha completa, nunca nivel ni XP |
| CRIPTA pendiente / suspendido | Nada |
| CRIPTA aprobado | Solo retrato y `sheet.narrative` |

Reglas en `lib/characterRules.js`, cubiertas por `npm test`.

### Matchmaking
- `POST /api/matchmaking/search`, `DELETE /api/matchmaking/search`
- `GET /api/matchmaking/my-search`, `GET /api/matchmaking/active`
- `POST /api/matchmaking/check-matches`

### Usuarios
- `GET /api/users/notifications`
- `PUT /api/users/notifications/:id/read`
- `DELETE /api/users/notifications/:id`

## Modelo de datos (Fase 0)

`User` (roles, tokenVersion), `Character` (modo CRIPTA/LIBRE/CAMPANA, estados, DNI corto, procedencia de copias), `CharacterVersion`, `Item`, `InventoryEntry` (contenedores anidados, origen), `Wallet` + `Transaction` (blines, `idempotencyKey` contra duplicados), `AuditLog`, `MatchmakingSearch`, `Notification`.
