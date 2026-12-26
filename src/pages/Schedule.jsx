import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Clock3,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Play,
  Globe2,
} from 'lucide-react';
import { api, slugify, useRemote } from '../lib';
import {
  SectionHeading,
  Loading,
  ErrorState,
  Empty,
  Breadcrumbs,
  Image,
  EpisodeBadges,
} from '../components/UI';
const localDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Schedule times arrive as "4:40AM", "11:23 AM" or 24-hour "13:45" depending on
// the provider path. Parse defensively; unparseable times simply get no label.
function parseAirTime(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;
  const m = String(timeStr).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?/);
  if (!m) return null;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (m[4]) {
    const pm = m[4].toLowerCase() === 'pm';
    if (pm && hours < 12) hours += 12;
    if (!pm && hours === 12) hours = 0;
  }
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(hours, minutes, m[3] ? Number(m[3]) : 0, 0);
  return d;
}
function relativeAirLabel(airDate, now) {
  if (!airDate) return null;
  const diffMin = Math.round((airDate.getTime() - now.getTime()) / 60000);
  if (Math.abs(diffMin) <= 30) return 'Airing now';
  const abs = Math.abs(diffMin);
  const fmt = (value, unit) => `${value}${unit}`;
  let core;
  if (abs < 60) core = fmt(abs, 'm');
  else if (abs < 60 * 24) core = `${fmt(Math.floor(abs / 60), 'h')} ${fmt(abs % 60, 'm')}`.trim();
  else core = `${fmt(Math.floor(abs / 1440), 'd')} ${fmt(Math.floor((abs % 1440) / 60), 'h')}`;
  return diffMin > 0 ? `in ${core}` : `aired ${core} ago`;
}
export function SchedulePanel({ compact = false }) {
  const [date, setDate] = useState(() => localDate(new Date())),
    [now, setNow] = useState(() => new Date()),
    [offset, setOffset] = useState(0),
    [expanded, setExpanded] = useState(!compact),
    [counts, setCounts] = useState({});
  const tz = -new Date().getTimezoneOffset() / 60;
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);
  const { data, loading, error, refresh } = useRemote(`/api/schedule?date=${date}&tz=${tz}`);
  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() + i - 2 + offset);
        return {
          date: localDate(d),
          day: d.toLocaleDateString('en', { weekday: 'short' }),
          label: d.toLocaleDateString('en', { month: 'short', day: 'numeric' }),
          today: localDate(d) === localDate(new Date()),
        };
      }),
    [offset],
  );
  // Episode counts under each day, like the reference schedule. The server
  // caches each day for five minutes, so this stays cheap after first load.
  const daysKey = days.map((d) => d.date).join('|');
  useEffect(() => {
    let live = true;
    Promise.allSettled(daysKey.split('|').map((d) => api(`/api/schedule?date=${d}&tz=${tz}`))).then(
      (results) => {
        if (!live) return;
        const next = {};
        results.forEach((r, i) => {
          if (r.status === 'fulfilled') next[daysKey.split('|')[i]] = r.value?.items?.length || 0;
        });
        setCounts(next);
      },
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daysKey]);
  const items = data?.items || [];
  const selectedDay = days.find((d) => d.date === date);
  const selectedLabel = selectedDay
    ? `${selectedDay.day} ${selectedDay.label}`
    : new Date(`${date}T00:00:00`).toLocaleDateString('en', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
  return (
    <section className={`schedule-panel ${compact ? 'compact' : ''}`}>
      <SectionHeading title="Estimated schedule" icon={CalendarDays}>
        {compact ? (
          <Link className="text-link" to="/schedule">
            Full schedule <ArrowRight size={14} />
          </Link>
        ) : (
          <label className="schedule-date">
            <CalendarDays size={14} />
            <input
              aria-label="Choose schedule date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
        )}
      </SectionHeading>
      <div className="schedule-subheading">
        <span>Now: {now.toLocaleString()}</span>
        <span>
          <Globe2 size={12} /> GMT{tz >= 0 ? '+' : ''}
          {tz} · Your local time
        </span>
      </div>
      <div className="schedule-days">
        <button
          className="week-arrow"
          aria-label="Previous week"
          onClick={() => setOffset((o) => o - 7)}
        >
          <ChevronLeft size={18} />
        </button>
        {days.map((d) => (
          <button
            key={d.date}
            className={date === d.date ? 'active' : ''}
            onClick={() => setDate(d.date)}
          >
            <span>{d.today ? 'Today' : d.day}</span>
            <strong>{d.label}</strong>
            <small>
              {counts[d.date] !== undefined
                ? counts[d.date] === 1
                  ? '1 ep'
                  : `${counts[d.date]} eps`
                : ''}
              &nbsp;
            </small>
            {date === d.date && <i />}
          </button>
        ))}
        <button
          className="week-arrow"
          aria-label="Next week"
          onClick={() => setOffset((o) => o + 7)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      {!loading && !error && items.length > 0 && (
        <p className="schedule-day-summary">
          <strong>{selectedLabel}</strong> · {items.length}{' '}
          {items.length === 1 ? 'episode' : 'episodes'}
        </p>
      )}
      {loading ? (
        <Loading text="Checking the release schedule…" />
      ) : error ? (
        <ErrorState error={error} retry={refresh} />
      ) : items.length ? (
        <div className="schedule-list">
          {items.slice(0, expanded ? 100 : 6).map((a, i) => {
            const airDate = parseAirTime(date, a.time);
            const rel = relativeAirLabel(airDate, now);
            const aired = airDate && now.getTime() - airDate.getTime() > 30 * 60000;
            const live = rel === 'Airing now';
            const lang = a.dub > 0 && !(a.sub > 0) ? 'dub' : 'sub';
            return (
              <article
                className={`schedule-entry${aired ? ' aired' : ''}${live ? ' live' : ''}`}
                key={a.slug + '-' + i}
              >
                <div className="schedule-entry-time">
                  <span>
                    <Clock3 size={14} />
                    {a.time}
                  </span>
                  {rel && <small>{rel}</small>}
                </div>
                {a.poster ? (
                  <Link
                    className="schedule-entry-poster"
                    to={'/anime/' + a.slug}
                    aria-label={a.title}
                  >
                    <Image src={a.poster} alt="" loading="lazy" />
                  </Link>
                ) : (
                  <span
                    className="schedule-entry-poster schedule-entry-poster-empty"
                    aria-hidden="true"
                  >
                    <Play size={16} />
                  </span>
                )}
                <div className="schedule-entry-main">
                  <div className="schedule-entry-head">
                    <Link className="schedule-entry-title" to={'/anime/' + a.slug}>
                      {a.title}
                    </Link>
                    <EpisodeBadges anime={a} compact />
                    {a.episode ? <span className="schedule-ep-badge">EP {a.episode}</span> : null}
                    {live && <span className="schedule-live-badge">AIRING</span>}
                  </div>
                  {a.description && <p className="schedule-entry-synopsis">{a.description}</p>}
                  {a.genres?.length > 0 && (
                    <div className="schedule-entry-genres">
                      {a.genres.slice(0, 4).map((g) => (
                        <Link key={g} to={'/genre/' + slugify(g)}>
                          {g}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
                <Link
                  className="btn secondary small schedule-watch"
                  to={'/watch/' + a.slug + (a.episode ? '/ep-' + a.episode : '') + '?lang=' + lang}
                >
                  <Play size={13} fill="currentColor" /> Watch
                </Link>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty
          icon={CalendarDays}
          title="A quiet day in the rift"
          message="No releases are listed for this date. Check another day or discover something new."
        />
      )}
      {!expanded && items.length > 6 && (
        <button className="browse-more" onClick={() => setExpanded(true)}>
          Show full day <ChevronDownIcon />
        </button>
      )}
      <p className="schedule-note">
        Release times are estimates supplied by the catalog provider and may change.
        {data?.partial ? ' Only available catalog updates are shown.' : ''}
      </p>
    </section>
  );
}
function ChevronDownIcon() {
  return <ChevronRight size={14} style={{ transform: 'rotate(90deg)' }} />;
}
export default function Schedule() {
  return (
    <main className="page-width inner-page">
      <Breadcrumbs items={[{ label: 'Release schedule' }]} />
      <div className="page-intro">
        <span className="eyebrow">STAY IN THE LOOP</span>
        <h1>Your next episode is on its way.</h1>
        <p>A little anticipation is part of the adventure. Here's what's airing.</p>
      </div>
      <SchedulePanel />
    </main>
  );
}
