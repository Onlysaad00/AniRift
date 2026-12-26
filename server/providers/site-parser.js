// Original parser: extracts public metadata only; never forwards source scripts, ads, or HTML.
import * as cheerio from 'cheerio';
import { clean, slugify } from '../lib/normalize.js';
export function parseCard($, el) {
  const c = $(el),
    poster = c.find('[data-tip]').first();
  const link = c.is('a') ? c.attr('href') : c.find('a[href*="/watch/"]').first().attr('href');
  const slug = link?.match(/\/watch\/([^/?#]+)/)?.[1];
  const img = c.find('img').first();
  const name = c.find('.name,.d-title').first();
  const title = clean(name.text() || img.attr('alt'));
  if (!slug || !title || !poster.attr('data-tip')) return null;
  const meta = c.find('.meta').first();
  const dots = meta
    .find('.dot')
    .map((i, x) => clean($(x).text()))
    .get();
  const foundType = dots.find((t) =>
    /^(TV|Movie|OVA|ONA|Special|Music|TV Short|TV Special)$/i.test(t),
  );
  const foundTotal = dots.find((t) => /^\d+\s+Eps?$/i.test(t));
  return {
    id: String(poster.attr('data-tip')),
    slug,
    title,
    alternative: name.attr('data-jp') || '',
    poster: img.attr('data-src') || img.attr('src') || '',
    sub: parseInt(c.find('.ep-status.sub').first().text()) || 0,
    dub: parseInt(c.find('.ep-status.dub').first().text()) || 0,
    total: parseInt(c.find('.ep-status.total').first().text()) || parseInt(foundTotal) || null,
    type: clean(c.find('.meta .right').first().text()) || foundType || 'TV',
    score: parseFloat(c.find('.rated > span,.score').first().text()) || null,
    genres: c
      .find('.genre a')
      .map((i, x) => clean($(x).text()))
      .get(),
    episode: Number(link.match(/\/ep-(\d+)/)?.[1]) || null,
  };
}
export const unique = (items) => [...new Map(items.filter(Boolean).map((x) => [x.id, x])).values()];
export function parseCards($, scope) {
  return unique(
    $(scope)
      .map((i, el) => parseCard($, el))
      .get(),
  );
}
export function parseHome(html) {
  const $ = cheerio.load(html);
  const latest = parseCards($, '#recent-update .items > .item');
  const upcoming = parseCards($, '#upcoming-anime .items > .item');
  const top = Object.fromEntries(
    ['day', 'week', 'month'].map((period) => [
      period,
      parseCards($, `#top-anime .tab-content[data-name="${period}"] .items > .item`),
    ]),
  );
  const sections = $('section.top-table')
    .map((i, el) => ({
      title: clean($(el).find('.head').text()),
      items: parseCards($, $(el).find('.items > .item')),
    }))
    .get();
  const all = unique([
    ...latest,
    ...upcoming,
    ...Object.values(top).flat(),
    ...sections.flatMap((x) => x.items),
  ]);
  let slideScope = null;
  for (const sel of [
    '#hotest .swiper-slide',
    '#spotlight .swiper-slide',
    '.spotlight .swiper-slide',
    '#hero .swiper-slide',
  ]) {
    const found = $(sel);
    if (found.length) {
      slideScope = found;
      break;
    }
  }
  const parsedSpotlight = (slideScope ? slideScope.toArray() : [])
    .map((el) => {
      const c = $(el),
        slug = c
          .find('.actions a[href*="/watch/"], a[href*="/watch/"]')
          .first()
          .attr('href')
          ?.match(/\/watch\/([^/]+)/)?.[1];
      if (!slug) return null;
      const other = all.find((x) => x.slug === slug);
      const img = c.find('img').first();
      const background =
        c
          .find('.image div')
          .attr('style')
          ?.match(/url\(['"]?([^'"\)]+)/)?.[1] ||
        img.attr('data-src') ||
        img.attr('src') ||
        other?.poster ||
        '';
      const description =
          clean(c.find('.synopsis,.desc,.description').first().text()) ||
          clean(c.find('p').first().text()),
        aired = clean(c.find('.date').text());
      let rating = clean(c.find('.rating,.score').first().text());
      if (!parseFloat(rating)) {
        const m = c.text().match(/\b(10\.\d{2}|[0-9]\.\d{2})\b/);
        rating = m ? m[1] : rating;
      }
      if (other)
        return {
          ...other,
          title: clean(c.find('.title').text()) || other.title,
          description,
          background,
          rating,
          aired,
        };
      // The featured title is not in today's card lists; keep the slide's own
      // metadata instead of dropping it back to a stale snapshot title.
      const title = clean(c.find('.title').text()) || clean(img.attr('alt'));
      if (!title) return null;
      return {
        id: slug,
        slug,
        title,
        alternative: '',
        poster: background,
        background,
        description,
        sub: 0,
        dub: 0,
        total: null,
        type: 'TV',
        score: parseFloat(rating) || null,
        genres: [],
        episode: null,
        rating,
        aired,
      };
    })
    .filter(Boolean);
  // If the upstream carousel markup is not recognized, rotate today's top
  // titles as the spotlight so the hero still refreshes with the catalog.
  const spotlight = parsedSpotlight.length
    ? parsedSpotlight
    : unique(top.day)
        .slice(0, 9)
        .map((a) => ({ ...a, background: a.poster }));
  const genres = $('#menu a[href^="/genre/"]')
    .map((i, el) => ({ slug: $(el).attr('href').split('/').pop(), name: clean($(el).text()) }))
    .get();
  return {
    spotlight,
    latest,
    upcoming,
    top,
    // Today's most-viewed titles power the Trending rail and popular searches.
    trending: top.day,
    popular: top.day,
    sections,
    genres,
    updatedAt: new Date().toISOString(),
    source: 'Anikoto',
  };
}
export function parseCatalog(html) {
  const $ = cheerio.load(html);
  const items = parseCards($, '.ani.items > .item');
  const pages = $('.pagination a[href]')
    .map(
      (i, x) =>
        Number(
          $(x)
            .attr('href')
            ?.match(/[?&]page=(\d+)/)?.[1],
        ) || 1,
    )
    .get();
  return {
    items,
    page: Number($('.pagination .active').text()) || 1,
    totalPages: Math.max(1, ...pages),
    hasNext: !!$('.pagination a[rel="next"]').length,
    source: 'Anikoto',
    updatedAt: new Date().toISOString(),
  };
}
export function parseWatch(html) {
  const $ = cheerio.load(html);
  return {
    id: $('#watch-main').attr('data-id'),
    recommendations: parseCards($, 'aside.sidebar .items > .item,aside.side .items > .item'),
    related: parseCards($, '#watch-order .items > .item'),
    seasons: $('#ani-seasons a[href*="/watch/"]')
      .map((i, el) => ({
        slug: $(el)
          .attr('href')
          .match(/\/watch\/([^/?#]+)/)?.[1],
        title: clean($(el).text()),
        poster: $(el).find('img').attr('src'),
      }))
      .get(),
    background:
      $('#player')
        .attr('style')
        ?.match(/url\(['"]?([^'"\)]+)/)?.[1] || '',
  };
}
export function parseFilterOptions(html) {
  const $ = cheerio.load(html);
  return $('input[name="genre[]"]')
    .map((i, el) => ({
      id: $(el).attr('value'),
      name: clean($(el).parent().text()),
      slug: slugify($(el).parent().text()),
    }))
    .get();
}
export function parseSchedule(html) {
  const $ = cheerio.load(html);
  return $('a[href*="/watch/"]')
    .map((i, el) => {
      const c = $(el);
      return {
        slug: c.attr('href')?.match(/\/watch\/([^/?#]+)/)?.[1],
        title: clean(c.find('.name,.title').text()),
        time: clean(c.find('.time').text()),
        episode:
          parseInt(
            c
              .find('.ep,.episode')
              .text()
              .replace(/[^0-9]/g, ''),
          ) || null,
        raw: clean(c.text()),
      };
    })
    .get();
}
