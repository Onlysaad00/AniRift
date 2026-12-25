import React, { useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Bookmark,
  History,
  Settings,
  UserRound,
  Download,
  Upload,
  Search,
  Plus,
  ArrowRight,
  Trash2,
  Play,
  MonitorSmartphone,
  Check,
  Clock3,
  FolderHeart,
  LogIn,
} from 'lucide-react';
import { useApp } from '../context';
import { api, send, folders, downloadJSON, setLocal, shortTime, imgSrc, timeAgo } from '../lib';
import { Avatar, AnimeGrid, Empty, Breadcrumbs, Image, Modal } from '../components/UI';
export function AccountNav() {
  return (
    <nav className="account-nav">
      {[
        [UserRound, 'Overview', '/profile'],
        [Bookmark, 'Watchlist', '/watchlist'],
        [History, 'Watch history', '/history'],
        [Settings, 'Settings', '/settings'],
      ].map(([Icon, label, to]) => (
        <NavLink key={to} to={to}>
          <Icon size={17} />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}
export function AccountIntro({ title, description }) {
  const { user, setAuthModal, library, history } = useApp();
  return (
    <>
      <Breadcrumbs items={[{ label: 'Your rift' }]} />
      <div className="account-intro">
        <div className="account-intro-user">
          <Avatar user={user} size="large" />
          <div>
            <span className="eyebrow">YOUR OWN LITTLE CORNER</span>
            <h1>{title || `Hey, ${user?.username || 'anime lover'}.`}</h1>
            <p>
              {description || 'Every story you save. Every world you explore. All in one place.'}
            </p>
          </div>
        </div>
        {!user ? (
          <button className="btn secondary" onClick={() => setAuthModal('login')}>
            <LogIn size={16} />
            Sign in to sync
          </button>
        ) : (
          <span className="storage-status">
            <span />
            Synced to your account
          </span>
        )}
      </div>
      <AccountNav />
    </>
  );
}
export default function Watchlist() {
  const { user, library, setLibrary, title, toast, setAuthModal } = useApp();
  const [folder, setFolder] = useState('All'),
    [query, setQuery] = useState(''),
    [sort, setSort] = useState('added'),
    [importing, setImporting] = useState(false);
  const file = useRef();
  let items = library.filter(
    (a) =>
      (folder === 'All' || a.folder === folder) &&
      title(a).toLowerCase().includes(query.toLowerCase()),
  );
  if (sort === 'name') items = [...items].sort((a, b) => title(a).localeCompare(title(b)));
  if (sort === 'score') items = [...items].sort((a, b) => (b.score || 0) - (a.score || 0));
  const importFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 2000000) {
      toast('Please use a JSON file smaller than 2 MB.', 'error');
      return;
    }
    setImporting(true);
    try {
      const json = JSON.parse(await f.text());
      const input = Array.isArray(json) ? json : json.items;
      if (!Array.isArray(input) || input.length > 2000)
        throw new Error('Choose an AniRift watchlist export with up to 2,000 titles.');
      const imported = input.map((a) => {
        if (!a.id || !a.slug || !a.title || !folders.includes(a.folder))
          throw new Error('The import contains an invalid anime or folder.');
        return { ...a, id: String(a.id) };
      });
      if (user) {
        await send('/api/auth/library/import', { items: imported });
        setLibrary((await api('/api/auth/library')).items);
      } else {
        const next = [...new Map([...library, ...imported].map((a) => [String(a.id), a])).values()];
        setLibrary(next);
        setLocal('library', next);
      }
      toast(`Imported ${imported.length} titles into your watchlist.`);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };
  return (
    <main className="page-width inner-page library-page">
      <AccountIntro
        title="Your watchlist. Your world."
        description="The stories you’re loving, and the ones you can’t wait to start."
      />
      {!user && (
        <div className="guest-notice">
          <MonitorSmartphone size={20} />
          <p>
            <strong>Make yourself at home.</strong> Your watchlist is saved on this device. Sign in
            to take it with you.
          </p>
          <button onClick={() => setAuthModal('register')}>
            Create an account <ArrowRight size={14} />
          </button>
        </div>
      )}
      <div className="library-topline">
        <h2>
          My watchlist<span>{library.length} titles</span>
        </h2>
        <div>
          <input
            type="file"
            ref={file}
            accept=".json,application/json"
            hidden
            onChange={importFile}
          />
          <button
            className="btn secondary small"
            disabled={importing}
            onClick={() => file.current.click()}
          >
            <Upload size={14} />
            {importing ? 'Importing…' : 'Import'}
          </button>
          <button
            className="btn secondary small"
            onClick={() =>
              downloadJSON('anirift-watchlist.json', {
                version: 1,
                exportedAt: new Date().toISOString(),
                items: library,
              })
            }
          >
            <Download size={14} />
            Export
          </button>
        </div>
      </div>
      <div className="folder-tabs">
        {['All', ...folders].map((f) => (
          <button key={f} className={folder === f ? 'active' : ''} onClick={() => setFolder(f)}>
            {f}
            <span>
              {f === 'All' ? library.length : library.filter((a) => a.folder === f).length}
            </span>
          </button>
        ))}
      </div>
      <div className="library-toolbar">
        <div className="input-icon">
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find in your watchlist…"
            aria-label="Search watchlist"
          />
        </div>
        <select aria-label="Sort watchlist" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="added">Recently added</option>
          <option value="name">Title A–Z</option>
          <option value="score">Highest rated</option>
        </select>
      </div>
      {items.length ? (
        <AnimeGrid items={items} />
      ) : (
        <Empty
          icon={Bookmark}
          title={
            query
              ? 'No matching stories.'
              : folder === 'All'
                ? 'Your next great story belongs here.'
                : `Your ${folder.toLowerCase()} list is waiting.`
          }
          message={
            query
              ? 'Try another anime title.'
              : 'Tap the + on any anime to save it. Keep your favorites close and your next obsession closer.'
          }
        >
          <Link className="btn primary" to="/most-viewed">
            Explore anime <ArrowRight size={16} />
          </Link>
        </Empty>
      )}
    </main>
  );
}
export function WatchHistory() {
  const { history, title, removeHistory } = useApp();
  return (
    <main className="page-width inner-page library-page">
      <AccountIntro
        title="Every chapter you’ve started."
        description="Your adventure doesn’t have to end. Pick up right where you left off."
      />
      <div className="library-topline">
        <h2>
          Watch history<span>{history.length} titles</span>
        </h2>
        <span className="muted small-text">Your latest episode per anime</span>
      </div>
      {history.length ? (
        <div className="history-grid">
          {history.map((a) => (
            <article className="history-card" key={a.id}>
              <Link to={'/watch/' + a.slug + '/ep-' + a.episode} className="history-art">
                <Image src={a.background || a.poster} alt="" />
                <span className="history-play">
                  <Play size={23} fill="currentColor" />
                </span>
                {a.duration > 0 && (
                  <div className="continue-progress">
                    <i style={{ width: Math.min(100, (a.position / a.duration) * 100) + '%' }} />
                  </div>
                )}
              </Link>
              <div className="history-info">
                <span>
                  EPISODE {String(a.episode).padStart(2, '0')} <i />{' '}
                  {a.duration > 0
                    ? `${shortTime(a.position)} / ${shortTime(a.duration)}`
                    : 'Started watching'}
                </span>
                <Link to={'/watch/' + a.slug + '/ep-' + a.episode}>
                  <h3>{title(a)}</h3>
                </Link>
                <div>
                  <small>{a.watchedAt ? timeAgo(a.watchedAt) : 'Recently watched'}</small>
                  <button
                    className="icon-btn"
                    onClick={() => removeHistory(a)}
                    aria-label={'Remove ' + a.title + ' from history'}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          icon={History}
          title="Every adventure has a first episode."
          message="Start watching something you love. Your progress will be saved here automatically."
        >
          <Link className="btn primary" to="/home">
            Find my next anime <ArrowRight size={16} />
          </Link>
        </Empty>
      )}
    </main>
  );
}
export function Profile() {
  const { user, library, history, setAuthModal } = useApp();
  const recent = library.slice(0, 6);
  return (
    <main className="page-width inner-page profile-page">
      <AccountIntro />
      <div className="profile-stats">
        {[
          [Bookmark, library.length, 'Saved anime'],
          [Play, history.length, 'Titles started'],
          [Check, library.filter((a) => a.folder === 'Completed').length, 'Completed'],
          [
            FolderHeart,
            library.filter((a) => a.folder === 'Plan to watch').length,
            'On your radar',
          ],
        ].map(([Icon, value, label]) => (
          <div key={label}>
            <Icon size={25} />
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="profile-welcome">
        <div>
          <span className="eyebrow">THERE’S ALWAYS ANOTHER WORLD</span>
          <h2>Your next favorite is out there.</h2>
          <p>Dive back into a story you love, or step into something completely new.</p>
        </div>
        <Link className="btn primary" to="/most-viewed">
          Explore the popular picks <ArrowRight size={16} />
        </Link>
      </div>
      <div className="library-topline">
        <h2>Recently saved</h2>
        <Link className="text-link" to="/watchlist">
          Your full watchlist <ArrowRight size={14} />
        </Link>
      </div>
      {recent.length ? (
        <AnimeGrid items={recent} />
      ) : (
        <Empty
          icon={Bookmark}
          title="Start collecting your favorites."
          message="Your recently saved anime will appear here."
        />
      )}
    </main>
  );
}
