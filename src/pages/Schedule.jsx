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
import { useRemote } from '../lib';
import { SectionHeading, Loading, ErrorState, Empty, Breadcrumbs } from '../components/UI';
const localDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function SchedulePanel({ compact = false }) {
  const [date, setDate] = useState(() => localDate(new Date())),
    [now, setNow] = useState(() => new Date()),
    [offset, setOffset] = useState(0),
    [expanded, setExpanded] = useState(!compact);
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
      {loading ? (
        <Loading text="Checking the release schedule…" />
      ) : error ? (
        <ErrorState error={error} retry={refresh} />
      ) : data?.items?.length ? (
        <div className="schedule-list">
          {data.items.slice(0, expanded ? 100 : 6).map((a, i) => (
            <Link
              to={'/watch/' + a.slug + (a.episode ? '/ep-' + a.episode : '')}
              className="schedule-row"
              key={a.slug + '-' + i}
            >
              <span className="schedule-time">
                <Clock3 size={14} />
                {a.time}
              </span>
              <strong>{a.title}</strong>
              <span className="schedule-episode">
                <Play size={11} fill="currentColor" />
                Episode {a.episode || '—'}
              </span>
              <ChevronRight size={16} />
            </Link>
          ))}
        </div>
      ) : (
        <Empty
          icon={CalendarDays}
          title="A quiet day in the rift"
          message="No releases are listed for this date. Check another day or discover something new."
        />
      )}
      {!expanded && data?.items?.length > 6 && (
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
