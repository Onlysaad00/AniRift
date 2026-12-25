export function roomStatus(room, now = Date.now()) {
  if (room.ended_at != null) return 'ended';
  if (room.started_at != null) return 'live';
  if (room.scheduled_at != null && room.scheduled_at > now) return 'scheduled';
  if (room.lifecycle_id == null && !room.paused) return 'live';
  return 'waiting';
}
