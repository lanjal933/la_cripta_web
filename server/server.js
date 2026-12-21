require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const prisma = require('./lib/prisma');

const REQUIRED_ENV = ['DATABASE_URL', 'JWT_SECRET'];
const missing = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Faltan variables de entorno: ${missing.join(', ')}`);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET debe tener al menos 32 caracteres.');
  process.exit(1);
}

// Orígenes permitidos: FRONTEND_URL admite varios separados por coma.
const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:8080')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.push('http://localhost:3000', 'http://127.0.0.1:8080', 'http://localhost:5500', 'http://127.0.0.1:5500');
}
const corsOrigin = (origin, cb) => {
  // Sin Origin: curl, el bot, health checks. La auth la cubre el JWT.
  if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
  cb(new Error('Origin not allowed by CORS'));
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: allowedOrigins, methods: ['GET', 'POST', 'PUT', 'DELETE'] }
});

app.set('trust proxy', 1); // Render está detrás de un proxy
app.use(helmet());
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '100kb' }));

// Límite general y uno más estricto para autenticación
// El bot (clave válida) no cuenta para el límite: concentra el tráfico de todo el server de Discord.
const { validBotKey } = require('./middleware/auth');
app.use('/api', rateLimit({
  windowMs: 60 * 1000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false,
  skip: (req) => validBotKey(req.header('X-Bot-Key'))
}));
app.use(
  ['/api/auth/login-email', '/api/auth/register-email', '/api/auth/discord', '/api/auth/verify-email',
   '/api/auth/resend-verification', '/api/auth/forgot-password', '/api/auth/reset-password'],
  rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false })
);

app.set('io', io);

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/matchmaking', require('./routes/matchmaking'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/characters', require('./routes/characters'));
app.use('/api/expeditions', require('./routes/expeditions'));
app.use('/api/loot', require('./routes/loot'));
app.use('/api/chests', require('./routes/chests'));
const { requireSeasonStarted } = require('./lib/season');
// Temporada 1: antes de la fecha de lanzamiento estas rutas responden 404
app.use('/api/bot/t1', requireSeasonStarted, require('./routes/season1Bot'));
app.use('/api/t1/guilds', requireSeasonStarted, require('./routes/guilds'));
app.use('/api/t1', requireSeasonStarted, require('./routes/season1'));
app.use('/api/bot', require('./routes/bot'));
app.use('/api/economy', require('./routes/economy'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/public', require('./routes/public'));
app.use('/api/market', require('./routes/market'));
app.use('/api/npcs', require('./routes/npcs'));
app.use('/api/books', require('./routes/books'));
app.use('/api/campaigns', require('./routes/campaigns'));

// Socket.IO connection handling
// Mesa virtual: sockets autenticados con el JWT, sala por usuario y por campaña
require('./routes/campaigns').attachSockets(io);

io.on('connection', (socket) => {
  socket.on('join-matchmaking', () => socket.join('matchmaking'));
  socket.on('leave-matchmaking', () => socket.leave('matchmaking'));
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Error handling: no filtrar detalles internos al cliente
app.use((err, req, res, next) => {
  if (err.message === 'Origin not allowed by CORS') {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  // Errores del cliente ya tipados (JSON malformado, body demasiado grande…)
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: err.expose ? err.message : 'Bad request' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong!' });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  // Primer arranque: si el Mercado no tiene catálogo, se carga desde data/market-seed.json
  require('./lib/marketSeed').seedMarketIfEmpty(prisma)
    .then((counts) => counts && console.log('Mercado: catálogo cargado', JSON.stringify(counts)))
    .catch((e) => console.error('Mercado: no se pudo cargar el catálogo:', e.message));
});

process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
});
