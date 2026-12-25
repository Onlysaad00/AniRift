import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Users,
  Plus,
  ArrowRight,
  Play,
  Search,
  LockKeyhole,
  Globe2,
  Radio,
  Copy,
  Share2,
  Send,
  LogOut,
  Crown,
  MessageCircle,
  Pause,
  ChevronRight,
  ChevronLeft,
  LoaderCircle,
  X,
  RefreshCw,
  MonitorPlay,
} from 'lucide-react';
import { useApp } from '../context';
import { api, send, useRemote, imgSrc } from '../lib';
import { Image, Avatar, Breadcrumbs, Empty, Loading, ErrorState, Modal } from '../components/UI';
import { EmbedPlayer, AniWatchPlayer } from '../components/Player';
function CreateRoom({ onClose, onCreated }) {
  const { data: home } = useRemote('/api/home');
  const [query, setQuery] = useState(''),
    [debounced, setDebounced] = useState(''),
    [chosen, setChosen] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 300);
    return () => clearTimeout(t);
  }, [query]);
  const { data: search, loading } = useRemote(
    debounced ? '/api/catalog?q=' + encodeURIComponent(debounced) : null,
  );
  const items = (debounced ? search?.items : home?.spotlight) || [];
  return (
    <Modal title="Make it a watch party." onClose={onClose} wide>
      <p className="muted">Pick an anime, share your room, and enjoy the story together.</p>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!chosen) {
            setError('Choose an anime for your room.');
            return;
          }
          setBusy(true);
          setError('');
          const values = new FormData(e.currentTarget);
          const scheduled = values.get('scheduledAt');
          try {
            const r = await send('/api/rooms', {
              name: values.get('name'),
              animeId: chosen.id,
              private: values.get('private') === 'on',
              episode: 1,
              scheduledAt: scheduled ? new Date(scheduled).getTime() : null,
            });
            onCreated(r.room.id);
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Room name
          <input
            name="name"
            placeholder="One more episode club"
            required
            minLength={3}
            maxLength={100}
          />
        </label>
        <label>
          Choose your anime
          <div className="input-icon">
            <Search size={17} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search anime to watch…"
              aria-label="Find anime for watch room"
            />
          </div>
        </label>
        <div className="room-anime-picker">
          {loading ? (
            <Loading text="Searching…" />
          ) : (
            items.slice(0, 6).map((a) => (
              <button
                type="button"
                className={chosen?.id === a.id ? 'selected' : ''}
                key={a.id}
                onClick={() => setChosen(a)}
              >
                <Image src={a.poster} alt="" />
                <span>
                  <strong>{a.title}</strong>
                  <small>
                    {a.type} · {a.sub || a.total || '—'} episodes
                  </small>
                </span>
                {chosen?.id === a.id && <span className="picked-dot" />}
              </button>
            ))
          )}
        </div>
        <label>
          Schedule for later (optional)
          <input type="datetime-local" name="scheduledAt" />
        </label>
        <label className="checkbox-label">
          <input type="checkbox" name="private" />
          <span>
            <LockKeyhole size={13} />
            Make this room unlisted. Only people with the link can find it.
          </span>
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn primary full" disabled={busy || !chosen}>
          {busy ? <LoaderCircle className="spin" size={17} /> : <Users size={17} />}Create watch
          room
          <ArrowRight size={16} />
        </button>
      </form>
    </Modal>
  );
}
export default function WatchTogether() {
  const [creating, setCreating] = useState(false),
    [q, setQ] = useState(''),
    [status, setStatus] = useState('all');
  const { requireLogin } = useApp();
  const navigate = useNavigate();
  const { data, loading, error, refresh } = useRemote('/api/rooms', { cache: false });
  const { data: home } = useRemote('/api/home');
  const items =
    data?.items.filter(
      (r) =>
        (status === 'all' || r.status === status) &&
        (r.name + ' ' + r.anime.title).toLowerCase().includes(q.toLowerCase()),
    ) || [];
  return (
    <main className="page-width inner-page watch-together-page">
      <Breadcrumbs items={[{ label: 'Watch2Gether' }]} />
      <section className="w2g-hero">
        <div>
          <span className="eyebrow">
            <span className="pulse-dot" />
            TOGETHER IS BETTER
          </span>
          <h1>
            Same anime.
            <br />
            Shared moments.
          </h1>
          <p>
            Bring your friends into the rift. Start a watch party,
            <br />
            sync your episode, and let the live reactions begin.
          </p>
          <button className="btn primary" onClick={() => requireLogin(() => setCreating(true))}>
            <Plus size={18} />
            Create a room
          </button>
          <div className="w2g-features">
            <span>
              <Radio size={14} />
              Synchronized playback
            </span>
            <span>
              <MessageCircle size={14} />
              Live chat
            </span>
            <span>
              <LockKeyhole size={14} />
              Public or unlisted
            </span>
          </div>
        </div>
        <div className="w2g-hero-art">
          {home?.spotlight?.slice(0, 3).map((a, i) => (
            <div className={'w2g-art-card w2g-art-' + i} key={a.id}>
              <Image src={a.poster} alt="" />
              <span>
                <Play fill="currentColor" size={18} />
              </span>
            </div>
          ))}
          <span className="w2g-art-badge">
            <Users size={18} />
            WATCH. REACT. CONNECT.
          </span>
          <div className="w2g-art-orbit" />
        </div>
      </section>
      <div className="rooms-toolbar">
        <h2>
          Find your watch party
          <span>
            {items.length} {items.length === 1 ? 'room' : 'rooms'}
          </span>
        </h2>
        <div className="input-icon">
          <Search size={17} />
          <input
            aria-label="Search watch rooms"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a room or anime…"
          />
        </div>
        <button className="icon-btn" onClick={refresh} aria-label="Refresh watch rooms">
          <RefreshCw size={18} />
        </button>
      </div>
      <div className="room-status-tabs" aria-label="Filter watch rooms by status">
        {['all', 'live', 'scheduled', 'waiting', 'ended'].map((s) => (
          <button key={s} className={status === s ? 'active' : ''} onClick={() => setStatus(s)}>
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>
      {loading ? (
        <Loading text="Looking for watch parties…" />
      ) : error ? (
        <ErrorState error={error} retry={refresh} />
      ) : items.length ? (
        <div className="room-grid">
          {items.map((r) => (
            <Link to={'/watch2gether/' + r.id} className="room-card" key={r.id}>
              <div className="room-card-art">
                <Image src={r.anime.background || r.anime.poster} alt="" />
                <div />
                <span className="room-live">
                  <i />
                  {r.status.toUpperCase()}
                </span>
                <span className="room-viewers">
                  <Users size={13} />
                  {r.viewers}
                </span>
                <span className="room-card-play">
                  <Play size={25} fill="currentColor" />
                </span>
                <span className="room-episode">
                  EPISODE {String(r.episode).padStart(2, '0')} · {r.language.toUpperCase()}
                </span>
              </div>
              <div className="room-card-info">
                <h3>{r.name}</h3>
                <p>{r.anime.title}</p>
                <div>
                  <span>
                    <Crown size={13} />
                    {r.host}
                  </span>
                  <strong>
                    {r.status === 'ended' ? 'View room' : 'Open room'} <ArrowRight size={15} />
                  </strong>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Empty
          icon={Users}
          title={
            q || status !== 'all'
              ? 'No rooms match your filters.'
              : 'The next watch party starts with you.'
          }
          message={
            q || status !== 'all'
              ? 'Try another search or status.'
              : 'No public rooms are open right now. Invite a friend, pick an anime, and make an ordinary night a little more epic.'
          }
        >
          <button className="btn primary" onClick={() => requireLogin(() => setCreating(true))}>
            <Plus size={17} />
            Start a watch party
          </button>
        </Empty>
      )}
      {creating && (
        <CreateRoom
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            navigate('/watch2gether/' + id);
          }}
        />
      )}
    </main>
  );
}
export function WatchRoom() {
  const { id } = useParams(),
    navigate = useNavigate();
  const { user, copy, setAuthModal, toast, record, settings } = useApp();
  const { data, loading, error, refresh } = useRemote('/api/rooms/' + id, { cache: false });
  const [room, setRoom] = useState(null),
    [messages, setMessages] = useState([]),
    [body, setBody] = useState(''),
    [sending, setSending] = useState(false),
    [joined, setJoined] = useState(false),
    [connected, setConnected] = useState(false),
    [ending, setEnding] = useState(false),
    [everStarted, setEverStarted] = useState(false);
  const player = useRef(),
    chatEnd = useRef(),
    ready = useRef(false),
    lastPosition = useRef(0),
    lastHostSync = useRef(0),
    lastRecord = useRef(0),
    lastMoving = useRef(true),
    roomRef = useRef(),
    desiredPaused = useRef(null);
  roomRef.current = room;
  const isHost = room?.user_id === user?.id;
  useEffect(() => {
    if (data) {
      setRoom(data.room);
      setMessages(data.messages);
    }
  }, [data]);
  useEffect(() => {
    if (room?.status !== 'scheduled' || !room.scheduled_at) return;
    let timer;
    const check = () => {
      const remaining = room.scheduled_at - Date.now();
      if (remaining <= 0) refresh();
      else timer = setTimeout(check, Math.min(2147483647, remaining + 1000));
    };
    timer = setTimeout(
      check,
      Math.min(2147483647, Math.max(0, room.scheduled_at - Date.now()) + 1000),
    );
    return () => clearTimeout(timer);
  }, [room?.status, room?.scheduled_at, refresh]);
  const { data: animeData, error: animeError } = useRemote(
    room ? '/api/series/' + room.anime.id : null,
  );
  useEffect(() => {
    if (!user || !room?.id || room.status === 'ended') return;
    let active = true,
      timer,
      lastHeartbeat = 0;
    const poll = async () => {
      try {
        const result = await api('/api/rooms/' + id);
        if (!active) return;
        setRoom(result.room);
        setMessages(result.messages);
        setConnected(true);
        if (Date.now() - lastHeartbeat > 25000) {
          lastHeartbeat = Date.now();
          await send('/api/rooms/' + id + '/heartbeat', {});
        }
      } catch (e) {
        if (!active) return;
        setConnected(false);
        if (e.status === 404) {
          toast('The host ended this watch party.');
          navigate('/watch2gether');
          return;
        }
      }
      if (active) timer = setTimeout(poll, 2500);
    };
    send('/api/rooms/' + id + '/join', {})
      .then(() => {
        if (!active) return;
        setJoined(true);
        poll();
      })
      .catch((e) => toast(e.message, 'error'));
    return () => {
      active = false;
      clearTimeout(timer);
      setConnected(false);
      setJoined(false);
    };
  }, [id, user?.id, room?.id, room?.status === 'ended']);
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);
  useEffect(() => {
    ready.current = false;
  }, [room?.episode, room?.language, room?.provider]);
  useEffect(() => {
    if (!room || isHost || !ready.current) return;
    const expected = room.position + (room.paused ? 0 : (Date.now() - room.updated) / 1000);
    if (Math.abs(lastPosition.current - expected) > 3) player.current?.seek(Math.max(0, expected));
    if (desiredPaused.current !== null && Boolean(room.paused) !== desiredPaused.current)
      player.current?.toggle();
    desiredPaused.current = Boolean(room.paused);
  }, [room?.updated, isHost]);
  const update = async (patch) => {
    try {
      const r = await send('/api/rooms/' + id, patch, 'PATCH');
      setRoom(r.room);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const onProgress = (position, duration) => {
    const moving = Math.abs(position - lastPosition.current) > 0.08;
    lastMoving.current = moving;
    lastPosition.current = position;
    if (isHost && Date.now() - lastHostSync.current > 4000) {
      lastHostSync.current = Date.now();
      update({ position, paused: !moving });
    }
    if (animeData && Date.now() - lastRecord.current > 15000) {
      lastRecord.current = Date.now();
      record(animeData.anime, room.episode, position, duration);
    }
  };
  const onReady = () => {
    ready.current = true;
    setEverStarted(true);
    if (isHost) {
      player.current?.seek(roomRef.current?.position || 0);
      update({ paused: false });
    } else if (roomRef.current) {
      const r = roomRef.current;
      player.current?.seek(r.position + (r.paused ? 0 : (Date.now() - r.updated) / 1000));
      desiredPaused.current = Boolean(r.paused);
      if (r.paused) player.current?.toggle();
    }
  };
  const onEnded = () => {
    if (isHost && settings.autoNext) {
      const next = animeData?.episodes.find((e) => e.number === room.episode + 1);
      if (next) update({ episode: next.number, position: 0, paused: false });
    }
  };
  if (loading)
    return (
      <main className="page-width">
        <Loading text="Joining the watch party…" />
      </main>
    );
  if (error)
    return (
      <main className="page-width">
        <ErrorState error={error} retry={refresh} />
      </main>
    );
  if (!room) return null;
  if (room.status === 'ended')
    return (
      <main className="page-width inner-page">
        <Empty
          icon={Users}
          title="This watch party has ended."
          message={`${room.name} · ${room.anime.title}`}
        >
          <Link className="btn primary" to="/watch2gether">
            Browse watch rooms <ArrowRight size={16} />
          </Link>
        </Empty>
      </main>
    );
  if (room.status === 'scheduled')
    return (
      <main className="page-width inner-page">
        <Empty
          icon={Users}
          title={room.name}
          message={`Scheduled for ${new Date(room.scheduled_at).toLocaleString()}`}
        >
          {isHost && (
            <button className="btn primary" onClick={() => update({ paused: false })}>
              Start party now
            </button>
          )}
          <Link className="btn secondary" to="/watch2gether">
            Browse rooms
          </Link>
        </Empty>
      </main>
    );
  const episode = animeData?.episodes.find((e) => e.number === room.episode);
  const Player = room.provider === 'aniwatch' ? AniWatchPlayer : EmbedPlayer;
  return (
    <main className="page-width inner-page room-page">
      <Breadcrumbs items={[{ label: 'Watch2Gether', to: '/watch2gether' }, { label: room.name }]} />
      <div className="room-header">
        <div>
          <span className="eyebrow">
            <span className="pulse-dot" />
            {room.private ? 'UNLISTED' : 'PUBLIC'} WATCH PARTY
          </span>
          <h1>{room.name}</h1>
          <p>
            <Crown size={13} />
            Hosted by {room.host}
            <span>·</span>
            <Users size={13} />
            {room.viewers} watching
          </p>
        </div>
        <div className="button-row">
          <button
            className="btn secondary small"
            onClick={() =>
              copy(window.location.href, 'Invite link copied. Your friends can join this room.')
            }
          >
            <Share2 size={15} />
            Invite friends
          </button>
          <Link className="btn quiet small" to="/watch2gether">
            <LogOut size={15} />
            Leave room
          </Link>
        </div>
      </div>
      <div className="room-layout">
        <div className="room-player-column">
          <div className="player-shell">
            {animeError ? (
              <ErrorState error={animeError} />
            ) : !episode ? (
              <div className="player-loading">
                <LoaderCircle className="spin" size={34} />
                <h3>Finding your episode…</h3>
              </div>
            ) : (
              <Player
                key={episode.id + room.language + room.provider}
                ref={player}
                anime={animeData.anime}
                episode={episode}
                language={room.language}
                autoStart={everStarted}
                autoSkip={settings.autoSkip}
                resume={room.position}
                onProgress={onProgress}
                onEnded={onEnded}
                onReady={onReady}
                onSwitchProvider={() => {
                  if (isHost)
                    update({ provider: room.provider === 'anikoto' ? 'aniwatch' : 'anikoto' });
                  else toast('Ask the host to switch providers.');
                }}
              />
            )}
          </div>
          <div className="room-player-controls">
            <span>
              <Radio size={14} />
              {isHost ? 'You control the room' : 'Following the host'}
              <i className={connected ? 'connected' : 'disconnected'} />
            </span>
            {isHost && (
              <div>
                <button
                  className="icon-btn"
                  disabled={room.episode <= 1}
                  aria-label="Previous room episode"
                  onClick={() => update({ episode: room.episode - 1, position: 0 })}
                >
                  <ChevronLeft size={19} />
                </button>
                <button
                  className="icon-btn"
                  aria-label={room.paused ? 'Play for everyone' : 'Pause for everyone'}
                  onClick={() => {
                    player.current?.toggle();
                    lastHostSync.current = Date.now();
                    lastMoving.current = Boolean(room.paused);
                    update({ paused: !room.paused });
                  }}
                >
                  {room.paused ? <Play size={18} /> : <Pause size={18} />}
                </button>
                <button
                  className="icon-btn"
                  disabled={!animeData?.episodes.some((e) => e.number === room.episode + 1)}
                  aria-label="Next room episode"
                  onClick={() => update({ episode: room.episode + 1, position: 0 })}
                >
                  <ChevronRight size={19} />
                </button>
              </div>
            )}
          </div>
          <div className="room-now-playing">
            <Image src={room.anime.poster} alt="" />
            <div>
              <span>YOU’RE WATCHING TOGETHER</span>
              <h2>{room.anime.title}</h2>
              <p>
                Episode {room.episode} · {room.language.toUpperCase()} ·{' '}
                {room.provider === 'anikoto' ? 'Anikoto' : 'AniWatch'}
              </p>
            </div>
            {isHost && (
              <div className="room-audio-select">
                <select
                  aria-label="Room audio"
                  value={room.language}
                  onChange={(e) => update({ language: e.target.value, position: 0 })}
                >
                  <option value="sub">English SUB</option>
                  <option value="dub" disabled={!episode?.embeds?.dub}>
                    English DUB
                  </option>
                </select>
                <select
                  aria-label="Room episode"
                  value={room.episode}
                  onChange={(e) => update({ episode: Number(e.target.value), position: 0 })}
                >
                  {animeData?.episodes.map((e) => (
                    <option key={e.id} value={e.number}>
                      Episode {e.number}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <p className="room-sync-note">
            Playback sync begins after each viewer starts the player. A reconnecting viewer catches
            up to the host automatically. Keep the tab open for the best experience.
          </p>
          {!user && (
            <div className="guest-notice">
              <Users size={21} />
              <p>Sign in to join live chat and synchronized playback.</p>
              <button onClick={() => setAuthModal('login')}>
                Join this party <ArrowRight size={14} />
              </button>
            </div>
          )}
          {isHost && (
            <button className="text-link danger" onClick={() => setEnding(true)}>
              End watch party
            </button>
          )}
        </div>
        <aside className="room-chat">
          <div className="room-chat-heading">
            <h2>
              <MessageCircle size={18} />
              Live chat
            </h2>
            <span className={connected ? 'chat-connected' : ''}>
              {connected ? 'Connected' : user ? 'Connecting…' : 'Guest preview'}
            </span>
          </div>
          <div className="room-chat-messages">
            <div className="chat-welcome">
              <span>
                <Users size={24} />
              </span>
              <h3>You’re in good company.</h3>
              <p>
                Say hello. Share your reactions.
                <br />
                Please be kind and keep spoilers in check.
              </p>
            </div>
            {messages.map((m) => (
              <div className="chat-message" key={m.id}>
                <Avatar user={m} size="small" />
                <div>
                  <strong>
                    {m.username}
                    {m.user_id === room.user_id && <Crown size={11} />}
                  </strong>
                  <p>{m.body}</p>
                </div>
              </div>
            ))}
            <div ref={chatEnd} />
          </div>
          <form
            className="room-chat-input"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!user) {
                setAuthModal('login');
                return;
              }
              if (!body.trim()) return;
              setSending(true);
              try {
                await send('/api/rooms/' + id + '/messages', { body });
                setBody('');
              } catch (e) {
                toast(e.message, 'error');
              } finally {
                setSending(false);
              }
            }}
          >
            <input
              aria-label="Message the watch room"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={user ? 'Say something nice…' : 'Sign in to join the chat…'}
              maxLength={1000}
              onFocus={() => {
                if (!user) setAuthModal('login');
              }}
            />
            <button type="submit" aria-label="Send chat message" disabled={sending || !body.trim()}>
              <Send size={18} />
            </button>
          </form>
          <span className="chat-footer">A little kindness goes a long way.</span>
        </aside>
      </div>
      {ending && (
        <Modal title="Call it a night?" onClose={() => setEnding(false)}>
          <p className="muted">
            Ending the watch party disconnects everyone and marks the room as ended.
          </p>
          <div className="button-row">
            <button className="btn secondary" onClick={() => setEnding(false)}>
              Keep watching
            </button>
            <button
              className="btn danger-btn"
              onClick={async () => {
                try {
                  await api('/api/rooms/' + id, { method: 'DELETE' });
                  navigate('/watch2gether');
                } catch (e) {
                  toast(e.message, 'error');
                }
              }}
            >
              End party
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
