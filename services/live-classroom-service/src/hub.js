// The realtime channel to phones (server-sent events). A message only says "something changed, version n": the phone then
// reads the session, so there is one place that decides what a student may see. Kept in this process: running more than one
// copy of the service would need the nudges passed between them (for example PostgreSQL LISTEN/NOTIFY).
const PING_MS = 20_000, LIFE_MS = 5 * 60_000, PER_PERSON = 3;

const rooms = new Map();                 // sessionId -> Set<{ res, userId }>

function open(res, sessionId, userId, version) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write(`retry: 3000\ndata: {"v":${version}}\n\n`);
  const room = rooms.get(sessionId) ?? new Set();
  rooms.set(sessionId, room);
  const mine = [...room].filter((c) => c.userId === userId);
  for (const old of mine.slice(0, Math.max(0, mine.length - PER_PERSON + 1))) { room.delete(old); old.res.end(); }
  const client = { res, userId };
  room.add(client);
  const ping = setInterval(() => write(res, ': ping\n\n'), PING_MS);
  const life = setTimeout(() => res.end(), LIFE_MS);      // the phone reconnects, signing in again
  res.on('close', () => {
    clearInterval(ping); clearTimeout(life); room.delete(client);
    if (!room.size && rooms.get(sessionId) === room) rooms.delete(sessionId);
  });
}
const write = (res, text) => { if (!res.writableEnded && !res.destroyed) res.write(text); };
const nudge = (sessionId, version) => { for (const c of rooms.get(sessionId) ?? []) write(c.res, `data: {"v":${version}}\n\n`); };
const count = (sessionId) => new Set([...(rooms.get(sessionId) ?? [])].map((c) => c.userId)).size;

module.exports = { open, nudge, count };
