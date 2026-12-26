import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Plus,
  Check,
  Star,
  Clock3,
  Share2,
  X,
  Flame,
  Sparkles,
  Bookmark,
  ArrowUpRight,
  History,
} from 'lucide-react';
import { useApp } from '../context';
import { useRemote, imgSrc, shortTime, getLocal, setLocal } from '../lib';
import {
  AnimeGrid,
  Image,
  SectionHeading,
  EpisodeBadges,
  SkeletonGrid,
  ErrorState,
  Empty,
} from '../components/UI';
import Rankings, { CommunityActivity, GenreCloud } from '../components/Rankings';
import { SchedulePanel } from './Schedule';
import { Alphabet } from '../components/Footer';
import { Pin } from 'lucide-react';
function PinnedAnnouncements() {
  const { data } = useRemote('/api/community/pinned', { cache: false });
  const [index, setIndex] = useState(0);
  const [hidden, setHidden] = useState(() => getLocal('hidden-pins', []));
  const posts = (data?.items || []).filter((p) => !hidden.includes(p.id));
  const post = posts[index % posts.length];
  if (!post) return null;
  return (
    <section className="pinned-announcement">
      <Pin size={18} />
      <Link to={'/community/post/' + post.id}>
        <small>PINNED · {post.category}</small>
        <strong>{post.title}</strong>
      </Link>
      {posts.length > 1 && (
        <button
          aria-label="Next pinned post"
          onClick={() => setIndex((i) => (i + 1) % posts.length)}
        >
          <ChevronRight size={18} />
        </button>
      )}
      <button
        aria-label="Dismiss pinned post"
        onClick={() => {
          const next = [...hidden, post.id];
          setHidden(next);
          setLocal('hidden-pins', next);
          setIndex(0);
        }}
      >
        <X size={16} />
      </button>
    </section>
  );
}
export function Spotlight({ items }) {
  const [index, setIndex] = useState(0),
    [hovered, setHovered] = useState(false);
  const { title, quickSave, library } = useApp();
  useEffect(() => {
    if (hovered || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % items.length), 12000);
    return () => clearInterval(timer);
  }, [hovered, items.length]);
  const a = items[index] || items[0];
  if (!a) return null;
  const name = title(a),
    mainName = name.includes(':') ? name.split(':')[0] : name,
    subName = name.includes(':') ? name.slice(name.indexOf(':') + 1).trim() : '';
  const saved = library.some((x) => String(x.id) === String(a.id));
  const move = (dir) => setIndex((i) => (i + dir + items.length) % items.length);
  return (
    <section
      className={`spotlight ${hovered ? 'paused' : ''}`}
      aria-roledescription="carousel"
      aria-label="Featured anime"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      <div className="spotlight-art" key={a.id}>
        <Image src={a.background || a.poster} alt="" fetchPriority="high" />
        <div className="spotlight-gradient" />
      </div>
      <span className="spotlight-rank" aria-hidden="true">
        #{index + 1}
      </span>
      <div className="spotlight-content" key={'copy' + a.id}>
        <div className="spotlight-eyebrow">
          <span className="spotlight-pill">
            <Sparkles size={13} />
            SPOTLIGHT
          </span>
          <span>#{String(index + 1).padStart(2, '0')} PICK OF THE RIFT</span>
        </div>
        <h1 className={mainName.length > 55 ? 'long-title' : ''}>{mainName}</h1>
        {subName && <h2>{subName}</h2>}
        <div className="spotlight-meta">
          {a.score > 0 && (
            <span className="hero-score">
              <Star size={14} fill="currentColor" />
              {a.score.toFixed(2)}
            </span>
          )}
          <span>{a.type || 'TV'}</span>
          <i />
          <span>
            <Clock3 size={13} />
            {a.duration || (a.total ? a.total + ' eps' : 'Anime')}
          </span>
          {a.year && (
            <>
              <i />
              <span>{a.year}</span>
            </>
          )}
          {a.aired && (
            <>
              <i />
              <span>{a.aired}</span>
            </>
          )}
          {a.total > 0 && (
            <>
              <i />
              <span>{a.total} eps</span>
            </>
          )}
          <span className="quality-badge">HD</span>
          <span className="hero-audio">SUB{a.dub > 0 ? ' / DUB' : ''}</span>
        </div>
        <p className="spotlight-synopsis">{a.description}</p>
        <div className="hero-genres">
          {a.genres?.slice(0, 3).map((g) => (
            <Link to={'/genre/' + g.toLowerCase().replace(/ /g, '-')} key={g}>
              {g}
            </Link>
          ))}
        </div>
        <div className="hero-buttons">
          <Link className="btn primary watch-btn" to={'/watch/' + a.slug}>
            <Play size={16} fill="currentColor" />
            Watch now
          </Link>
          <Link className="btn hero-details" to={'/anime/' + a.slug}>
            Details <ArrowRight size={17} />
          </Link>
          <button
            className={`hero-bookmark ${saved ? 'active' : ''}`}
            aria-label={saved ? 'Edit watchlist' : 'Add to watchlist'}
            title={saved ? 'In your watchlist' : 'Add to watchlist'}
            onClick={() => quickSave(a)}
          >
            {saved ? <Check size={22} /> : <Plus size={22} />}
          </button>
        </div>
      </div>
      <div className="spotlight-progress" aria-hidden="true">
        <i key={index} />
      </div>
      <div className="spotlight-thumbs" aria-label="Spotlight titles">
        {items.map((item, i) => (
          <button
            key={item.id}
            className={index === i ? 'active' : ''}
            onClick={() => setIndex(i)}
            aria-label={'Show spotlight ' + (i + 1) + ': ' + item.title}
            aria-current={index === i ? 'true' : undefined}
          >
            <Image src={item.poster} alt="" loading="lazy" />
            <span>#{i + 1}</span>
          </button>
        ))}
      </div>
      <div className="spotlight-bottom">
        <div className="spotlight-dots">
          {items.map((item, i) => (
            <button
              key={item.id}
              aria-label={'Show spotlight ' + (i + 1) + ': ' + item.title}
              aria-current={index === i ? 'true' : undefined}
              className={index === i ? 'active' : ''}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
        <div className="spotlight-controls">
          <span>
            <strong>{String(index + 1).padStart(2, '0')}</strong>
            <i>/</i>
            {String(items.length).padStart(2, '0')}
          </span>
          <button onClick={() => move(-1)} aria-label="Previous spotlight">
            <ChevronLeft size={20} />
          </button>
          <button onClick={() => move(1)} aria-label="Next spotlight">
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
    </section>
  );
}
export function ContinueWatching({ limit = 4 }) {
  const { history, title, removeHistory } = useApp();
  if (!history.length) return null;
  return (
    <section className="continue-section">
      <SectionHeading title="Pick up where you left off" icon={History}>
        <Link className="text-link" to="/history">
          View history <ArrowRight size={14} />
        </Link>
      </SectionHeading>
      <div className="continue-grid">
        {history.slice(0, limit).map((a) => (
          <article className="continue-card" key={a.id}>
            <Link to={'/watch/' + a.slug + '/ep-' + a.episode}>
              <Image src={a.background || a.poster} alt="" />
              <div className="continue-shade" />
              <span className="continue-play">
                <Play fill="currentColor" size={19} />
              </span>
              <div className="continue-info">
                <span>
                  EPISODE {String(a.episode).padStart(2, '0')}
                  {a.position > 0 && ` · ${shortTime(a.position)}`}
                </span>
                <h3>{title(a)}</h3>
              </div>
              {a.duration > 0 && (
                <div className="continue-progress">
                  <i style={{ width: Math.min(100, (a.position / a.duration) * 100) + '%' }} />
                </div>
              )}
            </Link>
            <button
              aria-label={'Remove ' + a.title + ' from history'}
              className="continue-remove"
              onClick={() => removeHistory(a)}
            >
              <X size={14} />
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
export function TrendingRail({ items }) {
  const rail = useRef(null);
  const { title } = useApp();
  const scroll = (dir) =>
    rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.8, behavior: 'smooth' });
  if (!items?.length) return null;
  return (
    <section className="trending-section">
      <SectionHeading title="Trending now" icon={Flame}>
        <div className="tiny-pager">
          <button onClick={() => scroll(-1)} aria-label="Scroll trending left">
            <ChevronLeft size={17} />
          </button>
          <button onClick={() => scroll(1)} aria-label="Scroll trending right">
            <ChevronRight size={17} />
          </button>
        </div>
        <Link className="text-link" to="/most-viewed">
          Most viewed <ArrowRight size={14} />
        </Link>
      </SectionHeading>
      <div className="trending-rail" ref={rail}>
        {items.slice(0, 12).map((a, i) => (
          <article className="trending-card" key={a.id}>
            <span className="trending-rank" aria-hidden="true">
              {i + 1}
            </span>
            <Link
              className="trending-poster"
              to={'/watch/' + a.slug}
              aria-label={'Watch ' + title(a)}
            >
              <Image src={a.poster} alt={title(a)} loading="lazy" />
              <span className="trending-play">
                <Play size={20} fill="currentColor" />
              </span>
              {a.score > 0 && (
                <span className="card-score">
                  <Star size={10} fill="currentColor" />
                  {Number(a.score).toFixed(1)}
                </span>
              )}
            </Link>
            <Link className="trending-title" to={'/anime/' + a.slug} title={title(a)}>
              {title(a)}
            </Link>
            <div className="trending-meta">
              <EpisodeBadges anime={a} compact />
              <span>
                {a.type}
                {a.year ? ` · ${a.year}` : ''}
              </span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
export default function Home() {
  const { data, loading, error, refresh } = useRemote('/api/home');
  const { copy, title } = useApp();
  const [tab, setTab] = useState('All'),
    [page, setPage] = useState(1),
    [notice, setNotice] = useState(() => !getLocal('share-dismissed', false));
  const extraPath =
    tab === 'All' && page > 1
      ? '/api/recent?page=' + page
      : tab === 'Sub' || tab === 'Dub'
        ? `/api/catalog?language=${tab.toLowerCase()}&sort=latest-updated&page=${page}`
        : tab === 'Trending'
          ? '/api/catalog?category=most-viewed&page=' + page
          : null;
  const { data: extra, loading: extraLoading } = useRemote(extraPath);
  const randomItems = useMemo(
    () =>
      data ? [...data.latest, ...data.spotlight].sort(() => Math.random() - 0.5).slice(0, 12) : [],
    [tab, page, data],
  );
  const latest =
    tab === 'Random'
      ? randomItems
      : extraPath
        ? (extra?.items || []).slice(0, 12)
        : data?.latest || [];
  if (error)
    return (
      <main className="page-width">
        <ErrorState error={error} retry={refresh} />
      </main>
    );
  if (loading && !data)
    return (
      <main className="page-width home-page">
        <div className="skeleton hero-skeleton" />
        <div className="content-columns">
          <SkeletonGrid />
          <div className="skeleton side-skeleton" />
        </div>
      </main>
    );
  return (
    <main className="page-width home-page">
      {data.stale && (
        <div className="inline-notice">
          Live updates are temporarily unavailable. You’re viewing a saved catalog snapshot.
          <button className="text-link" onClick={refresh} style={{ marginLeft: 12 }}>
            Retry updates
          </button>
        </div>
      )}
      <Spotlight
        items={data.spotlight?.length ? data.spotlight : (data.latest || []).slice(0, 9)}
      />
      <PinnedAnnouncements />
      <ContinueWatching />
      <TrendingRail items={data.trending} />
      {notice && (
        <div className="share-strip">
          <div>
            <span className="share-strip-icon">
              <Share2 size={17} />
            </span>
            <p>
              <strong>Good anime is better with friends.</strong>
              <span> Share AniRift and spread the love.</span>
            </p>
          </div>
          <div>
            <button
              onClick={() => copy(window.location.origin, 'AniRift link copied. Spread the love!')}
            >
              Share AniRift <ArrowUpRight size={14} />
            </button>
            <button
              className="icon-btn dismiss-share"
              aria-label="Dismiss share message"
              onClick={() => {
                setNotice(false);
                setLocal('share-dismissed', true);
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
      <div className="content-columns">
        <div className="main-column">
          <section className="latest-section">
            <SectionHeading title="Latest episodes" icon={Sparkles}>
              <div className="text-tabs">
                {['All', 'Sub', 'Dub', 'Trending', 'Random'].map((t) => (
                  <button
                    key={t}
                    className={t === tab ? 'active' : ''}
                    onClick={() => {
                      setTab(t);
                      setPage(1);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="tiny-pager">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                  aria-label="Previous latest episodes"
                >
                  <ChevronLeft size={17} />
                </button>
                <button onClick={() => setPage((p) => p + 1)} aria-label="More latest episodes">
                  <ChevronRight size={17} />
                </button>
              </div>
            </SectionHeading>
            {extraLoading ? (
              <SkeletonGrid />
            ) : latest.length ? (
              <AnimeGrid items={latest} />
            ) : (
              <Empty
                title="No episodes here yet"
                message="Try another category or go back to the previous page."
              />
            )}
            <Link className="browse-more" to="/latest-updated">
              Discover more episodes <ArrowRight size={15} />
            </Link>
          </section>
          <section className="upcoming-section">
            <SectionHeading title="Upcoming anime">
              <Link className="text-link" to="/status/not-yet-aired">
                View all <ArrowRight size={14} />
              </Link>
            </SectionHeading>
            <AnimeGrid items={data.upcoming.slice(0, 12)} />
          </section>
          <div className="mini-sections">
            {data.sections.map((s, i) => (
              <section key={s.title}>
                <h3>
                  {s.title === 'New Added' ? 'Newly added' : s.title}
                  <Link
                    to={
                      i === 2
                        ? '/status/finished-airing'
                        : i === 1
                          ? '/latest-added'
                          : '/new-release'
                    }
                    aria-label={'See all ' + s.title}
                  >
                    <ArrowUpRight size={17} />
                  </Link>
                </h3>
                <div>
                  {s.items.map((a) => (
                    <Link key={a.id} className="mini-anime" to={'/anime/' + a.slug}>
                      <Image src={a.poster} alt="" loading="lazy" />
                      <div>
                        <h4>{title(a)}</h4>
                        <div>
                          <EpisodeBadges anime={a} compact />
                          <span>{a.type}</span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <SchedulePanel compact />
        </div>
        <aside className="side-column">
          <Rankings data={data.top} />
          <CommunityActivity />
          <GenreCloud />
        </aside>
      </div>
      <section className="home-alphabet">
        <SectionHeading title="A–Z List">
          <Link className="text-link" to="/az-list">
            Browse all <ArrowRight size={14} />
          </Link>
        </SectionHeading>
        <p>Browse anime by title, from A to Z.</p>
        <Alphabet />
      </section>
    </main>
  );
}
