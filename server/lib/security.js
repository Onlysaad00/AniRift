import crypto from 'node:crypto';
import { db } from './database.js';
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export async function identify(req, res, next) {
  const token = req.cookies?.ar_session;
  if (token) {
    const session = await db
      .prepare(
        'SELECT u.* FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.token=? AND s.expires>?',
      )
      .get(sha256(token), Date.now());
    if (session) req.user = session;
  }
  next();
}
export const safeUser = (u) =>
  u
    ? {
        id: u.id,
        username: u.username,
        email: u.email,
        avatar: u.avatar,
        settings: JSON.parse(u.settings || '{}'),
        createdAt: u.created_at,
        isAdmin: u.role === 'admin',
        google: !!u.google_sub,
      }
    : null;
export async function createSession(req, res, user) {
  const token = crypto.randomBytes(32).toString('hex');
  await db
    .prepare('INSERT INTO sessions VALUES(?,?,?)')
    .run(sha256(token), user.id, Date.now() + 30 * 86400000);
  const secure = req.secure;
  res.cookie('ar_session', token, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    partitioned: secure,
    maxAge: 30 * 86400000,
    path: '/',
  });
}
export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
  next();
}
export function requireAdmin(req, res, next) {
  if (!safeUser(req.user)?.isAdmin)
    return res.status(403).json({ error: 'Administrator access is required.' });
  next();
}
const buckets = new Map();
// Fixed-window limiter. Authenticated write endpoints are keyed per user
// (default: user id when signed in, otherwise IP); shared buckets that must
// stay per-IP regardless of route/user pass { group: true, keyBy: 'ip' }.
export function rateLimit(max = 120, windowMs = 60000, opts = {}) {
  const group = !!opts.group;
  const byIp = opts.keyBy === 'ip';
  return (req, res, next) => {
    const who = byIp || !req.user?.id ? req.ip : 'u' + req.user.id;
    const scope = group || !req.route ? '' : req.route.path;
    const key = who + '|' + req.baseUrl + scope;
    let b = buckets.get(key);
    const now = Date.now();
    if (!b || now > b.until) b = { count: 0, until: now + windowMs };
    b.count++;
    buckets.set(key, b);
    if (b.count > max)
      return res
        .status(429)
        .set('Retry-After', String(Math.ceil((b.until - now) / 1000)))
        .json({ error: 'Too many requests. Please wait a moment and try again.' });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.until < now) buckets.delete(k);
    }
    next();
  };
}
export function sameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  // Origin is sent by all modern browsers on POSTs; fall back to Referer.
  const origin = req.get('Origin') || req.get('Referer');
  if (origin) {
    try {
      const allowed = new Set([req.get('host'), req.get('x-forwarded-host')]);
      if (process.env.APP_ORIGIN) allowed.add(new URL(process.env.APP_ORIGIN).host);
      if (!allowed.has(new URL(origin).host))
        return res.status(403).json({ error: 'Cross-origin requests are not permitted.' });
    } catch {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
  }
  next();
}

// Content-Security-Policy for the app shell. script-src/object-src stay
// strict (the XSS-relevant directives); img/media/connect/frame allow
// https: because artwork, HLS segments and player embeds live on rotating
// third-party CDN hosts. Mirrored in vercel.json for CDN-served pages —
// keep the two in sync.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com https://fonts.googleapis.com",
  "font-src 'self' data: https://accounts.google.com https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https: wss:",
  'frame-src https:',
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');
// ANI_ALLOW_FRAMING=1 relaxes framing/CSP headers for trusted local preview
// panes that embed the app in an iframe. Never set it in production.
export function securityHeaders(req, res, next) {
  const embedOk = process.env.ANI_ALLOW_FRAMING === '1';
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  if (!embedOk) res.set('X-Frame-Options', 'SAMEORIGIN');
  if (!embedOk && (process.env.NODE_ENV === 'production' || process.env.VERCEL)) {
    res.set(
      'Content-Security-Policy',
      CONTENT_SECURITY_POLICY + "; frame-ancestors 'self'; upgrade-insecure-requests",
    );
    if (req.secure || process.env.VERCEL)
      res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}
