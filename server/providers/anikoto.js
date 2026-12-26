import fs from 'node:fs';
import path from 'node:path';
import { cached, fetchRemote } from '../lib/cache.js';
import { db, rememberAnime } from '../lib/database.js';
import { normalizeAnime, slugify } from '../lib/normalize.js';
import { parseHome, parseCatalog, parseWatch, parseSchedule } from './site-parser.js';
const API = (process.env.ANIKOTO_API_URL || 'https://anikotoapi.site').replace(/\/$/, '');
const SITE = (process.env.ANIKOTO_SITE_URL || 'https://anikototv.to').replace(/\/$/, '');
const readJSON = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
};
export const seed = readJSON('data/catalog-snapshot.json') || {
  spotlight: [],
  latest: [],
  upcoming: [],
  top: { day: [], week: [], month: [] },
  sections: [],
  genres: [],
};
export const genreOptions = readJSON('data/genres.json') || [];
if (!(await db.prepare("SELECT 1 FROM cache WHERE key='seed:catalog:v1'").get())) {
  await rememberAnime([
    ...seed.spotlight,
    ...seed.latest,
    ...seed.upcoming,
    ...Object.values(seed.top).flat(),
    ...seed.sections.flatMap((s) => s.items),
  ]);
  await db.prepare("INSERT OR REPLACE INTO cache VALUES('seed:catalog:v1','{}',0)").run();
}
export async function recent(page = 1, perPage = 30) {
  return cached(`recent:${page}:${perPage}`, 300000, async () => {
    const res = await (
      await fetchRemote(`${API}/recent-anime?page=${page}&per_page=${Math.min(50, perPage)}`)
    ).json();
    if (!res.ok || !Array.isArray(res.data))
      throw new Error('Catalog provider returned an invalid response.');
    const items = res.data.map(normalizeAnime);
    await rememberAnime(items);
    return { items, pagination: res.pagination, source: 'Anikoto' };
  });
}
export async function home() {
  return cached('home', 300000, async () => {
    const html = await (await fetchRemote(`${SITE}/home`)).text();
    const result = parseHome(html);
    if (!result.latest.length) throw new Error('Home catalog is temporarily unavailable.');
    const merged = await Promise.all(
      result.spotlight.map(async (a) => {
        const row = await db
          .prepare('SELECT data FROM catalog WHERE id=? OR slug=?')
          .get(a.id, a.slug);
        const known = row ? JSON.parse(row.data) : {};
        return {
          ...a,
          ...known,
          background: a.background || known.background || a.poster || '',
        };
      }),
    );
    // Keep the upstream carousel order so the spotlight rotates with the
    // provider's current featured titles instead of a pinned older pick.
    result.spotlight = merged;
    await rememberAnime([
      ...result.latest,
      ...result.upcoming,
      ...result.spotlight,
      ...Object.values(result.top).flat(),
      ...result.sections.flatMap((s) => s.items),
    ]);
    return result;
  })
    .catch(async (e) => {
      if (seed.latest.length) return { ...seed, stale: true };
      throw e;
    })
    .then((result) => {
      // The provider sometimes returns a home page without a featured carousel.
      // Apply the fallback after reading the cache as well as after a fresh fetch.
      // Prefer the provider's own carousel; if it could not be parsed, derive
      // the spotlight from today's freshest lists so it keeps rotating. The
      // bundled snapshot is only a last resort when nothing fresh parsed.
      const freshPool = [
        ...(result.top?.day || []),
        ...(result.latest || []),
        ...(result.upcoming || []),
      ];
      const derived = [...new Map(freshPool.map((a) => [a.id, a])).values()].slice(0, 9);
      const spotlight = result.spotlight?.length
        ? result.spotlight
        : derived.length
          ? derived
          : seed.spotlight.length
            ? seed.spotlight
            : (result.latest || []).slice(0, 9);
      const trending =
        result.trending?.length || result.top?.day?.length
          ? result.trending?.length
            ? result.trending
            : result.top.day
          : seed.trending || seed.top?.day || [];
      // List rails only render posters, titles, and badges; dropping
      // synopses and backdrops from every non-spotlight list keeps the home
      // payload light. The spotlight keeps full metadata for the hero.
      const slim = (a) => {
        if (!a || typeof a !== 'object') return a;
        const { description, background, ...rest } = a;
        return rest;
      };
      const slimList = (list) => (list || []).map(slim);
      return {
        ...result,
        latest: slimList(result.latest),
        upcoming: slimList(result.upcoming),
        top: result.top
          ? Object.fromEntries(Object.entries(result.top).map(([k, v]) => [k, slimList(v)]))
          : result.top,
        sections: (result.sections || []).map((s) => ({ ...s, items: slimList(s.items) })),
        spotlight,
        trending: slimList(trending),
        popular: slimList(result.popular?.length ? result.popular : trending),
      };
    });
}
function catalogURL(q) {
  let route = '/filter';
  if (
    q.category &&
    ['latest-updated', 'new-release', 'most-viewed', 'latest-added'].includes(q.category)
  )
    route = q.category === 'latest-added' ? '/filter' : '/' + q.category;
  if (
    q.genre &&
    !q.genre.includes(',') &&
    !q.q &&
    !q.year &&
    !q.season &&
    !q.type &&
    !q.language &&
    !q.sort
  )
    route = '/genre/' + slugify(q.genre);
  if (
    q.type &&
    !String(q.type).includes(',') &&
    !q.q &&
    !q.genre &&
    !q.year &&
    !q.season &&
    !q.sort &&
    !q.language
  )
    route = '/type/' + slugify(q.type);
  if (
    q.status &&
    !String(q.status).includes(',') &&
    !q.q &&
    !q.genre &&
    !q.type &&
    !q.year &&
    !q.season &&
    !q.sort &&
    !q.language
  )
    route = '/status/' + slugify(q.status);
  if (q.letter) route = '/az-list/' + (q.letter === 'all' ? '' : encodeURIComponent(q.letter));
  if (q.studio) route = '/studio/' + slugify(q.studio);
  if (q.producer) route = '/producer/' + slugify(q.producer);
  const url = new URL(SITE + route);
  url.searchParams.set('page', String(Math.max(1, Number(q.page) || 1)));
  if (q.q) url.searchParams.set('keyword', String(q.q).slice(0, 160));
  if (q.genre) {
    for (const g of String(q.genre).split(',')) {
      const option = genreOptions.find((x) => x.slug === slugify(g) || x.id === g);
      if (option) url.searchParams.append('genre[]', option.id);
    }
  }
  for (const [key, param] of Object.entries({
    type: 'term_type[]',
    status: 'status[]',
    year: 'year[]',
    season: 'season[]',
    language: 'language[]',
    rating: 'rating[]',
    source: 'source[]',
  }))
    // Multi-select groups arrive comma-joined; forward each value as its own
    // repeated parameter, which is how the upstream filter form submits them.
    if (q[key])
      for (const value of String(q[key]).split(',').filter(Boolean))
        url.searchParams.append(param, value.slice(0, 60));
  if (q.sort) url.searchParams.set('sort', String(q.sort));
  else if (q.category === 'latest-added') url.searchParams.set('sort', 'latest-added');
  for (const key of ['ep_min', 'ep_max'])
    if (q[key]) url.searchParams.set(key, String(Math.max(0, Number(q[key]) || 0)));
  return url.toString();
}
export async function catalog(q = {}) {
  const url = catalogURL(q);
  return cached(`catalog:${url}`, 300000, async () => {
    const r = parseCatalog(await (await fetchRemote(url)).text());
    await rememberAnime(r.items);
    return { ...r, page: Number(q.page) || 1 };
  }).catch(async (e) => {
    console.warn('Catalog fallback:', url, e.message);
    let all = (await db.prepare('SELECT data FROM catalog').all()).map((x) => JSON.parse(x.data));
    if (q.q)
      all = all.filter((a) =>
        (a.title + ' ' + a.alternative).toLowerCase().includes(q.q.toLowerCase()),
      );
    const members = (v) =>
      String(v || '')
        .split(',')
        .filter(Boolean);
    if (q.genre)
      all = all.filter((a) =>
        members(q.genre).some((g) => a.genres?.some((x) => slugify(x) === slugify(g))),
      );
    if (q.type)
      all = all.filter((a) => members(q.type).some((t) => slugify(a.type) === slugify(t)));
    if (q.status)
      all = all.filter((a) => members(q.status).some((s) => slugify(a.status) === slugify(s)));
    if (q.year) all = all.filter((a) => members(q.year).map(Number).includes(a.year));
    if (q.season)
      all = all.filter((a) =>
        members(q.season).some((s) => String(a.season || '').toLowerCase() === s.toLowerCase()),
      );
    if (q.language) all = all.filter((a) => members(q.language).some((l) => a[l] > 0));
    if (q.rating)
      all = all.filter((a) => members(q.rating).some((r) => slugify(a.rating) === slugify(r)));
    if (q.source)
      all = all.filter((a) => members(q.source).some((s) => slugify(a.source) === slugify(s)));
    if (q.letter && q.letter !== 'all')
      all = all.filter((a) =>
        q.letter === '0-9'
          ? /^[0-9]/.test(a.title)
          : q.letter === 'other'
            ? /^[^a-z0-9]/i.test(a.title)
            : a.title.toLowerCase().startsWith(q.letter.toLowerCase()),
      );
    if (q.sort === 'score') all.sort((a, b) => (b.score || 0) - (a.score || 0));
    else if (q.sort === 'name-az' || q.letter) all.sort((a, b) => a.title.localeCompare(b.title));
    return {
      items: all.slice(((Number(q.page) || 1) - 1) * 30, (Number(q.page) || 1) * 30),
      page: Number(q.page) || 1,
      totalPages: Math.max(1, Math.ceil(all.length / 30)),
      hasNext: (Number(q.page) || 1) * 30 < all.length,
      stale: true,
      source: 'Cached catalog',
      notice:
        'The upstream catalog is unavailable. Showing saved titles; filters apply only to this cached selection.',
    };
  });
}
export async function series(ref) {
  let row = await db
    .prepare('SELECT * FROM catalog WHERE id=? OR slug=?')
    .get(String(ref), String(ref));
  let id = row?.id,
    extra = {};
  if (!id) {
    if (/^\d+$/.test(ref)) id = ref;
    else {
      extra = await cached(`watch:${ref}`, 3600000, async () =>
        parseWatch(await (await fetchRemote(`${SITE}/watch/${encodeURIComponent(ref)}`)).text()),
      );
      id = extra.id;
    }
  }
  if (!id) {
    const e = new Error('Anime not found.');
    e.status = 404;
    throw e;
  }
  return cached(`series:${id}`, 900000, async () => {
    const r = await (await fetchRemote(`${API}/series/${id}`)).json();
    if (!r.ok || !r.data?.anime) {
      const e = new Error('This anime could not be found.');
      e.status = 404;
      throw e;
    }
    const anime = normalizeAnime(r.data.anime);
    const episodes = (r.data.episodes || [])
      .map((ep) => ({
        id: String(ep.id),
        number: Number(ep.number),
        title: ep.title || `Episode ${ep.number}`,
        jpTitle: ep.jp_title || '',
        embeds: ep.embed_url || {},
        updatedAt: ep.updated_at || '',
      }))
      .sort((a, b) => a.number - b.number);
    anime.sub = Math.max(
      anime.sub,
      ...episodes.filter((e) => e.embeds.sub).map((e) => e.number),
      0,
    );
    anime.dub = Math.max(
      anime.dub,
      ...episodes.filter((e) => e.embeds.dub).map((e) => e.number),
      0,
    );
    await rememberAnime([anime]);
    return { anime, episodes, source: 'Anikoto', ...extra };
  });
}
export async function related(slug) {
  return cached(`related:${slug}`, 3600000, async () => {
    const html = await (await fetchRemote(`${SITE}/watch/${encodeURIComponent(slug)}`)).text();
    const r = parseWatch(html);
    if (!r.recommendations.length) {
      const $ = await import('cheerio');
      const p = await import('./site-parser.js');
      const root = $.load(html);
      r.recommendations = p.parseCards(root, '.items > .item').slice(0, 12);
    }
    await rememberAnime([...r.recommendations, ...r.related]);
    return r;
  });
}
// Join schedule rows with whatever the catalog already knows about each title
// (poster, genres, synopsis, badges) so the schedule can render rich cards
// instead of bare text rows. Unknown titles simply keep their parsed fields.
async function enrichSchedule(items) {
  const slugs = [...new Set(items.map((a) => a.slug).filter(Boolean))];
  if (!slugs.length) return items;
  let rows = [];
  try {
    rows = await db
      .prepare(
        'SELECT slug,data FROM catalog WHERE slug IN (' + slugs.map(() => '?').join(',') + ')',
      )
      .all(...slugs);
  } catch {
    return items;
  }
  const bySlug = new Map(rows.map((r) => [r.slug, JSON.parse(r.data)]));
  return items.map((item) => {
    const known = bySlug.get(item.slug);
    if (!known) return item;
    return {
      ...item,
      poster: item.poster || known.poster || '',
      description: known.description || '',
      genres: known.genres || [],
      score: known.score || null,
      type: known.type || '',
      sub: known.sub || 0,
      dub: known.dub || 0,
      status: known.status || '',
    };
  });
}
export async function schedule(date, tz = 0) {
  return cached(`schedule:${date}:${tz}`, 300000, async () => {
    const time = Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 1000);
    const res = await (
      await fetchRemote(`${SITE}/ajax/schedule/date?tz=${Number(tz) || 0}&time=${time}`, {
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      })
    ).json();
    if (res.status !== 200 || !res.result) throw new Error('Schedule is unavailable.');
    return { items: await enrichSchedule(parseSchedule(res.result)), date, source: 'Anikoto' };
  }).catch(async () => {
    const data = await recent(1, 50).catch(() => ({ items: seed.latest }));
    const items = data.items
      .filter(
        (a) =>
          a.nextAir &&
          new Date((a.nextAir + Number(tz) * 3600) * 1000).toISOString().slice(0, 10) === date,
      )
      .map((a) => ({
        slug: a.slug,
        title: a.title,
        time: new Date((a.nextAir + Number(tz) * 3600) * 1000).toISOString().slice(11, 16),
        episode: a.nextEpisode,
        poster: a.poster,
        description: a.description || '',
        genres: a.genres || [],
        score: a.score || null,
        type: a.type || '',
        sub: a.sub || 0,
        dub: a.dub || 0,
        status: a.status || '',
      }));
    return { date, items, source: 'Anikoto', partial: true };
  });
}
export async function getStored(ref) {
  const row = await db.prepare('SELECT data FROM catalog WHERE id=? OR slug=?').get(ref, ref);
  return row ? JSON.parse(row.data) : null;
}
