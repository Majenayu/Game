/**
 * The online connection (server/: matchmaking, friend rooms, input relay) and the lockstep link a fight runs on.
 * Lockstep with input delay: each machine sends its own keys for the tick `delay` ticks ahead and only steps a tick
 * once it has both sides' keys for it. The fight is deterministic (seeded random numbers, fixed 60 Hz), so both
 * machines show the same fight. A state hash every second catches a split (no contest, no rating change).
 */
import { noKeys, type Keys } from '../screens/fight';
import { nav, type NetLink, type NetSquad } from '../screens/nav';
import { profile } from '../screens/save';
import { C, W, chamfer, neon, region, text, type G } from '../screens/ui';
import { cgPlay, cgRoom, cgToken, cgUser } from './cg';
import { eloDelta } from './rating';

export const PROTOCOL = 1;
export interface PlayerInfo {
  name: string;
  rating: number;
  verified: boolean;
  squad: NetSquad;
}
export interface StartMsg {
  match: string;
  ranked: boolean;
  seed: number;
  delay: number;
  arena: NetSquad['lead'];
  side: 1 | 2;
  players: [PlayerInfo, PlayerInfo];
}
export interface EndMsg {
  reason: 'result' | 'forfeit' | 'left' | 'desync' | 'disagree' | 'lost';
  winner: 0 | 1 | 2;
  ranked: boolean;
  delta: [number, number];
  ratings: [number, number];
  rematch: boolean;
}
export interface BoardRow {
  name: string;
  rating: number;
  wins: number;
  games: number;
  verified: boolean;
  els: [NetSquad['lead'], NetSquad['lead']] | null;
}
export type NetState = 'off' | 'connecting' | 'idle' | 'queue' | 'room' | 'match' | 'error';

/**
 * Where the server is: VITE_RANKED_SERVER at build time (the owner's Render address, wss://<name>.onrender.com/ws);
 * on localhost the dev server on port 8787, or ?server= (localhost pages only, so a link cannot send a player's
 * token elsewhere). null: online is not set up in this build.
 */
export function serverUrl(): string | null {
  const env = (import.meta.env.VITE_RANKED_SERVER as string | undefined) || '';
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const q = new URLSearchParams(location.search).get('server');
  if (local && q) return q;
  if (env) return env;
  return local ? `ws://${location.hostname}:8787/ws` : null;
}
function guestId(): string {
  let id = localStorage.getItem('ek.guest') ?? '';
  if (!/^[A-Za-z0-9]{16}$/.test(id)) {
    const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    id = Array.from({ length: 16 }, () => abc[Math.floor(Math.random() * abc.length)]).join('');
    localStorage.setItem('ek.guest', id);
  }
  return id;
}
/** the player's squad as the server and the other machine see it */
export function mySquad(): NetSquad {
  const lead = profile.hero;
  const mate = profile.partner && profile.partner !== lead ? profile.partner : lead === 'water' ? 'fire' : 'water';
  return { lead, mate, lv: [profile.heroLv[lead] ?? 1, profile.heroLv[mate] ?? 1], cls: [profile.cls[lead] ?? null, profile.cls[mate] ?? null] };
}
const KEY_ORDER: Array<keyof Keys> = ['left', 'right', 'up', 'guard', 'attack', 'heavy', 'dash', 'p1', 'p2', 'p3', 'ult', 'swap'];
export const encodeKeys = (k: Keys): number => KEY_ORDER.reduce((m, n, i) => (k[n] ? m | (1 << i) : m), 0);
export function decodeKeys(m: number): Keys {
  const k = noKeys();
  KEY_ORDER.forEach((n, i) => (k[n] = (m & (1 << i)) !== 0));
  return k;
}

// ---------------------------------------------------------------- the lockstep link of one fight
export class Link implements NetLink {
  side: 1 | 2;
  ranked: boolean;
  seed: number;
  names: [string, string];
  squads: [NetSquad, NetSquad];
  ratings: [number, number];
  /** next tick to run */
  t = 0;
  private mine = new Map<number, number>();
  private theirs = new Map<number, number>();
  /** ticks spent waiting for the other side's keys in a row */
  waiting = 0;
  /** the fight finished on this machine (result sent) */
  done = false;
  /** the server's word on the match; null while it runs */
  end: EndMsg | null = null;
  /** the other player asked for a rematch (friend rooms) */
  rematchAsked = false;
  rematchSent = false;
  rematchGone = false;
  private askForfeit = 0;
  constructor(
    readonly start: StartMsg,
    private send: (m: object) => void,
    readonly delay: number,
  ) {
    this.side = start.side;
    this.ranked = start.ranked;
    this.seed = start.seed;
    this.names = [start.players[0].name, start.players[1].name];
    this.squads = [start.players[0].squad, start.players[1].squad];
    this.ratings = [start.players[0].rating, start.players[1].rating];
  }
  get opp(): PlayerInfo {
    return this.start.players[2 - this.side];
  }
  get me(): PlayerInfo {
    return this.start.players[this.side - 1];
  }
  /** keys from the other machine */
  remote(t: number, k: number): void {
    if (t >= this.t) this.theirs.set(t, k);
  }
  tick(local: Keys, hash: () => string): [Keys, Keys] | null {
    if (this.end || this.done) return null;
    cgPlay(true);
    const ahead = this.t + this.delay;
    if (!this.mine.has(ahead)) {
      const k = encodeKeys(local);
      this.mine.set(ahead, k);
      this.send({ type: 'in', t: ahead, k });
    }
    // the first `delay` ticks have no keys on either side
    const r = this.t < this.delay ? 0 : this.theirs.get(this.t);
    if (r === undefined) {
      this.waiting++;
      return null;
    }
    const l = this.t < this.delay ? 0 : (this.mine.get(this.t) ?? 0);
    if (this.t > 0 && this.t % 60 === 0) this.send({ type: 'hash', t: this.t, h: hash() });
    this.mine.delete(this.t);
    this.theirs.delete(this.t);
    this.t++;
    this.waiting = 0;
    if (this.askForfeit > 0) this.askForfeit--;
    const a = decodeKeys(l);
    const b = decodeKeys(r);
    return this.side === 1 ? [a, b] : [b, a];
  }
  finish(winner: 1 | 2): number | undefined {
    if (this.done) return undefined;
    this.done = true;
    cgPlay(false);
    this.send({ type: 'result', winner });
    if (!this.ranked) return undefined;
    const i = this.side - 1;
    return eloDelta(this.ratings[i], this.ratings[1 - i], winner === this.side);
  }
  escape(): void {
    if (this.askForfeit > 0) this.forfeit();
    else this.askForfeit = 180;
  }
  forfeit(): void {
    if (this.end || this.done) return;
    this.send({ type: 'forfeit' });
  }
  overlay(g: G, t: number): void {
    // which hero is the player's: a small marker over it (the guest plays on the right)
    const f = (window as unknown as { __fight?: () => { a: { x: number; feet: number; scale: number }; b: { x: number; feet: number; scale: number } } | null }).__fight?.();
    if (f) {
      const h = this.side === 1 ? f.a : f.b;
      const y = h.feet - 300 * h.scale - 26 + Math.sin(t / 10) * 3;
      g.save();
      g.fillStyle = '#ffd24a';
      g.shadowColor = '#ffb43a';
      g.shadowBlur = 10;
      g.beginPath();
      g.moveTo(h.x - 9, y);
      g.lineTo(h.x + 9, y);
      g.lineTo(h.x, y + 11);
      g.closePath();
      g.fill();
      g.restore();
      text(g, 'YOU', h.x, y - 12, { size: 15, align: 'center', weight: 900, col: '#ffe08a', stroke: '#02060f', sw: 4 });
    }
    // mode tag and the forfeit button where the pause button sits offline
    const label = this.ranked ? 'ONLINE RANKED' : 'FRIEND ROOM';
    text(g, label, W / 2, 112, { size: 14, align: 'center', weight: 800, col: this.ranked ? '#ffd24a' : '#7fe9ff', stroke: '#02060f', sw: 4 });
    const ask = this.askForfeit > 0;
    const bw = ask ? 230 : 96;
    chamfer(g, W / 2 - bw / 2, 124, bw, 28, 6);
    g.fillStyle = ask ? 'rgba(90,16,16,0.92)' : 'rgba(10,20,40,0.8)';
    g.fill();
    neon(g, ask ? '#ff5a5a' : C.cyan, 1.2, 6);
    text(g, ask ? 'FORFEIT? CLICK OR ESC AGAIN' : 'FORFEIT', W / 2, 139, { size: 14, align: 'center', weight: 800, col: ask ? '#ffd0d0' : '#cfe4ff' });
    region(W / 2 - bw / 2, 124, bw, 28, () => this.escape());
    if (this.waiting > 20) {
      chamfer(g, W / 2 - 200, 300, 400, 64, 10);
      g.fillStyle = 'rgba(4,10,24,0.88)';
      g.fill();
      neon(g, C.cyan, 1.5, 8);
      text(g, 'Waiting for the other player…', W / 2, 324, { size: 22, align: 'center', weight: 800 });
      text(g, `${Math.floor(this.waiting / 60)} s · they lose the match after 15 s`, W / 2, 350, { size: 15, align: 'center', col: '#9fb8d8' });
    }
  }
}

// ---------------------------------------------------------------- the connection
export class Net {
  state: NetState = 'off';
  ws: WebSocket | null = null;
  url = serverUrl();
  /** the server's view of this player */
  me: { name: string; rating: number; peak: number; wins: number; games: number; verified: boolean; season: string } | null = null;
  error = '';
  connectAt = 0;
  queuePlayers = 0;
  queueAt = 0;
  roomCode = '';
  rtt = 0;
  board: BoardRow[] | null = null;
  link: Link | null = null;
  onStart: (s: StartMsg) => void = () => undefined;
  onEnd: (e: EndMsg, l: Link) => void = () => undefined;
  onRematch: (l: Link) => void = () => undefined;
  onWelcome: () => void = () => undefined;
  private pinger = 0;
  private waiters: Array<(ok: boolean) => void> = [];

  get online(): boolean {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN && this.state !== 'off' && this.state !== 'connecting' && this.state !== 'error';
  }
  send(m: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  /** connects and says hello; resolves true once the server welcomed this player */
  connect(): Promise<boolean> {
    if (this.online) return Promise.resolve(true);
    if (!this.url) {
      this.state = 'error';
      this.error = 'Online play is not set up in this build.';
      return Promise.resolve(false);
    }
    if (this.state === 'connecting') return new Promise((ok) => this.waiters.push(ok));
    this.state = 'connecting';
    this.error = '';
    this.connectAt = performance.now();
    return new Promise((ok) => {
      this.waiters.push(ok);
      let ws: WebSocket;
      try {
        ws = new WebSocket(this.url!);
      } catch {
        return this.fail('Could not reach the online server.');
      }
      this.ws = ws;
      // a sleeping free server can take up to a minute to wake up
      const give = window.setTimeout(() => this.state === 'connecting' && (ws.close(), this.fail('The online server did not answer. Try again in a minute.')), 60_000);
      ws.onopen = async () => {
        const token = await cgToken();
        const u = cgUser();
        this.send({ type: 'hello', v: PROTOCOL, guestId: guestId(), name: u?.username ?? profile.name, token, rating: profile.rp, squad: mySquad() });
      };
      ws.onmessage = (e) => {
        let m: { type: string } & Record<string, unknown>;
        try {
          m = JSON.parse(String(e.data));
        } catch {
          return;
        }
        if (m.type === 'welcome') window.clearTimeout(give);
        this.handle(m);
      };
      ws.onclose = () => {
        window.clearTimeout(give);
        window.clearInterval(this.pinger);
        const was = this.state;
        this.ws = null;
        if (was === 'connecting') return this.fail('Could not reach the online server.');
        this.state = 'off';
        this.roomCode = '';
        cgRoom(null);
        const l = this.link;
        if (l && !l.end) {
          // lost mid-match: the server counts it as a loss
          l.end = { reason: 'lost', winner: (3 - l.side) as 1 | 2, ranked: l.ranked, delta: [0, 0], ratings: l.ratings, rematch: false };
          this.onEnd(l.end, l);
        }
      };
    });
  }
  private fail(msg: string): void {
    this.state = 'error';
    this.error = msg;
    this.ws = null;
    this.waiters.splice(0).forEach((f) => f(false));
  }
  private handle(m: { type: string } & Record<string, unknown>): void {
    switch (m.type) {
      case 'welcome': {
        this.me = m as unknown as Net['me'];
        this.state = 'idle';
        // the server keeps the online rating; the ladder shows what it says
        profile.rp = Number(m.rating);
        this.pinger = window.setInterval(() => this.send({ type: 'ping', c: performance.now() }), 2000);
        this.send({ type: 'ping', c: performance.now() });
        this.send({ type: 'board' });
        this.onWelcome();
        this.waiters.splice(0).forEach((f) => f(true));
        return;
      }
      case 'pong':
        this.rtt = Math.round(performance.now() - Number(m.c));
        this.send({ type: 'rtt', ms: this.rtt });
        return;
      case 'board':
        this.board = m.rows as BoardRow[];
        return;
      case 'queued':
        this.queuePlayers = Number(m.players) || 0;
        return;
      case 'room':
        this.state = 'room';
        this.roomCode = String(m.code);
        cgRoom({ id: `room-${this.roomCode}`, joinable: true, code: this.roomCode });
        return;
      case 'room-closed':
        this.state = 'idle';
        this.roomCode = '';
        this.error = 'Your friend closed the room.';
        cgRoom(null);
        return;
      case 'idle':
        this.state = 'idle';
        this.roomCode = '';
        return;
      case 'start': {
        const s = m as unknown as StartMsg;
        this.state = 'match';
        this.roomCode = '';
        this.link = new Link(s, (x) => this.send(x), s.delay);
        cgRoom({ id: s.match, joinable: false });
        this.onStart(s);
        return;
      }
      case 'in':
        this.link?.remote(Number(m.t), Number(m.k));
        return;
      case 'end': {
        const l = this.link;
        if (!l) return;
        l.end = m as unknown as EndMsg;
        if (l.end.ranked) this.state = 'idle';
        this.onEnd(l.end, l);
        this.send({ type: 'board' });
        return;
      }
      case 'rematch':
        if (this.link) {
          this.link.rematchAsked = true;
          this.onRematch(this.link);
        }
        return;
      case 'rematch-off':
        if (this.link) this.link.rematchGone = true;
        return;
      case 'error':
        this.error = String(m.msg ?? 'Something went wrong.');
        if (m.fatal) {
          this.state = 'error';
          this.ws?.close();
        } else if (this.state === 'room' && !this.roomCode) this.state = 'idle';
        return;
    }
  }
  queue(): void {
    this.queueAt = performance.now();
    this.queuePlayers = 0;
    this.state = 'queue';
    this.send({ type: 'squad', squad: mySquad() });
    this.send({ type: 'queue' });
  }
  cancel(): void {
    this.send({ type: 'cancel' });
    this.state = 'idle';
    this.roomCode = '';
    cgRoom(null);
  }
  createRoom(): void {
    this.send({ type: 'squad', squad: mySquad() });
    this.send({ type: 'create' });
  }
  joinRoom(code: string): void {
    this.send({ type: 'squad', squad: mySquad() });
    this.send({ type: 'join', code });
  }
  rematch(): void {
    if (!this.link || this.link.rematchSent) return;
    this.link.rematchSent = true;
    this.send({ type: 'rematch' });
  }
  /** leaves the match or room (back to the ladder) */
  leave(): void {
    this.send({ type: 'leave' });
    this.link = null;
    this.state = this.online ? 'idle' : this.state;
    this.roomCode = '';
    cgRoom(null);
    if (nav.match.net) nav.match = { ...nav.match, net: undefined };
  }
}
export const net = new Net();
