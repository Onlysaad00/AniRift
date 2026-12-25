import { asyncRouter } from './lib/async-routes.js';
import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './lib/database.js';
import { requireAuth } from './lib/security.js';
import { series } from './providers/anikoto.js';
export const rooms = asyncRouter(Router());

const getRoom = async (id) => {
  const r = await db
    .prepare(
      'SELECT r.*,u.username AS host FROM rooms r JOIN users u ON r.user_id=u.id WHERE r.id=?',
    )
    .get(id);
  return r
    ? {
        ...r,
        anime: JSON.parse(r.anime),
        viewers: (
          await db
            .prepare('SELECT COUNT(*) n FROM room_members WHERE room_id=? AND seen>?')
            .get(id, Date.now() - 90000)
        ).n,
      }
    : null;
};

rooms.get('/', async (req, res) => {
  const ids = await db
    .prepare('SELECT id FROM rooms WHERE private=0 AND updated>? ORDER BY updated DESC LIMIT 50')
    .all(Date.now() - 86400000);
  res.json({ items: await Promise.all(ids.map(async (x) => await getRoom(x.id))) });
});
rooms.post('/', requireAuth, async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().trim().min(3).max(100),
        animeId: z.string().min(1).max(200),
        private: z.boolean().default(false),
        episode: z.number().int().positive().default(1),
      })
      .parse(req.body);
    const { anime, episodes } = await series(data.animeId);
    if (!episodes.some((e) => e.number === data.episode))
      return res.status(400).json({ error: 'Choose an available episode.' });
    if (
      (
        await db
          .prepare('SELECT COUNT(*) AS n FROM rooms WHERE user_id=? AND updated>?')
          .get(req.user.id, Date.now() - 86400000)
      ).n >= 5
    )
      return res
        .status(429)
        .json({ error: 'You can have up to 5 active rooms. End a room before creating another.' });
    const id = crypto.randomBytes(6).toString('base64url');
    await db
      .prepare(
        'INSERT INTO rooms(id,user_id,name,anime,episode,private,updated) VALUES(?,?,?,?,?,?,?)',
      )
      .run(
        id,
        req.user.id,
        data.name,
        JSON.stringify(anime),
        data.episode,
        Number(data.private),
        Date.now(),
      );
    await db
      .prepare('INSERT OR REPLACE INTO room_members VALUES(?,?,?)')
      .run(id, req.user.id, Date.now());
    res.status(201).json({ room: await getRoom(id) });
  } catch (e) {
    next(e);
  }
});
rooms.get('/:id', async (req, res) => {
  const room = await getRoom(req.params.id);
  if (!room) return res.status(404).json({ error: 'This watch room has ended or does not exist.' });
  res.json({
    room,
    messages: (
      await db
        .prepare(
          'SELECT m.*,u.username,u.avatar FROM room_messages m JOIN users u ON m.user_id=u.id WHERE room_id=? ORDER BY m.id DESC LIMIT 80',
        )
        .all(room.id)
    ).reverse(),
  });
});
rooms.post('/:id/join', requireAuth, async (req, res) => {
  if (!(await getRoom(req.params.id))) return res.status(404).json({ error: 'Room not found.' });
  await db
    .prepare('INSERT OR REPLACE INTO room_members VALUES(?,?,?)')
    .run(req.params.id, req.user.id, Date.now());

  res.json({ ok: true });
});
rooms.post('/:id/heartbeat', requireAuth, async (req, res) => {
  await db
    .prepare('UPDATE room_members SET seen=? WHERE room_id=? AND user_id=?')
    .run(Date.now(), req.params.id, req.user.id);
  res.json({ ok: true });
});

rooms.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const room = await getRoom(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    if (room.user_id !== req.user.id)
      return res.status(403).json({ error: 'Only the host can control the room.' });
    const data = z
      .object({
        episode: z.number().int().min(1).max(10000).optional(),
        language: z.enum(['sub', 'dub']).optional(),
        provider: z.enum(['anikoto', 'aniwatch']).optional(),
        position: z.number().min(0).max(86400).optional(),
        paused: z.boolean().optional(),
      })
      .parse(req.body);
    if (data.episode !== undefined) {
      const details = await series(room.anime.id);
      if (!details.episodes.some((e) => e.number === data.episode))
        return res.status(400).json({ error: 'That episode is not available.' });
    }
    await db
      .prepare(
        'UPDATE rooms SET episode=?,language=?,provider=?,position=?,paused=?,updated=? WHERE id=?',
      )
      .run(
        data.episode ?? room.episode,
        data.language ?? room.language,
        data.provider ?? room.provider,
        data.position ?? room.position,
        data.paused === undefined ? room.paused : Number(data.paused),
        Date.now(),
        room.id,
      );
    const updated = await getRoom(room.id);

    res.json({ room: updated });
  } catch (e) {
    next(e);
  }
});
rooms.post('/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const { body } = z.object({ body: z.string().trim().min(1).max(1000) }).parse(req.body);
    if (
      !(await db
        .prepare('SELECT 1 FROM room_members WHERE room_id=? AND user_id=?')
        .get(req.params.id, req.user.id))
    )
      return res.status(403).json({ error: 'Join the room to send a message.' });
    const r = await db
      .prepare('INSERT INTO room_messages(room_id,user_id,body) VALUES(?,?,?)')
      .run(req.params.id, req.user.id, body);
    const msg = await db
      .prepare(
        'SELECT m.*,u.username,u.avatar FROM room_messages m JOIN users u ON m.user_id=u.id WHERE m.id=?',
      )
      .get(r.lastInsertRowid);

    res.status(201).json({ message: msg });
  } catch (e) {
    next(e);
  }
});
rooms.delete('/:id', requireAuth, async (req, res) => {
  const r = await getRoom(req.params.id);
  if (!r || r.user_id !== req.user.id)
    return res.status(403).json({ error: 'Only the host can end this room.' });

  await db.prepare('DELETE FROM rooms WHERE id=?').run(r.id);
  res.json({ ok: true });
});
