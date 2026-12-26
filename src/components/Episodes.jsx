import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Rows3, Grid2X2, ArrowDownUp, Play, Check, Captions, Mic } from 'lucide-react';
import { useApp } from '../context';
export default function Episodes({
  anime,
  episodes,
  active,
  language = 'sub',
  onSelect,
  compact = false,
  showAudioFilter = false,
}) {
  const [search, setSearch] = useState(''),
    [range, setRange] = useState(Math.floor((active - 1) / 100)),
    [list, setList] = useState(false),
    [desc, setDesc] = useState(false),
    [audio, setAudio] = useState(language);
  const { history } = useApp();
  const watched = history.find((a) => String(a.id) === String(anime.id))?.episode;
  useEffect(() => setRange(Math.floor((active - 1) / 100)), [active]);
  useEffect(() => setAudio(language), [language]);
  const subCount = episodes.filter((e) => e.embeds?.sub).length,
    dubCount = episodes.filter((e) => e.embeds?.dub).length;
  const effectiveAudio = audio === 'all' ? language : audio;
  const filtered = useMemo(() => {
    let all = episodes.filter((e) =>
      audio === 'all' ? e.embeds?.sub || e.embeds?.dub : e.embeds?.[audio],
    );
    if (search.trim())
      all = all.filter(
        (e) =>
          String(e.number).includes(search) || e.title.toLowerCase().includes(search.toLowerCase()),
      );
    else if (episodes.length > 100)
      all = all.filter((e) => e.number > range * 100 && e.number <= (range + 1) * 100);
    return desc ? [...all].reverse() : all;
  }, [episodes, search, range, desc, audio]);
  return (
    <section className={`episodes-panel ${compact ? 'compact' : ''}`}>
      <div className="episodes-heading">
        <h2>
          Episodes{' '}
          <span>
            {audio === 'all'
              ? episodes.filter((e) => e.embeds?.sub || e.embeds?.dub).length
              : audio === 'sub'
                ? subCount
                : dubCount}
          </span>
        </h2>
        <div>
          <button
            className="icon-btn"
            aria-label="Reverse episode order"
            onClick={() => setDesc(!desc)}
          >
            <ArrowDownUp size={16} />
          </button>
          <button
            className="icon-btn"
            aria-label={list ? 'Show episode grid' : 'Show episode list'}
            onClick={() => setList(!list)}
          >
            {list ? <Grid2X2 size={17} /> : <Rows3 size={17} />}
          </button>
        </div>
      </div>
      {showAudioFilter && (
        <div className="episode-audio-filter" role="group" aria-label="Filter episodes by audio">
          <button className={audio === 'all' ? 'active' : ''} onClick={() => setAudio('all')}>
            Sub &amp; Dub
          </button>
          <button className={audio === 'sub' ? 'active' : ''} onClick={() => setAudio('sub')}>
            Only Sub <span>{subCount}</span>
          </button>
          <button className={audio === 'dub' ? 'active' : ''} onClick={() => setAudio('dub')}>
            Only Dub <span>{dubCount}</span>
          </button>
        </div>
      )}
      <div className="episode-search">
        <Search size={15} />
        <input
          placeholder="Find an episode…"
          aria-label="Find an episode"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {episodes.length > 100 && !search.trim() && (
        <div className="episode-range-chips" aria-label="Episode range">
          {Array.from(
            { length: Math.ceil((episodes.at(-1)?.number || episodes.length) / 100) },
            (_, i) => (
              <button
                key={i}
                className={range === i ? 'active' : ''}
                aria-pressed={range === i}
                onClick={() => setRange(i)}
              >
                {String(i * 100 + 1).padStart(3, '0')}–
                {String(
                  Math.min((i + 1) * 100, episodes.at(-1)?.number || episodes.length),
                ).padStart(3, '0')}
              </button>
            ),
          )}
        </div>
      )}
      <div className={`episode-grid ${list ? 'episode-list' : ''}`}>
        {filtered.map((e) => {
          const selected = e.number === active;
          const content = (
            <>
              <span>
                {list ? 'Episode ' : ''}
                {String(e.number).padStart(2, '0')}
              </span>
              {list && (
                <small>{e.title.toLowerCase() === `episode ${e.number}` ? '' : e.title}</small>
              )}
              {selected ? (
                <Play size={11} fill="currentColor" />
              ) : (
                watched === e.number && <Check size={12} />
              )}
            </>
          );
          return onSelect ? (
            <button
              key={e.id}
              className={selected ? 'active' : ''}
              onClick={() => onSelect(e.number, effectiveAudio)}
              title={e.title}
            >
              {content}
            </button>
          ) : (
            <Link
              key={e.id}
              to={`/watch/${anime.slug}/ep-${e.number}?lang=${effectiveAudio}`}
              className={selected ? 'active' : ''}
              title={e.title}
            >
              {content}
            </Link>
          );
        })}
        {!filtered.length && (
          <p className="no-episodes">
            No {search ? 'matching ' : ''}
            {audio === 'all' ? '' : audio.toUpperCase() + ' '}episodes available.
          </p>
        )}
      </div>
      <div className="episode-legend">
        <span>
          <i className="legend-current" />
          Current episode
        </span>
        <span>
          {effectiveAudio === 'sub' ? <Captions size={12} /> : <Mic size={12} />}{' '}
          {effectiveAudio.toUpperCase()}
        </span>
      </div>
    </section>
  );
}
