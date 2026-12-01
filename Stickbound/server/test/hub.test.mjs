// Server logic without sockets: matchmaking, relay, hashes, results, ratings, friend rooms and rematches.
// Run from Stickbound/: npx vitest run server
import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyToken } from '../lib/auth.mjs';
import { Hub } from '../lib/hub.mjs';
import { cleanName, eloDelta, seasonCarry, seasonId } from '../lib/rating.mjs';
import { Store } from '../lib/store.mjs';

function setup() {
  let now = Date.UTC(2026, 10, 24, 12);
  const hub = new Hub({ store: new Store(null), verify: async () => null, now: () => now, random: () => 0.42 });
  const join = async (name, rating = 1000, guest = `guest${name}0000`) => {
    const got = [];
    const c = hub.connect((m) => got.push(m), () => undefined);
    await hub.message(c, { type: 'hello', v: 1, guestId: guest, name, rating, squad: { lead: 'fire', mate: 'water', lv: [5, 3], cls: ['Striker', null] } });
    return { c, got, last: (type) => [...got].reverse().find((m) => m.type === type) };
  };
  return { hub, join, later: (ms) => (now += ms) };
}

describe('rating rules', () => {
  it('Elo with K 32', () => {
    expect(eloDelta(1000, 1000, 1)).toBe(16);
    expect(eloDelta(1000, 1000, 0)).toBe(-16);
    expect(eloDelta(1400, 1000, 1)).toBe(3);
    expect(eloDelta(1000, 1400, 1)).toBe(29);
  });
  it('seasons are UTC months and carry halfway back to 1000', () => {
    expect(seasonId(Date.UTC(2026, 10, 30, 23, 59))).toBe('2026-11');
    expect(seasonId(Date.UTC(2026, 11, 1))).toBe('2026-12');
    expect(seasonCarry(1600)).toBe(1300);
    expect(seasonCarry(800)).toBe(900);
  });
  it('names: allowed characters, blocked words replaced', () => {
    expect(cleanName('  Majen_01 ', 'x')).toBe('Majen_01');
    expect(cleanName('<b>hi</b>', 'x')).toBe('bhib');
    expect(cleanName('ab', 'Player X')).toBe('Player X');
    expect(cleanName('Sh1tHead', 'Player X')).toBe('Player X');
  });
});

describe('hub', () => {
  it('hello: guests get a clean name and the claimed rating up to Gold', async () => {
    const { join } = setup();
    const a = await join('Nova', 1600);
    expect(a.last('welcome')).toMatchObject({ name: 'Nova', rating: 1250, verified: false });
  });
  it('pairs two queued players, relays inputs and pays ratings once both agree', async () => {
    const { hub, join } = setup();
    const a = await join('Alpha', 1000);
    const b = await join('Bravo', 1050);
    await hub.message(a.c, { type: 'queue' });
    await hub.message(b.c, { type: 'queue' });
    hub.tick();
    const sa = a.last('start');
    const sb = b.last('start');
    expect(sa.side).toBe(1);
    expect(sb.side).toBe(2);
    expect(sa.seed).toBe(sb.seed);
    expect(sa.ranked).toBe(true);
    expect(sa.players.map((p) => p.name)).toEqual(['Alpha', 'Bravo']);
    expect(sa.players[1].squad).toEqual({ lead: 'fire', mate: 'water', lv: [5, 3], cls: ['Striker', null] });
    await hub.message(a.c, { type: 'in', t: 7, k: 5 });
    expect(b.last('in')).toEqual({ type: 'in', t: 7, k: 5 });
    await hub.message(a.c, { type: 'in', t: 8, k: 99999 });
    expect(b.last('in').t).toBe(7);
    await hub.message(a.c, { type: 'result', winner: 2 });
    expect(a.last('end')).toBeUndefined();
    await hub.message(b.c, { type: 'result', winner: 2 });
    const end = a.last('end');
    expect(end).toMatchObject({ reason: 'result', winner: 2, ranked: true });
    expect(end.delta[0]).toBeLessThan(0);
    expect(end.ratings).toEqual([1000 + end.delta[0], 1050 + end.delta[1]]);
    expect(hub.store.board(hub.season()).map((r) => r.name)).toEqual(['Bravo', 'Alpha']);
  });
  it('a far rating gap waits, then the window widens', async () => {
    const { hub, join, later } = setup();
    const a = await join('Alpha', 1000);
    const b = await join('Bravo', 1250);
    await hub.message(a.c, { type: 'queue' });
    await hub.message(b.c, { type: 'queue' });
    hub.tick();
    expect(a.last('start')).toBeUndefined();
    later(5000);
    hub.tick();
    expect(a.last('start')).toBeDefined();
  });
  it('the same player in two tabs is never paired with itself', async () => {
    const { hub, join } = setup();
    const a = await join('Alpha', 1000, 'sameguest123');
    const b = await join('Alpha', 1000, 'sameguest123');
    await hub.message(a.c, { type: 'queue' });
    await hub.message(b.c, { type: 'queue' });
    hub.tick();
    expect(a.last('start')).toBeUndefined();
  });
  it('different results or hashes: no contest, ratings unchanged', async () => {
    const { hub, join } = setup();
    const a = await join('Alpha');
    const b = await join('Bravo');
    await hub.message(a.c, { type: 'queue' });
    await hub.message(b.c, { type: 'queue' });
    hub.tick();
    await hub.message(a.c, { type: 'hash', t: 60, h: 'abc' });
    await hub.message(b.c, { type: 'hash', t: 60, h: 'abd' });
    expect(a.last('end')).toMatchObject({ reason: 'desync', winner: 0, delta: [0, 0] });
  });
  it('leaving or going silent loses the match', async () => {
    const { hub, join, later } = setup();
    const a = await join('Alpha');
    const b = await join('Bravo');
    await hub.message(a.c, { type: 'queue' });
    await hub.message(b.c, { type: 'queue' });
    hub.tick();
    hub.disconnect(a.c);
    expect(b.last('end')).toMatchObject({ reason: 'left', winner: 2 });
    const c = await join('Charlie');
    const d = await join('Delta');
    await hub.message(c.c, { type: 'queue' });
    await hub.message(d.c, { type: 'queue' });
    hub.tick();
    later(8000);
    await hub.message(d.c, { type: 'in', t: 1, k: 0 });
    later(8000);
    hub.tick();
    expect(d.last('end')).toMatchObject({ reason: 'left', winner: 2 });
  });
  it('friend room: code, join, unranked match, rematch with swapped sides', async () => {
    const { hub, join } = setup();
    const a = await join('Alpha');
    const b = await join('Bravo');
    await hub.message(a.c, { type: 'create' });
    const code = a.last('room').code;
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    await hub.message(b.c, { type: 'join', code: code.toLowerCase() });
    expect(a.last('start')).toMatchObject({ ranked: false, side: 1 });
    await hub.message(a.c, { type: 'result', winner: 1 });
    await hub.message(b.c, { type: 'result', winner: 1 });
    expect(a.last('end')).toMatchObject({ ranked: false, delta: [0, 0], rematch: true });
    await hub.message(a.c, { type: 'rematch' });
    expect(b.last('rematch')).toEqual({ type: 'rematch', from: 1 });
    await hub.message(b.c, { type: 'rematch' });
    expect(a.last('start').side).toBe(2);
    expect(b.last('start').side).toBe(1);
    const c = await join('Charlie');
    await hub.message(c.c, { type: 'join', code });
    expect(c.last('error').msg).toContain('not open');
  });
});

describe('CrazyGames token check', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'ingame-auth' };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const token = (body, kid = 'ingame-auth') => {
    const head = b64({ alg: 'RS256', kid });
    const pay = b64(body);
    return `${head}.${pay}.${sign('RSA-SHA256', Buffer.from(`${head}.${pay}`), privateKey).toString('base64url')}`;
  };
  const keys = async () => [jwk];
  const now = 1_700_000_000_000;
  const good = { userId: 'U1', gameId: '20267', username: 'RustyCake.ZU9H', exp: now / 1000 + 600 };
  it('accepts a signed token of this game', async () => {
    expect(await verifyToken(token(good), '20267', now, keys)).toEqual({ userId: 'U1', username: 'RustyCake.ZU9H' });
  });
  it('rejects another game, an expired token, a bad signature, or no GAME_ID', async () => {
    expect(await verifyToken(token(good), '999', now, keys)).toBeNull();
    expect(await verifyToken(token({ ...good, exp: now / 1000 - 1 }), '20267', now, keys)).toBeNull();
    const t = token(good);
    expect(await verifyToken(`${t.slice(0, -4)}AAAA`, '20267', now, keys)).toBeNull();
    expect(await verifyToken(token(good, 'other'), '20267', now, keys)).toBeNull();
    expect(await verifyToken(token(good), null, now, keys)).toBeNull();
  });
});
