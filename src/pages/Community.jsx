import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  MessagesSquare,
  Plus,
  ArrowUp,
  MessageCircle,
  ArrowRight,
  Hash,
  Pin,
  Sparkles,
  Search,
  Send,
  LoaderCircle,
  Flag,
  Trash2,
  ChevronLeft,
} from 'lucide-react';
import { useApp } from '../context';
import { api, send, useRemote, timeAgo } from '../lib';
import {
  Avatar,
  Breadcrumbs,
  Empty,
  Loading,
  ErrorState,
  Modal,
  Pagination,
} from '../components/UI';
import Comments, { ReportModal } from '../components/Comments';
const categories = [
  'All',
  'Updates',
  'General',
  'Discussion',
  'Question',
  'Recommend',
  'Seasonal',
  'Suggestion',
  'Feedback',
  'TierList',
  'Poll',
  'Matchup',
];
function CreatePost({ onClose, onCreated }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [category, setCategory] = useState('General'),
    [options, setOptions] = useState(['', '']);
  return (
    <Modal title="Start a conversation." onClose={onClose} wide>
      <p className="muted">A theory, a recommendation, a question. There’s room for it here.</p>
      <form
        className="form-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const data = Object.fromEntries(new FormData(e.currentTarget));
          if (category === 'Poll') data.pollOptions = options.map((x) => x.trim()).filter(Boolean);
          try {
            const p = await send('/api/community/posts', data);
            onCreated(p.id);
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Category
          <select name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories
              .filter((x) => x !== 'All')
              .map((c) => (
                <option key={c}>{c}</option>
              ))}
          </select>
        </label>
        {category === 'Poll' && (
          <div className="poll-editor">
            {options.map((option, index) => (
              <label key={index}>
                Poll option {index + 1}
                <input
                  value={option}
                  required={index < 2}
                  maxLength={120}
                  onChange={(e) =>
                    setOptions((v) => v.map((x, i) => (i === index ? e.target.value : x)))
                  }
                />
              </label>
            ))}
            {options.length < 6 && (
              <button
                type="button"
                className="btn secondary"
                onClick={() => setOptions((v) => [...v, ''])}
              >
                <Plus size={14} /> Add option
              </button>
            )}
          </div>
        )}
        <label>
          Title
          <input
            name="title"
            required
            minLength={5}
            maxLength={160}
            placeholder="Give your conversation a good opening…"
          />
        </label>
        <label>
          Your thoughts
          <textarea
            name="body"
            required
            minLength={10}
            maxLength={10000}
            rows={7}
            placeholder="Tell us what’s on your mind. Please keep spoilers out of the title."
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="form-footer">
          <span>Be kind. Keep it anime. Have fun.</span>
          <button className="btn primary" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}Publish
            discussion
          </button>
        </div>
      </form>
    </Modal>
  );
}
function DiscussionPoll({ post, refresh }) {
  const { requireLogin, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const total = post.poll.reduce((sum, option) => sum + option.votes, 0);
  return (
    <section className="discussion-poll" aria-label="Discussion poll">
      <h3>Poll</h3>
      {post.poll.map((option) => {
        const percent = total ? Math.round((option.votes / total) * 100) : 0;
        return (
          <button
            key={option.option_index}
            className={option.selected ? 'selected' : ''}
            disabled={busy}
            aria-pressed={Boolean(option.selected)}
            onClick={() =>
              requireLogin(async () => {
                setBusy(true);
                try {
                  await send('/api/community/posts/' + post.id + '/poll', {
                    option: option.option_index,
                  });
                  refresh();
                } catch (e) {
                  toast(e.message, 'error');
                } finally {
                  setBusy(false);
                }
              })
            }
          >
            <span className="poll-bar" style={{ width: percent + '%' }} />
            <span>{option.label}</span>
            <strong>{percent}%</strong>
          </button>
        );
      })}
      <small>
        {total} {total === 1 ? 'vote' : 'votes'} · You can change your choice
      </small>
    </section>
  );
}
function PostCard({ post, refresh }) {
  const { requireLogin, toast } = useApp();
  const vote = () =>
    requireLogin(async () => {
      try {
        await send('/api/community/posts/' + post.id + '/vote', {});
        refresh();
      } catch (e) {
        toast(e.message, 'error');
      }
    });
  return (
    <article className="post-card">
      <button
        className={`vote-button ${post.voted ? 'active' : ''}`}
        aria-label="Upvote discussion"
        onClick={vote}
      >
        <ArrowUp size={18} />
        <strong>{post.votes}</strong>
      </button>
      <div className="post-card-main">
        <div className="post-topline">
          <span className={'category-label category-' + post.category.toLowerCase()}>
            #{post.category}
          </span>
          <time>{timeAgo(post.created_at)}</time>
        </div>
        <Link className="post-title" to={'/community/post/' + post.id}>
          {post.title}
        </Link>
        <p>{post.body}</p>
        <div className="post-meta">
          <span>
            <Avatar user={post} size="small" />
            {post.username}
          </span>
          <Link to={'/community/post/' + post.id}>
            <MessageCircle size={14} />
            {post.replies} {post.replies === 1 ? 'reply' : 'replies'}
          </Link>
        </div>
      </div>
      <Link className="post-open" to={'/community/post/' + post.id} aria-label="Open discussion">
        <ArrowRight size={18} />
      </Link>
    </article>
  );
}
export default function Community() {
  const [category, setCategory] = useState('All'),
    [sort, setSort] = useState('newest'),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(''),
    [query, setQuery] = useState(''),
    [creating, setCreating] = useState(false);
  const { requireLogin } = useApp();
  const navigate = useNavigate();
  const { data, loading, error, refresh } = useRemote(
    `/api/community/posts?${new URLSearchParams({ category, sort, page: String(page), q: query })}`,
    { cache: false },
  );
  return (
    <main className="page-width inner-page community-page">
      <Breadcrumbs items={[{ label: 'Community' }]} />
      <section className="community-hero">
        <div className="community-hero-decoration">
          <MessagesSquare size={90} strokeWidth={0.6} />
          <Sparkles size={30} />
        </div>
        <div>
          <span className="eyebrow">A PLACE FOR YOUR PEOPLE</span>
          <h1>
            Different stories.
            <br />
            One community.
          </h1>
          <p>
            From “just one more episode” to all-time favorites.
            <br />
            Find your next great conversation in the rift.
          </p>
        </div>
        <button className="btn primary" onClick={() => requireLogin(() => setCreating(true))}>
          <Plus size={18} />
          Start a discussion
        </button>
      </section>
      <div className="community-layout">
        <aside className="community-categories">
          <h3>Find a conversation</h3>
          {categories.map((c) => (
            <button
              key={c}
              className={category === c ? 'active' : ''}
              onClick={() => {
                setCategory(c);
                setPage(1);
              }}
            >
              <Hash size={16} />
              {c}
              <span>
                {c === 'All'
                  ? data?.counts?.reduce((s, x) => s + x.count, 0) || 0
                  : data?.counts?.find((x) => x.category === c)?.count || 0}
              </span>
            </button>
          ))}
        </aside>
        <section className="community-feed">
          <div className="feed-toolbar">
            <h2>
              {category === 'All' ? 'All discussions' : '#' + category}
              <span className="count-pill">{data?.count || 0}</span>
            </h2>
            <label>
              Sort by
              <select
                aria-label="Sort discussions"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                <option value="newest">Newest</option>
                <option value="top">Top voted</option>
                <option value="oldest">Oldest</option>
              </select>
            </label>
          </div>
          <form
            className="community-search input-icon"
            onSubmit={(e) => {
              e.preventDefault();
              setQuery(search.trim());
              setPage(1);
            }}
          >
            <Search size={17} />
            <input
              aria-label="Search discussions"
              placeholder="Search posts…"
              value={search}
              maxLength={160}
              onChange={(e) => {
                setSearch(e.target.value);
                if (!e.target.value) {
                  setQuery('');
                  setPage(1);
                }
              }}
            />
            <button className="btn quiet" type="submit">
              Search
            </button>
          </form>
          <div className="community-welcome">
            <span>
              <Pin size={16} />A QUICK HELLO
            </span>
            <h3>Welcome to your corner of the anime world.</h3>
            <p>
              Share a hidden gem, compare theories, or find someone to watch with. Keep it
              respectful and be thoughtful about spoilers.
            </p>
            <Link to="/pages/guides">
              Community guidelines <ArrowRight size={14} />
            </Link>
          </div>
          {loading ? (
            <Loading text="Finding the conversation…" />
          ) : error ? (
            <ErrorState error={error} retry={refresh} />
          ) : data?.items?.length ? (
            <>
              {data.items.map((p) => (
                <PostCard key={p.id} post={p} refresh={refresh} />
              ))}
              <Pagination page={page} totalPages={data.totalPages} onPage={setPage} />
            </>
          ) : (
            <Empty
              icon={MessagesSquare}
              title={query ? 'No matching discussions.' : 'The best conversations start with you.'}
              message={
                query
                  ? 'Try another search or category.'
                  : 'Share an anime recommendation, ask a question, or start a new discussion.'
              }
            >
              <button className="btn primary" onClick={() => requireLogin(() => setCreating(true))}>
                <Plus size={16} />
                Be the first to post
              </button>
            </Empty>
          )}
        </section>
        <aside className="community-side">
          <div className="guidelines-card">
            <span className="eyebrow">THE RIFT CODE</span>
            <h3>
              A good place
              <br />
              to hang out.
            </h3>
            <ol>
              <li>Be kind to fellow fans.</li>
              <li>Keep spoilers out of titles.</li>
              <li>Tag your conversations.</li>
              <li>No spam or personal attacks.</li>
              <li>Enjoy the adventure.</li>
            </ol>
          </div>
          <div className="community-room-link">
            <MessagesSquare size={27} />
            <h3>Don’t watch alone.</h3>
            <p>Turn your next episode into a watch party.</p>
            <Link className="text-link" to="/watch2gether">
              Explore watch rooms <ArrowRight size={14} />
            </Link>
          </div>
        </aside>
      </div>
      {creating && (
        <CreatePost
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            navigate('/community/post/' + id);
          }}
        />
      )}
    </main>
  );
}
export function Discussion() {
  const { id } = useParams(),
    navigate = useNavigate();
  const { user, requireLogin, toast } = useApp();
  const [report, setReport] = useState(false),
    [deleting, setDeleting] = useState(false);
  const { data, loading, error, refresh } = useRemote('/api/community/posts/' + id, {
    cache: false,
  });
  if (loading)
    return (
      <main className="page-width">
        <Loading />
      </main>
    );
  if (error)
    return (
      <main className="page-width">
        <ErrorState error={error} retry={refresh} />
      </main>
    );
  const p = data?.post;
  if (!p) return null;
  return (
    <main className="page-width inner-page discussion-page">
      <Breadcrumbs
        items={[{ label: 'Community', to: '/community/board' }, { label: p.category }]}
      />
      <Link to="/community/board" className="text-link">
        <ChevronLeft size={14} />
        Back to discussions
      </Link>
      <article className="discussion-article">
        <div className="post-topline">
          <span className="category-label">#{p.category}</span>
          <time>{timeAgo(p.created_at)}</time>
        </div>
        <h1>{p.title}</h1>
        <div className="discussion-author">
          <Avatar user={p} />
          <div>
            <strong>{p.username}</strong>
            <span>Part of the AniRift community</span>
          </div>
        </div>
        <div className="discussion-content">
          {p.body.split('\n').map((line, i) => (
            <p key={i}>{line || '\u00a0'}</p>
          ))}
        </div>
        {!!p.poll?.length && <DiscussionPoll post={p} refresh={refresh} />}
        <div className="discussion-actions">
          <button
            className={`btn secondary ${p.voted ? 'selected' : ''}`}
            onClick={() =>
              requireLogin(async () => {
                try {
                  await send('/api/community/posts/' + id + '/vote', {});
                  refresh();
                } catch (e) {
                  toast(e.message, 'error');
                }
              })
            }
          >
            <ArrowUp size={17} />
            {p.votes} {p.voted ? 'Upvoted' : 'Upvote'}
          </button>
          <button className="btn quiet" onClick={() => setReport(true)}>
            <Flag size={14} />
            Report
          </button>
          {user?.id === p.user_id && (
            <button className="btn quiet danger" onClick={() => setDeleting(true)}>
              <Trash2 size={14} />
              Delete post
            </button>
          )}
        </div>
      </article>
      <Comments context={'post:' + id} title="Keep the conversation going" />
      {report && <ReportModal context={'post:' + id} onClose={() => setReport(false)} />}{' '}
      {deleting && (
        <Modal title="Delete this discussion?" onClose={() => setDeleting(false)}>
          <p className="muted">This will permanently remove your post and its replies.</p>
          <div className="button-row">
            <button className="btn secondary" onClick={() => setDeleting(false)}>
              Keep discussion
            </button>
            <button
              className="btn danger-btn"
              onClick={async () => {
                try {
                  await api('/api/community/posts/' + id, { method: 'DELETE' });
                  navigate('/community/board');
                  toast('Discussion deleted.');
                } catch (e) {
                  toast(e.message, 'error');
                }
              }}
            >
              Delete discussion
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
