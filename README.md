# AniRift

A working, full-stack anime application inspired by Anikoto, rebuilt around the supplied **AniRift** logo and a black, white, and magenta theme.

**React + Vite · Express · SQLite · Anikoto API · `aniwatch` · HLS.js**

This is a runnable application, not a set of linked mockups. Browsing and playback use real providers. Accounts, watchlists, history, community posts, comments, reports, and watch rooms use this installation’s own database. The community starts empty; original-site accounts, private data, and discussions were not copied.

## Start locally

Use **Node.js 22 LTS** for deployment. Node 20.19+ also works and was used in the supplied workspace.

```bash
npm ci
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`. The server binds to `0.0.0.0` and serves the frontend and API on the same port. No API key or Firebase account is required for the default setup.

### Deploy on Vercel

1. Create a Turso database and obtain its database URL and auth token.
2. Push this project to GitHub and import it into Vercel.
3. Select Node.js 22.x. The included `vercel.json` configures Vite, the API function and SPA routing.
4. Add these environment variables in the Vercel project settings.

   ```env
   TURSO_DATABASE_URL=libsql://your-database-your-org.turso.io
   TURSO_AUTH_TOKEN=your-database-token
   APP_ORIGIN=https://your-project.vercel.app
   ```

5. Deploy. Open `/api/health` to check the API and create an account to verify persistence.

The first deployment initializes the database and loads the bundled public snapshots. Existing local accounts and content are not automatically copied. Local development continues to use SQLite when the Turso variables are unset. Watch rooms use polling so updates work across function instances.

To grant an administrator role from your own machine, set the same Turso variables in a local `.env` file and run `node scripts/admin.mjs grant your-account@example.com` after creating the account.

### Production

```bash
npm ci
npm run build
npm start
```

Or use Docker:

```bash
docker compose up --build -d
```

The Docker setup uses Node 22 and a named volume for persistent database/image-cache storage. Put an HTTPS reverse proxy in front of the app and set `APP_ORIGIN` to the public HTTPS origin.

## What’s included

- Cinematic spotlight carousel with ghost rank, aired dates, thumbnail navigation, and autoplay progress; a Trending Now rail; live latest episodes; popular rankings; upcoming listings; release lists; and a rich estimated schedule with posters, synopses, genre tags, per-day episode counts, and relative air times.
- Search with keyboard-navigable (↑/↓/Enter) suggestions, recent searches, and popular searches; multi-select chip filters for genres, type, status, year, season, SUB/DUB, rating, and source, plus episode-count range and sorting; pagination and list/grid views.
- Genre, type, status, studio, producer, and A–Z catalog routes.
- Anime detail pages, available episodes, related titles, recommendations, trailers when supplied, and user ratings.
- Working Anikoto episode embeds, SUB/DUB selection, episode search, Sub & Dub / Only Sub / Only Dub filtering, episode-range chips, previous/next, auto-next, supported auto-skip, structured intro/outro skip-time contributions, theater mode, dim lights, a live predicted next-episode countdown, and playback progress/resume.
- A separate, server-side **AniWatch adapter** with title matching, episode/server lookup, HLS playback, subtitle tracks, and quality selection. It fails gracefully without breaking Anikoto.
- Guest and account watchlists with five folders, JSON import/export, persistent history, profile avatars, preferences, and account-data export.
- Real registration/sign-in, bcrypt password hashes, opaque HTTP-only sessions, password changes, one-time account recovery keys, and optional Google sign-in (server-verified ID token, auto-linking by verified email).
- New discussion board, posts, upvotes, comments, spoiler labels, author deletion, content reports, and an administrator inbox.
- Public/unlisted Watch2Gether rooms, invites, two-user chat, episode/audio/provider synchronization, and supported playback seek/pause synchronization through polling and the player bridge.
- Contact, anime requests, skip-time submissions, help, privacy, terms, copyright notices, service status, welcome, and not-found pages.
- Responsive desktop/mobile layouts, supplied logo derivatives, locally served fonts, bundled initial artwork, and an allowlisted, on-demand image proxy for the rest of the catalog.
- Installable-app manifest and production service worker. Static assets can be cached; accounts/APIs/videos are deliberately not cached by the service worker. An offline fallback is provided.

**See [the feature/parity matrix](docs/FEATURES.md) for route coverage and explicit differences from the original site.** This build does not claim exact parity with inaccessible private features or the original site’s infrastructure.

## Important provider details

### Anikoto

- Catalog API: `https://anikotoapi.site`
- Documented endpoints: `/recent-anime` and `/series/{id}`.
- The official API does not expose the original site’s full search/filter/ranking/schedule interface. AniRift therefore reads **public metadata** from the reference site for those functions and translates it into JSON. No original-site HTML, advertising scripts, or app code is sent to the frontend.
- Requests are server-side, deduplicated and cached in SQLite. The API client caps itself at 50 requests per 120-second window, below the documented 60/120-second upstream limit.
- A dated catalog snapshot is included for fallback startup. Failed upstream catalog requests can fall back to clearly labeled saved results. A cached fallback may contain only part of the full catalog.
- Artwork is available on demand across catalog pages, not all pre-downloaded. Existing image URLs use bundled files where possible; otherwise an allowlisted backend proxy caches the image in `DATA_DIR/images`.
- Provider metadata can be inaccurate. For example, the upstream “not yet aired” list includes some older titles. AniRift does not independently certify release dates or ratings.

### Actual playback, not a substitute video

The Anikoto embed was verified playing **Solo Leveling Season 2, Episode 1**, with an advancing HTML video and a duration of about 23 minutes 40 seconds. No sample or unrelated video is substituted for missing anime.

The host **rejects sandboxed video iframes**, so the player uses a standard cross-origin iframe. The host can show its own ads and external windows. The UI and privacy page disclose this. Cross-origin isolation and HTTP-only app cookies prevent that iframe from reading AniRift’s account storage, but this is not an ad-free or security-audited guarantee.

If a platform embeds the entire app in a restrictive preview iframe, use **Open AniRift in a new tab** below the player. Some outer preview environments can impose restrictions that the app cannot remove.

The player bridge validates both the message origin and sending iframe. Resume uses bridge seek commands, not a changing iframe URL, so saving progress does not reload the video. Auto-skip requires upstream timestamps. Synchronization is best effort and depends on the provider, buffering, browser playback permissions, and network conditions. Each room participant must start their player once.

### AniWatch

`aniwatch` is installed and used in `server/providers/aniwatch.js`, not merely listed as a dependency. Its upstream was unavailable from this server during verification. The source adapter and native player are implemented, but successful direct-source playback could not be verified against that unavailable upstream. The status page exposes this limitation; Anikoto remains the primary provider.

Do not bypass provider restrictions or distribute content without appropriate rights.

## Accounts and administration

### Google sign-in (optional)

AniRift can offer "Continue with Google" in the sign-in dialog using Google Identity Services. It stays off (the button doesn't appear) until you configure a client ID:

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth 2.0 Client ID** for a _Web application_.
2. Under **Authorized JavaScript origins**, add every origin you serve the site from — e.g. `http://localhost:3000` for local development and `https://your-project.vercel.app` in production.
3. Set the client ID (no client secret is needed for this flow; the ID token is verified server-side on every sign-in):

   ```env
   GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com
   ```

   locally in `.env`, and in the Vercel project's environment variables, then restart/redeploy.

Signing in with Google creates an account on first use (username derived from your Google name, made unique automatically) or links to an existing account with the same verified email. Password sign-in and recovery keys keep working for those accounts; Google-created accounts get a random unusable password, so Google is their way back in.

### Recovery keys

Sign-up shows a private recovery key **once**. Save it. Forgotten-password recovery requires the account email, that key, and a new password. A successful recovery rotates the key and invalidates prior sessions.

This build uses recovery keys instead of pretending to send password-reset emails. **SMTP email delivery, AniList OAuth/import, and email verification are not implemented.** Google sign-in is available when configured (below).

### Security hardening

- **Response headers**: Content-Security-Policy (strict `script-src`/`object-src`, CDN-tolerant image/media sources), `nosniff`, same-origin framing, HSTS on HTTPS, and a restrictive `Permissions-Policy`. Set in both Express and `vercel.json` (keep the two CSPs in sync).
- **Rate limiting**: per-IP global limit, a stricter per-IP auth limit, a per-account lockout after 5 failed sign-ins (15 minutes), and per-user limits on chat, comments, posts, room messages and contact/report submissions.
- **Sessions**: 256-bit tokens stored only as SHA-256 hashes, `HttpOnly` + `Secure` + `SameSite` cookies, and every session revoked on password change or recovery.
- **CSRF**: state-changing requests must come from the site's own `Origin` (or `Referer`).
- **Timing safety**: sign-in always runs bcrypt (real hash, or a dummy for unknown accounts) so responses don't reveal which emails are registered.
- **Image proxy**: allowlisted HTTPS hosts only, no redirect following, with size and timeout caps — no open SSRF surface.
- `ANI_ALLOW_FRAMING=1` relaxes framing/CSP headers for trusted local preview panes only — never set it in production.

### Grant an administrator

Create your own account in the app first. Then, with trusted access to the server:

```bash
node scripts/admin.mjs grant your-account@example.com
```

Refresh the app and open `/admin`. An administrator can review contact messages, anime requests, reports, and skip-time submissions. The role is stored in the database and is **never granted merely because someone registered an unverified email matching a public setting**.

```bash
node scripts/admin.mjs inbox
node scripts/admin.mjs resolve 123
node scripts/admin.mjs revoke your-account@example.com
```

Docker equivalent:

```bash
docker compose exec anirift node scripts/admin.mjs grant your-account@example.com
```

Submissions are saved to the database; no email delivery, external moderation service, or response time is promised. Skip-time contributions are a review queue, not an automatic change to someone else’s provider data.

## Configuration

| Variable           | Default                                     | Purpose                                        |
| ------------------ | ------------------------------------------- | ---------------------------------------------- |
| `PORT`             | `3000`                                      | Single frontend/API port                       |
| `NODE_ENV`         | development                                 | Set to `production` to serve `dist/`           |
| `DATA_DIR`         | `./data` locally, `/tmp/anirift` with Turso | Local SQLite and runtime image cache directory |
| `APP_ORIGIN`       | inferred                                    | Public HTTPS origin for deployment             |
| `ANIKOTO_API_URL`  | `https://anikotoapi.site`                   | Metadata/embed provider                        |
| `ANIKOTO_SITE_URL` | `https://anikototv.to`                      | Public catalog/schedule metadata source        |

The app trusts one reverse-proxy hop. Configure that proxy to overwrite forwarded headers rather than forwarding untrusted client-supplied versions. Browser code uses relative API URLs and never tries to contact the user’s `localhost`.

## Project layout

```text
src/
  components/       Header, cards, dialogs, rankings, players, comments, episodes
  pages/            Home, catalog, details, watch, library, community, rooms, help
  context.jsx       Session-aware library/history/preferences and UI actions
  lib.js            Same-origin API client and read cache
  styles.css        Responsive AniRift theme
server/
  providers/        Anikoto, public-site parsers, AniWatch adapter
  lib/              SQLite, cache/rate handling, sessions/security, image proxy
  accounts.js       Authentication, recovery, profile, watchlist, history
  community.js      Discussions, comments, votes, ratings, submissions, admin
  rooms.js          Persistent room state and chat/sync
  index.js          One-port server and API routes
public/             Logo derivatives, fonts, initial artwork, PWA assets
data/              Public dated seed JSON; runtime SQLite is not in the download
scripts/            Administrator, catalog refresh, format, and browser tests
tests/             Provider-parser tests and verification results in the workspace
```

## Verification

```bash
npm test                    # 9 offline parser/normalization tests
npm run build               # Production build
npm audit                   # Dependency audit
npm run format:check

# Requires a running development/staging server, not the original website:
npx playwright install --with-deps chromium
npm run test:e2e             # Accounts, library, search, playback, community, rooms
node scripts/extended-e2e.mjs # Auto-next and two real players seeking/pausing together
node scripts/ops-e2e.mjs      # Recovery, admin authorization, PWA, and proxy checks
npm run test:cleanup
node scripts/clean-test-data.mjs tests/qa-registry.json
```

Browser tests create clearly named temporary QA accounts and posts. Do not run them against someone else’s site. Cleanup is restricted to the recorded QA identities. Results and upstream limitations are summarized in [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Refresh the bundled public snapshot

Ordinary browsing refreshes the server cache automatically. To update the small public snapshot and initial artwork **before a new build**:

```bash
node scripts/refresh-catalog.mjs
npm run build
# Restart the application to load the new static asset mappings.
```

This tool is self-contained and does not depend on the inspection files or cloned reference repositories. Do not run repeated refresh processes against the same upstream IP limit.

## Deployment checklist

- Use HTTPS and set `APP_ORIGIN`. HTTPS sessions are Secure, HttpOnly, SameSite=None, and Partitioned for embedded previews; local HTTP uses SameSite=Lax.
- Persist and back up `DATA_DIR`. Use a consistent SQLite backup, or stop the app before copying the database and any WAL/SHM files. Do not publish runtime databases, `.env` files, or session data.
- For local SQLite hosting, use one server instance with durable storage. Vercel deployments use Turso for shared persistent data and polling for room updates.
- Review and tailor legal policies, moderation, retention, abuse prevention, and account deletion processes before opening public registration. The included pages are starter policies, not legal advice or a security audit.
- Confirm your rights to use the logo, artwork, anime, and video services in your intended deployment. A public API is not a copyright license.
- Service-worker caching provides an offline message and public static assets, **not offline streaming or a complete offline catalog**.

## Reference projects and licensing

[Anipaca and AniTeams were inspected](docs/SOURCE_REVIEW.md). Their useful architectural concepts were independently implemented; neither project’s source code was copied into AniRift. Original application code is under the included MIT license. Supplied branding, anime artwork, external videos, fonts, and libraries retain their own rights and licenses. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
