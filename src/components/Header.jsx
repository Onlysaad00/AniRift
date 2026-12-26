import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  SlidersHorizontal,
  Shuffle,
  Users,
  MessagesSquare,
  ChevronDown,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  X,
  House,
  Clapperboard,
  Flame,
  CalendarDays,
  Grid2X2,
  Clock,
  ChevronRight,
  LogOut,
  Settings,
  Play,
  History,
  Command,
} from 'lucide-react';
import { useApp } from '../context';
import { api, getLocal, setLocal, useRemote, imgSrc } from '../lib';
import { Avatar, EpisodeBadges, Image } from './UI';
export function SearchBox({ large = false, onSearch }) {
  const navigate = useNavigate(),
    ref = useRef(),
    box = useRef();
  const { title } = useApp();
  const [query, setQuery] = useState(''),
    [open, setOpen] = useState(false),
    [debounced, setDebounced] = useState(''),
    [activeIndex, setActiveIndex] = useState(-1),
    [recents, setRecents] = useState(() => getLocal('recent-searches', []));
  const saveRecent = (term) => {
    const clean = String(term || '').trim();
    if (!clean) return;
    setRecents((prev) => {
      const next = [clean, ...prev.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        6,
      );
      setLocal('recent-searches', next);
      return next;
    });
  };
  const { data: home } = useRemote('/api/home');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 280);
    return () => clearTimeout(t);
  }, [query]);
  const { data: results, loading } = useRemote(
    debounced.trim() ? '/api/catalog?q=' + encodeURIComponent(debounced) : null,
  );
  useEffect(() => {
    const key = (e) => {
      if (
        (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) ||
        ((e.metaKey || e.ctrlKey) && e.key === 'k')
      ) {
        e.preventDefault();
        ref.current?.focus();
        setOpen(true);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    const out = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('keydown', key);
    document.addEventListener('mousedown', out);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('mousedown', out);
    };
  }, []);
  const submit = (e) => {
    e?.preventDefault();
    if (!query.trim()) return;
    saveRecent(query);
    setOpen(false);
    navigate('/search?keyword=' + encodeURIComponent(query.trim()));
    ref.current?.blur();
    onSearch?.();
  };
  const items = (debounced ? results?.items : home?.popular || home?.spotlight)?.slice(0, 5) || [];
  useEffect(() => setActiveIndex(-1), [debounced, query]);
  const openAnime = (a) => {
    saveRecent(title(a));
    setOpen(false);
    navigate('/anime/' + a.slug);
    ref.current?.blur();
    onSearch?.();
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' && items.length) {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp' && items.length) {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && items[activeIndex]) {
      e.preventDefault();
      openAnime(items[activeIndex]);
    }
  };
  return (
    <div className={`search-box ${large ? 'search-large' : ''}`} ref={box}>
      <form onSubmit={submit}>
        <Search size={19} />
        <input
          ref={ref}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search your next anime…"
          aria-label="Search anime"
          autoComplete="off"
        />
        {query ? (
          <button
            className="search-clear icon-btn"
            aria-label="Clear search"
            type="button"
            onClick={() => {
              setQuery('');
              ref.current?.focus();
            }}
          >
            <X size={15} />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
        <Link
          to="/filter"
          title="Advanced filters"
          className="search-filter"
          onClick={() => {
            setOpen(false);
            onSearch?.();
          }}
        >
          <SlidersHorizontal size={15} />
          <span>Filter</span>
        </Link>
      </form>
      {open && (
        <div className="search-results">
          <div className="search-results-label">
            {query ? 'SEARCH RESULTS' : recents.length ? 'RECENT SEARCHES' : 'POPULAR SEARCHES'}
            {loading && <span className="search-loader" />}
            {!query && recents.length > 0 && (
              <button
                type="button"
                className="search-recent-clear"
                onClick={() => {
                  setRecents([]);
                  setLocal('recent-searches', []);
                }}
              >
                Clear
              </button>
            )}
          </div>
          {!query && recents.length > 0 && (
            <div className="search-recents">
              {recents.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="search-recent-chip"
                  onClick={() => {
                    saveRecent(r);
                    setOpen(false);
                    navigate('/search?keyword=' + encodeURIComponent(r));
                    onSearch?.();
                  }}
                >
                  <History size={12} /> {r}
                </button>
              ))}
            </div>
          )}
          {items.map((a, i) => (
            <Link
              key={a.id}
              to={'/anime/' + a.slug}
              className={activeIndex === i ? 'active' : ''}
              onMouseEnter={() => setActiveIndex(i)}
              onClick={() => {
                saveRecent(title(a));
                setOpen(false);
                onSearch?.();
              }}
            >
              <Image src={a.poster} alt="" />
              <span>
                <strong>{title(a)}</strong>
                <small>
                  {a.type} · {a.total || a.sub || '—'} episodes
                  {a.score > 0 ? ` · ★ ${Number(a.score).toFixed(1)}` : ''}
                </small>
                <span className="search-item-badges">
                  <EpisodeBadges anime={a} compact />
                </span>
              </span>
              <ArrowUpRight size={16} />
            </Link>
          ))}
          {query && !loading && !items.length && (
            <p className="search-empty">No anime found. Try a different title.</p>
          )}
          {query && (
            <button className="view-results" onClick={submit}>
              View all results <ArrowRight size={16} />
            </button>
          )}
          <div className="search-tip">
            <kbd>↑</kbd>
            <kbd>↓</kbd> to navigate <kbd>Enter</kbd> to open <kbd>Esc</kbd> to close
          </div>
        </div>
      )}
    </div>
  );
}
export default function Header() {
  const { user, logout, setAuthModal, settings, updateSettings, library, history, title, toast } =
    useApp();
  const navigate = useNavigate(),
    location = useLocation();
  const [menu, setMenu] = useState(false),
    [genres, setGenres] = useState(false),
    [browse, setBrowse] = useState(false),
    [account, setAccount] = useState(false),
    [notifications, setNotifications] = useState(false),
    [mobileSearch, setMobileSearch] = useState(false),
    [randomLoading, setRandomLoading] = useState(false);
  const { data: home } = useRemote('/api/home');
  const { data: genreData } = useRemote('/api/genres');
  const headerRef = useRef();
  useEffect(() => {
    setMenu(false);
    setGenres(false);
    setBrowse(false);
    setAccount(false);
    setNotifications(false);
    setMobileSearch(false);
  }, [location.pathname, location.search]);
  useEffect(() => {
    if (!menu) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (e) => {
      if (e.key === 'Escape') setMenu(false);
    };
    document.addEventListener('keydown', close);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', close);
    };
  }, [menu]);
  useEffect(() => {
    const onDown = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setGenres(false);
        setBrowse(false);
        setAccount(false);
        setNotifications(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);
  async function random() {
    setRandomLoading(true);
    try {
      const r = await api('/api/random');
      navigate('/watch/' + r.anime.slug);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setRandomLoading(false);
    }
  }
  const updates = (home?.latest || []).filter(
    (a) =>
      library.some((x) => String(a.id) === String(x.id)) &&
      a.sub > (history.find((x) => String(x.id) === String(a.id))?.episode || 0),
  );
  return (
    <>
      <header className="site-header" ref={headerRef}>
        <div className="header-main page-width">
          <button
            className="icon-btn menu-btn"
            aria-label="Open navigation"
            onClick={() => setMenu(true)}
          >
            <Menu size={24} />
          </button>
          <Link to="/home" className="brand">
            <img src="/brand/logo.png" alt="AniRift" />
          </Link>
          <div className="desktop-search">
            <SearchBox />
          </div>
          <div className="header-shortcuts">
            <button
              onClick={random}
              disabled={randomLoading}
              className="header-shortcut"
              title="Find a random anime"
            >
              <Shuffle size={19} />
              <span>Random</span>
            </button>
            <Link to="/watch2gether" className="header-shortcut">
              <Users size={20} />
              <span>Watch2Gether</span>
            </Link>
            <Link to="/community/board" className="header-shortcut">
              <MessagesSquare size={19} />
              <span>Community</span>
            </Link>
          </div>
          <div className="header-end">
            <div className="language-toggle" aria-label="Anime title language">
              {['EN', 'JP'].map((l) => (
                <button
                  key={l}
                  className={settings.language === l ? 'active' : ''}
                  onClick={() => updateSettings({ language: l })}
                  aria-label={l === 'EN' ? 'Use English anime titles' : 'Use Japanese anime titles'}
                >
                  {l}
                </button>
              ))}
            </div>
            <button
              className="icon-btn mobile-search-toggle"
              aria-label="Open search"
              onClick={() => setMobileSearch(!mobileSearch)}
            >
              <Search size={21} />
            </button>
            <div className="dropdown-anchor">
              <button
                className={`icon-btn notification-btn ${notifications ? 'active' : ''}`}
                aria-label="Notifications"
                onClick={() => {
                  setNotifications(!notifications);
                  setAccount(false);
                }}
              >
                <Bell size={20} />
                {updates.length > 0 && settings.notifications && (
                  <span className="notification-dot" />
                )}
              </button>
              {notifications && (
                <div className="header-dropdown notifications-dropdown">
                  <h3>
                    Your latest updates <Bell size={16} />
                  </h3>
                  {updates.length ? (
                    updates.slice(0, 6).map((a) => (
                      <Link key={a.id} to={'/watch/' + a.slug + '/ep-' + a.sub}>
                        <Image src={a.poster} alt="" />
                        <span>
                          <strong>{title(a)}</strong>
                          <small>Episode {a.sub} is available</small>
                        </span>
                      </Link>
                    ))
                  ) : (
                    <div className="notification-empty">
                      <Bookmark size={24} />
                      <p>Keep your favorites close.</p>
                      <small>Add anime to your watchlist to see new episode updates here.</small>
                    </div>
                  )}
                  <Link className="dropdown-footer" to="/watchlist">
                    Go to your watchlist <ChevronRight size={14} />
                  </Link>
                </div>
              )}
            </div>
            {user ? (
              <div className="dropdown-anchor">
                <button
                  className="profile-button"
                  aria-label="Account menu"
                  onClick={() => {
                    setAccount(!account);
                    setNotifications(false);
                  }}
                >
                  <Avatar user={user} />
                  <ChevronDown size={13} />
                </button>
                {account && (
                  <div className="header-dropdown account-dropdown">
                    <div className="account-name">
                      <strong>{user.username}</strong>
                      <small>Welcome to your rift</small>
                    </div>
                    <Link to="/profile">
                      <Avatar user={user} size="small" />
                      My profile
                    </Link>
                    <Link to="/watchlist">
                      <Bookmark size={17} />
                      Watchlist
                    </Link>
                    <Link to="/history">
                      <History size={17} />
                      Continue watching
                    </Link>
                    <Link to="/settings">
                      <Settings size={17} />
                      Settings
                    </Link>
                    <>
                      {user.isAdmin && (
                        <Link to="/admin">
                          <Settings size={17} />
                          Administration
                        </Link>
                      )}
                    </>
                    <button
                      onClick={() => {
                        logout();
                        setAccount(false);
                      }}
                    >
                      <LogOut size={17} />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button className="btn login-btn" onClick={() => setAuthModal('login')}>
                Sign in <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
        <nav className="header-nav page-width" aria-label="Primary navigation">
          <div className="nav-links">
            <NavLink to="/home">
              <House size={15} />
              Home
            </NavLink>
            <div className="genre-nav">
              <button className={genres ? 'active' : ''} onClick={() => setGenres(!genres)}>
                Genres <ChevronDown size={12} />
              </button>
              {genres && (
                <div className="genres-dropdown">
                  <div className="dropdown-heading">Find your kind of anime</div>
                  <div>
                    {(genreData?.items || [])
                      .filter((x) => !['Erotica', 'unknown'].includes(x.name))
                      .map((g) => (
                        <Link key={g.id} to={'/genre/' + g.slug}>
                          {g.name}
                        </Link>
                      ))}
                  </div>
                  <Link className="dropdown-footer" to="/filter">
                    All genres & filters <ArrowRight size={15} />
                  </Link>
                </div>
              )}
            </div>
            <div className="genre-nav">
              <button
                className={browse ? 'active' : ''}
                aria-expanded={browse}
                onClick={() => {
                  setBrowse(!browse);
                  setGenres(false);
                }}
              >
                Browse <ChevronDown size={12} />
              </button>
              {browse && (
                <div className="genres-dropdown browse-dropdown">
                  <div className="dropdown-heading">Browse anime</div>
                  <div>
                    {[
                      ['Updated', '/latest-updated'],
                      ['Added', '/latest-added'],
                      ['Popular', '/most-viewed'],
                      ['Upcoming', '/status/not-yet-aired'],
                      ['Ongoing', '/status/currently-airing'],
                      ['Completed', '/status/finished-airing'],
                    ].map(([label, path]) => (
                      <Link key={path} to={path}>
                        {label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <NavLink to="/type/movie">Movies</NavLink>
            <NavLink to="/type/tv">TV Series</NavLink>
            <NavLink to="/most-viewed">Most Popular</NavLink>
            <NavLink to="/status/currently-airing">Top Airing</NavLink>
            <NavLink to="/schedule">
              <CalendarDays size={14} />
              Schedule
            </NavLink>
          </div>
          <Link to="/az-list" className="az-nav">
            <Grid2X2 size={14} />
            A–Z List
          </Link>
        </nav>
        {mobileSearch && (
          <div className="mobile-search-panel">
            <SearchBox onSearch={() => setMobileSearch(false)} />
          </div>
        )}
      </header>
      {menu && (
        <>
          <div className="drawer-backdrop" onClick={() => setMenu(false)} />
          <aside className="nav-drawer" aria-label="Site navigation">
            <div className="drawer-top">
              <Link to="/home">
                <img src="/brand/logo.png" alt="AniRift" />
              </Link>
              <button
                className="icon-btn"
                aria-label="Close navigation"
                onClick={() => setMenu(false)}
              >
                <X size={23} />
              </button>
            </div>
            <p className="drawer-label">DISCOVER</p>
            {[
              [House, 'Home', '/home'],
              [Flame, 'Most popular', '/most-viewed'],
              [Clock, 'Latest episodes', '/latest-updated'],
              [Clapperboard, 'Movies', '/type/movie'],
              [Play, 'TV series', '/type/tv'],
              [CalendarDays, 'Release schedule', '/schedule'],
              [Grid2X2, 'A–Z list', '/az-list'],
              [SlidersHorizontal, 'Advanced filters', '/filter'],
            ].map(([Icon, label, to]) => (
              <NavLink key={to} to={to}>
                <Icon size={19} />
                {label}
                <ChevronRight size={14} />
              </NavLink>
            ))}
            <p className="drawer-label">YOUR RIFT</p>
            {[
              [Bookmark, 'My watchlist', '/watchlist'],
              [History, 'Continue watching', '/history'],
              [Users, 'Watch2Gether', '/watch2gether'],
              [MessagesSquare, 'Community', '/community/board'],
              [MessagesSquare, 'Live chat', '/community/live'],
              [Settings, 'Settings', '/settings'],
            ].map(([Icon, label, to]) => (
              <NavLink key={to} to={to}>
                <Icon size={19} />
                {label}
                <ChevronRight size={14} />
              </NavLink>
            ))}
            <button
              className="drawer-random"
              onClick={() => {
                setMenu(false);
                random();
              }}
            >
              <Shuffle size={19} />
              Surprise me
              <ArrowRight size={17} />
            </button>
            <p className="drawer-tagline">A new world. One episode away.</p>
          </aside>
        </>
      )}
    </>
  );
}
