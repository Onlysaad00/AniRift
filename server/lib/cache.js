import { db } from './database.js';
const pending = new Map();
export async function cached(key, ttl, loader, { stale = true } = {}) {
  const row = await db.prepare('SELECT * FROM cache WHERE key=?').get(key);
  if (row && row.expires > Date.now()) return JSON.parse(row.body);
  if (pending.has(key)) {
    // A refresh is already running; serve the last good payload meanwhile.
    if (stale && row) return JSON.parse(row.body);
    return pending.get(key);
  }
  const promise = (async () => {
    try {
      const data = await loader();
      await db
        .prepare('INSERT OR REPLACE INTO cache VALUES(?,?,?)')
        .run(key, JSON.stringify(data), Date.now() + ttl);
      return data;
    } catch (e) {
      if (stale && row) {
        console.warn('Serving cached response:', key, e.message);
        const d = JSON.parse(row.body);
        return { ...d, stale: true };
      }
      throw e;
    } finally {
      pending.delete(key);
    }
  })();
  pending.set(key, promise);
  if (stale && row) {
    // Stale-while-revalidate: expired entries are served instantly while the
    // refresh completes in the background, instead of every visitor waiting
    // on the upstream fetch after each TTL window.
    promise.catch(() => {});
    return JSON.parse(row.body);
  }
  return promise;
}
const requests = [];
export async function fetchRemote(url, options = {}) {
  if (
    new URL(url).hostname ===
    new URL(process.env.ANIKOTO_API_URL || 'https://anikotoapi.site').hostname
  ) {
    const now = Date.now();
    while (requests.length && requests[0] < now - 120000) requests.shift();
    if (requests.length >= 50) {
      const e = new Error('The catalog is refreshing. Please try again in a moment.');
      e.status = 429;
      throw e;
    }
    requests.push(now);
  }
  const r = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': 'AniRift/1.0 (server-side cached catalog)',
      Accept:
        new URL(url).hostname ===
          new URL(process.env.ANIKOTO_SITE_URL || 'https://anikototv.to').hostname &&
        !new URL(url).pathname.startsWith('/ajax/')
          ? 'text/html'
          : 'application/json,text/html;q=0.9',
      ...options.headers,
    },
    signal: AbortSignal.timeout(options.timeout || 16000),
  });
  if (!r.ok) {
    const e = new Error(`Upstream returned ${r.status}. Please try again shortly.`);
    e.status = r.status === 404 ? 404 : 502;
    throw e;
  }
  return r;
}
