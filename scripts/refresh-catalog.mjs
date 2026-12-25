// Run from the project directory. This downloads public metadata/artwork only,
// never video files, scripts from the reference site, or account information.
import 'dotenv/config';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { db } from '../server/lib/database.js';
import { fetchRemote } from '../server/lib/cache.js';
import { home, catalog, series } from '../server/providers/anikoto.js';
import { parseFilterOptions } from '../server/providers/site-parser.js';
const site = (process.env.ANIKOTO_SITE_URL || 'https://anikototv.to').replace(/\/$/, '');
const allowed = new Set([
  'cdn.anipixcdn.co',
  's4.anilist.co',
  's3.anilist.co',
  'image.tmdb.org',
  'cdn.myanimelist.net',
]);
fs.mkdirSync('public/assets', { recursive: true });
fs.mkdirSync('data', { recursive: true });
console.log(
  'Refreshing the public catalog. Upstream API requests use the normal rate-limited cache.',
);
await db.prepare("DELETE FROM cache WHERE key='home'").run();
const snapshot = await home();
if (snapshot.stale)
  throw new Error('The upstream home page is unavailable. Existing snapshots were left unchanged.');
const details = {};
for (let i = 0; i < snapshot.spotlight.length; i++) {
  const a = snapshot.spotlight[i];
  try {
    const detail = await series(a.id);
    details[a.id] = detail;
    snapshot.spotlight[i] = {
      ...a,
      ...detail.anime,
      background: detail.anime.background || a.background,
    };
    console.log('Metadata:', detail.anime.title);
  } catch (e) {
    console.warn('Skipping metadata for', a.title, e.message);
  }
}
snapshot.popular = (await catalog({ category: 'most-viewed' })).items;
try {
  const filterHTML = await (await fetchRemote(site + '/filter')).text();
  const options = parseFilterOptions(filterHTML);
  for (const g of options) {
    const match = snapshot.genres.find((x) => x.name === g.name);
    if (match) g.slug = match.slug;
  }
  if (options.length) fs.writeFileSync('data/genres.json', JSON.stringify(options, null, 2));
} catch (e) {
  console.warn('Keeping existing filter options:', e.message);
}
const all = [
  ...snapshot.spotlight,
  ...snapshot.latest,
  ...snapshot.upcoming,
  ...snapshot.popular,
  ...Object.values(snapshot.top).flat(),
  ...snapshot.sections.flatMap((s) => s.items),
];
let assets = {};
try {
  assets = JSON.parse(fs.readFileSync('data/assets-map.json', 'utf8'));
} catch {}
const urls = [...new Set(all.flatMap((a) => [a.poster, a.background]).filter(Boolean))];
for (let i = 0; i < urls.length; i += 4)
  await Promise.all(
    urls.slice(i, i + 4).map(async (url) => {
      try {
        if (assets[url] && fs.existsSync('public' + assets[url])) return;
        if (new URL(url).protocol !== 'https:' || !allowed.has(new URL(url).hostname)) return;
        const r = await fetch(url, {
          redirect: 'error',
          signal: AbortSignal.timeout(15000),
          headers: { 'User-Agent': 'AniRift/1.0 (artwork cache)' },
        });
        const ext = {
          'image/jpeg': 'jpg',
          'image/png': 'png',
          'image/webp': 'webp',
          'image/avif': 'avif',
          'image/gif': 'gif',
        }[r.headers.get('content-type')?.split(';')[0]];
        if (!r.ok || !ext) throw new Error('Artwork unavailable');
        const data = Buffer.from(await r.arrayBuffer());
        if (data.length > 12000000) throw new Error('Artwork is too large');
        const filename =
          crypto.createHash('sha256').update(url).digest('hex').slice(0, 16) + '.' + ext;
        fs.writeFileSync('public/assets/' + filename, data);
        assets[url] = '/assets/' + filename;
      } catch (e) {
        console.warn('Keeping on-demand artwork URL:', url, e.message);
      }
    }),
  );
fs.writeFileSync('data/catalog-snapshot.json', JSON.stringify(snapshot, null, 2));
fs.writeFileSync('data/series-snapshot.json', JSON.stringify(details));
fs.writeFileSync('data/assets-map.json', JSON.stringify(assets, null, 2));
await db
  .prepare('INSERT OR REPLACE INTO cache VALUES(?,?,?)')
  .run('home', JSON.stringify(snapshot), Date.now() + 300000);
console.log('Saved a dated catalog snapshot and', Object.keys(assets).length, 'artwork mappings.');
console.log('For production: rebuild and restart to publish newly downloaded static assets.');
db.close();
