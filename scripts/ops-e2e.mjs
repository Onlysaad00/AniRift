import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname))
  throw new Error('Ops tests and CLI role grants must target this local installation.');
const stamp = Date.now() + 76543;
const email = `qa-${stamp}@example.com`,
  password = `AniRift-ops-${stamp}`;
const results = [],
  created = { userIds: [] };
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const context = await browser.newContext({
  baseURL: base,
  viewport: { width: 1440, height: 1000 },
});
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, pass: true });
    console.log('PASS', name);
  } catch (e) {
    results.push({ name, pass: false, error: e.message });
    console.error('FAIL', name, e.message);
  }
}
try {
  const signup = await (
    await context.request.post('/api/auth/register', {
      data: { username: 'QA' + stamp, email, password },
    })
  ).json();
  assert.ok(signup.user, signup.error);
  created.userIds.push(signup.user.id);
  await test('Administrator privileges require explicit CLI grant and can be revoked', async () => {
    assert.equal((await context.request.get('/api/community/admin')).status(), 403);
    execFileSync(process.execPath, ['scripts/admin.mjs', 'grant', email]);
    assert.equal((await context.request.get('/api/community/admin')).status(), 200);
    execFileSync(process.execPath, ['scripts/admin.mjs', 'revoke', email]);
    assert.equal((await context.request.get('/api/community/admin')).status(), 403);
  });
  await test('Recovery rotates the key and invalidates previous sessions', async () => {
    const oldSession = await browser.newContext({
      baseURL: base,
      storageState: await context.storageState(),
    });
    const response = await context.request.post('/api/auth/recover', {
      data: { email, password: password + 'new', recoveryKey: signup.recoveryKey },
    });
    assert.equal(response.status(), 200);
    const data = await response.json();
    assert.ok(data.recoveryKey !== signup.recoveryKey);
    assert.equal((await (await oldSession.request.get('/api/auth/me')).json()).user, null);
    assert.equal(
      (
        await context.request.post('/api/auth/recover', {
          data: { email, password: password + 'other', recoveryKey: signup.recoveryKey },
        })
      ).status(),
      400,
    );
    assert.equal(
      (await context.request.post('/api/auth/login', { data: { email, password } })).status(),
      401,
    );
    await oldSession.close();
  });
  await test('HTTPS proxy sessions set Secure, HttpOnly, SameSite=None, Partitioned', async () => {
    const r = await context.request.post('/api/auth/login', {
      headers: { 'X-Forwarded-Proto': 'https' },
      data: { email, password: password + 'new' },
    });
    assert.equal(r.status(), 200);
    const cookie = r.headers()['set-cookie'];
    for (const flag of ['Secure', 'HttpOnly', 'SameSite=None', 'Partitioned'])
      assert.ok(cookie.includes(flag), 'Missing cookie flag: ' + flag);
  });
  await test('Production PWA worker activates and gives an offline fallback', async () => {
    const c = await browser.newContext({ baseURL: base, viewport: { width: 390, height: 844 } });
    const p = await c.newPage();
    await p.goto('/home', { waitUntil: 'networkidle' });
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {
      timeout: 15000,
    });
    const manifest = await (await c.request.get('/manifest.webmanifest')).json();
    assert.equal(manifest.name, 'AniRift');
    assert.ok(manifest.icons.some((x) => x.sizes === '192x192'));
    await c.setOffline(true);
    await p.goto('/offline-proof', { waitUntil: 'domcontentloaded' });
    assert.equal(await p.title(), 'A little out of reach · AniRift');
    await c.close();
  });
  await test('Image proxy rejects private/internal destinations', async () => {
    for (const url of [
      'http://127.0.0.1:3000/api/auth/me',
      'https://127.0.0.1/',
      'file:///etc/passwd',
      'https://untrusted.example/photo.jpg',
    ])
      assert.equal(
        (await context.request.get('/api/image?url=' + encodeURIComponent(url))).status(),
        400,
      );
  });
  await test('Random route uses the catalog and one-port health endpoint is live', async () => {
    assert.equal((await context.request.get('/api/health')).status(), 200);
    const r = await (await context.request.get('/api/random')).json();
    assert.ok(r.anime?.id && r.anime?.slug);
  });
} finally {
  await browser.close();
  let registry = { created: { userIds: [] } };
  try {
    registry = JSON.parse(fs.readFileSync('tests/qa-registry.json', 'utf8'));
  } catch {}
  registry.created.userIds = [...new Set([...registry.created.userIds, ...created.userIds])];
  fs.writeFileSync('tests/qa-registry.json', JSON.stringify(registry, null, 2));
  fs.writeFileSync(
    'tests/ops-result.json',
    JSON.stringify({ at: new Date().toISOString(), results, created }, null, 2),
  );
  console.log('SUMMARY', results.filter((x) => x.pass).length + '/' + results.length);
}
process.exitCode = results.some((x) => !x.pass) ? 1 : 0;
