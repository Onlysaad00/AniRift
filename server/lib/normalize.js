export const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
export const clean = (s) =>
  String(s || '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
export function normalizeAnime(a) {
  const terms = a.terms_by_type || {};
  return {
    id: String(a.id),
    slug: a.slug || String(a.id),
    title: clean(a.title || a.name),
    alternative: clean(a.alternative || a.jname),
    native: a.native || '',
    poster: a.poster || '',
    background: a.background_image || a.background || '',
    description: clean(a.description),
    sub: Number(a.is_sub ?? a.sub ?? 0),
    dub: Number(a.is_dub ?? a.dub ?? 0),
    total: Number(a.episodes ?? a.total ?? 0) || null,
    type: terms.type?.[0] || a.type || 'TV',
    genres: terms.genre || a.genres || [],
    studios: terms.studios || a.studios || [],
    producers: terms.producers || a.producers || [],
    status: a.status || '',
    score: Number(a.score) || null,
    duration: a.duration || '',
    season: a.season || '',
    year: Number(a.year) || null,
    aired: a.aired || '',
    source: a.source || '',
    rating: a.rating || '',
    malId: a.mal_id || null,
    anilistId: a.ani_id || null,
    updatedAt: a.updated_at || '',
    nextAir: Number(a.next_air_schedule_time) || null,
    nextEpisode: Number(a.next_air_ep) || null,
  };
}
