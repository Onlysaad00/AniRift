import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  Lightbulb,
  Flag,
  Plus,
  Users,
  Check,
  Play,
  Captions,
  Mic,
  Settings2,
  ExternalLink,
  Bookmark,
  FastForward,
} from 'lucide-react';
import { useApp } from '../context';
import { useRemote, send } from '../lib';
import { Loading, ErrorState, Breadcrumbs, Toggle, Empty } from '../components/UI';
import { EmbedPlayer, AniWatchPlayer } from '../components/Player';
import Episodes from '../components/Episodes';
import { AnimeInformation, RelatedAnime } from './Anime';
import Comments, { ReportModal } from '../components/Comments';
export default function Watch() {
  const { slug, ep } = useParams(),
    navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const { settings, updateSettings, history, record, setListModal, requireLogin, toast } = useApp();
  const { data, loading, error, refresh } = useRemote('/api/series/' + slug);
  const [provider, setProvider] = useState('anikoto'),
    [expanded, setExpanded] = useState(false),
    [lights, setLights] = useState(true),
    [report, setReport] = useState(null),
    [creatingRoom, setCreatingRoom] = useState(false);
  const player = useRef(),
    lastSave = useRef(0),
    startSaved = useRef(false);
  const requested = ep ? Number(ep.replace('ep-', '')) : null,
    episode = data?.episodes?.find((e) => e.number === (requested || data.episodes[0]?.number));
  const language = query.get('lang') === 'dub' ? 'dub' : 'sub';
  useEffect(() => {
    setProvider('anikoto');
    setLights(true);
    setExpanded(false);
  }, [slug]);
  useEffect(() => {
    lastSave.current = 0;
    startSaved.current = false;
  }, [episode?.id, language]);
  const progress = (position, duration) => {
    if (!data || !episode) return;
    if (Date.now() - lastSave.current > 12000) {
      lastSave.current = Date.now();
      record(data.anime, episode.number, position, duration);
    }
  };
  const go = (number, autoplay = false) =>
    navigate(`/watch/${slug}/ep-${number}?lang=${language}${autoplay ? '&autoplay=1' : ''}`);
  const index = data?.episodes?.findIndex((e) => e.id === episode?.id) || 0;
  const prev = data?.episodes?.[index - 1],
    next = data?.episodes?.[index + 1];
  useEffect(() => {
    const keys = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key.toLowerCase() === 'n' && next) go(next.number);
      if (e.key.toLowerCase() === 'b' && prev) go(prev.number);
      if (e.key === 'Escape') setLights(true);
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [next?.number, prev?.number, slug, language]);
  if (loading)
    return (
      <main className="page-width">
        <Loading text="Your episode is one moment away…" />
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
  const resume =
    history.find((a) => String(a.id) === String(anime.id) && a.episode === episode?.number)
      ?.position || 0;
  const createRoom = () =>
    requireLogin(async () => {
      setCreatingRoom(true);
      try {
        const result = await send('/api/rooms', {
          name: anime.title.slice(0, 65) + ' · Watch party',
          animeId: anime.id,
          episode: episode.number,
          private: false,
        });
        navigate('/watch2gether/' + result.room.id);
      } catch (e) {
        toast(e.message, 'error');
      } finally {
        setCreatingRoom(false);
      }
    });
  return (
    <main
      className={`page-width inner-page watch-page ${expanded ? 'theater-mode' : ''} ${!lights ? 'lights-off' : ''}`}
    >
      <Breadcrumbs
        items={[
          { label: anime.title, to: '/anime/' + anime.slug },
          { label: episode ? 'Episode ' + episode.number : 'Watch' },
        ]}
      />
      <div className="watch-page-heading">
        <div>
          <span className="eyebrow">NOW WATCHING</span>
          <h1>{anime.title}</h1>
        </div>
        <Link to={'/anime/' + anime.slug} className="text-link">
          Anime details <ChevronRight size={15} />
        </Link>
      </div>
      {!episode ? (
        <Empty
          title={
            episodes.length ? 'That episode isn’t available.' : 'This story is still on its way.'
          }
          message={
            episodes.length
              ? 'Choose an available episode below.'
              : 'There are no released episodes in the provider catalog yet.'
          }
        >
          {episodes.length ? (
            <Link className="btn primary" to={'/watch/' + slug + '/ep-' + episodes[0].number}>
              Start watching
            </Link>
          ) : (
            <button className="btn primary" onClick={() => setListModal(anime)}>
              Add to watchlist
            </button>
          )}
        </Empty>
      ) : (
        <>
          {!lights && <div className="cinema-dimmer" onClick={() => setLights(true)} />}
          <div className="watch-stage">
            <div className="player-column">
              <div className="player-shell">
                {provider === 'anikoto' ? (
                  <EmbedPlayer
                    key={episode.id + language + provider}
                    ref={player}
                    anime={anime}
                    episode={episode}
                    language={language}
                    autoStart={settings.autoPlay || query.get('autoplay') === '1'}
                    resume={resume}
                    autoSkip={settings.autoSkip}
                    onProgress={progress}
                    onReady={() => {
                      if (!startSaved.current) {
                        record(anime, episode.number, resume);
                        startSaved.current = true;
                      }
                    }}
                    onEnded={() => {
                      if (settings.autoNext && next) go(next.number, true);
                    }}
                    onSwitchProvider={() => setProvider('aniwatch')}
                  />
                ) : (
                  <AniWatchPlayer
                    key={anime.id + episode.id + language}
                    ref={player}
                    anime={anime}
                    episode={episode}
                    language={language}
                    resume={resume}
                    autoSkip={settings.autoSkip}
                    onProgress={progress}
                    onEnded={() => {
                      if (settings.autoNext && next) go(next.number, true);
                    }}
                    onSwitchProvider={() => setProvider('anikoto')}
                  />
                )}
              </div>
              <div className="player-toolbar">
                <div>
                  <button
                    className={expanded ? 'active' : ''}
                    onClick={() => setExpanded(!expanded)}
                  >
                    {expanded ? <Minimize size={15} /> : <Maximize size={15} />}
                    <span>{expanded ? 'Collapse' : 'Expand'}</span>
                  </button>
                  <button className={!lights ? 'active' : ''} onClick={() => setLights(!lights)}>
                    <Lightbulb size={16} />
                    <span>Light</span>
                  </button>
                  <i />
                  <Toggle
                    value={settings.autoPlay}
                    onChange={(v) => updateSettings({ autoPlay: v })}
                    label="Auto play"
                  />
                  <Toggle
                    value={settings.autoNext}
                    onChange={(v) => updateSettings({ autoNext: v })}
                    label="Auto next"
                  />
                  <Toggle
                    value={settings.autoSkip}
                    onChange={(v) => updateSettings({ autoSkip: v })}
                    label="Auto skip"
                  />
                </div>
                <button onClick={() => setReport('report')}>
                  <Flag size={14} />
                  Report
                </button>
              </div>
              <div className="server-panel">
                <div className="watching-episode">
                  <span>YOU’RE WATCHING</span>
                  <strong>Episode {String(episode.number).padStart(2, '0')}</strong>
                  <small>
                    {episode.title.toLowerCase() === `episode ${episode.number}`
                      ? anime.title
                      : episode.title}
                  </small>
                </div>
                <div className="server-options">
                  <div>
                    <span>
                      <Captions size={15} />
                      AUDIO
                    </span>
                    {['sub', 'dub'].map((x) => (
                      <button
                        key={x}
                        className={language === x ? 'active' : ''}
                        disabled={!episode.embeds?.[x]}
                        onClick={() => setQuery({ lang: x })}
                      >
                        {x === 'sub' ? <Captions size={13} /> : <Mic size={13} />}{' '}
                        {x === 'sub' ? 'English SUB' : 'English DUB'}
                      </button>
                    ))}
                  </div>
                  <div>
                    <span>
                      <Play size={14} />
                      SERVER
                    </span>
                    {['anikoto', 'aniwatch'].map((x) => (
                      <button
                        key={x}
                        className={provider === x ? 'active' : ''}
                        onClick={() => setProvider(x)}
                      >
                        {provider === x && <span className="server-live-dot" />}
                        {x === 'anikoto' ? 'Anikoto' : 'AniWatch'}
                      </button>
                    ))}
                  </div>
                  <p>
                    If a video won’t load, try a different server. Auto skip works when the provider
                    has timestamps.
                  </p>
                </div>
              </div>
            </div>
            <Episodes
              compact
              anime={anime}
              episodes={episodes}
              active={episode.number}
              language={language}
              onSelect={go}
            />
          </div>
          <div className="watch-bottom-toolbar">
            <div>
              <button className="btn secondary small" onClick={() => setListModal(anime)}>
                <Bookmark size={15} />
                Add to list
              </button>
              <button className="btn quiet small" onClick={createRoom} disabled={creatingRoom}>
                <Users size={16} />
                {creatingRoom ? 'Creating room…' : 'Watch together'}
              </button>
              <button
                className="btn quiet small skip-contribute"
                onClick={() => setReport('skip-time')}
              >
                <FastForward size={15} />
                Contribute skip times
              </button>
            </div>
            <div>
              <button
                className="btn secondary small"
                onClick={() => prev && go(prev.number)}
                disabled={!prev}
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <button
                className="btn primary small"
                onClick={() => next && go(next.number)}
                disabled={!next}
              >
                Next episode
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <div className="watch-help">
            <span>TIP</span>Press <kbd>B</kbd> for the previous episode and <kbd>N</kbd> for the
            next. Your progress is saved automatically.
            <a
              className="player-popout text-link"
              href={window.location.href}
              target="_blank"
              rel="noopener"
            >
              <ExternalLink size={12} />
              Open AniRift in a new tab
            </a>
          </div>
        </>
      )}
      <AnimeInformation anime={anime} compact />
      <RelatedAnime anime={anime} full={false} />
      <Comments
        key={episode?.id || anime.id}
        context={episode ? 'episode:' + anime.id + ':' + episode.number : 'anime:' + anime.id}
      />
      {report && (
        <ReportModal
          kind={report}
          context={`anime:${anime.id}:episode:${episode?.number || 0}:provider:${provider}:language:${language}`}
          onClose={() => setReport(null)}
        />
      )}
    </main>
  );
}
