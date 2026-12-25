import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser = await chromium.launch({
  args: ['--no-sandbox'],
});
const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
if (
  !['localhost', '127.0.0.1'].includes(new URL(base).hostname) &&
  process.env.ALLOW_REMOTE_TESTS !== '1'
)
  throw new Error(
    'Browser tests create QA data. Use a local/staging instance; explicitly set ALLOW_REMOTE_TESTS=1 only for your own remote test deployment.',
  );
const stamp = Date.now(),
  created = {
    userIds: [],
    rooms: [],
  },
  results = [];
const contexts = [];
async function run(name, fn) {
  try {
    await fn();
    results.push({
      name,
      pass: true,
    });
    console.log('PASS', name);
  } catch (e) {
    results.push({
      name,
      pass: false,
      error: e.message,
    });
    console.error('FAIL', name, e.message);
  }
}
try {
  const host = await browser.newContext({
    baseURL: base,
    viewport: {
      width: 1440,
      height: 950,
    },
  });
  contexts.push(host);
  const guest = await browser.newContext({
    baseURL: base,
    viewport: {
      width: 1100,
      height: 850,
    },
  });
  contexts.push(guest);
  for (const [c, suffix] of [
    [host, ''],
    [guest, 'Guest'],
  ]) {
    const r = await (
      await c.request.post('/api/auth/register', {
        data: {
          username: 'QA' + suffix + stamp,
          email: 'qa-' + (suffix ? 'guest-' : '') + stamp + '@example.com',
          password: 'Anirift-QA-' + stamp,
        },
      })
    ).json();
    assert.ok(r.user, r.error);
    created.userIds.push(r.user.id);
  }
  const p = await host.newPage(),
    g = await guest.newPage();
  await run('Automatic next episode starts the actual next player', async () => {
    await p.goto('/watch/solo-leveling-season-2-arise-from-the-shadow-3eukp/ep-1', {
      waitUntil: 'networkidle',
    });
    await p
      .getByRole('button', {
        name: 'Play episode 1',
        exact: true,
      })
      .click();
    await p.locator('.embed-player iframe').waitFor();
    await p.frameLocator('.embed-player iframe').locator('video').waitFor({
      timeout: 25000,
    });
    const f = p.frames().find((f) => f.url().includes('megaplay.buzz'));
    await f.waitForFunction(() => document.querySelector('video')?.currentTime > 1, undefined, {
      timeout: 25000,
    });
    await f.evaluate(() =>
      window.jwplayer('megaplay-player').seek(window.jwplayer('megaplay-player').getDuration() - 1),
    );
    await p.waitForURL('**/ep-2?lang=sub&autoplay=1', {
      timeout: 25000,
    });
    await p.frameLocator('.embed-player iframe').locator('video').waitFor({
      timeout: 25000,
    });
    await p
      .locator('.watching-episode strong')
      .filter({
        hasText: 'Episode 02',
      })
      .waitFor({
        timeout: 12000,
      });
  });
  const r = await (
    await host.request.post('/api/rooms', {
      data: {
        name: 'QA synchronized playback ' + stamp,
        animeId: '7457',
        episode: 1,
        private: true,
      },
    })
  ).json();
  assert.ok(r.room, r.error);
  const room = r.room.id;
  created.rooms.push(room);
  await run('Two actual video players synchronize host seeking and pausing', async () => {
    await Promise.all([
      p.goto('/watch2gether/' + room, {
        waitUntil: 'networkidle',
      }),
      g.goto('/watch2gether/' + room, {
        waitUntil: 'networkidle',
      }),
    ]);
    await Promise.all([
      p.locator('.chat-connected').waitFor(),
      g.locator('.chat-connected').waitFor(),
    ]);
    await p
      .getByRole('button', {
        name: 'Play episode 1',
        exact: true,
      })
      .click();
    await p.frameLocator('.embed-player iframe').locator('video').waitFor({
      timeout: 25000,
    });
    await g
      .getByRole('button', {
        name: 'Play episode 1',
        exact: true,
      })
      .click();
    await g.frameLocator('.embed-player iframe').locator('video').waitFor({
      timeout: 25000,
    });
    const hf = p.frames().find((f) => f.url().includes('megaplay.buzz')),
      gf = g.frames().find((f) => f.url().includes('megaplay.buzz'));
    console.log(
      'INITIAL VIDEO STATES',
      await hf.evaluate(() => ({
        t: document.querySelector('video').currentTime,
        paused: document.querySelector('video').paused,
      })),
      await gf.evaluate(() => ({
        t: document.querySelector('video').currentTime,
        paused: document.querySelector('video').paused,
      })),
    );
    console.log('STEP wait moving');
    await hf.waitForFunction(() => document.querySelector('video')?.currentTime > 1, undefined, {
      timeout: 25000,
    });
    await gf.waitForFunction(() => document.querySelector('video')?.currentTime > 1, undefined, {
      timeout: 25000,
    });
    console.log('STEP seek host');
    await hf.evaluate(() => window.jwplayer('megaplay-player').seek(80));
    await gf.waitForFunction(
      () => {
        const t = document.querySelector('video')?.currentTime;
        return t > 75 && t < 105;
      },
      undefined,
      {
        timeout: 25000,
      },
    );
    console.log('STEP synchronized');
    const [ht, gt] = await Promise.all([
      hf.evaluate(() => document.querySelector('video').currentTime),
      gf.evaluate(() => document.querySelector('video').currentTime),
    ]);
    assert.ok(Math.abs(ht - gt) < 6, `Host ${ht}s vs guest ${gt}s`);
    await hf.waitForFunction(() => window.jwplayer('megaplay-player').getState() === 'playing');
    await gf.waitForFunction(() => window.jwplayer('megaplay-player').getState() === 'playing');
    console.log('STEP pause');
    await p
      .getByRole('button', {
        name: 'Pause for everyone',
        exact: true,
      })
      .click();
    await Promise.all([
      hf.waitForFunction(() => document.querySelector('video')?.paused === true, undefined, {
        timeout: 10000,
      }),
      gf.waitForFunction(() => document.querySelector('video')?.paused === true, undefined, {
        timeout: 12000,
      }),
    ]);
    console.log('Synchronized positions:', ht.toFixed(1), gt.toFixed(1));
  });
  await run('Unlisted room does not appear in the public lobby', async () => {
    const list = await (await host.request.get('/api/rooms')).json();
    assert.ok(!list.items.some((r) => r.id === room));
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
    'tests/extended-result.json',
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
  console.log('SUMMARY', results.filter((r) => r.pass).length + '/' + results.length);
}
process.exitCode = results.some((r) => !r.pass) ? 1 : 0;
