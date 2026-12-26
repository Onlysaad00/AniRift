import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Play,
  Plus,
  Check,
  Star,
  Share2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Film,
  ArrowRight,
  Heart,
  CalendarDays,
} from 'lucide-react';
import { useApp } from '../context';
import { api, send, useRemote, slugify, imgSrc } from '../lib';
import {
  Image,
  Loading,
  ErrorState,
  Breadcrumbs,
  EpisodeBadges,
  SectionHeading,
  AnimeGrid,
  Modal,
  Empty,
} from '../components/UI';
import Episodes from '../components/Episodes';
import Comments from '../components/Comments';
export function AnimeInformation({ anime: a, compact = false }) {
  const { title, setListModal, library, history, copy, requireLogin, toast } = useApp();
  const [more, setMore] = useState(false),
    [ratingModal, setRatingModal] = useState(false),
    [rating, setRating] = useState(8),
    [trailer, setTrailer] = useState(null),
    [trailerLoading, setTrailerLoading] = useState(false);
  const { data: ratings, refresh: refreshRatings } = useRemote('/api/community/ratings/' + a.id, {
    cache: false,
  });
  const saved = library.find((x) => String(x.id) === String(a.id));
  const watched = history.find((x) => String(x.id) === String(a.id));
  const getTrailer = async () => {
    if (!a.malId) {
      toast('No trailer is listed for this anime.');
      return;
    }
    setTrailerLoading(true);
    try {
      const r = await api('/api/metadata/' + a.malId);
      if (r.trailer) setTrailer(r.trailer);
      else toast('No trailer is listed for this anime.');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setTrailerLoading(false);
    }
  };
  const details = [
    ['Japanese', a.native || a.alternative],
    ['Type', <Link to={'/type/' + a.type.toLowerCase()}>{a.type}</Link>],
    ['Status', <Link to={'/status/' + slugify(a.status)}>{a.status || 'Not listed'}</Link>],
    [
      'Premiered',
      a.year ? (
        <Link to={'/filter?year=' + a.year + '&season=' + a.season.toLowerCase()}>
          {a.season} {a.year}
        </Link>
      ) : (
        'Not listed'
      ),
    ],
    ['Aired', a.aired || 'Not listed'],
    ['Duration', a.duration || 'Not listed'],
    ['Episodes', a.total || a.sub || 'Not listed'],
    [
      'Studios',
      a.studios?.length
        ? a.studios.map((s, i) => (
            <React.Fragment key={s}>
              {i > 0 ? ', ' : ''}
              <Link to={'/studio/' + slugify(s)}>{s}</Link>
            </React.Fragment>
          ))
        : 'Not listed',
    ],
    [
      'Producers',
      a.producers?.length
        ? a.producers.map((s, i) => (
            <React.Fragment key={s}>
              {i > 0 ? ', ' : ''}
              <Link to={'/producer/' + slugify(s)}>{s}</Link>
            </React.Fragment>
          ))
        : 'Not listed',
    ],
  ];
  return (
    <section className={`anime-information ${compact ? 'compact' : ''}`}>
      <div className="detail-poster">
        <Image src={a.poster} alt={title(a)} />
        {!compact && (
          <button className="trailer-btn" onClick={getTrailer} disabled={trailerLoading}>
            <Film size={15} />
            {trailerLoading ? 'Loading…' : 'Watch trailer'}
            <ExternalLink size={12} />
          </button>
        )}
      </div>
      <div className="detail-content">
        <div className="detail-kicker">
          <span className="quality-badge">HD</span>
          <EpisodeBadges anime={a} />
          <span>{a.rating || a.type}</span>
          {a.status === 'Currently Airing' && (
            <span className="airing-label">
              <i />
              Currently airing
            </span>
          )}
        </div>
        <h1>{title(a)}</h1>
        <p className="alternate-title">{a.alternative}</p>
        <div className="detail-genres">
          {a.genres.map((g) => (
            <Link key={g} to={'/genre/' + slugify(g)}>
              {g}
            </Link>
          ))}
        </div>
        <p className={`anime-description ${more ? 'expanded' : ''}`}>
          {a.description || 'A synopsis has not been supplied for this title yet.'}
        </p>
        {a.description?.length > 300 && (
          <button className="read-more" onClick={() => setMore(!more)}>
            {more ? 'Show less' : 'Read more'}
            {more ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        )}
        <div className="detail-buttons">
          {!compact && (
            <Link
              to={'/watch/' + a.slug + (watched?.episode ? '/ep-' + watched.episode : '')}
              className="btn primary"
            >
              <Play size={16} fill="currentColor" />
              {watched?.episode ? `Resume EP ${watched.episode}` : 'Watch now'}
            </Link>
          )}
          <button className="btn secondary" onClick={() => setListModal(a)}>
            {saved ? <Check size={17} /> : <Plus size={17} />}{' '}
            {saved ? saved.folder : 'Add to watchlist'}
          </button>
          <button
            className="btn quiet"
            onClick={() => copy(window.location.origin + '/anime/' + a.slug)}
          >
            <Share2 size={16} />
            Share
          </button>
          {compact && (
            <Link className="btn quiet" to={'/anime/' + a.slug}>
              Full details
              <ArrowRight size={15} />
            </Link>
          )}
        </div>
        {!compact && a.nextEpisode && a.nextAir * 1000 > Date.now() && (
          <p className="next-episode-note">
            <CalendarDays size={14} />
            Episode {a.nextEpisode} is predicted to arrive on{' '}
            {new Date(a.nextAir * 1000).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </p>
        )}
        {!compact && (
          <div className="anime-facts">
            {details.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
      {!compact && (
        <aside className="anime-rating">
          <span className="rating-star">
            <Star size={27} fill="currentColor" />
          </span>
          <strong>{a.score ? a.score.toFixed(2) : '—'}</strong>
          <span>MYANIMELIST SCORE</span>
          {a.malId && (
            <a href={'https://myanimelist.net/anime/' + a.malId} target="_blank" rel="noreferrer">
              View on MAL
              <ExternalLink size={11} />
            </a>
          )}
          {a.anilistId && (
            <a href={'https://anilist.co/anime/' + a.anilistId} target="_blank" rel="noreferrer">
              View on AniList
              <ExternalLink size={11} />
            </a>
          )}
          <div className="rating-divider" />
          <h4>Your take matters.</h4>
          <p>
            {ratings?.count
              ? `${Number(ratings.average).toFixed(1)} from ${ratings.count} AniRift rating${ratings.count === 1 ? '' : 's'}`
              : 'Be the first to rate this anime on AniRift.'}
          </p>
          <button
            className="btn secondary small full"
            onClick={() => requireLogin(() => setRatingModal(true))}
          >
            <Star size={14} />
            {ratings?.yourRating ? `Your rating: ${ratings.yourRating}/10` : 'Rate this anime'}
          </button>
        </aside>
      )}
      {ratingModal && (
        <Modal title="How was the adventure?" onClose={() => setRatingModal(false)}>
          <p className="muted">Rate {title(a)} from 1 to 10.</p>
          <div className="rating-options">
            {Array.from({ length: 10 }, (_, i) => (
              <button
                key={i}
                className={i + 1 <= rating ? 'active' : ''}
                onClick={() => setRating(i + 1)}
                aria-label={'Rate ' + (i + 1) + ' out of 10'}
              >
                <Star size={22} fill="currentColor" />
              </button>
            ))}
          </div>
          <p className="rating-preview">
            {rating}
            <span>/ 10</span>
          </p>
          <button
            className="btn primary full"
            onClick={async () => {
              try {
                await send('/api/community/ratings/' + a.id, { score: rating });
                refreshRatings();
                setRatingModal(false);
                toast('Your rating has been saved.');
              } catch (e) {
                toast(e.message, 'error');
              }
            }}
          >
            Save rating
          </button>
        </Modal>
      )}
      {trailer && (
        <Modal title="Official trailer" wide onClose={() => setTrailer(null)}>
          <iframe
            className="trailer-frame"
            src={trailer}
            title={'Trailer for ' + a.title}
            allowFullScreen
            allow="autoplay; fullscreen"
          />
        </Modal>
      )}
    </section>
  );
}
export function RelatedAnime({ anime, full = true }) {
  const { data } = useRemote('/api/related/' + anime.slug);
  return (
    <>
      {data?.seasons?.length > 0 && (
        <section className="related-seasons">
          <SectionHeading title="More of this story" />
          <div>
            {data.seasons.map((s, i) => (
              <Link
                key={s.slug + '-' + i}
                className={s.slug === anime.slug ? 'active' : ''}
                to={'/anime/' + s.slug}
              >
                <span>CHAPTER {String(i + 1).padStart(2, '0')}</span>
                <strong>{s.title || 'Season ' + (i + 1)}</strong>
                <ArrowRight size={17} />
              </Link>
            ))}
          </div>
        </section>
      )}
      {data?.recommendations?.length > 0 && (
        <section className="recommendations">
          <SectionHeading title="You might also like">
            <Link to="/most-viewed" className="text-link">
              Keep exploring <ArrowRight size={14} />
            </Link>
          </SectionHeading>
          <AnimeGrid
            items={data.recommendations.filter((a) => a.id !== anime.id).slice(0, full ? 12 : 6)}
          />
        </section>
      )}
    </>
  );
}
export default function Anime() {
  const { slug } = useParams();
  const { data, loading, error, refresh } = useRemote('/api/series/' + slug);
  const [language, setLanguage] = useState('sub');
  if (loading)
    return (
      <main className="page-width">
        <Loading text="Finding your next story…" />
      </main>
    );
  if (error)
    return (
      <main className="page-width">
        <ErrorState error={error} retry={refresh} />
      </main>
    );
  if (!data) return null;
  const { anime, episodes } = data;
  return (
    <main className="page-width inner-page anime-detail-page">
      <Breadcrumbs
        items={[
          { label: anime.type, to: '/type/' + anime.type.toLowerCase() },
          { label: anime.title },
        ]}
      />
      <div
        className="detail-backdrop"
        style={{ backgroundImage: `url("${imgSrc(anime.background || anime.poster)}")` }}
      />
      <AnimeInformation anime={anime} />
      <div className="detail-episode-section">
        <div className="section-heading">
          <h2>
            <Play size={20} />
            Every episode. One place.
          </h2>
          <div className="segmented">
            {['sub', 'dub'].map((x) => (
              <button
                key={x}
                className={language === x ? 'active' : ''}
                onClick={() => setLanguage(x)}
              >
                {x.toUpperCase()} <span>{episodes.filter((e) => e.embeds[x]).length}</span>
              </button>
            ))}
          </div>
        </div>
        {episodes.length ? (
          <Episodes anime={anime} episodes={episodes} language={language} active={0} />
        ) : (
          <Empty
            icon={CalendarDays}
            title="The next adventure is on its way"
            message="Episodes haven’t been released by the provider yet. Save this title to your watchlist."
          />
        )}
      </div>
      <RelatedAnime anime={anime} />
      <Comments context={'anime:' + anime.id} />
    </main>
  );
}
