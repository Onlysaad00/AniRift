import { asyncRouter } from './lib/async-routes.js';
import { Router } from 'express';
import { z } from 'zod';
import { db } from './lib/database.js';
import { requireAuth, requireAdmin, rateLimit } from './lib/security.js';
export const community = asyncRouter(Router());
// Per-user write limits (the global /api limiter is per IP). These keep a
// single account from flooding chat, posts, comments or the admin inbox.
const chatLimiter = rateLimit(12, 60000);
const postLimiter = rateLimit(6, 60000);
const commentLimiter = rateLimit(20, 60000);
const interactionLimiter = rateLimit(60, 60000);
const submissionLimiter = rateLimit(6, 15 * 60000);
community.get('/live', async (req, res) => {
  const items = await db
    .prepare(
      `SELECT m.*,u.username,u.avatar FROM live_messages m
    JOIN users u ON u.id=m.user_id ORDER BY m.id DESC LIMIT 80`,
    )
    .all();
  res.json({ items: items.reverse() });
});
community.post('/live', requireAuth, chatLimiter, async (req, res, next) => {
  try {
    const { body } = z.object({ body: z.string().trim().min(1).max(1000) }).parse(req.body);
    await db.prepare('INSERT INTO live_messages(user_id,body) VALUES(?,?)').run(req.user.id, body);
    res.status(201).json({ ok: true });
  } catch (e) {
    next(e);
  }
});
const categories = [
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
const postQuery = `SELECT p.*,u.username,u.avatar,(SELECT COUNT(*) FROM votes WHERE post_id=p.id) AS votes,(SELECT COUNT(*) FROM comments WHERE context='post:'||p.id) AS replies,(SELECT COUNT(*) FROM post_pins WHERE post_id=p.id) AS pinned FROM posts p JOIN users u ON u.id=p.user_id`;
community.get('/pinned', async (req, res) => {
  const items = await db
    .prepare(
      postQuery +
        ' WHERE p.id IN (SELECT post_id FROM post_pins) ORDER BY (SELECT pinned_at FROM post_pins WHERE post_id=p.id) DESC LIMIT 5',
    )
    .all();
  res.json({ items });
});
community.put('/admin/posts/:id/pin', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { pinned } = z.object({ pinned: z.boolean() }).parse(req.body);
    if (!(await db.prepare('SELECT 1 FROM posts WHERE id=?').get(req.params.id)))
      return res.status(404).json({ error: 'Discussion not found.' });
    if (pinned)
      await db.prepare('INSERT OR REPLACE INTO post_pins(post_id) VALUES(?)').run(req.params.id);
    else await db.prepare('DELETE FROM post_pins WHERE post_id=?').run(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
community.get('/posts', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1),
    category = req.query.category,
    query = String(req.query.q || '')
      .trim()
      .slice(0, 160);
  const filters = [],
    args = [];
  if (category && category !== 'All') {
    filters.push('p.category=?');
    args.push(category);
  }
  if (query) {
    filters.push('(instr(lower(p.title),lower(?))>0 OR instr(lower(p.body),lower(?))>0)');
    args.push(query, query);
  }
  const clause = filters.length ? ' WHERE ' + filters.join(' AND ') : '';
  const sort =
    req.query.sort === 'top'
      ? 'votes DESC,p.id DESC'
      : req.query.sort === 'oldest'
        ? 'p.id ASC'
        : 'p.id DESC';
  const items = await db
    .prepare(`${postQuery}${clause} ORDER BY ${sort} LIMIT 20 OFFSET ?`)
    .all(...args, (page - 1) * 20);
  for (const p of items)
    p.voted =
      !!req.user &&
      !!(await db
        .prepare('SELECT 1 FROM votes WHERE user_id=? AND post_id=?')
        .get(req.user.id, p.id));
  const count = (await db.prepare(`SELECT COUNT(*) AS n FROM posts p${clause}`).get(...args)).n;
  const counts = await db
    .prepare('SELECT category,COUNT(*) AS count FROM posts GROUP BY category')
    .all();
  res.json({ items, count, counts, page, totalPages: Math.ceil(count / 20), categories });
});
community.post('/posts', requireAuth, postLimiter, async (req, res, next) => {
  try {
    const data = z
      .object({
        title: z.string().trim().min(5).max(160),
        body: z.string().trim().min(10).max(10000),
        category: z.enum(categories),
        pollOptions: z.array(z.string().trim().min(1).max(120)).min(2).max(6).optional(),
      })
      .parse(req.body);
    if (
      data.category === 'Poll' &&
      (!data.pollOptions ||
        new Set(data.pollOptions.map((x) => x.toLowerCase())).size !== data.pollOptions.length)
    )
      return res.status(400).json({ error: 'Add two to six different poll options.' });
    const result = await db
      .prepare('INSERT INTO posts(user_id,title,body,category) VALUES(?,?,?,?)')
      .run(req.user.id, data.title, data.body, data.category);
    if (data.category === 'Poll') {
      await db.batch(
        data.pollOptions.map((label, index) => ({
          sql: 'INSERT INTO poll_options(post_id,option_index,label) VALUES(?,?,?)',
          args: [result.lastInsertRowid, index, label],
        })),
      );
    }
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (e) {
    next(e);
  }
});
community.get('/posts/:id', async (req, res) => {
  const post = await db.prepare(postQuery + ' WHERE p.id=?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Discussion not found.' });
  post.voted =
    !!req.user &&
    !!(await db
      .prepare('SELECT 1 FROM votes WHERE user_id=? AND post_id=?')
      .get(req.user.id, post.id));
  if (post.category === 'Poll') {
    post.poll = await db
      .prepare(
        `SELECT o.option_index,o.label,COUNT(v.user_id) AS votes,
      MAX(CASE WHEN v.user_id=? THEN 1 ELSE 0 END) AS selected
      FROM poll_options o LEFT JOIN poll_votes v ON v.post_id=o.post_id AND v.option_index=o.option_index
      WHERE o.post_id=? GROUP BY o.option_index,o.label ORDER BY o.option_index`,
      )
      .all(req.user?.id || 0, post.id);
  }
  res.json({ post });
});
community.post('/posts/:id/poll', requireAuth, interactionLimiter, async (req, res, next) => {
  try {
    const { option } = z.object({ option: z.number().int().min(0).max(5) }).parse(req.body);
    const exists = await db
      .prepare('SELECT 1 FROM poll_options WHERE post_id=? AND option_index=?')
      .get(req.params.id, option);
    if (!exists) return res.status(404).json({ error: 'Poll option not found.' });
    await db
      .prepare(
        'INSERT INTO poll_votes(post_id,user_id,option_index) VALUES(?,?,?) ON CONFLICT(post_id,user_id) DO UPDATE SET option_index=excluded.option_index',
      )
      .run(req.params.id, req.user.id, option);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
community.post('/posts/:id/vote', requireAuth, interactionLimiter, async (req, res) => {
  if (!(await db.prepare('SELECT 1 FROM posts WHERE id=?').get(req.params.id)))
    return res.status(404).json({ error: 'Discussion not found.' });
  const voted = await db
    .prepare('SELECT 1 FROM votes WHERE user_id=? AND post_id=?')
    .get(req.user.id, req.params.id);
  if (voted)
    await db
      .prepare('DELETE FROM votes WHERE user_id=? AND post_id=?')
      .run(req.user.id, req.params.id);
  else await db.prepare('INSERT INTO votes VALUES(?,?)').run(req.user.id, req.params.id);
  res.json({
    voted: !voted,
    votes: (await db.prepare('SELECT COUNT(*) AS n FROM votes WHERE post_id=?').get(req.params.id))
      .n,
  });
});
community.delete('/posts/:id', requireAuth, async (req, res) => {
  const post = await db.prepare('SELECT user_id FROM posts WHERE id=?').get(req.params.id);
  if (!post || post.user_id !== req.user.id)
    return res.status(403).json({ error: 'You can only delete your own discussions.' });
  await db.prepare('DELETE FROM comments WHERE context=?').run('post:' + req.params.id);
  await db.prepare('DELETE FROM posts WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});
community.get('/comments', async (req, res) => {
  const context = String(req.query.context || '').slice(0, 200);
  const items = await db
    .prepare(
      'SELECT c.*,u.username,u.avatar FROM comments c JOIN users u ON u.id=c.user_id WHERE context=? ORDER BY c.id DESC LIMIT 100',
    )
    .all(context);
  res.json({ items });
});
community.post('/comments', requireAuth, commentLimiter, async (req, res, next) => {
  try {
    const data = z
      .object({
        context: z
          .string()
          .min(1)
          .max(200)
          .regex(/^(anime|episode|post):[\w:-]+$/),
        body: z.string().trim().min(1).max(4000),
        spoiler: z.boolean().default(false),
      })
      .parse(req.body);
    const result = await db
      .prepare('INSERT INTO comments(user_id,context,body,spoiler) VALUES(?,?,?,?)')
      .run(req.user.id, data.context, data.body, Number(data.spoiler));
    res.status(201).json({ id: result.lastInsertRowid });
  } catch (e) {
    next(e);
  }
});
community.delete('/comments/:id', requireAuth, async (req, res) => {
  await db.prepare('DELETE FROM comments WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});
community.get('/ratings/:id', async (req, res) => {
  const r = await db
    .prepare('SELECT COUNT(*) count,AVG(score) average FROM ratings WHERE anime_id=?')
    .get(req.params.id);
  r.yourRating = req.user
    ? (
        await db
          .prepare('SELECT score FROM ratings WHERE user_id=? AND anime_id=?')
          .get(req.user.id, req.params.id)
      )?.score
    : null;
  res.json(r);
});
community.post('/ratings/:id', requireAuth, interactionLimiter, async (req, res, next) => {
  try {
    const { score } = z.object({ score: z.number().int().min(1).max(10) }).parse(req.body);
    await db
      .prepare('INSERT OR REPLACE INTO ratings VALUES(?,?,?)')
      .run(req.user.id, req.params.id, score);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
community.post('/submissions', submissionLimiter, async (req, res, next) => {
  try {
    const data = z
      .object({
        kind: z.enum(['contact', 'request', 'report', 'skip-time']),
        name: z.string().trim().max(100).optional(),
        email: z.string().email().max(160).optional().or(z.literal('')),
        subject: z.string().trim().max(200).optional(),
        message: z.string().trim().min(5).max(6000),
        context: z.string().max(300).optional(),
      })
      .parse(req.body);
    const r = await db
      .prepare('INSERT INTO submissions(user_id,kind,data) VALUES(?,?,?)')
      .run(req.user?.id || null, data.kind, JSON.stringify(data));
    res.status(201).json({
      ok: true,
      id: r.lastInsertRowid,
      message: 'Your submission has been saved for the AniRift administrator.',
    });
  } catch (e) {
    next(e);
  }
});
community.get('/admin', requireAuth, requireAdmin, async (req, res) =>
  res.json({
    submissions: (
      await db.prepare('SELECT * FROM submissions ORDER BY id DESC LIMIT 200').all()
    ).map((x) => ({ ...x, data: JSON.parse(x.data) })),
    users: await db
      .prepare('SELECT id,username,email,created_at FROM users ORDER BY id DESC LIMIT 100')
      .all(),
    posts: await db.prepare(postQuery + ' ORDER BY p.id DESC LIMIT 100').all(),
  }),
);
community.delete('/admin/posts/:id', requireAuth, requireAdmin, async (req, res) => {
  await db.prepare('DELETE FROM posts WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});
community.delete('/admin/submissions/:id', requireAuth, requireAdmin, async (req, res) => {
  await db.prepare('DELETE FROM submissions WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});
