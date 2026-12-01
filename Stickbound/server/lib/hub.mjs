// The game logic of the server, without sockets (tests drive it directly): players, the ranked queue, friend
// rooms and matches. A match is lockstep: each client sends its own inputs ("in" with a tick and a key mask), the
// server passes them to the other client, compares state hashes, takes both clients' result and updates ratings.
import { cleanName, eloDelta, seasonId } from './rating.mjs';

export const PROTOCOL = 1;
const ELS = ['fire', 'water', 'ice', 'lightning', 'wind', 'earth', 'leaf', 'light', 'gravity', 'time'];
const CLS = ['Vanguard', 'Striker', 'Warden'];
/** a match where one side sends nothing for this long ends: that side left */
const SILENT_MS = 15_000;
/** after one result report, the other side has this long to report too */
const RESULT_MS = 10_000;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function squadOf(s) {
  const lead = ELS.includes(s?.lead) ? s.lead : null;
  const mate = ELS.includes(s?.mate) && s.mate !== lead ? s.mate : null;
  if (!lead || !mate) return null;
  const lv = (v) => Math.max(1, Math.min(99, Math.round(Number(v) || 1)));
  const cl = (v) => (CLS.includes(v) ? v : null);
  return { lead, mate, lv: [lv(s.lv?.[0]), lv(s.lv?.[1])], cls: [cl(s.cls?.[0]), cl(s.cls?.[1])] };
}

export class Hub {
  constructor({ store, verify, now = () => Date.now(), random = Math.random }) {
    this.store = store;
    this.verify = verify;
    this.now = now;
    this.random = random;
    this.clients = new Set();
    this.queue = [];
    /** code -> { code, host, guest } */
    this.rooms = new Map();
    this.matches = new Set();
    this.nextId = 1;
  }
  season() {
    return seasonId(this.now());
  }
  connect(send, close) {
    const c = { id: this.nextId++, send, close, key: null, name: '', rating: 1000, verified: false, squad: null, state: 'new', room: null, match: null, side: 0, rtt: 80, queuedAt: 0 };
    this.clients.add(c);
    return c;
  }
  disconnect(c) {
    this.clients.delete(c);
    this.unqueue(c);
    this.leaveRoom(c);
    if (c.match && !c.match.over) this.end(c.match, 'left', 3 - c.side);
    else if (c.match) {
      const o = this.other(c);
      if (o && o.match === c.match) o.send({ type: 'rematch-off' });
    }
    c.match = null;
  }
  async message(c, m) {
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'hello':
        return this.hello(c, m);
      case 'ping':
        return c.send({ type: 'pong', c: m.c });
      case 'rtt':
        c.rtt = Math.max(0, Math.min(1000, Number(m.ms) || 80));
        return;
      case 'board':
        return c.send({ type: 'board', season: this.season(), rows: this.store.board(this.season()) });
    }
    if (c.state === 'new') return c.send({ type: 'error', msg: 'say hello first' });
    switch (m.type) {
      case 'squad': {
        const s = squadOf(m.squad);
        if (s) c.squad = s;
        return;
      }
      case 'queue':
        return this.enqueue(c);
      case 'cancel':
        this.unqueue(c);
        this.leaveRoom(c);
        return c.send({ type: 'idle' });
      case 'create':
        return this.createRoom(c);
      case 'join':
        return this.joinRoom(c, String(m.code ?? '').toUpperCase());
      case 'in':
        return this.input(c, m);
      case 'hash':
        return this.hash(c, m);
      case 'result':
        return this.result(c, m);
      case 'forfeit':
        if (c.match && !c.match.over) this.end(c.match, 'forfeit', 3 - c.side);
        return;
      case 'rematch':
        return this.rematch(c);
      case 'leave':
        if (c.match) {
          if (!c.match.over) this.end(c.match, 'left', 3 - c.side);
          const o = this.other(c);
          c.match = null;
          if (o && o.match) o.send({ type: 'rematch-off' });
        }
        this.leaveRoom(c);
        c.state = 'idle';
        return c.send({ type: 'idle' });
    }
  }
  async hello(c, m) {
    if (m.v !== PROTOCOL) return c.send({ type: 'error', msg: 'Please reload the game: a newer version is out.', fatal: true });
    const squad = squadOf(m.squad);
    if (!squad) return c.send({ type: 'error', msg: 'Pick a squad of two heroes first.', fatal: true });
    const guest = String(m.guestId ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
    const user = m.token ? await this.verify(m.token) : null;
    if (!user && guest.length < 8) return c.send({ type: 'error', msg: 'bad player id', fatal: true });
    c.verified = !!user;
    c.key = user ? `cg:${user.userId}` : `g:${guest}`;
    // CrazyGames players are shown with their CrazyGames username (multiplayer requirement)
    c.name = user ? user.username : cleanName(m.name, `Player ${guest.slice(0, 4).toUpperCase()}`);
    c.squad = squad;
    const p = this.store.get(c.key, this.season(), c.name, Number(m.rating), c.verified);
    p.els = [squad.lead, squad.mate];
    c.rating = p.rating;
    c.state = 'idle';
    c.send({ type: 'welcome', id: c.id, name: c.name, verified: c.verified, rating: p.rating, peak: p.peak, wins: p.wins, games: p.games, season: this.season() });
  }
  // ---------------------------------------------------------------- ranked queue
  enqueue(c) {
    if (c.state !== 'idle') return;
    c.state = 'queue';
    c.queuedAt = this.now();
    this.queue.push(c);
    c.send({ type: 'queued', players: this.queue.length });
  }
  unqueue(c) {
    const i = this.queue.indexOf(c);
    if (i >= 0) this.queue.splice(i, 1);
    if (c.state === 'queue') c.state = 'idle';
  }
  /** pairs waiting players by rating; the allowed gap grows the longer they wait */
  matchmake() {
    const now = this.now();
    const span = (c) => Math.min(800, 100 + ((now - c.queuedAt) / 1000) * 40);
    const q = [...this.queue].sort((a, b) => a.queuedAt - b.queuedAt);
    const used = new Set();
    for (const a of q) {
      if (used.has(a)) continue;
      let best = null;
      for (const b of q) {
        if (b === a || used.has(b) || b.key === a.key) continue;
        const gap = Math.abs(a.rating - b.rating);
        if (gap > span(a) || gap > span(b)) continue;
        if (!best || gap < Math.abs(a.rating - best.rating)) best = b;
      }
      if (best) {
        used.add(a);
        used.add(best);
        this.unqueue(a);
        this.unqueue(best);
        this.start(a, best, true, null);
      }
    }
    if (this.queue.length) for (const c of this.queue) c.send({ type: 'queued', players: this.queue.length });
  }
  // ---------------------------------------------------------------- friend rooms (CrazyGames Join/Invite)
  createRoom(c) {
    if (c.state !== 'idle') return;
    let code;
    do code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(this.random() * CODE_CHARS.length)]).join('');
    while (this.rooms.has(code));
    const r = { code, host: c, guest: null };
    this.rooms.set(code, r);
    c.room = r;
    c.state = 'room';
    c.send({ type: 'room', code, joinable: true });
  }
  joinRoom(c, code) {
    if (c.state !== 'idle' && c.state !== 'room') return;
    const r = this.rooms.get(code);
    if (!r || r.host === c) return c.send({ type: 'error', msg: r ? 'That is your own room.' : `Room ${code || '?'} is not open any more.` });
    if (r.guest) return c.send({ type: 'error', msg: `Room ${code} is full.` });
    if (r.host.key === c.key) return c.send({ type: 'error', msg: 'You are already in this room in another tab.' });
    this.leaveRoom(c);
    r.guest = c;
    c.room = r;
    this.start(r.host, c, false, r);
  }
  leaveRoom(c) {
    const r = c.room;
    if (!r) return;
    c.room = null;
    if (r.host === c) {
      this.rooms.delete(r.code);
      if (r.guest) {
        r.guest.room = null;
        if (!r.guest.match) r.guest.send({ type: 'room-closed' });
      }
    } else if (r.guest === c) {
      r.guest = null;
      if (!r.host.match) r.host.send({ type: 'room', code: r.code, joinable: true });
    }
  }
  // ---------------------------------------------------------------- matches
  start(a, b, ranked, room) {
    // input delay from both players' round trips: covers half of each, plus one frame
    const delay = Math.max(2, Math.min(9, Math.ceil((a.rtt + b.rtt) / 2 / (1000 / 60)) + 1));
    const seed = Math.floor(this.random() * 0x7fffffff);
    const m = { id: `${this.season()}-${this.nextId++}`, sides: [a, b], ranked, room, seed, delay, arena: seed % 2 ? a.squad.lead : b.squad.lead, hashes: new Map(), results: [0, 0], reportedAt: 0, over: false, rematch: new Set(), heard: [this.now(), this.now()], round: 1 };
    this.matches.add(m);
    if (room) this.rooms.delete(room.code);
    a.room = b.room = null;
    [a, b].forEach((c, i) => {
      c.match = m;
      c.side = i + 1;
      c.state = 'match';
    });
    const info = (c) => ({ name: c.name, rating: c.rating, verified: c.verified, squad: c.squad });
    for (const c of [a, b]) c.send({ type: 'start', match: m.id, ranked, seed, delay, arena: m.arena, side: c.side, players: [info(a), info(b)] });
  }
  other(c) {
    return c.match ? c.match.sides[2 - c.side] : null;
  }
  input(c, m) {
    const x = c.match;
    if (!x || x.over) return;
    const t = Number(m.t);
    const k = Number(m.k);
    if (!Number.isInteger(t) || t < 0 || !Number.isInteger(k) || k < 0 || k > 0xfff) return;
    x.heard[c.side - 1] = this.now();
    this.other(c)?.send({ type: 'in', t, k });
  }
  hash(c, m) {
    const x = c.match;
    if (!x || x.over) return;
    const t = Number(m.t);
    const h = String(m.h ?? '').slice(0, 16);
    const prev = x.hashes.get(t);
    if (!prev) {
      x.hashes.set(t, { side: c.side, h });
      if (x.hashes.size > 64) x.hashes.delete(x.hashes.keys().next().value);
    } else if (prev.side !== c.side) {
      x.hashes.delete(t);
      if (prev.h !== h) this.end(x, 'desync', 0);
    }
  }
  result(c, m) {
    const x = c.match;
    if (!x || x.over) return;
    const w = Number(m.winner);
    if (w !== 1 && w !== 2) return;
    x.results[c.side - 1] = w;
    if (!x.reportedAt) x.reportedAt = this.now();
    const [r1, r2] = x.results;
    if (r1 && r2) this.end(x, r1 === r2 ? 'result' : 'disagree', r1 === r2 ? r1 : 0);
  }
  /** ends a match; winner 0 is a no contest (no rating change) */
  end(x, reason, winner) {
    if (x.over) return;
    x.over = true;
    const [a, b] = x.sides;
    let delta = [0, 0];
    if (x.ranked && winner) {
      const da = eloDelta(a.rating, b.rating, winner === 1 ? 1 : 0);
      const db = eloDelta(b.rating, a.rating, winner === 2 ? 1 : 0);
      delta = [da, db];
      a.rating = Math.max(0, a.rating + da);
      b.rating = Math.max(0, b.rating + db);
      this.store.record(a.key, a.rating, winner === 1);
      this.store.record(b.key, b.rating, winner === 2);
    }
    for (const c of x.sides) {
      if (!this.clients.has(c) || c.match !== x) continue;
      c.send({ type: 'end', reason, winner, ranked: x.ranked, delta, ratings: [a.rating, b.rating], rematch: !x.ranked });
      c.state = 'post';
    }
    if (x.ranked) {
      // ranked: back to the ladder; friend rooms stay together for a rematch
      for (const c of x.sides) if (c.match === x) {
        c.match = null;
        c.state = 'idle';
      }
      this.matches.delete(x);
    }
  }
  rematch(c) {
    const x = c.match;
    if (!x || !x.over || x.ranked) return;
    const o = this.other(c);
    if (!o || o.match !== x || !this.clients.has(o)) return c.send({ type: 'rematch-off' });
    x.rematch.add(c.side);
    o.send({ type: 'rematch', from: c.side });
    if (x.rematch.size === 2) {
      this.matches.delete(x);
      const [a, b] = x.sides;
      // the players swap sides each rematch, so nobody is always on the right
      this.start(b, a, false, null);
    }
  }
  /** called a few times a second: matchmaking and silent or half-reported matches */
  tick() {
    this.matchmake();
    const now = this.now();
    for (const x of this.matches) {
      if (x.over) {
        // finished friend matches without a rematch are dropped after a while
        if (!x.endedAt) x.endedAt = now;
        else if (now - x.endedAt > 120_000) {
          this.matches.delete(x);
          for (const c of x.sides) if (c.match === x) {
            c.match = null;
            c.state = 'idle';
          }
        }
        continue;
      }
      const quiet = x.heard.findIndex((t) => now - t > SILENT_MS);
      if (quiet >= 0) this.end(x, 'left', 2 - quiet);
      else if (x.reportedAt && now - x.reportedAt > RESULT_MS) {
        // only one side reported: the other went quiet right at the end; take the report that came in
        const w = x.results[0] || x.results[1];
        this.end(x, 'result', w);
      }
    }
  }
}
