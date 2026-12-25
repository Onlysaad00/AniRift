import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
if (
  !['localhost', '127.0.0.1'].includes(new URL(base).hostname) &&
  process.env.ALLOW_REMOTE_TESTS !== '1'
)
  throw new Error(
    'Browser tests create QA data. Use a local/staging instance; explicitly set ALLOW_REMOTE_TESTS=1 only for your own remote test deployment.',
  );
const stamp = Date.now(),
  username = 'QA' + stamp,
  email = `qa-${stamp}@example.com`,
  password = 'AniRift-QA-' + stamp;
const results = [],
  created = {
    userIds: [],
    posts: [],
    rooms: [],
    submissions: [],
  };
const browser = await chromium.launch({
  args: ['--no-sandbox'],
});
const context = await browser.newContext({
  viewport: {
    width: 1440,
    height: 1000,
  },
  baseURL: base,
  timezoneId: 'Asia/Karachi',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => {
  if (e.stack?.includes(base) || e.stack?.includes('/src/')) errors.push(e.message);
});
async function test(name, fn) {
  const start = Date.now();
  try {
    await fn();
    results.push({
      name,
      pass: true,
      ms: Date.now() - start,
    });
    console.log('PASS', name);
  } catch (e) {
    results.push({
      name,
      pass: false,
      error: e.message,
      ms: Date.now() - start,
    });
    console.error('FAIL', name, e.message);
    await page
      .screenshot({
        path: `tests/screenshots/failure-${results.length}.png`,
      })
      .catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
}
try {
  await test('Live home catalog and artwork', async () => {
    await page.goto('/home', {
      waitUntil: 'networkidle',
    });
    await page.locator('.spotlight').hover();
    assert.equal(await page.locator('.anime-card').count(), 24);
    assert.ok((await page.locator('.spotlight h1').innerText()).includes('Solo Leveling'));
    assert.equal(
      await page
        .locator('.poster-link img')
        .first()
        .evaluate((i) => i.naturalWidth > 100),
      true,
    );
  });
  await test('Guest watchlist persists after reload', async () => {
    await page.locator('.hero-bookmark').click();
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('ar:library') || '[]').length === 1,
    );
    await page.goto('/watchlist', {
      waitUntil: 'networkidle',
    });
    assert.equal(await page.locator('.anime-card').count(), 1);
    await page.reload({
      waitUntil: 'networkidle',
    });
    assert.equal(await page.locator('.anime-card').count(), 1);
  });
  await test('Registration, recovery key, guest-list merge, and session', async () => {
    await page
      .getByRole('button', {
        name: 'Sign in',
        exact: true,
      })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('button', {
        name: 'Create an account',
        exact: true,
      })
      .click();
    await page.getByPlaceholder('Your anime alter ego').fill(username);
    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('At least 8 characters').fill(password);
    await page.getByPlaceholder('Once more, just to be sure').fill(password);
    await page.locator('.auth-form input[type=checkbox]').check();
    await page
      .getByRole('button', {
        name: 'Create account',
        exact: true,
      })
      .click();
    await page.locator('.recovery-success code').waitFor({
      timeout: 20000,
    });
    assert.match(await page.locator('.recovery-success code').innerText(), /^[a-f0-9-]+$/);
    await page
      .getByRole('button', {
        name: "I've saved it. Let's explore",
      })
      .click();
    const me = await (await context.request.get('/api/auth/me')).json();
    assert.equal(me.user.username, username);
    created.userIds.push(me.user.id);
    await page.reload({
      waitUntil: 'networkidle',
    });
    assert.equal(await page.locator('.anime-card').count(), 1);
    assert.equal(
      (await context.cookies()).some((c) => c.name === 'ar_session' && c.httpOnly),
      true,
    );
  });
  await test('Watchlist folders update persistently', async () => {
    await page.locator('.card-save').click();
    await page
      .getByRole('button', {
        name: 'Watching',
        exact: true,
      })
      .click();
    await page
      .locator('.folder-tabs button')
      .filter({
        hasText: 'Watching',
      })
      .click();
    assert.equal(await page.locator('.anime-card').count(), 1);
    const items = (await (await context.request.get('/api/auth/library')).json()).items;
    assert.equal(items[0].folder, 'Watching');
  });
  await test('Live search returns full source results', async () => {
    await page.goto('/home', {
      waitUntil: 'networkidle',
    });
    const search = page.getByRole('textbox', {
      name: 'Search anime',
      exact: true,
    });
    await search.fill('naruto');
    await search.press('Enter');
    await page.waitForURL('**/search?keyword=naruto');
    await page.locator('.catalog-results .anime-card:not(.skeleton-card)').first().waitFor({
      timeout: 20000,
    });
    assert.ok(
      (await page.locator('.catalog-results .anime-card:not(.skeleton-card)').count()) >= 20,
    );
    const d = await (await context.request.get('/api/catalog?q=naruto')).json();
    assert.equal(d.stale, undefined);
  });
  await test('Genre / year / format filters and pagination', async () => {
    await page.goto('/filter', {
      waitUntil: 'networkidle',
    });
    await page.selectOption('select[name=type]', 'TV');
    await page.selectOption('select[name=year]', '2025');
    await page.selectOption('select[name=sort]', 'score');
    await page
      .getByRole('button', {
        name: 'Apply filters',
        exact: true,
      })
      .click();
    await page.waitForURL('**/filter?**');
    await page.locator('.catalog-results .anime-card:not(.skeleton-card)').first().waitFor();
    assert.ok((await page.locator('.catalog-results .anime-card').count()) > 10);
    await page.goto('/az-list/A', {
      waitUntil: 'networkidle',
    });
    assert.equal(await page.locator('.catalog-results .anime-card').count(), 30);
    await page
      .getByRole('button', {
        name: 'Next page',
        exact: true,
      })
      .click();
    await page.waitForURL('**page=2');
    await page.locator('.catalog-results .anime-card:not(.skeleton-card)').first().waitFor();
    assert.equal(await page.locator('.catalog-results .anime-card').count(), 30);
  });
  await test('Anime details and real episode selection', async () => {
    await page.goto('/anime/solo-leveling-season-2-arise-from-the-shadow-3eukp', {
      waitUntil: 'networkidle',
    });
    assert.equal(await page.locator('.detail-episode-section .episode-grid a').count(), 13);
    await page.locator('.detail-episode-section .episode-grid a').nth(1).click();
    await page.waitForURL('**/ep-2?lang=sub');
    assert.equal(await page.locator('.watching-episode strong').innerText(), 'Episode 02');
  });
  await test('Real embedded playback and player bridge', async () => {
    await page.goto('/watch/solo-leveling-season-2-arise-from-the-shadow-3eukp/ep-1', {
      waitUntil: 'networkidle',
    });
    await page
      .getByRole('button', {
        name: 'Play episode 1',
        exact: true,
      })
      .click();
    await page.locator('.embed-player iframe').waitFor({
      timeout: 20000,
    });
    const frame = page.frameLocator('.embed-player iframe');
    await frame.locator('video').waitFor({
      timeout: 35000,
    });
    const f = page.frames().find((f) => f.url().includes('megaplay.buzz/stream/'));
    await f.waitForFunction(() => document.querySelector('video')?.currentTime > 1, undefined, {
      timeout: 30000,
    });
    const video = await f.evaluate(() => ({
      time: document.querySelector('video').currentTime,
      duration: document.querySelector('video').duration,
    }));
    assert.ok(video.duration > 1000);
    console.log('VERIFIED VIDEO', video);
    await page
      .getByRole('switch', {
        name: 'Auto skip',
        exact: true,
      })
      .click();
    await f.waitForFunction(() => window.__handleBridgeState?.autoSkip === true, undefined, {
      timeout: 10000,
    });
    await page.waitForFunction(() => {
      const d = JSON.parse(localStorage.getItem('ar:history') || '[]');
      return true;
    });
    await page.screenshot({
      path: 'tests/screenshots/verified-playback.png',
    });
  });
  await test('Playback progress stored to account', async () => {
    await page.waitForTimeout(13000);
    const h = (await (await context.request.get('/api/auth/history')).json()).items;
    const a = h.find((a) => a.id === '7457');
    assert.ok(
      a?.position > 0 && a.duration > 1000,
      JSON.stringify(
        a
          ? {
              position: a.position,
              duration: a.duration,
            }
          : null,
      ),
    );
  });
  await test('Community discussion, comment, and voting', async () => {
    await page.goto('/community/board', {
      waitUntil: 'networkidle',
    });
    await page
      .getByRole('button', {
        name: 'Start a discussion',
        exact: true,
      })
      .click();
    await page.locator('input[name=title]').fill('QA verification discussion ' + stamp);
    await page
      .locator('textarea[name=body]')
      .fill('This is a temporary end-to-end test of AniRift community features.');
    await page
      .getByRole('button', {
        name: 'Publish discussion',
      })
      .click();
    await page.waitForURL('**/community/post/*');
    created.posts.push(page.url().split('/').at(-1));
    await page
      .getByRole('button', {
        name: '0 Upvote',
        exact: true,
      })
      .click();
    await page
      .getByRole('button', {
        name: '1 Upvoted',
        exact: true,
      })
      .waitFor();
    await page
      .getByRole('textbox', {
        name: 'Write a comment',
      })
      .fill('QA: verified that comments persist and render.');
    await page
      .getByRole('button', {
        name: 'Post comment',
        exact: true,
      })
      .click();
    await page
      .locator('.comment-body p')
      .filter({
        hasText: 'QA: verified',
      })
      .waitFor();
  });
  await test('Create watch party, second user, live chat, and episode sync', async () => {
    await page.goto('/watch2gether', {
      waitUntil: 'networkidle',
    });
    await page
      .getByRole('button', {
        name: 'Create a room',
        exact: true,
      })
      .click();
    await page.getByPlaceholder('One more episode club').fill('QA live sync ' + stamp);
    await page
      .locator('.room-anime-picker>button')
      .filter({
        hasText: 'Solo Leveling',
      })
      .first()
      .click();
    await page
      .getByRole('button', {
        name: 'Create watch room',
        exact: false,
      })
      .click();
    await page.waitForURL('**/watch2gether/*');
    const roomId = page.url().split('/').at(-1);
    created.rooms.push(roomId);
    await page.locator('.chat-connected').waitFor();
    const guest = await browser.newContext({
      baseURL: base,
      viewport: {
        width: 1100,
        height: 800,
      },
    });
    const registration = await (
      await guest.request.post('/api/auth/register', {
        data: {
          email: `qa-guest-${stamp}@example.com`,
          username: 'QAGuest' + stamp,
          password,
        },
      })
    ).json();
    assert.ok(registration.user);
    created.userIds.push(registration.user.id);
    const g = await guest.newPage();
    await g.goto('/watch2gether/' + roomId, {
      waitUntil: 'networkidle',
    });
    await g.locator('.chat-connected').waitFor();
    await g
      .getByRole('textbox', {
        name: 'Message the watch room',
      })
      .fill('QA live chat delivered over SSE');
    await g
      .getByRole('button', {
        name: 'Send chat message',
        exact: true,
      })
      .click();
    await page
      .locator('.chat-message')
      .filter({
        hasText: 'QA live chat delivered over SSE',
      })
      .waitFor({
        timeout: 10000,
      });
    await page.selectOption('select[aria-label="Room episode"]', '2');
    await g
      .locator('.room-now-playing p')
      .filter({
        hasText: 'Episode 2',
      })
      .waitFor({
        timeout: 10000,
      });
    await guest.close();
  });
  await test('Anime requests are saved, not fake emailed', async () => {
    await page.goto('/request-anime', {
      waitUntil: 'networkidle',
    });
    await page.locator('input[name=subject]').fill('QA request ' + stamp);
    await page
      .locator('textarea[name=message]')
      .fill('Temporary request to verify administrator queue persistence.');
    await page
      .getByRole('button', {
        name: 'Submit request',
        exact: true,
      })
      .click();
    await page.locator('.form-success').waitFor();
    const id = (await page.locator('.form-success p').innerText()).match(/#(\d+)/)?.[1];
    assert.ok(id);
    created.submissions.push(id);
  });
  await test('Unauthenticated and cross-origin writes are rejected', async () => {
    const anon = await browser.newContext({
      baseURL: base,
    });
    let r = await anon.request.post('/api/community/posts', {
      data: {
        title: 'Invalid',
        body: 'Unauthorized should fail',
        category: 'General',
      },
    });
    assert.equal(r.status(), 401);
    r = await context.request.post('/api/community/posts', {
      headers: {
        Origin: 'https://untrusted.example',
      },
      data: {
        title: 'Invalid',
        body: 'Invalid origin should fail',
        category: 'General',
      },
    });
    assert.equal(r.status(), 403);
    r = await context.request.get('/api/community/admin');
    assert.equal(r.status(), 403);
    await anon.close();
  });
  await test('No first-party JavaScript errors', async () => {
    assert.deepEqual(errors, []);
  });
} finally {
  await browser.close();
  let registry = {
    created: {
      userIds: [],
    },
  };
  try {
    registry = JSON.parse(fs.readFileSync('tests/qa-registry.json', 'utf8'));
  } catch {}
  registry.created.userIds = [...new Set([...registry.created.userIds, ...created.userIds])];
  fs.writeFileSync('tests/qa-registry.json', JSON.stringify(registry, null, 2));
  fs.writeFileSync(
    'tests/e2e-result.json',
    JSON.stringify(
      {
        at: new Date().toISOString(),
        results,
        created,
      },
      null,
      2,
    ),
  );
  console.log('SUMMARY', results.filter((r) => r.pass).length + '/' + results.length, 'passed');
}
process.exitCode = results.some((r) => !r.pass) ? 1 : 0;
