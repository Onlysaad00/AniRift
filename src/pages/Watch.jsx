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
  Settings2,
  ExternalLink,
  Bookmark,
  FastForward,
  CalendarClock,
  X,
} from 'lucide-react';
import { useApp } from '../context';
import { useRemote, send, getLocal, setLocal } from '../lib';
import { Loading, ErrorState, Breadcrumbs, Empty } from '../components/UI';
import { EmbedPlayer, AniWatchPlayer } from '../components/Player';
import Episodes from '../components/Episodes';
import { AnimeInformation, RelatedAnime } from './Anime';
import Comments, { ReportModal } from '../components/Comments';
function NextEpisodeCountdown({ anime }) {
  const [now, setNow] = useState(() => Date.now());
  const dismissKey = 'next-ep-dismissed:' + anime.id + ':' + anime.nextEpisode;
  const [dismissed, setDismissed] = useState(() => getLocal(dismissKey, false));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const target = anime.nextAir ? anime.nextAir * 1000 : 0;
  if (dismissed || !anime.nextEpisode || !target || target <= now) return null;
  const diff = target - now;
  const days = Math.floor(diff / 86400000),
    hours = Math.floor((diff % 86400000) / 3600000),
    minutes = Math.floor((diff % 3600000) / 60000),
    seconds = Math.floor((diff % 60000) / 1000);
  const when = new Date(target).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  return (
    <div className="next-episode-banner" role="status">
      <CalendarClock size={17} />
      <p>
        Episode {anime.nextEpisode} is predicted to arrive on <strong>{when}</strong> ({days}{' '}
        {days === 1 ? 'day' : 'days'}, {hours} {hours === 1 ? 'hour' : 'hours'}, {minutes}{' '}
        {minutes === 1 ? 'minute' : 'minutes'}, {seconds} {seconds === 1 ? 'second' : 'seconds'})
      </p>
      <button
        className="icon-btn"
        aria-label="Dismiss next episode countdown"
        onClick={() => {
          setDismissed(true);
          setLocal(dismissKey, true);
        }}
      >
        <X size={15} />
      </button>
    </div>
  );
}
function PlayerToggle({ value, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      className={value ? 'enabled' : ''}
      onClick={() => onChange(!value)}
    >
      <Check size={15} />
      {label}
    </button>
  );
}
export default function Watch() {
  const { slug, ep } = useParams(),
    navigate = useNavigate();
  const [query, setQuery] = useSearchParams();
  const { settings, updateSettings, history, record, setListModal, requireLogin, toast } = useApp();
  const { data, loading, error, refresh } = useRemote('/api/series/' + slug);
  const [provider, setProvider] = useState('anikoto'),
    [streamServer, setStreamServer] = useState('hd-1'),
    [nativeServers, setNativeServers] = useState(null),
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
    setStreamServer('hd-1');
  }, [episode?.id, language]);
  const progress = (position, duration) => {
    if (!data || !episode) return;
    if (Date.now() - lastSave.current > 12000) {
      lastSave.current = Date.now();
      record(data.anime, episode.number, position, duration);
    }
  };
  const go = (number, autoplay = false, langOverride) =>
    navigate(
      `/watch/${slug}/ep-${number}?lang=${langOverride || language}${autoplay ? '&autoplay=1' : ''}`,
    );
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
                    server={streamServer}
                    onServerChange={setStreamServer}
                    onServers={(options) =>
                      setNativeServers({ key: episode.id + ':' + language, options })
                    }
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
                  <PlayerToggle
                    value={settings.autoPlay}
                    onChange={(v) => updateSettings({ autoPlay: v })}
                    label="Auto play"
                  />
                  <PlayerToggle
                    value={settings.autoNext}
                    onChange={(v) => updateSettings({ autoNext: v })}
                    label="Auto next"
                  />
                  <PlayerToggle
                    value={settings.autoSkip}
                    onChange={(v) => updateSettings({ autoSkip: v })}
                    label="Auto skip"
                  />
                  <button className={!lights ? 'active' : ''} onClick={() => setLights(!lights)}>
                    <Lightbulb size={16} />
                    <span>Light</span>
                  </button>
                  <button disabled={!prev} onClick={() => prev && go(prev.number)}>
                    <ChevronLeft size={15} /> Prev
                  </button>
                  <button disabled={!next} onClick={() => next && go(next.number)}>
                    Next <ChevronRight size={15} />
                  </button>
                </div>
                <div>
                  <button onClick={() => setReport('report')}>
                    <Flag size={14} /> Report
                  </button>
                  <button onClick={() => setListModal(anime)}>
                    <Bookmark size={15} /> Add to list
                  </button>
                </div>
              </div>
              <div className="server-panel">
                <div className="watching-episode">
                  <p>
                    You’re watching <strong>Episode {episode.number}.</strong>
                  </p>
                  <p>If a server doesn’t work, please try another.</p>
                </div>
                <div className="server-options">
                  <div className="server-choice-line">
                    <div className="audio-choice" aria-label="Audio language">
                      <Captions size={16} />
                      {['sub', 'dub'].map((x) =>
                        episode.embeds?.[x] ? (
                          <button
                            key={x}
                            className={language === x ? 'selected-audio' : ''}
                            aria-pressed={language === x}
                            onClick={() => setQuery({ lang: x })}
                          >
                            {x.toUpperCase()}
                          </button>
                        ) : null,
                      )}
                    </div>
                    <div className="provider-choices" aria-label="Playback provider">
                      {['anikoto', 'aniwatch'].map((x) => (
                        <button
                          key={x}
                          className={provider === x ? 'active' : ''}
                          aria-pressed={provider === x}
                          onClick={() => setProvider(x)}
                        >
                          <Play size={14} fill="currentColor" />
                          {x === 'anikoto' ? 'Anikoto' : 'AniWatch'}
                        </button>
                      ))}
                    </div>
                    {provider === 'aniwatch' &&
                      nativeServers?.key === episode.id + ':' + language &&
                      nativeServers.options.length > 0 && (
                        <div className="stream-server-row" aria-label="Available stream servers">
                          {nativeServers.options.map((option) => (
                            <button
                              key={option.name}
                              className={streamServer === option.name ? 'active' : ''}
                              aria-pressed={streamServer === option.name}
                              onClick={() => setStreamServer(option.name)}
                            >
                              <Play size={14} fill="currentColor" /> {option.label}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                </div>
              </div>
            </div>
            <Episodes
              compact
              showAudioFilter
              anime={anime}
              episodes={episodes}
              active={episode.number}
              language={language}
              onSelect={(number, lang) => go(number, false, lang)}
            />
          </div>
          <NextEpisodeCountdown anime={anime} />
          <div className="watch-bottom-toolbar">
            <div>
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
