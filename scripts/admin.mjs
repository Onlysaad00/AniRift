import 'dotenv/config';
import { db } from '../server/lib/database.js';
const [command, identity] = process.argv.slice(2);
if (!['grant', 'revoke', 'inbox', 'resolve'].includes(command)) {
  console.log(
    'AniRift administrator CLI\n\n  node scripts/admin.mjs grant <account-email>\n  node scripts/admin.mjs revoke <account-email>\n  node scripts/admin.mjs inbox\n  node scripts/admin.mjs resolve <submission-id>\n\nCreate your own account first. Verify the account identity before granting access.\nThis command requires trusted access to the server and its database.',
  );
} else if (command === 'inbox') {
  const rows = await db
    .prepare('SELECT id,kind,data,created_at FROM submissions ORDER BY id DESC LIMIT 100')
    .all();
  for (const r of rows) console.log(JSON.stringify({ ...r, data: JSON.parse(r.data) }, null, 2));
  if (!rows.length) console.log('The review queue is empty.');
} else if (command === 'resolve') {
  if (!/^\d+$/.test(identity || '')) throw new Error('Supply a numeric submission ID.');
  console.log(
    'Removed',
    (await db.prepare('DELETE FROM submissions WHERE id=?').run(identity)).changes,
    'submission(s) from the review queue.',
  );
} else {
  if (!identity) throw new Error('Supply the email of the account you created.');
  const user = await db.prepare('SELECT id,username,email FROM users WHERE email=?').get(identity);
  if (!user) throw new Error('No account has this email. Create the account in AniRift first.');
  await db
    .prepare('UPDATE users SET role=? WHERE id=?')
    .run(command === 'grant' ? 'admin' : 'member', user.id);
  console.log(
    `Account ${user.id} (${user.username}) is now ${command === 'grant' ? 'an administrator' : 'a member'}. Refresh AniRift to update the navigation.`,
  );
}
db.close();
