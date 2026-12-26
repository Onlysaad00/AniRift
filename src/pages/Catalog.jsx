import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  SlidersHorizontal,
  Search,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Grid2X2,
  Rows3,
  X,
  ArrowRight,
  Flame,
} from 'lucide-react';
import { useRemote, toQuery, slugify } from '../lib';
import {
  AnimeGrid,
  SkeletonGrid,
  Empty,
  ErrorState,
  Breadcrumbs,
  Pagination,
} from '../components/UI';
import Rankings, { CommunityCard } from '../components/Rankings';
import { Alphabet } from '../components/Footer';
const labelSlug = (s) =>
  String(s || '')
    .split('-')
    .map((x) => x.charAt(0).toUpperCase() + x.slice(1))
    .join(' ');
const currentYear = new Date().getFullYear();
const ChipGroup = ({ label, name, values, value, onChange }) => {
  const selected = String(value || '')
    .split(',')
    .filter(Boolean);
  const toggle = (v) =>
    onChange(
      name,
      selected.includes(v) ? selected.filter((x) => x !== v).join(',') : [...selected, v].join(','),
    );
  return (
    <div className="filter-field chip-group">
      <span>{label}</span>
      <div className="chip-group-options">
        {values.map((x) => {
          const v = typeof x === 'object' ? x.value : x;
          const l = typeof x === 'object' ? x.label : x;
          return (
            <button
              type="button"
              key={v}
              className={selected.includes(v) ? 'active' : ''}
              aria-pressed={selected.includes(v)}
              onClick={() => toggle(v)}
            >
              {l}
            </button>
          );
        })}
      </div>
    </div>
  );
};
const MenuSelect = ({ label, name, values, value, onChange, empty = 'All' }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const options = [
    { value: '', label: empty },
    ...values.map((x) => (typeof x === 'object' ? x : { value: x, label: x })),
  ];
  const current = options.find((o) => String(o.value) === String(value || '')) || options[0];
  return (
    <div className="filter-field menu-select" ref={ref}>
      <span>{label}</span>
      <button
        type="button"
        className={`menu-select-btn${open ? ' open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {current.label}
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="menu-select-list" role="listbox" aria-label={label}>
          {options.map((o) => (
            <button
              type="button"
              key={o.value || '__all'}
              role="option"
              aria-selected={String(o.value) === String(value || '')}
              className={String(o.value) === String(value || '') ? 'active' : ''}
              onClick={() => {
                onChange(name, o.value);
                setOpen(false);
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
export default function Catalog() {
  const location = useLocation(),
    navigate = useNavigate(),
    params = useParams();
  const query = new URLSearchParams(location.search),
    path = location.pathname.split('/')[1];
  const filters = useMemo(() => {
    const q = Object.fromEntries(new URLSearchParams(location.search));
    q.q = q.keyword || q.q || '';
    delete q.keyword;
    if (path === 'genre') q.genre = params.slug;
    if (path === 'type')
      q.type = params.type?.toLowerCase() === 'movie' ? 'Movie' : params.type?.toUpperCase();
    if (path === 'status') q.status = params.status;
    if (path === 'studio') q.studio = params.slug;
    if (path === 'producer') q.producer = params.slug;
    if (
      ['most-viewed', 'most-popular', 'latest-updated', 'new-release', 'latest-added'].includes(
        path,
      )
    )
      q.category = path === 'most-popular' ? 'most-viewed' : path;
    if (path === 'az-list') q.letter = params.letter || 'all';
    q.page = Number(q.page) || 1;
    return q;
  }, [location.pathname, location.search]);
  const [draft, setDraft] = useState(filters),
    [filterOpen, setFilterOpen] = useState(path === 'filter'),
    [advanced, setAdvanced] = useState(false),
    [genreOpen, setGenreOpen] = useState(false),
    [list, setList] = useState(false);
  useEffect(() => setDraft(filters), [filters]);
  const { data: genreData } = useRemote('/api/genres');
  const { data, loading, error, refresh } = useRemote('/api/catalog?' + toQuery(filters));
  const heading =
    path === 'search'
      ? `Results for “${filters.q}”`
      : path === 'genre'
        ? `${genreData?.items.find((g) => g.slug === params.slug)?.name || labelSlug(params.slug)} anime`
        : path === 'type'
          ? params.type?.toLowerCase() === 'movie'
            ? 'Anime movies'
            : labelSlug(params.type) + ' series'
          : path === 'status'
            ? {
                'currently-airing': 'Top airing anime',
                'not-yet-aired': 'Upcoming anime',
                'finished-airing': 'Completed anime',
              }[params.status] || labelSlug(params.status)
            : path === 'az-list'
              ? 'Anime, from A to Z'
              : path === 'studio'
                ? `${labelSlug(params.slug)} anime`
                : path === 'producer'
                  ? `Produced by ${labelSlug(params.slug)}`
                  : {
                      'most-viewed': 'Most popular anime',
                      'most-popular': 'Most popular anime',
                      'latest-updated': 'Latest episodes',
                      'new-release': 'New releases',
                      'latest-added': 'Newly added anime',
                    }[path] || 'Find your next obsession.';
  const change = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  const apply = (e) => {
    e?.preventDefault();
    const { page, category, letter, studio, producer, ...rest } = draft;
    navigate('/filter?' + toQuery(rest));
  };
  const changePage = (page) => {
    const p = new URLSearchParams(location.search);
    p.set('page', String(page));
    navigate(location.pathname + '?' + p.toString());
    document
      .querySelector('.catalog-results')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const clear = () => navigate('/filter');
  const active = Object.entries(filters).filter(
    ([k, v]) => v && !['page', 'category', 'letter', 'q'].includes(k),
  );
  return (
    <main className="page-width inner-page catalog-page">
      <Breadcrumbs items={[{ label: path === 'search' ? 'Search' : 'Explore anime' }]} />
      <div className="page-intro catalog-intro">
        <div>
          <span className="eyebrow">
            {path === 'most-viewed'
              ? 'THE ANIME EVERYONE IS TALKING ABOUT'
              : 'THERE’S A WHOLE WORLD TO DISCOVER'}
          </span>
          <h1>{heading}</h1>
          <p>
            {path === 'search'
              ? 'The next great story is just a click away.'
              : 'From all-time classics to your next hidden gem. Find something that feels like you.'}
          </p>
        </div>
        <button
          className={`btn secondary ${filterOpen ? 'selected' : ''}`}
          onClick={() => setFilterOpen(!filterOpen)}
        >
          <SlidersHorizontal size={17} />
          Filters{filterOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      </div>
      {path === 'az-list' && (
        <div className="catalog-alphabet">
          <Alphabet
            active={params.letter || 'all'}
            onSelect={(l) => navigate('/az-list/' + (l === 'all' ? '' : l))}
          />
        </div>
      )}
      {filterOpen && (
        <form className="filter-panel" onSubmit={apply}>
          <div className="filter-search">
            <Search size={19} />
            <input
              value={draft.q || ''}
              onChange={(e) => change('q', e.target.value)}
              placeholder="Search by anime title…"
              aria-label="Filter anime title"
            />
            <span>Refine your rift.</span>
          </div>
          <div className="filter-fields">
            <ChipGroup
              label="Type"
              name="type"
              values={['TV', 'Movie', 'OVA', 'ONA', 'Special', 'TV_SHORT', 'TV Special', 'Music']}
              value={draft.type}
              onChange={change}
            />
            <ChipGroup
              label="Status"
              name="status"
              values={[
                { value: 'currently-airing', label: 'Currently airing' },
                { value: 'finished-airing', label: 'Finished airing' },
                { value: 'not-yet-aired', label: 'Not yet aired' },
              ]}
              value={draft.status}
              onChange={change}
            />
            <MenuSelect
              label="Year"
              name="year"
              values={Array.from({ length: currentYear - 1979 }, (_, i) => String(currentYear - i))}
              value={draft.year}
              onChange={change}
            />
            <ChipGroup
              label="Season"
              name="season"
              values={['winter', 'spring', 'summer', 'fall'].map((s) => ({
                value: s,
                label: labelSlug(s),
              }))}
              value={draft.season}
              onChange={change}
            />
            <ChipGroup
              label="Language"
              name="language"
              values={[
                { value: 'sub', label: 'Subtitled' },
                { value: 'dub', label: 'Dubbed' },
              ]}
              value={draft.language}
              onChange={change}
            />
            <MenuSelect
              label="Sort by"
              name="sort"
              empty="Default"
              values={[
                { value: 'latest-updated', label: 'Latest updated' },
                { value: 'latest-added', label: 'Latest added' },
                { value: 'score', label: 'Highest rated' },
                { value: 'name-az', label: 'Name A–Z' },
                { value: 'release-date', label: 'Release date' },
                { value: 'most-viewed', label: 'Most viewed' },
                { value: 'number_of_episodes', label: 'Episode count' },
              ]}
              value={draft.sort}
              onChange={change}
            />
          </div>
          <div className="filter-expanders">
            <button
              type="button"
              onClick={() => setGenreOpen(!genreOpen)}
              className={genreOpen ? 'active' : ''}
            >
              Genres {draft.genre && <span>{draft.genre.split(',').length}</span>}
              <ChevronDown size={14} />
            </button>
            <button
              type="button"
              onClick={() => setAdvanced(!advanced)}
              className={advanced ? 'active' : ''}
            >
              More filters
              <ChevronDown size={14} />
            </button>
          </div>
          {genreOpen && (
            <div className="genre-checkboxes">
              {genreData?.items.map((g) => (
                <label key={g.id}>
                  <input
                    type="checkbox"
                    checked={String(draft.genre || '')
                      .split(',')
                      .includes(g.slug)}
                    onChange={(e) => {
                      const arr = String(draft.genre || '')
                        .split(',')
                        .filter(Boolean);
                      change(
                        'genre',
                        e.target.checked
                          ? [...arr, g.slug].join(',')
                          : arr.filter((x) => x !== g.slug).join(','),
                      );
                    }}
                  />
                  {g.name}
                </label>
              ))}
            </div>
          )}
          {advanced && (
            <div className="filter-fields advanced">
              <ChipGroup
                label="Age rating"
                name="rating"
                values={['G', 'PG', 'PG-13', 'R', 'R+', 'Rx']}
                value={draft.rating}
                onChange={change}
              />
              <ChipGroup
                label="Source"
                name="source"
                values={[
                  'manga',
                  'original',
                  'light_novel',
                  'video_game',
                  'visual_novel',
                  'novel',
                  'web_novel',
                  'web_manga',
                  'other',
                ].map((s) => ({ value: s, label: labelSlug(s.replaceAll('_', '-')) }))}
                value={draft.source}
                onChange={change}
              />
              <label className="filter-field">
                <span>Minimum episodes</span>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  placeholder="Any"
                  value={draft.ep_min || ''}
                  onChange={(e) => change('ep_min', e.target.value)}
                />
              </label>
              <label className="filter-field">
                <span>Maximum episodes</span>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  placeholder="Any"
                  value={draft.ep_max || ''}
                  onChange={(e) => change('ep_max', e.target.value)}
                />
              </label>
            </div>
          )}
          <div className="filter-actions">
            <span>Find the story you’re in the mood for.</span>
            <button
              className="btn quiet"
              type="button"
              onClick={() => {
                setDraft({ q: '' });
                clear();
              }}
            >
              <RotateCcw size={14} />
              Reset
            </button>
            <button className="btn primary" type="submit">
              <SlidersHorizontal size={15} />
              Apply filters
            </button>
          </div>
        </form>
      )}
      {active.length > 0 && (
        <div className="active-filters">
          {active.flatMap(([k, v]) =>
            String(v)
              .split(',')
              .filter(Boolean)
              .map((single) => (
                <button
                  key={k + ':' + single}
                  onClick={() => {
                    const next = { ...filters };
                    const rest = String(next[k])
                      .split(',')
                      .filter((x) => x !== single);
                    if (rest.length) next[k] = rest.join(',');
                    else delete next[k];
                    delete next.page;
                    navigate('/filter?' + toQuery(next));
                  }}
                >
                  <span>{labelSlug(k)}:</span> {labelSlug(single)}
                  <X size={12} />
                </button>
              )),
          )}
          <button onClick={clear}>Clear all</button>
        </div>
      )}
      <div className="content-columns">
        <div className="main-column catalog-results">
          <div className="catalog-toolbar">
            <span>
              {loading
                ? 'Finding your next favorite…'
                : data?.items.length
                  ? `Page ${data.page} of ${data.totalPages}${data.stale ? ' · Saved catalog' : ''}`
                  : 'No results'}
              {filters.q && <strong> for “{filters.q}”</strong>}
            </span>
            <div className="view-toggle">
              <button
                className={!list ? 'active' : ''}
                aria-label="Grid view"
                onClick={() => setList(false)}
              >
                <Grid2X2 size={17} />
              </button>
              <button
                className={list ? 'active' : ''}
                aria-label="List view"
                onClick={() => setList(true)}
              >
                <Rows3 size={17} />
              </button>
            </div>
          </div>
          {data?.notice && <p className="inline-notice">{data.notice}</p>}
          {loading ? (
            <SkeletonGrid count={18} />
          ) : error ? (
            <ErrorState error={error} retry={refresh} />
          ) : data?.items.length ? (
            <>
              <AnimeGrid items={data.items} list={list} />
              <Pagination
                page={Number(filters.page) || 1}
                totalPages={data.totalPages}
                onPage={changePage}
              />
            </>
          ) : (
            <Empty
              title="Nothing in this rift yet."
              message="Try a different anime title or loosen your filters. Your next favorite is out there."
            >
              <button className="btn primary" onClick={clear}>
                Explore all anime <ArrowRight size={16} />
              </button>
            </Empty>
          )}
        </div>
        <aside className="side-column">
          <Rankings short />
          <CommunityCard />
        </aside>
      </div>
    </main>
  );
}
