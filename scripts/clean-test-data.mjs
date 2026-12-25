import fs from 'node:fs';
import { db } from '../server/lib/database.js';
const file = process.argv[2] || 'tests/e2e-result.json';
if (!fs.existsSync(file)) {
  console.log('No test run to clean.');
  process.exit(0);
}
const result = JSON.parse(fs.readFileSync(file, 'utf8'));
const ids = result.created?.userIds || [];
let deleted = 0;
const statements = [];
for (const id of ids) {
  const user = await db.prepare('SELECT * FROM users WHERE id=?').get(id);
  if (!user) continue;
  if (
    !/^QA(?:Guest)?\d+$/.test(user.username) ||
    !/^qa-(?:guest-)?\d+@example\.com$/.test(user.email)
  )
    throw new Error('Refusing to delete a non-QA account.');
  const posts = await db.prepare('SELECT id FROM posts WHERE user_id=?').all(id);
  for (const p of posts)
    statements.push({ sql: 'DELETE FROM comments WHERE context=?', args: ['post:' + p.id] });
  for (const table of [
    'comments',
    'votes',
    'ratings',
    'posts',
    'room_messages',
    'room_members',
    'rooms',
    'submissions',
  ])
    statements.push({ sql: 'DELETE FROM ' + table + ' WHERE user_id=?', args: [id] });
  statements.push({ sql: 'DELETE FROM users WHERE id=?', args: [id] });
  deleted++;
}
await db.batch(statements);
console.log('Removed', deleted, 'temporary QA accounts and their test content.');
result.cleanedAt = new Date().toISOString();
fs.writeFileSync(file, JSON.stringify(result, null, 2));
db.close();
