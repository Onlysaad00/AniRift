import { asyncRouter } from './lib/async-routes.js';
import { Router } from 'express';
import { z } from 'zod';
import { db } from './lib/database.js';
import { requireAuth, requireAdmin } from './lib/security.js';
export const community = asyncRouter(Router());
const categories = [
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
const postQuery = `SELECT p.*,u.username,u.avatar,(SELECT COUNT(*) FROM votes WHERE post_id=p.id) AS votes,(SELECT COUNT(*) FROM comments WHERE context='post:'||p.id) AS replies FROM posts p JOIN users u ON u.id=p.user_id`;
community.get('/posts', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1),
    category = req.query.category;
  const clause = category && category !== 'All' ? ' WHERE p.category=?' : '';
  const args = clause ? [category] : [];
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
community.post('/posts', requireAuth, async (req, res, next) => {
  try {
    const data = z
      .object({
        title: z.string().trim().min(5).max(160),
        body: z.string().trim().min(10).max(10000),
        category: z.enum(categories),
      })
      .parse(req.body);
    const result = await db
      .prepare('INSERT INTO posts(user_id,title,body,category) VALUES(?,?,?,?)')
      .run(req.user.id, data.title, data.body, data.category);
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
  res.json({ post });
});
community.post('/posts/:id/vote', requireAuth, async (req, res) => {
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
community.post('/comments', requireAuth, async (req, res, next) => {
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
community.post('/ratings/:id', requireAuth, async (req, res, next) => {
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
community.post('/submissions', async (req, res, next) => {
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
