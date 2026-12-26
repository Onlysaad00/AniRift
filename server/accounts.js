import { asyncRouter } from './lib/async-routes.js';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './lib/database.js';
import { safeUser, requireAuth, createSession, sha256, rateLimit } from './lib/security.js';
export const accounts = asyncRouter(Router());
const authLimiter = rateLimit(25, 15 * 60000, { group: true, keyBy: 'ip' });
// Auth responses carry tokens, profiles and one-time recovery keys — never
// let a proxy or browser cache them.
accounts.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
// Per-account login lockout. The per-IP limiter above cannot see a
// distributed credential-stuffing run that rotates IPs; locking the targeted
// account for 15 minutes after 5 failures can. Reset on success.
const loginFails = new Map();
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_MS = 15 * 60000;
function loginLocked(key) {
  const record = loginFails.get(key);
  if (record?.lockUntil > Date.now()) return true;
  if (record?.lockUntil) loginFails.delete(key);
  return false;
}
function recordLoginFail(key) {
  const now = Date.now();
  const record = loginFails.get(key) || { count: 0, lockUntil: 0 };
  if (record.lockUntil && now > record.lockUntil) {
    record.count = 0;
    record.lockUntil = 0;
  }
  record.count += 1;
  if (record.count >= LOGIN_MAX_FAILS) {
    record.lockUntil = now + LOGIN_LOCK_MS;
    record.count = 0;
  }
  loginFails.set(key, record);
  if (loginFails.size > 5000)
    for (const [k, v] of loginFails) if (!v.lockUntil || v.lockUntil < now) loginFails.delete(k);
}
// Compared against when the account does not exist, so sign-in latency
// does not reveal whether an email/username is registered.
const DUMMY_PASSWORD_HASH = '$2b$12$qY3kHx2qcNedQAw6jadwVOBNL3d2iEFEB2RNhM839sqtzkrQ8DYGq';
const credentials = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(8, 'Use at least 8 characters.').max(128),
});
accounts.get('/me', (req, res) => res.json({ user: safeUser(req.user) }));
accounts.get('/config', (req, res) =>
  res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID || null }),
);
async function verifyGoogleToken(idToken, clientId) {
  try {
    const r = await fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
      { signal: AbortSignal.timeout(10000) },
    );
    if (!r.ok) return null;
    const p = await r.json();
    if (!p?.sub || p.aud !== clientId) return null;
    if (!['https://accounts.google.com', 'accounts.google.com'].includes(p.iss)) return null;
    if (!p.email || p.email_verified !== 'true') return null;
    if (Number(p.exp || 0) * 1000 <= Date.now()) return null;
    return p;
  } catch {
    return null;
  }
}
accounts.post('/google', authLimiter, async (req, res, next) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId)
      return res.status(503).json({ error: 'Google sign-in is not configured on this site yet.' });
    const { idToken } = z.object({ idToken: z.string().trim().min(20).max(4096) }).parse(req.body);
    const profile = await verifyGoogleToken(idToken, clientId);
    if (!profile)
      return res
        .status(401)
        .json({ error: 'We could not verify your Google sign-in. Please try again.' });
    const email = String(profile.email).toLowerCase();
    let user = await db.prepare('SELECT * FROM users WHERE google_sub=?').get(profile.sub);
    if (!user) {
      user = await db.prepare('SELECT * FROM users WHERE email=?').get(email);
      if (user && !user.google_sub)
        await db.prepare('UPDATE users SET google_sub=? WHERE id=?').run(profile.sub, user.id);
    }
    if (!user) {
      const stem =
        String(profile.name || '')
          .toLowerCase()
          .replace(/[^\p{L}\p{N}_ .-]/gu, ' ')
          .trim()
          .slice(0, 20) ||
        email.split('@')[0].slice(0, 20) ||
        'user';
      let username = stem;
      while (username.length < 3) username += 'x';
      for (let n = 1; await db.prepare('SELECT id FROM users WHERE username=?').get(username); n++)
        username = (stem + n).slice(0, 28);
      const recovery = crypto
        .randomBytes(12)
        .toString('hex')
        .match(/.{1,6}/g)
        .join('-');
      // Google accounts get a random, unusable password; Google sign-in is
      // their way back in (the recovery key above is never shown for them).
      const password = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
      const info = await db
        .prepare('INSERT INTO users(username,email,password,recovery,google_sub) VALUES(?,?,?,?,?)')
        .run(username, email, password, sha256(recovery), profile.sub);
      user = await db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid);
    }
    await createSession(req, res, user);
    res.json({ user: safeUser(user) });
  } catch (e) {
    next(e);
  }
});
accounts.post('/register', authLimiter, async (req, res, next) => {
  try {
    const data = credentials
      .extend({
        username: z
          .string()
          .trim()
          .min(3)
          .max(28)
          .regex(/^[\p{L}\p{N}_ .-]+$/u, 'Use letters, numbers, spaces, or underscores.'),
      })
      .parse(req.body);
    if (
      await db
        .prepare('SELECT id FROM users WHERE username=? OR email=?')
        .get(data.username, data.email)
    )
      return res.status(409).json({ error: 'That username or email is already in use.' });
    const recovery = crypto
      .randomBytes(12)
      .toString('hex')
      .match(/.{1,6}/g)
      .join('-');
    const hash = await bcrypt.hash(data.password, 12);
    const info = await db
      .prepare('INSERT INTO users(username,email,password,recovery) VALUES(?,?,?,?)')
      .run(data.username, data.email.toLowerCase(), hash, sha256(recovery));
    const user = await db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid);
    await createSession(req, res, user);
    res.status(201).json({ user: safeUser(user), recoveryKey: recovery });
  } catch (e) {
    next(e);
  }
});
accounts.post('/login', authLimiter, async (req, res, next) => {
  try {
    const data = z
      .object({ email: z.string().trim().min(1).max(160), password: z.string().min(1).max(128) })
      .parse(req.body);
    const key = data.email.trim().toLowerCase();
    if (loginLocked(key))
      return res.status(429).json({
        error:
          'Too many failed sign-in attempts for this account. Please try again in a few minutes.',
      });
    const user = await db
      .prepare('SELECT * FROM users WHERE email=? OR username=?')
      .get(data.email, data.email);
    // Always run bcrypt (dummy hash when the account is missing) so the
    // response time does not reveal whether the account exists.
    const ok = await bcrypt.compare(data.password, user?.password || DUMMY_PASSWORD_HASH);
    if (!user || !ok) {
      recordLoginFail(key);
      return res.status(401).json({ error: 'Your email, username, or password is incorrect.' });
    }
    loginFails.delete(key);
    await createSession(req, res, user);
    res.json({ user: safeUser(user) });
  } catch (e) {
    next(e);
  }
});
accounts.post('/logout', async (req, res) => {
  if (req.cookies.ar_session)
    await db.prepare('DELETE FROM sessions WHERE token=?').run(sha256(req.cookies.ar_session));
  res.clearCookie('ar_session', {
    httpOnly: true,
    secure: req.secure,
    sameSite: req.secure ? 'none' : 'lax',
    partitioned: req.secure,
    path: '/',
  });
  res.json({ ok: true });
});
accounts.post('/recover', authLimiter, async (req, res, next) => {
  try {
    const data = credentials.extend({ recoveryKey: z.string().min(15).max(100) }).parse(req.body);
    const user = await db
      .prepare('SELECT * FROM users WHERE email=? AND recovery=?')
      .get(data.email, sha256(data.recoveryKey.trim()));
    if (!user) return res.status(400).json({ error: 'The email or recovery key does not match.' });
    const recovery = crypto
      .randomBytes(12)
      .toString('hex')
      .match(/.{1,6}/g)
      .join('-');
    await db
      .prepare('UPDATE users SET password=?,recovery=? WHERE id=?')
      .run(await bcrypt.hash(data.password, 12), sha256(recovery), user.id);
    await db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
    await createSession(req, res, user);
    res.json({ user: safeUser(user), recoveryKey: recovery });
  } catch (e) {
    next(e);
  }
});
accounts.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const data = z
      .object({
        username: z.string().trim().min(3).max(28).optional(),
        avatar: z.enum(['rift', 'sakura', 'moon', 'fire', 'ocean', 'leaf']).optional(),
        settings: z.record(z.unknown()).optional(),
      })
      .parse(req.body);
    if (data.username) {
      const taken = await db
        .prepare('SELECT id FROM users WHERE username=? AND id!=?')
        .get(data.username, req.user.id);
      if (taken) return res.status(409).json({ error: 'That username is already taken.' });
      await db.prepare('UPDATE users SET username=? WHERE id=?').run(data.username, req.user.id);
    }
    if (data.avatar)
      await db.prepare('UPDATE users SET avatar=? WHERE id=?').run(data.avatar, req.user.id);
    if (data.settings) {
      if (JSON.stringify(data.settings).length > 20000)
        return res.status(400).json({ error: 'Settings are too large.' });
      await db
        .prepare('UPDATE users SET settings=? WHERE id=?')
        .run(JSON.stringify({ ...JSON.parse(req.user.settings), ...data.settings }), req.user.id);
    }
    res.json({
      user: safeUser(await db.prepare('SELECT * FROM users WHERE id=?').get(req.user.id)),
    });
  } catch (e) {
    next(e);
  }
});
accounts.post('/password', requireAuth, async (req, res, next) => {
  try {
    const data = z
      .object({ currentPassword: z.string().max(128), password: z.string().min(8).max(128) })
      .parse(req.body);
    if (!(await bcrypt.compare(data.currentPassword, req.user.password)))
      return res.status(400).json({ error: 'Your current password is incorrect.' });
    await db
      .prepare('UPDATE users SET password=? WHERE id=?')
      .run(await bcrypt.hash(data.password, 12), req.user.id);
    await db.prepare('DELETE FROM sessions WHERE user_id=?').run(req.user.id);
    await createSession(req, res, req.user);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
const itemSchema = z
  .object({
    id: z.union([z.string(), z.number()]).transform(String),
    slug: z.string().min(1).max(200),
    title: z.string().max(300),
    poster: z.string().max(1200).optional(),
    alternative: z.string().max(400).optional(),
    type: z.string().max(40).optional(),
    sub: z.number().optional(),
    dub: z.number().optional(),
    total: z.number().nullable().optional(),
    score: z.number().nullable().optional(),
  })
  .passthrough();
accounts.get('/library', requireAuth, async (req, res) =>
  res.json({
    items: (
      await db
        .prepare('SELECT * FROM library WHERE user_id=? ORDER BY updated_at DESC')
        .all(req.user.id)
    ).map((r) => ({ ...JSON.parse(r.data), folder: r.folder })),
  }),
);
accounts.put('/library/:id', requireAuth, async (req, res, next) => {
  try {
    const { anime, folder } = z
      .object({
        anime: itemSchema,
        folder: z.enum(['Watching', 'Plan to watch', 'Completed', 'On hold', 'Dropped']),
      })
      .parse(req.body);
    if (anime.id !== req.params.id) return res.status(400).json({ error: 'Anime ID mismatch.' });
    await db
      .prepare(
        'INSERT INTO library(user_id,anime_id,folder,data) VALUES(?,?,?,?) ON CONFLICT(user_id,anime_id) DO UPDATE SET folder=excluded.folder,data=excluded.data,updated_at=CURRENT_TIMESTAMP',
      )
      .run(req.user.id, anime.id, folder, JSON.stringify(anime));
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
accounts.delete('/library/:id', requireAuth, async (req, res) => {
  await db
    .prepare('DELETE FROM library WHERE user_id=? AND anime_id=?')
    .run(req.user.id, req.params.id);
  res.json({ ok: true });
});
accounts.post('/library/import', requireAuth, async (req, res, next) => {
  try {
    const data = z
      .object({
        items: z
          .array(
            itemSchema.extend({
              folder: z
                .enum(['Watching', 'Plan to watch', 'Completed', 'On hold', 'Dropped'])
                .default('Plan to watch'),
            }),
          )
          .max(2000),
      })
      .parse(req.body);
    const sql =
      'INSERT INTO library(user_id,anime_id,folder,data) VALUES(?,?,?,?) ON CONFLICT(user_id,anime_id) DO UPDATE SET folder=excluded.folder,data=excluded.data,updated_at=CURRENT_TIMESTAMP';
    await db.batch(
      data.items.map((a) => ({ sql, args: [req.user.id, a.id, a.folder, JSON.stringify(a)] })),
    );
    res.json({ ok: true, count: data.items.length });
  } catch (e) {
    next(e);
  }
});
accounts.get('/history', requireAuth, async (req, res) =>
  res.json({
    items: (
      await db
        .prepare('SELECT data FROM history WHERE user_id=? ORDER BY updated_at DESC LIMIT 100')
        .all(req.user.id)
    ).map((r) => JSON.parse(r.data)),
  }),
);
accounts.put('/history/:id', requireAuth, async (req, res, next) => {
  try {
    const data = itemSchema
      .extend({
        episode: z.number().int().min(1),
        position: z.number().min(0).max(86400).default(0),
        duration: z.number().min(0).max(86400).default(0),
        watchedAt: z.string().optional(),
      })
      .parse(req.body);
    data.watchedAt = new Date().toISOString();
    await db
      .prepare(
        'INSERT INTO history(user_id,anime_id,data) VALUES(?,?,?) ON CONFLICT(user_id,anime_id) DO UPDATE SET data=excluded.data,updated_at=CURRENT_TIMESTAMP',
      )
      .run(req.user.id, req.params.id, JSON.stringify(data));
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
accounts.delete('/history/:id', requireAuth, async (req, res) => {
  await db
    .prepare('DELETE FROM history WHERE user_id=? AND anime_id=?')
    .run(req.user.id, req.params.id);
  res.json({ ok: true });
});
