// Online Western server: serves the game, relays multiplayer messages between players and runs
// the town (NPCs, money, satchels, loot, leaderboard; see town.js).
//   node server.js            (PORT env var, default 8124)
// Every message a player sends over the WebSocket at /ws is passed on to all other players, except
// requests meant for the town itself (buy, sell, loot, ...); when a player disconnects, the others get
// { t: 'bye', id }.
// A browser's first message carries its secret UUID (uid): the town keeps that player's belongings under it
// (data/players.json). It is never passed on to the other players.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 8124;
const ROOT = __dirname;

// Only these files are served: the page, the packed model bundle it loads (see build-assets.js),
// and the lists of names it suggests
const ALLOWED = new Set(['/index.html', '/assets.bin', '/assets/man-names.txt', '/assets/women-names.txt']);
const TYPES = { '.html': 'text/html; charset=utf-8', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };

const server = http.createServer((req, res) => {
  let urlPath;
  try { urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (urlPath === '/') urlPath = '/index.html';
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  if (urlPath === '/profile') {                     // the name and character a returning player used last
    const out = JSON.stringify(town.profile(req.headers['x-player-uuid']) || {});
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(out);
  }
  if (!ALLOWED.has(urlPath)) { res.writeHead(404); return res.end('Not found'); }
  // the bundle is only handed to the game's own fetch(), not to someone opening the link in a tab
  if (urlPath === '/assets.bin' && req.headers['sec-fetch-mode'] === 'navigate') { res.writeHead(404); return res.end('Not found'); }
  const file = path.join(ROOT, urlPath);
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(file).toLowerCase();
    const since = Date.parse(req.headers['if-modified-since'] || '');
    if (since && Math.floor(st.mtimeMs / 1000) * 1000 <= since) { res.writeHead(304); return res.end(); }   // browser's copy is current
    res.writeHead(200, {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      // revalidate both on each visit: cheap when unchanged, and a redeploy is picked up right away
      'Cache-Control': 'no-cache',
      'Last-Modified': st.mtime.toUTCString(),
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
const sockets = new Map();                          // player id -> its connection
const town = require('./town')({
  root: ROOT,
  saveFile: process.env.SAVE_FILE || path.join(ROOT, 'data', 'players.json'),
  broadcast: obj => { const out = JSON.stringify(obj); for (const c of wss.clients) if (c.readyState === 1 && c.playerId) c.send(out); },
  sendTo: (id, obj) => { const c = sockets.get(id); if (c && c.readyState === 1) c.send(JSON.stringify(obj)); },
});
// the player's connection is over: the town and everyone else are told
function leave(ws) {
  if (!ws.playerId || sockets.get(ws.playerId) !== ws) return;   // (an old connection the player already replaced)
  sockets.delete(ws.playerId);
  town.onLeave(ws.playerId);
  const out = JSON.stringify({ t: 'bye', id: ws.playerId });
  for (const c of wss.clients) if (c !== ws && c.readyState === 1) c.send(out);
}
// TESTING ONLY (remove later): is the game being played on the computer the server runs on?
const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
  ['localhost', '127.0.0.1'].includes(String(req.headers.host).split(':')[0]) && !req.headers['x-forwarded-for'];
wss.on('connection', (ws, req) => {
  ws.local = isLocal(req);
  ws.playerId = null;
  ws.alive = true;
  ws.budget = 80;                                   // simple flood guard: ~80 messages per second
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', data => {
    if (ws.over || --ws.budget < 0) return;
    let m;
    try { m = JSON.parse(data); } catch (e) { return; }
    if (!m || typeof m.t !== 'string' || typeof m.id !== 'string' || m.id.length > 32) return;
    if (m.n !== undefined && (typeof m.n !== 'string' || m.n.length > 24)) return;   // player names stay short
    if (m.g !== undefined && (typeof m.g !== 'string' || m.g.length > 16)) return;  // character choice
    const uid = typeof m.uid === 'string' ? m.uid : null;
    delete m.uid;                                   // secret: not for the other players
    if (!ws.playerId) {
      if (m.id.indexOf(':') >= 0) return;           // ids are the browser's own, never an NPC's
      // the same player again (another tab, or back before the old connection timed out): the newest one takes over
      if (uid) for (const c of wss.clients) if (c !== ws && c.uid === uid && !c.over) {
        c.over = true;
        leave(c);
        if (c.readyState === 1) c.send(JSON.stringify({ t: 'replaced' }));
        c.close();
      }
      const old = sockets.get(m.id);
      if (old && old.readyState === 1) return;      // that id is already connected
      ws.playerId = m.id; ws.uid = uid; sockets.set(m.id, ws);
      if (uid) town.onJoin(m.id, uid);
    }
    if (m.id !== ws.playerId) return;               // one player per connection, no speaking for others
    if (m.t === 'addMoney') {                       // TESTING ONLY (remove later)
      if (ws.local) town.addMoney(m.id, m.amount);
      else ws.send(JSON.stringify({ t: 'note', text: 'add_money only works on a local server' }));
      return;
    }
    if (town.onMessage(m.id, m)) return;            // a request for the town, not news for the other players
    const out = JSON.stringify(m);
    for (const c of wss.clients) if (c !== ws && c.readyState === 1) c.send(out);
  });
  ws.on('close', () => leave(ws));
});
setInterval(() => { for (const ws of wss.clients) ws.budget = 80; }, 1000);
setInterval(() => {                                 // drop connections that stopped answering
  for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } }
}, 30000);

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { town.saveNow(); process.exit(0); });   // restarted or stopped: nobody loses a cent

server.listen(PORT, () => console.log(`Online Western on http://localhost:${PORT}`));
