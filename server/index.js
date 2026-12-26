import { asyncHandler } from './lib/async-routes.js';
import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { db, rememberAnime } from './lib/database.js';
import { identify, sameOrigin, rateLimit, securityHeaders } from './lib/security.js';
import { localize, imageRoute } from './lib/images.js';
import { cached, fetchRemote } from './lib/cache.js';
import * as anikoto from './providers/anikoto.js';
import * as aniwatch from './providers/aniwatch.js';
import { accounts } from './accounts.js';
import { community } from './community.js';
import { rooms } from './rooms.js';
export const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.set('query parser', 'simple');
app.use(
  compression({
    // Never compress auth responses (avoid compression-oracle tricks on
    // tokens/recovery keys) or long-lived event streams.
    filter: (req, res) =>
      req.path.endsWith('/events') || req.path.startsWith('/api/auth')
        ? false
        : compression.filter(req, res),
  }),
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(securityHeaders);
app.use(
  '/api',
  sameOrigin,
  asyncHandler(identify),
  rateLimit(300, 60000, { group: true, keyBy: 'ip' }),
  (req, res, next) => {
    const json = res.json.bind(res);
    res.json = (value) => json(localize(value));
    next();
  },
);
app.use('/api/auth', accounts);
app.use('/api/community', community);
app.use('/api/rooms', rooms);
const wrap = (fn) => async (req, res, next) => {
  try {
    const result = await fn(req, res);
    if (!res.headersSent) res.json(localize(result));
  } catch (e) {
    next(e);
  }
};
app.get('/api/health', (req, res) => res.json({ ok: true, name: 'AniRift', version: '1.0.0' }));
app.get(
  '/api/home',
  wrap(() => anikoto.home()),
);
app.get(
  '/api/recent',
  wrap((req) => anikoto.recent(Math.min(300, Math.max(1, Number(req.query.page) || 1)), 30)),
);
app.get(
  '/api/catalog',
  wrap((req) => anikoto.catalog(req.query)),
);
app.get('/api/genres', (req, res) => res.json({ items: anikoto.genreOptions }));
app.get(
  '/api/series/:id',
  wrap((req) => anikoto.series(req.params.id)),
);
app.get(
  '/api/related/:slug',
  wrap((req) => anikoto.related(req.params.slug)),
);
app.get(
  '/api/schedule',
  wrap((req) => {
    const date = z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .parse(req.query.date);
    const tz = Math.min(14, Math.max(-12, Number(req.query.tz) || 0));
    return anikoto.schedule(date, tz);
  }),
);
app.get(
  '/api/schedule/counts',
  wrap(async (req) => {
    const tz = Math.min(14, Math.max(-12, Number(req.query.tz) || 0));
    const dates = [
      ...new Set(
        String(req.query.dates || '')
          .split(',')
          .filter(Boolean),
      ),
    ]
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .slice(0, 7);
    const results = await Promise.allSettled(dates.map((d) => anikoto.schedule(d, tz)));
    const counts = {};
    results.forEach((r, i) => {
      counts[dates[i]] = r.status === 'fulfilled' ? r.value.items?.length || 0 : 0;
    });
    return { counts };
  }),
);
app.get(
  '/api/random',
  wrap(async () => {
    try {
      const first = await anikoto.recent(1, 30);
      const page = 1 + Math.floor(Math.random() * (first.pagination?.total_pages || 1));
      const result = page === 1 ? first : await anikoto.recent(page, 30);
      const playable = result.items.filter((anime) => anime.sub > 0 || anime.dub > 0);
      const pool = playable.length ? playable : result.items;
      if (pool.length) return { anime: pool[Math.floor(Math.random() * pool.length)] };
    } catch {
      // A cached home selection remains usable while the full provider is unavailable.
    }
    const home = await anikoto.home();
    const pool = [...home.latest, ...home.spotlight, ...home.top.day];
    return { anime: pool[Math.floor(Math.random() * pool.length)] };
  }),
);
app.get('/api/image', imageRoute);
app.get(
  '/api/providers/aniwatch/search',
  wrap((req) => aniwatch.search(z.string().min(1).max(150).parse(req.query.q))),
);
app.get(
  '/api/providers/aniwatch/episodes',
  wrap((req) => aniwatch.episodes(z.string().min(1).max(200).parse(req.query.id))),
);
app.get(
  '/api/providers/aniwatch/servers',
  wrap((req) => aniwatch.servers(z.string().min(1).max(200).parse(req.query.id))),
);
app.get(
  '/api/providers/aniwatch/sources',
  wrap((req) =>
    aniwatch.sources(
      z.string().min(1).max(200).parse(req.query.id),
      z
        .enum(['hd-1', 'hd-2', 'megacloud', 'streamsb', 'streamtape'])
        .default('hd-1')
        .parse(req.query.server),
      z.enum(['sub', 'dub', 'raw']).default('sub').parse(req.query.category),
    ),
  ),
);
app.get(
  '/api/playback/:id/:episode',
  wrap(async (req) => {
    const { episodes } = await anikoto.series(req.params.id);
    const ep = episodes.find((e) => e.number === Number(req.params.episode));
    const lang = req.query.language === 'dub' ? 'dub' : 'sub';
    const url = ep?.embeds?.[lang];
    if (!url)
      return {
        available: false,
        message: `${lang.toUpperCase()} is not available for this episode.`,
        url: null,
      };
    return cached(`embed-check:${url}`, 300000, async () => {
      try {
        const u = new URL(url);
        if (
          ![
            'megaplay.buzz',
            'megaplay.xyz',
            'megaplay.to',
            'vidplay.online',
            'rapid-cloud.co',
          ].includes(u.hostname)
        )
          return { available: null, url };
        const r = await fetchRemote(url, {
          timeout: 9000,
          headers: { Referer: process.env.APP_ORIGIN || `${req.protocol}://${req.get('host')}/` },
        });
        const text = (await r.text()).slice(0, 50000);
        if (
          /Error Code:[\s\S]{0,80}410|We can.t find the file|file.{0,20}(?:deleted|removed)/i.test(
            text,
          )
        )
          return {
            available: false,
            url,
            message:
              'This video has been removed by the upstream host. Try a different episode, audio track, or provider.',
          };
        return { available: true, url };
      } catch {
        return {
          available: null,
          url,
          message: 'The player host could not be checked. You can still try opening the embed.',
        };
      }
    });
  }),
);
app.get(
  '/api/status',
  wrap(async () => {
    const start = Date.now();
    const health = await cached('health:api', 60000, async () => {
      try {
        const r = await (
          await fetchRemote(
            (process.env.ANIKOTO_API_URL || 'https://anikotoapi.site') +
              '/recent-anime?page=1&per_page=1',
            { timeout: 7000 },
          )
        ).json();
        return {
          available: r.ok === true,
          latency: Date.now() - start,
          checkedAt: new Date().toISOString(),
        };
      } catch (e) {
        return {
          available: false,
          message: 'Catalog connectivity check failed.',
          checkedAt: new Date().toISOString(),
        };
      }
    });
    return {
      app: { available: true, version: '1.0.0' },
      catalog: health,
      aniwatch: aniwatch.providerStatus,
      storage: { available: !!(await db.prepare('SELECT 1').get()) },
      notice:
        'Catalog connectivity does not guarantee that every third-party video is still available.',
    };
  }),
);
app.get(
  '/api/metadata/:malId',
  wrap((req) =>
    cached(`mal:${req.params.malId}`, 86400000, async () => {
      const id = z.string().regex(/^\d+$/).parse(req.params.malId);
      const r = await (await fetchRemote('https://api.jikan.moe/v4/anime/' + id + '/full')).json();
      return {
        trailer: r.data?.trailer?.embed_url,
        external: r.data?.external || [],
        background: r.data?.background,
      };
    }),
  ),
);
app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof z.ZodError)
    return res
      .status(400)
      .json({ error: err.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(' · ') });
  if (err.type === 'entity.parse.failed')
    return res.status(400).json({ error: 'Invalid JSON request.' });
  console.error(`[${req.method} ${req.path}]`, err.message);
  res
    .status(err.status && err.status >= 400 && err.status < 600 ? err.status : 500)
    .json({ error: err.status ? err.message : 'Something went wrong. Please try again.' });
});
// Load a dated cache for graceful offline startup; requests still refresh through the provider.
if (!(await db.prepare("SELECT 1 FROM cache WHERE key='seed:series:v1'").get())) {
  const series = JSON.parse(fs.readFileSync('data/series-snapshot.json', 'utf8'));
  const entries = Object.entries(series);
  const existing = new Set(
    (await db.prepare("SELECT key FROM cache WHERE key LIKE 'series:%'").all()).map((r) => r.key),
  );
  await db.batch(
    entries
      .filter(([id]) => !existing.has('series:' + id))
      .map(([id, data]) => ({
        sql: 'INSERT OR IGNORE INTO cache VALUES(?,?,?)',
        args: ['series:' + id, JSON.stringify(data), 0],
      })),
  );
  await rememberAnime(entries.map(([, data]) => data.anime));
  await db.prepare("INSERT OR REPLACE INTO cache VALUES('seed:series:v1','{}',0)").run();
}
if (process.env.VERCEL) {
  // Static assets and SPA routing are served by Vercel.
} else if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.resolve('dist'), { maxAge: '1h' }));
  app.get('*', (req, res) => res.sendFile(path.resolve('dist/index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    server: { middlewareMode: true, allowedHosts: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}
if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, '0.0.0.0', () => console.log(`AniRift is ready on port ${port}`));
  process.on('SIGTERM', () => {
    server.close();
    db.close();
    process.exit(0);
  });
}
