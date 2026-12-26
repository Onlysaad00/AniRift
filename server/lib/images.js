import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { DATA_DIR } from './database.js';
const imageCacheDir = path.join(DATA_DIR, 'images');
fs.mkdirSync(imageCacheDir, { recursive: true });
let assets = {};
try {
  assets = JSON.parse(fs.readFileSync('data/assets-map.json', 'utf8'));
} catch {}
const allowed = new Set([
  'cdn.anipixcdn.co',
  's4.anilist.co',
  's3.anilist.co',
  'image.tmdb.org',
  'media.themoviedb.org',
  'cdn.myanimelist.net',
  'images.animepahe.ru',
  'images.weserv.nl',
]);
const directHosts = new Set([
  'media.themoviedb.org',
  'image.tmdb.org',
  's4.anilist.co',
  's3.anilist.co',
  'cdn.myanimelist.net',
]);
export function localize(data) {
  if (Array.isArray(data)) return data.map(localize);
  if (data && typeof data === 'object') {
    const result = {};
    for (const [k, v] of Object.entries(data)) {
      if (
        ['poster', 'background', 'image', 'bannerImage'].includes(k) &&
        typeof v === 'string' &&
        v.startsWith('https://')
      ) {
        let host = '';
        try {
          host = new URL(v).hostname;
        } catch {}
        // TMDB/AniList/MAL artwork is hotlink-friendly and edge-cached;
        // serving it directly skips a serverless proxy hop per image,
        // which keeps hero backdrops fast on first paint.
        result[k] = directHosts.has(host)
          ? v
          : assets[v] || '/api/image?url=' + encodeURIComponent(v);
      } else result[k] = localize(v);
    }
    return result;
  }
  return data;
}
export async function imageRoute(req, res) {
  try {
    const url = new URL(String(req.query.url || ''));
    if (
      url.protocol !== 'https:' ||
      !allowed.has(url.hostname) ||
      url.username ||
      url.password ||
      url.port
    )
      return res.status(400).end();
    if (assets[url.href]) return res.redirect(302, assets[url.href]);
    const hash = crypto.createHash('sha256').update(url.href).digest('hex').slice(0, 24);
    const file = path.join(imageCacheDir, 'remote-' + hash);
    const meta = file + '.json';
    if (fs.existsSync(file) && fs.existsSync(meta)) {
      res
        .set('Content-Type', JSON.parse(fs.readFileSync(meta)).type)
        .set('Cache-Control', 'public,max-age=31536000,immutable');
      return res.sendFile(file);
    }
    const r = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    const type = r.headers.get('content-type')?.split(';')[0];
    if (
      !r.ok ||
      !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(type)
    )
      throw new Error('Image unavailable');
    if (Number(r.headers.get('content-length') || 0) > 12000000) throw new Error('Image too large');
    const reader = r.body.getReader();
    let size = 0;
    const chunks = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 12000000) {
        await reader.cancel();
        throw new Error('Image too large');
      }
      chunks.push(value);
    }
    const b = Buffer.concat(chunks);
    fs.writeFileSync(file, b);
    fs.writeFileSync(meta, JSON.stringify({ type }));
    res.set('Content-Type', type).set('Cache-Control', 'public,max-age=31536000,immutable').send(b);
  } catch {
    res.redirect('/brand/placeholder.svg');
  }
}
