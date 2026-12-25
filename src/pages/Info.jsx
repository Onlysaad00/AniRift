import React, { useState } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import {
  Search,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Mail,
  MessageSquare,
  Send,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Activity,
  Radio,
  Database,
  Server,
  RefreshCw,
  BookOpen,
  Shield,
  Heart,
  Code2,
  Sparkles,
  ExternalLink,
  Globe2,
  Download,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context';
import { api, send, useRemote, imgSrc } from '../lib';
import { Breadcrumbs, Empty, Loading, ErrorState } from '../components/UI';
import { SearchBox } from '../components/Header';
export function Contact() {
  const location = useLocation(),
    request = location.pathname === '/request-anime',
    dmca = location.pathname.includes('dmca');
  const { user } = useApp();
  const [busy, setBusy] = useState(false),
    [done, setDone] = useState(null),
    [error, setError] = useState('');
  return (
    <main className="page-width inner-page contact-page">
      <Breadcrumbs
        items={[{ label: request ? 'Request anime' : dmca ? 'Copyright & DMCA' : 'Contact us' }]}
      />
      <div className="contact-layout">
        <section>
          <span className="eyebrow">
            {request
              ? 'WHAT’S MISSING FROM YOUR WATCHLIST?'
              : dmca
                ? 'RESPECTING THE CREATORS'
                : 'WE’RE ALL EARS'}
          </span>
          <h1>
            {request ? (
              <>
                There’s always room
                <br />
                for another story.
              </>
            ) : dmca ? (
              <>
                Great stories deserve
                <br />
                respect.
              </>
            ) : (
              <>
                Let’s make AniRift
                <br />a little better.
              </>
            )}
          </h1>
          <p>
            {request
              ? 'Can’t find an anime you love? Tell us what you’re looking for and we’ll save your request for the administrator to review.'
              : dmca
                ? 'AniRift embeds third-party players and does not host video files. Rights holders can send a detailed copyright notice for the administrator to review.'
                : 'A question, a bug, or a bit of feedback? Tell us what’s on your mind. Your message goes to the AniRift administrator’s review queue.'}
          </p>
          <div className="contact-tip">
            <MessageSquare size={23} />
            <div>
              <h3>
                {request ? 'A little detail goes a long way.' : 'Looking for a quick answer?'}
              </h3>
              <p>
                {request
                  ? 'Include the anime’s full title, season, and a MyAnimeList or AniList link if you have one.'
                  : 'Our guides cover watching, watchlists, account recovery, and watch parties.'}
              </p>
              <Link to="/pages/guides" className="text-link">
                Browse the help center <ArrowRight size={14} />
              </Link>
            </div>
          </div>
          <p className="help-text">
            Submissions are stored in this app’s database. No email delivery or response time is
            promised.
          </p>
        </section>
        <section className="contact-form-card">
          {done ? (
            <div className="form-success">
              <CheckCircle2 size={48} />
              <h2>{request ? 'Your request is on the list.' : 'Thanks for reaching out.'}</h2>
              <p>Submission #{done} has been saved for review.</p>
              <button className="btn secondary" onClick={() => setDone(null)}>
                Send another message
              </button>
              <Link className="text-link" to="/home">
                Back to the anime <ArrowRight size={14} />
              </Link>
            </div>
          ) : (
            <form
              className="form-stack"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError('');
                const values = Object.fromEntries(new FormData(e.currentTarget));
                try {
                  const result = await send('/api/community/submissions', {
                    kind: request ? 'request' : dmca ? 'report' : 'contact',
                    ...values,
                    context: dmca ? 'DMCA copyright notice' : '',
                  });
                  setDone(result.id);
                } catch (e) {
                  setError(e.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <h2>
                {request
                  ? 'Request an anime'
                  : dmca
                    ? 'Send a copyright notice'
                    : 'Drop us a message'}
              </h2>
              <div className="profile-fields">
                <label>
                  Your name
                  <input
                    name="name"
                    required
                    maxLength={100}
                    defaultValue={user?.username || ''}
                    placeholder="What should we call you?"
                  />
                </label>
                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    required
                    defaultValue={user?.email || ''}
                    placeholder="you@example.com"
                  />
                </label>
              </div>
              <label>
                {request ? 'Anime title & season' : 'Subject'}
                <input
                  name="subject"
                  required
                  maxLength={200}
                  placeholder={request ? 'e.g. Your favorite anime, Season 2' : 'How can we help?'}
                />
              </label>
              <label>
                {request
                  ? 'A little more about the anime'
                  : dmca
                    ? 'Notice details'
                    : 'Your message'}
                <textarea
                  name="message"
                  required
                  minLength={5}
                  maxLength={6000}
                  rows={6}
                  placeholder={
                    request
                      ? 'Include a MAL/AniList link and your preferred SUB or DUB, if possible.'
                      : dmca
                        ? 'Identify your copyrighted work, the exact AniRift URLs, your contact information, and statements of good faith and accuracy.'
                        : 'Tell us a little more…'
                  }
                />
              </label>
              {error && <p className="form-error">{error}</p>}
              <button className="btn primary full" disabled={busy}>
                {busy ? <LoaderCircle className="spin" size={17} /> : <Send size={17} />}{' '}
                {request ? 'Submit request' : 'Send message'}
              </button>
              <small className="help-text">
                Please don’t include passwords, recovery keys, or other sensitive information.
              </small>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
const guideGroups = [
  [
    'Watching anime',
    [
      [
        'How do I start watching?',
        'Search for a title, select an anime, and press Watch now. Pick an episode and press Play episode. Use the SUB/DUB buttons below the player to choose an available audio track.',
      ],
      [
        'What if a player doesn’t load?',
        'Try reloading the player, changing the audio track, or switching between Anikoto and AniWatch. Some files may have been removed by the upstream host. AniRift cannot restore removed files; report the episode so the administrator can investigate.',
      ],
      [
        'Can I skip an opening or ending?',
        'Enable Auto skip on the player toolbar. It works when the selected provider supplies skip timestamps. You can contribute missing timestamps using the link below the player. Contributions are stored for administrator review.',
      ],
      [
        'How is my progress saved?',
        'Supported players report your playback position to AniRift. It is saved periodically in your browser or account. Your watch history records the most recent episode per title. Resume playback from the home page or Watch history.',
      ],
    ],
  ],
  [
    'Your account & watchlist',
    [
      [
        'Do I need an account?',
        'You can browse, watch, and keep a watchlist on this device without an account. Sign in to sync your watchlist and history with the server, post comments, or join a watch party.',
      ],
      [
        'How do watchlist folders work?',
        'Use the + button on a poster, or Add to watchlist on an anime page. Choose Watching, Plan to watch, Completed, On hold, or Dropped. Select a saved title’s bookmark again to move or remove it.',
      ],
      [
        'I forgot my password. What can I do?',
        'Choose Forgot password on the sign-in screen, then enter your email, the recovery key you saved at sign-up, and a new password. A new recovery key is issued and older sessions are revoked. No email reset service is configured in this edition.',
      ],
      [
        'Can I move my watchlist?',
        'Yes. Open your Watchlist and select Export to download a JSON backup. Use Import on another AniRift installation. Your browser guest watchlist is merged into your account when you sign in.',
      ],
    ],
  ],
  [
    'Watch2Gether & community',
    [
      [
        'How does a watch party work?',
        'Sign in, create a room, and select an anime. Share the invite link with your friends. Each person starts their player once; AniRift then synchronizes the episode and supported playback controls with the host. Live chat is available to signed-in participants.',
      ],
      [
        'What is an unlisted room?',
        'Unlisted rooms do not appear in the public lobby. Anyone with the link can view the room, so only share the link with people you want to invite. The host can end the room and delete its chat at any time.',
      ],
      [
        'What are the community guidelines?',
        'Be kind. Keep spoilers out of discussion titles and mark spoiler comments. No spam, harassment, personal information, or impersonation. Use the report button to send a concern to the site administrator.',
      ],
      [
        'Are the providers always available?',
        'No. The catalog and third-party video hosts are independent services. Check Service status for API connectivity. Individual episodes can be unavailable even when the catalog is online.',
      ],
    ],
  ],
];
export function Guides() {
  const [open, setOpen] = useState('0-0');
  return (
    <main className="page-width inner-page guides-page">
      <Breadcrumbs items={[{ label: 'Help & guides' }]} />
      <div className="center-page-intro">
        <span className="large-page-icon">
          <BookOpen size={32} />
        </span>
        <span className="eyebrow">A LITTLE HELP ALONG THE WAY</span>
        <h1>Welcome to your AniRift guide.</h1>
        <p>Less figuring things out. More watching things you love.</p>
      </div>
      <div className="guide-sections">
        {guideGroups.map(([name, questions], i) => (
          <section key={name}>
            <h2>{name}</h2>
            {questions.map(([q, a], j) => {
              const key = i + '-' + j;
              return (
                <div className={`faq-item ${open === key ? 'open' : ''}`} key={key}>
                  <button
                    aria-expanded={open === key}
                    onClick={() => setOpen(open === key ? null : key)}
                  >
                    {q}
                    <ChevronDown size={18} />
                  </button>
                  {open === key && <p>{a}</p>}
                </div>
              );
            })}
          </section>
        ))}
      </div>
      <div className="help-banner">
        <div>
          <h3>Still need a hand?</h3>
          <p>Send your question to the site administrator.</p>
        </div>
        <Link to="/contact" className="btn primary">
          Get in touch <ArrowRight size={16} />
        </Link>
      </div>
    </main>
  );
}
export function Status() {
  const { data, loading, error, refresh } = useRemote('/api/status', { cache: false });
  const [checking, setChecking] = useState(false);
  const { toast } = useApp();
  const services = data
    ? [
        {
          name: 'AniRift application',
          description: 'Browsing, accounts, and community',
          available: data.app.available,
          icon: Server,
        },
        {
          name: 'Anikoto catalog API',
          description: 'Anime metadata and episode listings',
          available: data.catalog.available,
          checkedAt: data.catalog.checkedAt,
          icon: Database,
        },
        {
          name: 'AniWatch provider',
          description: data.aniwatch.message,
          available: data.aniwatch.available,
          checkedAt: data.aniwatch.checkedAt,
          icon: Radio,
        },
        {
          name: 'Local data storage',
          description: 'Watchlists, history, and watch rooms',
          available: data.storage.available,
          icon: Shield,
        },
      ]
    : [];
  return (
    <main className="page-width inner-page status-page">
      <Breadcrumbs items={[{ label: 'Service status' }]} />
      <div className="center-page-intro">
        <span className="large-page-icon">
          <Activity size={32} />
        </span>
        <span className="eyebrow">A LOOK BEHIND THE SCENES</span>
        <h1>How’s the rift doing?</h1>
        <p>Real connectivity checks. No guesswork.</p>
      </div>
      {loading ? (
        <Loading text="Checking service connections…" />
      ) : error ? (
        <ErrorState error={error} retry={refresh} />
      ) : (
        <>
          <div className="status-banner">
            <CheckCircle2 size={25} />
            <div>
              <h2>AniRift is online.</h2>
              <p>Individual provider availability is listed below.</p>
            </div>
            <button className="icon-btn" aria-label="Refresh service status" onClick={refresh}>
              <RefreshCw size={19} />
            </button>
          </div>
          <div className="services-list">
            {services.map((s) => (
              <div className="service-row" key={s.name}>
                <s.icon size={23} />
                <div>
                  <h3>{s.name}</h3>
                  <p>{s.description}</p>
                  {s.checkedAt && (
                    <small>Last checked: {new Date(s.checkedAt).toLocaleString()}</small>
                  )}
                </div>
                <span
                  className={`service-state ${s.available === true ? 'up' : s.available === false ? 'down' : 'unknown'}`}
                >
                  <i />
                  {s.available === true
                    ? 'Operational'
                    : s.available === false
                      ? 'Unavailable'
                      : 'Not checked'}
                </span>
              </div>
            ))}
          </div>
          <div className="status-actions">
            <p>
              Catalog connectivity does not guarantee availability of every video. Video files may
              expire or be removed by their hosts.
            </p>
            <button
              className="btn secondary small"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                try {
                  await api('/api/providers/aniwatch/search?q=one%20piece');
                  toast('AniWatch is responding.');
                } catch (e) {
                  toast(e.message, 'error');
                } finally {
                  setChecking(false);
                  refresh();
                }
              }}
            >
              {checking ? <LoaderCircle className="spin" size={15} /> : <Radio size={15} />}Check
              AniWatch
            </button>
          </div>
        </>
      )}
    </main>
  );
}
export function About() {
  return (
    <main className="page-width inner-page about-page">
      <Breadcrumbs items={[{ label: 'About AniRift' }]} />
      <div className="about-hero">
        <img src="/brand/logo.png" alt="AniRift" />
        <span className="eyebrow">A NEW WORLD. ONE EPISODE AWAY.</span>
        <h1>
          Your next anime obsession
          <br />
          starts here.
        </h1>
        <p>
          A home for the stories that stay with you. AniRift brings discovery, watchlists,
          conversations, and watch parties together in one place.
        </p>
        <div className="button-row">
          <Link className="btn primary" to="/home">
            Enter the rift <ArrowRight size={17} />
          </Link>
          <Link className="btn secondary" to="/welcome">
            Visit welcome page
          </Link>
        </div>
      </div>
      <div className="about-values">
        {[
          [
            Sparkles,
            'Explore without limits',
            'Browse the provider’s catalog, search by title, or narrow things down by genre, year, format, and language.',
          ],
          [
            Heart,
            'Keep the stories you love',
            'Organize your watchlist and pick up where you left off, with a guest library or a persistent account.',
          ],
          [
            MessageSquare,
            'Find your people',
            'Build a new community from the ground up, or turn the next episode into a shared watch party.',
          ],
        ].map(([Icon, h, p]) => (
          <div key={h}>
            <Icon size={29} />
            <h2>{h}</h2>
            <p>{p}</p>
          </div>
        ))}
      </div>
      <section className="about-providers">
        <h2>Built with a little help.</h2>
        <p>
          AniRift is an independent implementation inspired by Anikoto’s user experience. It is not
          affiliated with Anikoto, AniWatch, MyAnimeList, AniList, or the anime’s rights holders.
        </p>
        <div>
          <a href="https://anikotoapi.site/" target="_blank" rel="noreferrer">
            <Database size={23} />
            <span>
              <strong>Anikoto API</strong>
              <small>Cached metadata and episode embeds</small>
            </span>
            <ArrowUpRight size={17} />
          </a>
          <a href="https://www.npmjs.com/package/aniwatch" target="_blank" rel="noreferrer">
            <Radio size={23} />
            <span>
              <strong>AniWatch</strong>
              <small>Optional server-side source provider</small>
            </span>
            <ArrowUpRight size={17} />
          </a>
          <a href="https://github.com/PacaHat/Anipaca" target="_blank" rel="noreferrer">
            <Code2 size={23} />
            <span>
              <strong>Anipaca</strong>
              <small>Catalog adapter architecture reference</small>
            </span>
            <ArrowUpRight size={17} />
          </a>
          <a href="https://github.com/aniteams/AniTeams" target="_blank" rel="noreferrer">
            <Code2 size={23} />
            <span>
              <strong>AniTeams</strong>
              <small>Provider separation and player UX reference</small>
            </span>
            <ArrowUpRight size={17} />
          </a>
        </div>
        <p className="help-text">
          Application code was written independently. No Anipaca or AniTeams source code is
          included. Upstream libraries retain their own licenses. Anime images and videos remain the
          property of their owners.
        </p>
      </section>
    </main>
  );
}
export function Legal() {
  const { page } = useParams();
  const privacy = page === 'privacy';
  if (!['privacy', 'terms'].includes(page))
    return (
      <main className="page-width inner-page">
        <Empty title="This page is out of reach." message="That information page does not exist.">
          <Link to="/home" className="btn primary">
            Back to home
          </Link>
        </Empty>
      </main>
    );
  return (
    <main className="page-width inner-page legal-page">
      <Breadcrumbs items={[{ label: privacy ? 'Privacy policy' : 'Terms of use' }]} />
      <span className="eyebrow">THE IMPORTANT DETAILS</span>
      <h1>{privacy ? 'Your privacy, explained.' : 'A few ground rules.'}</h1>
      <p className="muted">AniRift · Updated September 11, 2026</p>
      {privacy ? (
        <>
          <h2>What this app stores</h2>
          <p>
            Guest watchlists, watch history, and preferences are stored in your browser’s local
            storage. Creating an account stores your username, email, password hash, hashed recovery
            key, preferences, watchlist, history, and community activity in AniRift’s server
            database. Passwords and recovery keys are not stored as plain text.
          </p>
          <h2>Session cookies</h2>
          <p>
            AniRift uses a secure, HTTP-only session cookie when served over HTTPS. Sessions
            normally expire after 30 days. Signing out removes your current session; resetting or
            changing your password invalidates other sessions.
          </p>
          <h2>Third-party content</h2>
          <p>
            Metadata requests are cached on the server. Playing an episode loads a third-party video
            host in an iframe or requests media directly from a provider. That host receives network
            information such as your IP address, browser details, and the AniRift origin. Its own
            policies apply. The Anikoto video host requires a standard, unsandboxed cross-origin
            iframe and may show advertising or open external windows. It cannot read AniRift’s
            account cookies or storage because it is on a different origin. External trailers and
            links may also connect you to third parties.
          </p>
          <h2>Your choices</h2>
          <p>
            Export your watchlist or account data from Watchlist and Settings. You can remove
            individual watchlist and history entries and delete your own comments and discussions.
            Clear browser site data to remove guest information. For account data deletion, contact
            the administrator.
          </p>
          <h2>Public activity</h2>
          <p>
            Your username, avatar, comments, discussions, ratings, and watch-room messages may be
            visible to other users. Do not post private information. Unlisted rooms are accessible
            to anyone with the room link.
          </p>
        </>
      ) : (
        <>
          <h2>Using AniRift</h2>
          <p>
            AniRift is an independent anime discovery and community application. You are responsible
            for ensuring that your use of third-party streams complies with applicable law and the
            rights of content owners. Access only content you are authorized to view.
          </p>
          <h2>Third-party services</h2>
          <p>
            AniRift does not host video files, own the anime artwork, or control the availability of
            external players. Catalog entries may be inaccurate or unavailable. Provider uptime,
            compatibility, and playback are not guaranteed.
          </p>
          <h2>Community conduct</h2>
          <p>
            Be respectful. Do not post spam, harassment, unlawful material, other people’s private
            information, or content that infringes rights. Keep spoilers out of titles and use
            spoiler labels in comments. Content can be reported for administrator review.
          </p>
          <h2>Accounts and security</h2>
          <p>
            Choose a strong, unique password. Keep your recovery key private. You are responsible
            for activity under your account. Do not attempt to disrupt the site, overload the
            providers, or access other users’ data.
          </p>
          <h2>Availability and changes</h2>
          <p>
            This application is provided as-is without a guarantee of uninterrupted service. The
            operator may change features, remove content, or restrict misuse. Public deployment
            requires the operator to configure and review its policies, moderation, data retention,
            and lawful content access.
          </p>
        </>
      )}
      <div className="help-banner">
        <div>
          <h3>Questions about these policies?</h3>
          <p>Contact the AniRift administrator.</p>
        </div>
        <Link to="/contact" className="btn secondary">
          Contact us <ArrowRight size={15} />
        </Link>
      </div>
    </main>
  );
}
export function Landing() {
  const { data } = useRemote('/api/home');
  return (
    <main
      className="landing-page"
      style={{ backgroundImage: `url("${imgSrc(data?.spotlight?.[0]?.background)}")` }}
    >
      <div className="landing-shade" />
      <div className="landing-card">
        <section>
          <img className="landing-logo" src="/brand/logo.png" alt="AniRift" />
          <span className="eyebrow">YOUR NEXT WORLD IS WAITING</span>
          <h1>
            Step into
            <br />
            something extraordinary.
          </h1>
          <SearchBox large />
          <div className="landing-popular">
            <strong>Popular searches:</strong>
            {(data?.spotlight || []).slice(0, 5).map((a) => (
              <Link key={a.id} to={'/anime/' + a.slug}>
                {a.title}
              </Link>
            ))}
          </div>
          <Link className="btn primary" to="/home">
            Enter the rift <ArrowRight size={19} />
          </Link>
        </section>
        <section className="landing-about">
          <span className="eyebrow">ONE MORE EPISODE?</span>
          <h2>
            A little escape.
            <br />A whole lot of anime.
          </h2>
          <p>
            From unforgettable classics to the newest adventures, AniRift is your place to find a
            story worth getting lost in.
          </p>
          {[
            [
              Search,
              'Find your next favorite',
              'Explore genres, discover popular picks, or search for the anime you already love.',
            ],
            [
              Heart,
              'Make it your own',
              'Save your favorites, organize your watchlist, and pick up where you left off.',
            ],
            [
              MessageSquare,
              'Share the adventure',
              'Join the conversation or bring your friends along for a watch party.',
            ],
          ].map(([Icon, h, p]) => (
            <div className="landing-feature" key={h}>
              <Icon size={23} />
              <div>
                <h3>{h}</h3>
                <p>{p}</p>
              </div>
            </div>
          ))}
          <Link to="/about" className="text-link">
            Get to know AniRift <ArrowUpRight size={15} />
          </Link>
        </section>
      </div>
      <span className="landing-copyright">AniRift · A new world. One episode away.</span>
    </main>
  );
}
export function Admin() {
  const { user, toast } = useApp();
  const { data, loading, error, refresh } = useRemote(
    user?.isAdmin ? '/api/community/admin' : null,
    { cache: false },
  );
  if (!user?.isAdmin)
    return (
      <main className="page-width">
        <Empty
          icon={Shield}
          title="Administrator access required"
          message="Sign in with an account that was explicitly granted the administrator role using the server CLI."
        />
      </main>
    );
  return (
    <main className="page-width inner-page">
      <Breadcrumbs items={[{ label: 'Administration' }]} />
      <div className="page-intro">
        <h1>Administrator inbox</h1>
        <p>Review contact messages, requests, reports, and skip-time contributions.</p>
      </div>
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorState error={error} retry={refresh} />
      ) : (
        <>
          <section className="admin-post-pins">
            <h2>Homepage announcements</h2>
            <p>The five most recently pinned discussions appear on the homepage.</p>
            {data?.posts.map((post) => (
              <article className="admin-submission" key={post.id}>
                <Link to={'/community/post/' + post.id}>{post.title}</Link>
                <button
                  className="btn secondary small"
                  onClick={async () => {
                    try {
                      await send(
                        '/api/community/admin/posts/' + post.id + '/pin',
                        { pinned: !post.pinned },
                        'PUT',
                      );
                      refresh();
                    } catch (e) {
                      toast(e.message, 'error');
                    }
                  }}
                >
                  {post.pinned ? 'Unpin' : 'Pin to home'}
                </button>
              </article>
            ))}
          </section>
          {data?.submissions.length ? (
            data.submissions.map((s) => (
              <article className="admin-submission" key={s.id}>
                <div>
                  <span className="category-label">
                    {s.kind} #{s.id}
                  </span>
                  <small>{s.created_at}</small>
                  <button
                    className="icon-btn"
                    aria-label="Mark submission reviewed"
                    onClick={async () => {
                      try {
                        await api('/api/community/admin/submissions/' + s.id, { method: 'DELETE' });
                        refresh();
                        toast('Submission removed from the review queue.');
                      } catch (e) {
                        toast(e.message, 'error');
                      }
                    }}
                  >
                    <CheckCircle2 size={18} />
                  </button>
                </div>
                <h3>{s.data.subject || 'No subject'}</h3>
                <p>{s.data.message}</p>
                <small>
                  {s.data.name} {s.data.email} · {s.data.context}
                </small>
              </article>
            ))
          ) : (
            <Empty
              icon={CheckCircle2}
              title="All caught up."
              message="New submissions will appear here."
            />
          )}
        </>
      )}
    </main>
  );
}
