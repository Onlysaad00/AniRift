import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Play,
  RotateCcw,
  AlertTriangle,
  ExternalLink,
  LoaderCircle,
  Radio,
  ChevronRight,
  FastForward,
} from 'lucide-react';
import { useApp } from '../context';
import { api, useRemote, imgSrc } from '../lib';
export const EmbedPlayer = forwardRef(function EmbedPlayer(
  {
    anime,
    episode,
    language = 'sub',
    autoStart = false,
    onProgress,
    onEnded,
    onReady,
    resume = 0,
    autoSkip = false,
    onSwitchProvider,
  },
  ref,
) {
  const [started, setStarted] = useState(autoStart),
    [ready, setReady] = useState(false),
    [retry, setRetry] = useState(0),
    [slow, setSlow] = useState(false);
  const iframe = useRef(null),
    startPosition = useRef(null),
    bridgeBooted = useRef(false),
    seekSettled = useRef(false),
    last = useRef(0),
    ended = useRef(false),
    callbacks = useRef({});
  callbacks.current = { onProgress, onEnded, onReady };
  const {
    data: check,
    loading,
    error,
    refresh,
  } = useRemote(
    started
      ? `/api/playback/${anime.id}/${episode.number}?language=${language}&retry=${retry}`
      : null,
  );
  const embed = episode.embeds?.[language];
  const allowed = embed && /^https:\/\//.test(embed);
  let src = embed;
  if (started && check && startPosition.current === null) startPosition.current = resume;
  // Resume through the documented player bridge, not the host's `time` URL
  // option, which activates its separate live-stream mode. Keep src stable.

  const command = (cmd) => {
    if (allowed)
      iframe.current?.contentWindow?.postMessage(JSON.stringify(cmd), new URL(embed).origin);
  };
  useImperativeHandle(ref, () => ({
    seek: (time) => command({ cmd: 'SEEK', value: time }),
    toggle: () => command({ cmd: 'PLAY_TOGGLE' }),
    requestTime: () => command({ cmd: 'GET_TIME' }),
    setSkip: (value) => command({ cmd: 'SKP_DATA', value: [null, null], auto: value }),
  }));
  useEffect(() => {
    setStarted(autoStart);
    setReady(false);
    setSlow(false);
    ended.current = false;
    last.current = 0;
  }, [episode.id, language]);
  useEffect(() => {
    if (!started || !allowed) return;
    const tick = setInterval(() => command({ cmd: 'GET_TIME' }), 1000);
    const t = setTimeout(() => setSlow(true), 18000);
    const message = (e) => {
      if (e.source !== iframe.current?.contentWindow || e.origin !== new URL(embed).origin) return;
      let d = e.data;
      try {
        if (typeof d === 'string') d = JSON.parse(d);
      } catch {
        return;
      }
      if (!d || typeof d !== 'object') return;
      if (d.event === 'PLAYER_READY' && !bridgeBooted.current) {
        bridgeBooted.current = true;
        command({ cmd: 'SKP_DATA', value: [null, null], auto: false });
        command({ cmd: 'SEEK', value: Math.max(0, startPosition.current || 0) });
      }
      if (d.event === 'CURRENT_TIME') {
        const position = Number(d.time),
          duration = Number(d.duration);
        if (
          !Number.isFinite(position) ||
          !Number.isFinite(duration) ||
          position < 0 ||
          duration <= 0 ||
          duration > 86400 ||
          position > duration + 60
        )
          return;
        if (!seekSettled.current) {
          if (!bridgeBooted.current) {
            bridgeBooted.current = true;
            command({ cmd: 'SKP_DATA', value: [null, null], auto: false });
          }
          const target = Math.max(
            0,
            (startPosition.current || 0) > duration - 5 ? 0 : startPosition.current || 0,
          );
          if (Math.abs(position - target) > 4) {
            command({ cmd: 'SEEK', value: target });
            return;
          }
          seekSettled.current = true;
          command({ cmd: 'SKP_DATA', value: [null, null], auto: autoSkip });
          callbacks.current.onReady?.();
        }
        setReady(true);
        setSlow(false);
        callbacks.current.onProgress?.(position, duration);
        if (!ended.current && duration > 60 && position >= duration - 1.5) {
          ended.current = true;
          callbacks.current.onEnded?.();
        }
        last.current = position;
      }
      if (
        seekSettled.current &&
        ['PLAYER_COMPLETE', 'PLAYER_ENDED', 'complete', 'ended'].includes(d.event) &&
        !ended.current
      ) {
        ended.current = true;
        callbacks.current.onEnded?.();
      }
    };
    window.addEventListener('message', message);
    return () => {
      clearInterval(tick);
      clearTimeout(t);
      window.removeEventListener('message', message);
    };
  }, [started, embed, autoSkip]);
  useEffect(() => {
    if (ready) command({ cmd: 'SKP_DATA', value: [null, null], auto: autoSkip });
  }, [autoSkip, ready]);
  if (!allowed)
    return (
      <PlayerError
        title="This audio track isn’t available"
        message={`The catalog does not include a ${language.toUpperCase()} player for this episode. Choose another track or episode.`}
        onSwitch={onSwitchProvider}
      />
    );
  if (!started)
    return (
      <div
        className="player-poster"
        style={{ backgroundImage: `url("${imgSrc(anime.background || anime.poster)}")` }}
      >
        <div className="player-poster-shade" />
        <div className="player-start">
          <span className="eyebrow">YOUR NEXT CHAPTER</span>
          <button
            onClick={() => setStarted(true)}
            className="big-play"
            aria-label={'Play episode ' + episode.number}
          >
            <Play size={35} fill="currentColor" />
          </button>
          <h3>Ready when you are.</h3>
          <p>
            Episode {String(episode.number).padStart(2, '0')} <span>·</span>{' '}
            {language === 'sub' ? 'English subtitles' : 'English dubbed'}
          </p>
          <button className="btn primary" onClick={() => setStarted(true)}>
            Play episode <Play size={14} fill="currentColor" />
          </button>
        </div>
        <span className="player-poster-brand">
          <img src="/brand/logo.png" alt="AniRift" />
        </span>
        <span
          className="player-origin-note"
          title="Playing connects to an independent video host. Its privacy and advertising policies apply."
        >
          Third-party player · May show ads
        </span>
      </div>
    );
  if (error || check?.available === false)
    return (
      <PlayerError
        title="This episode is taking a detour."
        message={error?.message || check.message}
        onRetry={() => {
          ((bridgeBooted.current = false), (seekSettled.current = false), setRetry((x) => x + 1));
          refresh();
        }}
        onSwitch={onSwitchProvider}
      />
    );
  if (loading || !check)
    return (
      <div className="player-loading">
        <LoaderCircle size={37} className="spin" />
        <h3>Opening your episode…</h3>
        <p>Connecting to the Anikoto player.</p>
      </div>
    );
  return (
    <div className="embed-player">
      <iframe
        ref={iframe}
        key={src + '-' + retry}
        src={src}
        title={`${anime.title} — Episode ${episode.number} (${language.toUpperCase()})`}
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => {}}
      />
      {slow && !ready && (
        <div className="slow-player">
          <AlertTriangle size={15} />
          <span>Player taking too long?</span>
          <button
            onClick={() => (
              (bridgeBooted.current = false),
              (seekSettled.current = false),
              setRetry((x) => x + 1)
            )}
          >
            Reload
          </button>
          <a href={window.location.href} target="_blank" rel="noopener">
            Open in new tab
          </a>
          <button onClick={onSwitchProvider}>Try AniWatch</button>
        </div>
      )}
    </div>
  );
});
export function PlayerError({ title = 'The player is unavailable', message, onRetry, onSwitch }) {
  return (
    <div className="player-error">
      <span>
        <AlertTriangle size={35} strokeWidth={1.4} />
      </span>
      <h3>{title}</h3>
      <p>{message}</p>
      <div className="button-row">
        {onRetry && (
          <button className="btn secondary small" onClick={onRetry}>
            <RotateCcw size={14} />
            Try again
          </button>
        )}
        {onSwitch && (
          <button className="btn primary small" onClick={onSwitch}>
            Switch provider <ChevronRight size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
const normalize = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const supportedStreamServers = ['hd-1', 'hd-2', 'megacloud', 'streamsb', 'streamtape'];
export const AniWatchPlayer = forwardRef(function AniWatchPlayer(
  {
    anime,
    episode,
    language,
    server = 'hd-1',
    onServerChange,
    onServers,
    resume = 0,
    autoSkip,
    onProgress,
    onEnded,
    onReady,
    onSwitchProvider,
  },
  ref,
) {
  const [match, setMatch] = useState('');
  const serverCallbacks = useRef({});
  serverCallbacks.current = { onServerChange, onServers };
  const {
    data: search,
    error: searchError,
    loading: searching,
    refresh: refreshSearch,
  } = useRemote('/api/providers/aniwatch/search?q=' + encodeURIComponent(anime.title));
  const matches = search?.animes || [];
  useEffect(() => {
    const exact = matches.find(
      (a) =>
        [normalize(anime.title), normalize(anime.alternative)].includes(normalize(a.name)) ||
        normalize(anime.alternative) === normalize(a.jname),
    );
    if (exact) setMatch(exact.id);
  }, [search, anime.id]);
  const {
    data: eps,
    error: epError,
    loading: epLoading,
  } = useRemote(match ? '/api/providers/aniwatch/episodes?id=' + encodeURIComponent(match) : null);
  const ep = eps?.episodes?.find((e) => Number(e.number) === episode.number);
  const { data: servers, error: serverError } = useRemote(
    ep ? '/api/providers/aniwatch/servers?id=' + encodeURIComponent(ep.episodeId) : null,
  );
  useEffect(() => {
    if (!servers) return;
    const options = (servers[language] || [])
      .map((entry) => String(entry.serverName || '').toLowerCase())
      .filter((name) => supportedStreamServers.includes(name))
      .filter((name, index, all) => all.indexOf(name) === index)
      .map((name) => ({
        name,
        label: name.startsWith('hd-') ? name.toUpperCase() : name[0].toUpperCase() + name.slice(1),
      }));
    serverCallbacks.current.onServers?.(options);
    if (options.length && !options.some((option) => option.name === server))
      serverCallbacks.current.onServerChange?.(options[0].name);
  }, [servers, language, server]);
  const {
    data: stream,
    error: streamError,
    loading: streamLoading,
    refresh: refreshStream,
  } = useRemote(
    ep &&
      servers &&
      (servers[language] || []).some((s) => String(s.serverName).toLowerCase() === server)
      ? `/api/providers/aniwatch/sources?id=${encodeURIComponent(ep.episodeId)}&category=${language}&server=${server}`
      : null,
  );
  if (searchError || epError || serverError || streamError)
    return (
      <PlayerError
        title="AniWatch is currently unavailable"
        message={(searchError || epError || serverError || streamError).message}
        onRetry={() => {
          refreshSearch();
          refreshStream();
        }}
        onSwitch={onSwitchProvider}
      />
    );
  if (searching || epLoading || (ep && !servers) || streamLoading)
    return (
      <div className="player-loading">
        <LoaderCircle size={35} className="spin" />
        <h3>Connecting to AniWatch…</h3>
        <p>Finding the matching anime and episode sources.</p>
      </div>
    );
  if (!match)
    return (
      <div className="provider-match">
        <Radio size={31} />
        <h3>Choose the matching anime</h3>
        <p>Provider IDs are different. Select the exact title so we play the right episode.</p>
        {matches.length ? (
          <select
            aria-label="Matching AniWatch anime"
            value={match}
            onChange={(e) => setMatch(e.target.value)}
          >
            <option value="">Choose a title…</option>
            {matches.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.type}
              </option>
            ))}
          </select>
        ) : (
          <p>No matching title was returned.</p>
        )}
        <button className="text-link" onClick={onSwitchProvider}>
          Use Anikoto instead <ChevronRight size={15} />
        </button>
      </div>
    );
  if (eps && !ep)
    return (
      <PlayerError
        title="No matching episode"
        message="AniWatch does not list this episode for the selected title."
        onSwitch={onSwitchProvider}
      />
    );
  if (
    servers &&
    !(servers[language] || []).some((s) =>
      supportedStreamServers.includes(String(s.serverName).toLowerCase()),
    )
  )
    return (
      <PlayerError
        title="No supported stream server"
        message="AniWatch has no supported stream server for this episode and audio track."
        onSwitch={onSwitchProvider}
      />
    );
  if (!stream)
    return (
      <div className="player-loading">
        <LoaderCircle className="spin" size={30} />
      </div>
    );
  return (
    <div className="native-provider">
      <NativePlayer
        ref={ref}
        data={stream}
        anime={anime}
        resume={resume}
        autoSkip={autoSkip}
        onProgress={onProgress}
        onEnded={onEnded}
        onReady={onReady}
      />
    </div>
  );
});
export const NativePlayer = forwardRef(function NativePlayer(
  { data, anime, resume, autoSkip, onProgress, onEnded, onReady },
  ref,
) {
  const video = useRef(),
    [error, setError] = useState(''),
    [position, setPosition] = useState(0),
    [quality, setQuality] = useState(-1),
    [qualities, setQualities] = useState([]);
  const hls = useRef();
  const source = data.sources?.[0];
  useImperativeHandle(ref, () => ({
    seek: (t) => {
      if (video.current) video.current.currentTime = t;
    },
    toggle: () =>
      video.current?.paused ? video.current.play().catch(() => {}) : video.current?.pause(),
    requestTime: () => onProgress?.(video.current?.currentTime || 0, video.current?.duration || 0),
  }));
  useEffect(() => {
    const el = video.current;
    if (!el || !source?.url) return;
    setError('');
    const ready = () => {
      if (resume > 0 && resume < el.duration - 3) el.currentTime = resume;
      onReady?.();
      el.play().catch(() => {});
    };
    el.addEventListener('loadedmetadata', ready);
    if (source.isM3U8 || /\.m3u8/.test(source.url)) {
      if (el.canPlayType('application/vnd.apple.mpegurl')) el.src = source.url;
      else if (Hls.isSupported()) {
        hls.current = new Hls();
        hls.current.loadSource(source.url);
        hls.current.attachMedia(el);
        hls.current.on(Hls.Events.MANIFEST_PARSED, (_, d) =>
          setQualities(d.levels.map((l, i) => ({ id: i, height: l.height }))),
        );
        hls.current.on(Hls.Events.ERROR, (_, d) => {
          if (d.fatal)
            setError(
              'The video source could not be loaded. Its host may be unavailable or may not allow this browser origin.',
            );
        });
      } else setError('This browser does not support HLS playback.');
    } else el.src = source.url;
    return () => {
      hls.current?.destroy();
      el.removeEventListener('loadedmetadata', ready);
    };
  }, [source?.url]);
  const skip =
    data.intro && position >= data.intro.start && position < data.intro.end
      ? data.intro
      : data.outro && position >= data.outro.start && position < data.outro.end
        ? data.outro
        : null;
  const update = () => {
    const el = video.current;
    setPosition(el.currentTime);
    onProgress?.(el.currentTime, Number.isFinite(el.duration) ? el.duration : 0);
    if (autoSkip && skip) el.currentTime = skip.end;
  };
  if (!source)
    return <PlayerError message="AniWatch did not provide a playable source for this server." />;
  return (
    <div className="native-player">
      {error ? (
        <PlayerError message={error} />
      ) : (
        <>
          <video
            ref={video}
            controls
            playsInline
            crossOrigin="anonymous"
            poster={imgSrc(anime.background || anime.poster)}
            onTimeUpdate={update}
            onEnded={onEnded}
            onError={() =>
              setError(
                'The browser could not play this source. Please try Anikoto or a different server.',
              )
            }
          >
            {data.tracks
              ?.filter((t) => t.kind === 'captions')
              .map((t, i) => (
                <track
                  key={i}
                  kind="subtitles"
                  src={t.file}
                  label={t.label}
                  srcLang={t.label?.toLowerCase().startsWith('english') ? 'en' : undefined}
                  default={i === 0}
                />
              ))}
          </video>
          {skip && !autoSkip && (
            <button className="skip-intro" onClick={() => (video.current.currentTime = skip.end)}>
              <FastForward size={15} />
              Skip {skip === data.intro ? 'intro' : 'outro'}
            </button>
          )}
          {qualities.length > 1 && (
            <select
              className="quality-select"
              aria-label="Video quality"
              value={quality}
              onChange={(e) => {
                setQuality(Number(e.target.value));
                if (hls.current) hls.current.currentLevel = Number(e.target.value);
              }}
            >
              <option value={-1}>Auto quality</option>
              {qualities.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.height}p
                </option>
              ))}
            </select>
          )}
        </>
      )}
    </div>
  );
});
