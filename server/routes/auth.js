const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { audit } = require('../lib/audit');
const { signUserToken } = require('../lib/tokens');
const { auth } = require('../middleware/auth');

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

const frontendRedirect = () =>
  process.env.FRONTEND_REDIRECT_URL ||
  `${(process.env.FRONTEND_URL || 'http://localhost:8080').split(',')[0].trim()}/index.html`;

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

// ─────────────── Email (opcional) ───────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/register-email', async (req, res, next) => {
  try {
    const { email, password, username } = req.body || {};
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Invalid email' });
    }
    if (typeof password !== 'string' || password.length < 10) {
      return res.status(400).json({ error: 'Password must be at least 10 characters' });
    }
    if (typeof username !== 'string' || username.trim().length < 2 || username.length > 32) {
      return res.status(400).json({ error: 'Invalid username' });
    }
    const normalized = email.toLowerCase().trim();
    if (await prisma.user.findUnique({ where: { email: normalized } })) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const user = await prisma.user.create({
      data: {
        email: normalized,
        password: await bcrypt.hash(password, 12),
        username: username.trim(),
        settings: { create: {} }
      }
    });
    await audit({ actorId: user.id, action: 'user.create', entityType: 'User', entityId: user.id, source: 'WEB' });

    res.json({ token: signUserToken(user) });
  } catch (error) {
    next(error);
  }
});

router.post('/login-email', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
    if (!user || !user.password || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    res.json({ token: signUserToken(user) });
  } catch (error) {
    next(error);
  }
});

// ─────────────── Sesión actual ───────────────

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
