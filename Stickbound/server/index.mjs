// Elementick online server: HTTP (GET /health, GET /board) and WebSocket (/ws) on one port.
// Env: PORT (Render sets it; default 8787), GAME_ID (CrazyGames game id; without it CrazyGames tokens are not
// accepted and everyone plays as a guest), ALLOWED_ORIGINS (comma list; empty = any), DATA_DIR (default ./data).
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { verifyToken } from './lib/auth.mjs';
import { Hub } from './lib/hub.mjs';
import { Store } from './lib/store.mjs';

const PORT = Number(process.env.PORT) || 8787;
const GAME_ID = process.env.GAME_ID || null;
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const DATA_DIR = process.env.DATA_DIR || new URL('./data', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
/** messages a socket may send per second (inputs are 60 a second) and connections per address */
const RATE = 150;
const PER_IP = 6;

const store = new Store(DATA_DIR);
const hub = new Hub({ store, verify: (t) => verifyToken(t, GAME_ID) });
setInterval(() => hub.tick(), 250);
setInterval(() => store.flush(), 10_000);

const originOk = (o) => !ORIGINS.length || (o && ORIGINS.some((a) => o === a || (a.startsWith('*.') && o.endsWith(a.slice(1)))));
const cors = (req) => ({ 'Access-Control-Allow-Origin': ORIGINS.length ? (originOk(req.headers.origin) ? req.headers.origin : 'null') : '*', Vary: 'Origin' });

const http = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain', ...cors(req) });
    return res.end('ok');
  }
  if (url.pathname === '/board') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=15', ...cors(req) });
    return res.end(JSON.stringify({ season: hub.season(), rows: store.board(hub.season()), online: hub.clients.size }));
  }
  res.writeHead(404, cors(req));
  res.end();
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
const perIp = new Map();
http.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
  if (url.pathname !== '/ws' || !originOk(req.headers.origin) || (perIp.get(ip) ?? 0) >= PER_IP) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    return socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    const c = hub.connect(
      (m) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m)),
      () => ws.close(),
    );
    let budget = RATE * 2;
    const refill = setInterval(() => (budget = Math.min(RATE * 2, budget + RATE)), 1000);
    ws.on('message', (data) => {
      if (--budget < 0) return ws.close(1008, 'too many messages');
      let m;
      try {
        m = JSON.parse(String(data));
      } catch {
        return;
      }
      hub.message(c, m).catch((e) => console.error('message', e));
    });
    ws.on('close', () => {
      clearInterval(refill);
      perIp.set(ip, Math.max(0, (perIp.get(ip) ?? 1) - 1));
      hub.disconnect(c);
    });
    ws.on('error', () => ws.close());
  });
});

http.listen(PORT, () => console.log(`Elementick server on :${PORT} (CrazyGames tokens ${GAME_ID ? 'on' : 'off: guests only'})`));
const stop = () => {
  store.flush();
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
