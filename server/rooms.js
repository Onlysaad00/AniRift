import { asyncRouter } from './lib/async-routes.js';
import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from './lib/database.js';
import { requireAuth, rateLimit } from './lib/security.js';
import { series } from './providers/anikoto.js';
import { roomStatus } from './lib/room-status.js';
export const rooms = asyncRouter(Router());
const createRoomLimiter = rateLimit(5, 60000);
const roomChatLimiter = rateLimit(12, 60000);

const roomSelect = `SELECT r.*,u.username AS host,l.room_id AS lifecycle_id,l.scheduled_at,l.started_at,l.ended_at,
  (SELECT COUNT(*) FROM room_members m WHERE m.room_id=r.id AND m.seen>?) AS viewers
  FROM rooms r JOIN users u ON r.user_id=u.id LEFT JOIN room_lifecycle l ON l.room_id=r.id`;
const formatRoom = (r) => (r ? { ...r, status: roomStatus(r), anime: JSON.parse(r.anime) } : null);
const getRoom = async (id) => {
  const r = await db.prepare(roomSelect + ' WHERE r.id=?').get(Date.now() - 90000, id);
  return formatRoom(r);
};

rooms.get('/', async (req, res) => {
  const now = Date.now();
  const rows = await db
    .prepare(
      roomSelect +
        ' WHERE r.private=0 AND (r.updated>? OR (l.ended_at IS NULL AND l.scheduled_at>?)) ORDER BY r.updated DESC LIMIT 100',
    )
    .all(now - 90000, now - 86400000, now);
  res.json({ items: rows.map(formatRoom) });
});
rooms.post('/', requireAuth, createRoomLimiter, async (req, res, next) => {
  try {
    const data = z
      .object({
        name: z.string().trim().min(3).max(100),
        animeId: z.string().min(1).max(200),
        private: z.boolean().default(false),
        episode: z.number().int().positive().default(1),
        scheduledAt: z.number().int().positive().nullable().optional(),
      })
      .parse(req.body);
    if (data.scheduledAt && data.scheduledAt <= Date.now())
      return res.status(400).json({ error: 'Choose a future time for the watch party.' });
    const { anime, episodes } = await series(data.animeId);
    if (!episodes.some((e) => e.number === data.episode))
      return res.status(400).json({ error: 'Choose an available episode.' });
    if (
      (
        await db
          .prepare(
            'SELECT COUNT(*) AS n FROM rooms r LEFT JOIN room_lifecycle l ON l.room_id=r.id WHERE r.user_id=? AND (r.updated>? OR l.scheduled_at>?) AND l.ended_at IS NULL',
          )
          .get(req.user.id, Date.now() - 86400000, Date.now())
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
      .prepare('INSERT INTO room_lifecycle(room_id,scheduled_at) VALUES(?,?)')
      .run(id, data.scheduledAt || null);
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
  // Private rooms: anyone with the link can see the room and join it, but
  // the chat itself is members-only (the host is a member from creation).
  const isMember =
    !room.private ||
    (!!req.user &&
      !!(await db
        .prepare('SELECT 1 FROM room_members WHERE room_id=? AND user_id=?')
        .get(room.id, req.user.id)));
  res.json({
    room,
    messages: isMember
      ? (
          await db
            .prepare(
              'SELECT m.*,u.username,u.avatar FROM room_messages m JOIN users u ON m.user_id=u.id WHERE room_id=? ORDER BY m.id DESC LIMIT 80',
            )
            .all(room.id)
        ).reverse()
      : [],
  });
});
rooms.post('/:id/join', requireAuth, async (req, res) => {
  const room = await getRoom(req.params.id);
  if (!room || room.status === 'ended')
    return res.status(404).json({ error: 'Room not found or ended.' });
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
    if (room.status === 'ended') return res.status(400).json({ error: 'This room has ended.' });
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
    if (data.paused === false) {
      await db
        .prepare(
          'INSERT INTO room_lifecycle(room_id,started_at) VALUES(?,?) ON CONFLICT(room_id) DO UPDATE SET started_at=COALESCE(room_lifecycle.started_at,excluded.started_at)',
        )
        .run(room.id, Date.now());
    }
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
rooms.post('/:id/messages', requireAuth, roomChatLimiter, async (req, res, next) => {
  try {
    const room = await getRoom(req.params.id);
    if (!room || room.status === 'ended')
      return res.status(404).json({ error: 'Room not found or ended.' });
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

  await db
    .prepare(
      'INSERT INTO room_lifecycle(room_id,ended_at) VALUES(?,?) ON CONFLICT(room_id) DO UPDATE SET ended_at=excluded.ended_at',
    )
    .run(r.id, Date.now());
  await db.prepare('UPDATE rooms SET paused=1,updated=? WHERE id=?').run(Date.now(), r.id);
  res.json({ ok: true });
});
