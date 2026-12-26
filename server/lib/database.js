import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { localStore, tursoStore } from './sql-store.js';

const remote = process.env.TURSO_DATABASE_URL;
export const DATA_DIR = path.resolve(
  process.env.DATA_DIR || (remote ? path.join(os.tmpdir(), 'anirift') : 'data'),
);
if (process.env.VERCEL && !remote)
  throw new Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN for Vercel deployments.');
fs.mkdirSync(DATA_DIR, { recursive: true });
export const db = remote
  ? tursoStore(remote, process.env.TURSO_AUTH_TOKEN)
  : localStore(path.join(DATA_DIR, 'anirift.sqlite'));

const schema = fs.readFileSync(fileURLToPath(new URL('./schema.sql', import.meta.url)), 'utf8');
await db.batch(
  schema
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((sql) => ({ sql })),
);
if (!(await db.prepare('PRAGMA table_info(users)').all()).some((c) => c.name === 'role')) {
  try {
    await db.prepare("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'member'").run();
  } catch (error) {
    // Another instance may have completed the same migration.
    if (!(await db.prepare('PRAGMA table_info(users)').all()).some((c) => c.name === 'role'))
      throw error;
  }
}
if (!(await db.prepare('PRAGMA table_info(users)').all()).some((c) => c.name === 'google_sub')) {
  try {
    // SQLite cannot add a UNIQUE column in place; add it plainly and cover
    // it with a unique index below (which still allows multiple NULLs).
    await db.prepare('ALTER TABLE users ADD COLUMN google_sub TEXT').run();
  } catch (error) {
    // Another instance may have completed the same migration.
    if (!(await db.prepare('PRAGMA table_info(users)').all()).some((c) => c.name === 'google_sub'))
      throw error;
  }
}
try {
  await db
    .prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub)')
    .run();
} catch {
  // Index creation is best-effort; sign-in checks still guard by google_sub.
}
const catalogSQL =
  'INSERT INTO catalog (id,slug,title,data) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,title=excluded.title,data=excluded.data ON CONFLICT DO NOTHING';
export async function rememberAnime(items) {
  const list = [
    ...new Map(items.filter((x) => x?.id && x?.slug).map((x) => [String(x.id), x])).values(),
  ];
  for (let offset = 0; offset < list.length; offset += 80) {
    const chunk = list.slice(offset, offset + 80);
    const rows = await db
      .prepare('SELECT id,data FROM catalog WHERE id IN (' + chunk.map(() => '?').join(',') + ')')
      .all(...chunk.map((x) => String(x.id)));
    const previous = new Map(rows.map((r) => [r.id, JSON.parse(r.data)]));
    const statements = [];
    for (const x of chunk) {
      const prior = previous.get(String(x.id)) || {};
      const fields = Object.fromEntries(
        Object.entries(x).filter(
          ([k, v]) =>
            v !== undefined &&
            v !== null &&
            v !== '' &&
            (!Array.isArray(v) || v.length) &&
            (!['sub', 'dub'].includes(k) || v > 0 || !prior[k]),
        ),
      );
      const data = { ...prior, ...fields };

      statements.push({
        sql: catalogSQL,
        args: [String(x.id), x.slug, x.title || '', JSON.stringify(data)],
      });
    }
    await db.batch(statements);
  }
}
