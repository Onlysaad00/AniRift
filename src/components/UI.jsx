import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  X,
  Check,
  AlertCircle,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Search,
  LoaderCircle,
  Plus,
  Bookmark,
  Play,
  Star,
  Captions,
  Mic,
  Info,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context';
import { avatars, folders, imgSrc } from '../lib';
export function Image({ src, alt = '', ...props }) {
  return (
    <img
      src={imgSrc(src)}
      alt={alt}
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = '/brand/placeholder.svg';
      }}
      {...props}
    />
  );
}
export function Avatar({ user, size = 'normal' }) {
  return (
    <span
      className={`avatar avatar-${user?.avatar || 'rift'} avatar-${size}`}
      aria-label={user?.username || 'Guest'}
    >
      {avatars[user?.avatar] || '✦'}
    </span>
  );
}
export function SectionHeading({ title, caption, children, icon: Icon }) {
  return (
    <div className="section-heading">
      <div>
        <h2>
          {Icon ? <Icon size={21} /> : <span className="heading-mark" />}
          {title}
        </h2>
        {caption && <p>{caption}</p>}
      </div>
      <div className="section-actions">{children}</div>
    </div>
  );
}
export function Empty({ icon: Icon = Search, title = 'Nothing found', message, children }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={34} strokeWidth={1.3} />
      </span>
      <h3>{title}</h3>
      {message && <p>{message}</p>}
      {children}
    </div>
  );
}
export function ErrorState({ error, retry }) {
  return (
    <Empty
      icon={AlertCircle}
      title="A little turbulence in the rift"
      message={error?.message || 'This page could not be loaded.'}
    >
      {retry && (
        <button className="btn primary" onClick={retry}>
          Try again
        </button>
      )}
      <Link to="/home" className="text-link">
        Back to home <ArrowRight size={15} />
      </Link>
    </Empty>
  );
}
export function Loading({ text = 'Opening the rift…' }) {
  return (
    <div className="loading-state">
      <LoaderCircle className="spin" size={30} />
      <span>{text}</span>
    </div>
  );
}
export function SkeletonGrid({ count = 12 }) {
  return (
    <div className="anime-grid">
      {Array.from({ length: count }, (_, i) => (
        <div className="anime-card skeleton-card" key={i}>
          <div className="skeleton poster-skeleton" />
          <div className="skeleton line-skeleton" />
          <div className="skeleton short-skeleton" />
        </div>
      ))}
    </div>
  );
}
export function EpisodeBadges({ anime, compact = false }) {
  return (
    <div className={`episode-badges ${compact ? 'compact' : ''}`}>
      {anime.sub > 0 && (
        <span className="ep-badge sub" title={`${anime.sub} subtitled episodes`}>
          <Captions size={12} />
          {anime.sub}
        </span>
      )}
      {anime.dub > 0 && (
        <span className="ep-badge dub" title={`${anime.dub} dubbed episodes`}>
          <Mic size={11} />
          {anime.dub}
        </span>
      )}
      {!anime.sub && !anime.dub && (
        <span className="ep-badge upcoming">
          {anime.total ? `${anime.total} EP` : anime.status === 'Not yet aired' ? 'SOON' : 'HD'}
        </span>
      )}
    </div>
  );
}
export function AnimeCard({ anime, list = false }) {
  const { title, quickSave, library } = useApp();
  const saved = library.some((a) => String(a.id) === String(anime.id));
  return (
    <article className={`anime-card ${list ? 'list-card' : ''}`}>
      <div className="poster-wrap">
        <Link
          className="poster-link"
          to={'/watch/' + anime.slug}
          aria-label={'Watch ' + title(anime)}
        >
          <Image src={anime.poster} alt={title(anime)} loading="lazy" />
          <div className="poster-shade" />
          {anime.score > 0 && (
            <span className="card-score">
              <Star size={10} fill="currentColor" />
              {Number(anime.score).toFixed(1)}
            </span>
          )}
          <div className="poster-bottom">
            <EpisodeBadges anime={anime} />
            <span className="poster-type">{anime.type}</span>
          </div>
          <div className="poster-hover">
            <span className="hover-play">
              <Play fill="currentColor" size={23} />
            </span>
            <span>Watch now</span>
          </div>
        </Link>
        <button
          className={`card-save ${saved ? 'saved' : ''}`}
          aria-label={
            saved ? 'Edit watchlist for ' + title(anime) : 'Add ' + title(anime) + ' to watchlist'
          }
          title={saved ? 'In your watchlist' : 'Add to watchlist'}
          onClick={() => quickSave(anime)}
        >
          {saved ? <Check size={16} /> : <Plus size={18} />}
        </button>
      </div>
      <div className="card-info">
        <Link to={'/anime/' + anime.slug} className="card-title" title={title(anime)}>
          {title(anime)}
        </Link>
        <div className="card-meta">
          <span>{anime.type || 'TV'}</span>
          <i />
          {anime.total ? (
            <span>{anime.total} episodes</span>
          ) : (
            <span>{anime.status === 'Currently Airing' ? 'Ongoing' : 'Anime'}</span>
          )}
        </div>
        {list && (
          <>
            <p className="card-genres">{anime.genres?.slice(0, 4).join(' · ')}</p>
            <div className="button-row">
              <Link className="btn primary small" to={'/watch/' + anime.slug}>
                <Play size={14} fill="currentColor" />
                Watch now
              </Link>
              <Link className="btn secondary small" to={'/anime/' + anime.slug}>
                Details
                <ChevronRight size={14} />
              </Link>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
export function AnimeGrid({ items, list = false }) {
  return (
    <div className={list ? 'anime-list' : 'anime-grid'}>
      {items.map((a) => (
        <AnimeCard key={a.id} anime={a} list={list} />
      ))}
    </div>
  );
}
export function Pagination({ page, totalPages, onPage }) {
  if (totalPages <= 1) return null;
  const nums = [
    ...new Set([
      1,
      ...Array.from({ length: 5 }, (_, i) => page - 2 + i).filter((x) => x > 1 && x < totalPages),
      totalPages,
    ]),
  ].sort((a, b) => a - b);
  return (
    <nav className="pagination" aria-label="Pagination">
      <button aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft size={18} />
      </button>
      {nums.map((n, i) => (
        <React.Fragment key={n}>
          {i > 0 && n - nums[i - 1] > 1 && <span>…</span>}
          <button
            className={page === n ? 'active' : ''}
            aria-current={page === n ? 'page' : undefined}
            onClick={() => onPage(n)}
          >
            {n}
          </button>
        </React.Fragment>
      ))}
      <button aria-label="Next page" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        <ChevronRight size={18} />
      </button>
    </nav>
  );
}
export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement,
      overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    const key = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const nodes = ref.current?.querySelectorAll(
          'a,button,input,select,textarea,[tabindex="0"]',
        );
        const els = [...(nodes || [])].filter((x) => !x.disabled && x.offsetParent !== null);
        if (!els.length) return;
        if (e.shiftKey && document.activeElement === els[0]) {
          e.preventDefault();
          els.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === els.at(-1)) {
          e.preventDefault();
          els[0].focus();
        }
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', key);
      prev?.focus?.();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={`modal ${wide ? 'modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
        tabIndex={-1}
      >
        <button className="modal-close icon-btn" aria-label="Close dialog" onClick={onClose}>
          <X size={22} />
        </button>
        {title && <h2>{title}</h2>}
        {children}
      </section>
    </div>
  );
}
export function ListModal() {
  const { listModal: a, setListModal, library, saveAnime, removeAnime, title, user } = useApp();
  if (!a) return null;
  const selected = library.find((x) => String(x.id) === String(a.id))?.folder;
  return (
    <Modal title="Make room for a new story" onClose={() => setListModal(null)}>
      <div className="list-modal-anime">
        <Image src={a.poster} alt="" />
        <div>
          <h3>{title(a)}</h3>
          <p>
            {a.type} · {a.total || a.sub || '—'} episodes
          </p>
        </div>
      </div>
      <div className="folder-options">
        {folders.map((folder) => (
          <button
            key={folder}
            onClick={() => saveAnime(a, folder)}
            className={selected === folder ? 'selected' : ''}
          >
            <Bookmark size={18} />
            {folder}
            {selected === folder && <Check size={17} />}
          </button>
        ))}
      </div>
      {selected && (
        <button className="text-link danger" onClick={() => removeAnime(a)}>
          <Trash2 size={15} />
          Remove from watchlist
        </button>
      )}
      {!user && (
        <p className="help-text">
          Saved on this device. Sign in to keep your watchlist across devices.
        </p>
      )}
    </Modal>
  );
}
export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          {t.type === 'error' ? <AlertCircle size={18} /> : <Check size={18} />}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
export function Breadcrumbs({ items }) {
  return (
    <div className="breadcrumbs">
      <Link to="/home">Home</Link>
      {items.map((x, i) => (
        <React.Fragment key={i}>
          <ChevronRight size={12} />
          {x.to ? <Link to={x.to}>{x.label}</Link> : <span>{x.label}</span>}
        </React.Fragment>
      ))}
    </div>
  );
}
export function Toggle({ value, onChange, label, ariaLabel, disabled = false }) {
  return (
    <button
      type="button"
      className={`toggle-label ${disabled ? 'disabled' : ''}`}
      onClick={() => onChange(!value)}
      disabled={disabled}
      role="switch"
      aria-label={ariaLabel || label}
      aria-checked={value}
    >
      <span className={`toggle ${value ? 'on' : ''}`}>
        <i />
      </span>
      {label}
    </button>
  );
}
