const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { signUserToken } = require('../lib/tokens');
const { auth } = require('../middleware/auth');
const { sendVerification, sendPasswordReset } = require('../lib/mailer');

const router = express.Router();

const DISCORD_API = 'https://discord.com/api';
const STATE_COOKIE = 'oauth_state';

// Nunca devolver password ni tokenVersion al cliente.
const PUBLIC_USER_SELECT = {
  id: true,
  discordId: true,
  email: true,
  username: true,
  avatar: true,
  role: true,
  createdAt: true,
  settings: true
};

const adminDiscordIds = () =>
  (process.env.ADMIN_DISCORD_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);

// FRONTEND_URL es solo el origen (CORS). Si el sitio vive bajo una ruta (GitHub Pages:
// https://usuario.github.io/repo), FRONTEND_BASE_URL la incluye y se usa para los links.
const frontBase = () =>
  (process.env.FRONTEND_BASE_URL || process.env.FRONTEND_URL || 'http://localhost:8080').split(',')[0].trim().replace(/\/$/, '');
const frontendRedirect = () =>
  process.env.FRONTEND_REDIRECT_URL || `${frontBase()}/index.html`;

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function safeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function stateCookie(value, maxAgeSec) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${STATE_COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=${maxAgeSec}${secure}`;
}

// ─────────────── Discord OAuth2 ───────────────

// 1) Redirige a Discord con un `state` anti-CSRF guardado en cookie httpOnly.
router.get('/discord', (req, res) => {
  const { DISCORD_CLIENT_ID, DISCORD_REDIRECT_URI } = process.env;
  if (!DISCORD_CLIENT_ID || !DISCORD_REDIRECT_URI) {
    return res.status(503).json({ error: 'Discord login not configured' });
  }
  const state = crypto.randomBytes(24).toString('hex');
  res.setHeader('Set-Cookie', stateCookie(state, 600));
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: DISCORD_REDIRECT_URI,
    response_type: 'code',
    scope: 'identify',
    state,
    prompt: 'none'
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

// 2) Discord vuelve con ?code&state. Validamos, creamos/actualizamos el usuario
//    y redirigimos al front con el JWT en el hash (no queda en logs del server).
router.get('/discord/callback', async (req, res) => {
  const fail = (reason) => res.redirect(`${frontendRedirect()}#auth_error=${encodeURIComponent(reason)}`);
  const { code, state } = req.query;
  const expected = readCookie(req, STATE_COOKIE);
  res.setHeader('Set-Cookie', stateCookie('', 0));

  if (typeof code !== 'string' || !safeEqual(String(state || ''), expected || '')) {
    return fail('invalid_state');
  }

  try {
    const tokenRes = await fetch(`${DISCORD_API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID,
        client_secret: process.env.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: process.env.DISCORD_REDIRECT_URI
      })
    });
    if (!tokenRes.ok) return fail('token_exchange');
    const { access_token } = await tokenRes.json();

    const meRes = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bearer ${access_token}` }
    });
    if (!meRes.ok) return fail('discord_profile');
    const d = await meRes.json();

    const username = d.global_name || d.username;
    const avatar = d.avatar ? `https://cdn.discordapp.com/avatars/${d.id}/${d.avatar}.png` : null;
    const shouldBeAdmin = adminDiscordIds().includes(d.id);

    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { discordId: d.id } });
      if (!existing) {
        const created = await tx.user.create({
          data: {
            discordId: d.id,
            username,
            avatar,
            role: shouldBeAdmin ? 'ADMIN' : 'PLAYER',
            settings: { create: {} }
          }
        });
        await audit({
          actorId: created.id, action: 'user.create', entityType: 'User', entityId: created.id,
          source: 'WEB', after: { discordId: d.id, role: created.role }
        }, tx);
        return created;
      }
      // Solo promovemos por ADMIN_DISCORD_IDS; nunca degradamos automáticamente.
      const promote = shouldBeAdmin && existing.role !== 'ADMIN';
      const updated = await tx.user.update({
        where: { id: existing.id },
        data: { username, avatar, ...(promote ? { role: 'ADMIN' } : {}) }
      });
      if (promote) {
        await audit({
          actorId: null, action: 'user.role.change', entityType: 'User', entityId: existing.id,
          source: 'SYSTEM', before: { role: existing.role }, after: { role: 'ADMIN' },
          reason: 'ADMIN_DISCORD_IDS'
        }, tx);
      }
      return updated;
    });

    res.redirect(`${frontendRedirect()}#token=${signUserToken(user)}`);
  } catch (error) {
    console.error('Discord OAuth error:', error);
    fail('server_error');
  }
});

// ─────────────── Cuentas por correo ───────────────
// Registro con nombre, correo y contraseña. La cuenta no da sesión hasta que la
// persona confirma el correo con el enlace que le llega (Brevo).
// Las respuestas de registro / reenvío / olvido son siempre iguales: no revelan
// si un correo está registrado.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
// Hash de relleno para que "no existe ese correo" tarde lo mismo que "contraseña incorrecta"
const DUMMY_HASH = bcrypt.hashSync('relleno-para-tiempo-constante', 12);

// Correos que reciben rol ADMIN al entrar (como ADMIN_DISCORD_IDS para Discord)
const adminEmails = () => (process.env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
async function promoteIfAdminEmail(user) {
  if (user.role === 'ADMIN' || !user.emailVerifiedAt || !adminEmails().includes(user.email)) return user;
  const u = await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
  await audit({ actorId: null, action: 'user.role.change', entityType: 'User', entityId: u.id, source: 'SYSTEM', before: { role: user.role }, after: { role: 'ADMIN' }, reason: 'ADMIN_EMAILS' });
  return u;
}

const hashToken = (raw) => crypto.createHash('sha256').update(raw).digest('hex');
const normEmail = (e) => String(e).trim().toLowerCase();

function validateSignup({ name, email, password }) {
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 32) return 'El nombre tiene que tener entre 2 y 32 caracteres';
  if (typeof email !== 'string' || email.length > 254 || !EMAIL_RE.test(email.trim())) return 'Ese correo no parece válido';
  return validatePassword(password, email);
}
function validatePassword(password, email) {
  if (typeof password !== 'string' || password.length < 10) return 'La contraseña tiene que tener al menos 10 caracteres';
  // bcrypt solo usa los primeros 72 bytes
  if (Buffer.byteLength(password) > 72) return 'La contraseña es demasiado larga (máximo 72 caracteres)';
  if (email && password.toLowerCase() === normEmail(email)) return 'La contraseña no puede ser igual al correo';
  return null;
}

/** Crea un token nuevo (anula los anteriores del mismo tipo) y devuelve el token en claro. */
async function issueToken(tx, userId, purpose, ttlMs) {
  await tx.emailToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } });
  const raw = crypto.randomBytes(32).toString('base64url');
  await tx.emailToken.create({ data: { userId, purpose, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + ttlMs) } });
  return raw;
}

async function recentlySent(userId, purpose) {
  const last = await prisma.emailToken.findFirst({ where: { userId, purpose }, orderBy: { createdAt: 'desc' } });
  return last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS;
}

async function sendVerificationTo(user) {
  const raw = await prisma.$transaction((tx) => issueToken(tx, user.id, 'VERIFY', VERIFY_TTL_MS));
  try {
    await sendVerification({ to: user.email, name: user.username, url: `${frontBase()}/pages/verificar.html?token=${raw}` });
  } catch (e) {
    console.error('No se pudo enviar el correo de verificación:', e.message);
  }
}

const GENERIC_SIGNUP = { message: 'Si el correo es válido, te llega un enlace para confirmar la cuenta. Revisá también la carpeta de spam.' };

router.post('/register-email', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    const problem = validateSignup({ name, email, password });
    if (problem) return res.status(400).json({ error: problem });
    const normalized = normEmail(email);

    const existing = await prisma.user.findUnique({ where: { email: normalized } });
    if (existing) {
      // Ya existe: si no confirmó, se reenvía el enlace (sin tocar nombre ni contraseña).
      if (!existing.emailVerifiedAt && !(await recentlySent(existing.id, 'VERIFY'))) await sendVerificationTo(existing);
      return res.status(202).json(GENERIC_SIGNUP);
    }

    const user = await prisma.user.create({
      data: {
        email: normalized,
        password: await bcrypt.hash(password, 12),
        username: name.trim(),
        settings: { create: {} }
      }
    });
    await audit({ actorId: user.id, action: 'user.create', entityType: 'User', entityId: user.id, source: 'WEB', after: { via: 'email' } });
    await sendVerificationTo(user);
    res.status(202).json(GENERIC_SIGNUP);
  } catch (error) {
    if (error?.code === 'P2002') return res.status(202).json(GENERIC_SIGNUP);
    next(error);
  }
});

// Confirma el correo con el token del enlace y abre la sesión.
router.post('/verify-email', async (req, res, next) => {
  try {
    const { token } = req.body || {};
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) {
      return res.status(400).json({ error: 'El enlace no es válido.' });
    }
    const user = await prisma.$transaction(async (tx) => {
      const t = await tx.emailToken.findUnique({ where: { tokenHash: hashToken(token) } });
      if (!t || t.purpose !== 'VERIFY' || t.usedAt || t.expiresAt < new Date()) return null;
      const used = await tx.emailToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
      if (used.count === 0) return null;
      const u = await tx.user.update({ where: { id: t.userId }, data: { emailVerifiedAt: new Date() } });
      await audit({ actorId: u.id, action: 'user.email.verify', entityType: 'User', entityId: u.id, source: 'WEB' }, tx);
      return u;
    });
    if (!user) return res.status(400).json({ error: 'El enlace no es válido, ya se usó o venció. Pedí uno nuevo.' });
    const final = await promoteIfAdminEmail(user);
    res.json({ token: signUserToken(final), username: final.username });
  } catch (error) {
    next(error);
  }
});

router.post('/resend-verification', async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (typeof email === 'string' && EMAIL_RE.test(email.trim())) {
      const user = await prisma.user.findUnique({ where: { email: normEmail(email) } });
      if (user && !user.emailVerifiedAt && !(await recentlySent(user.id, 'VERIFY'))) await sendVerificationTo(user);
    }
    res.status(202).json(GENERIC_SIGNUP);
  } catch (error) {
    next(error);
  }
});

router.post('/login-email', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Correo o contraseña incorrectos' });
    }
    const user = await prisma.user.findUnique({ where: { email: normEmail(email) } });
    const ok = await bcrypt.compare(password, user?.password || DUMMY_HASH);
    if (!user || !user.password || !ok) return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
    if (!user.emailVerifiedAt) {
      return res.status(403).json({ error: 'Todavía no confirmaste tu correo. Revisá tu bandeja (y spam) o pedí otro enlace.', needsVerification: true });
    }
    res.json({ token: signUserToken(await promoteIfAdminEmail(user)) });
  } catch (error) {
    next(error);
  }
});

// Olvidé mi contraseña: manda un enlace de 1 hora.
router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (typeof email === 'string' && EMAIL_RE.test(email.trim())) {
      const user = await prisma.user.findUnique({ where: { email: normEmail(email) } });
      if (user && user.password && !(await recentlySent(user.id, 'RESET'))) {
        const raw = await prisma.$transaction((tx) => issueToken(tx, user.id, 'RESET', RESET_TTL_MS));
        try {
          await sendPasswordReset({ to: user.email, name: user.username, url: `${frontBase()}/pages/restablecer.html?token=${raw}` });
        } catch (e) {
          console.error('No se pudo enviar el correo de restablecimiento:', e.message);
        }
      }
    }
    res.status(202).json({ message: 'Si hay una cuenta con ese correo, te llega un enlace para elegir una contraseña nueva.' });
  } catch (error) {
    next(error);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return res.status(400).json({ error: 'El enlace no es válido.' });
    const user0 = await prisma.emailToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
    const problem = validatePassword(password, user0?.user?.email);
    if (problem) return res.status(400).json({ error: problem });
    const hash = await bcrypt.hash(password, 12);

    const user = await prisma.$transaction(async (tx) => {
      const t = await tx.emailToken.findUnique({ where: { tokenHash: hashToken(token) } });
      if (!t || t.purpose !== 'RESET' || t.usedAt || t.expiresAt < new Date()) return null;
      const used = await tx.emailToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
      if (used.count === 0) return null;
      const u = await tx.user.update({
        where: { id: t.userId },
        // Cierra todas las sesiones abiertas y, como probó tener el correo, lo da por confirmado.
        data: { password: hash, tokenVersion: { increment: 1 }, emailVerifiedAt: new Date() }
      });
      await audit({ actorId: u.id, action: 'user.password.reset', entityType: 'User', entityId: u.id, source: 'WEB' }, tx);
      return u;
    });
    if (!user) return res.status(400).json({ error: 'El enlace no es válido, ya se usó o venció. Pedí uno nuevo.' });
    res.json({ token: signUserToken(user) });
  } catch (error) {
    next(error);
  }
});

// ─────────────── Sesión actual ───────────────

// ─── Vincular la cuenta web con Discord ───
// La persona genera un código acá y lo pega en el bot con /asociar_cuenta_cripta20. El bot lo canjea
// en POST /api/bot/link (ver routes/bot.js). El código vale 10 minutos y una sola vez.
const LINK_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LINK_TTL_MS = 10 * 60 * 1000;
const newLinkCode = () => Array.from(crypto.randomBytes(8), (b) => LINK_ALPHABET[b % LINK_ALPHABET.length]).join('');

router.post('/link-code', auth, async (req, res, next) => {
  try {
    if (req.user.discordId) return res.status(409).json({ error: 'Tu cuenta ya está vinculada con Discord.' });
    const raw = newLinkCode();
    const expiresAt = new Date(Date.now() + LINK_TTL_MS);
    await prisma.$transaction(async (tx) => {
      await tx.emailToken.deleteMany({ where: { userId: req.user.id, purpose: 'DISCORD_LINK', usedAt: null } });
      await tx.emailToken.create({ data: { userId: req.user.id, purpose: 'DISCORD_LINK', tokenHash: hashToken(raw), expiresAt } });
    });
    res.json({ code: `${raw.slice(0, 4)}-${raw.slice(4)}`, expiresAt });
  } catch (error) {
    next(error);
  }
});

router.get('/me', auth, async (req, res, next) => {
  try {
    const [user, approved] = await Promise.all([
      prisma.user.findUnique({ where: { id: req.user.id }, select: PUBLIC_USER_SELECT }),
      prisma.character.count({ where: { ownerId: req.user.id, mode: 'CRIPTA', status: 'APROBADO' } })
    ]);
    // La web desbloquea el mundo (mapa, facciones, ciudades, lore…) solo con un personaje aprobado.
    res.json({ ...user, hasApprovedCharacter: approved > 0 });
  } catch (error) {
    next(error);
  }
});

router.put('/profile', auth, async (req, res, next) => {
  try {
    const { username } = req.body || {};
    if (typeof username !== 'string' || username.trim().length < 2 || username.length > 32) {
      return res.status(400).json({ error: 'Invalid username' });
    }
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { username: username.trim() },
      select: PUBLIC_USER_SELECT
    });
    res.json(user);
  } catch (error) {
    next(error);
  }
});

// Solo estos campos son editables por el usuario.
const SETTINGS_FIELDS = {
  language: (v) => typeof v === 'string' && v.length <= 8,
  theme: (v) => typeof v === 'string' && v.length <= 16,
  notificationsEnabled: (v) => typeof v === 'boolean',
  autoMatch: (v) => typeof v === 'boolean',
  preferredTimezones: (v) => Array.isArray(v) && v.length <= 5 && v.every((t) => typeof t === 'string' && t.length <= 16)
};

router.put('/settings', auth, async (req, res, next) => {
  try {
    const data = {};
    for (const [key, valid] of Object.entries(SETTINGS_FIELDS)) {
      if (key in (req.body || {})) {
        if (!valid(req.body[key])) return res.status(400).json({ error: `Invalid ${key}` });
        data[key] = req.body[key];
      }
    }
    const settings = await prisma.userSettings.upsert({
      where: { userId: req.user.id },
      update: data,
      create: { userId: req.user.id, ...data }
    });
    res.json(settings);
  } catch (error) {
    next(error);
  }
});

// Cierra sesión en todos los dispositivos: invalida los JWT emitidos.
router.post('/logout', auth, async (req, res, next) => {
  try {
    await prisma.user.update({
      where: { id: req.user.id },
      data: { tokenVersion: { increment: 1 } }
    });
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
