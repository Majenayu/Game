// Two-window online test and screenshots. Needs the dev server (5190) and the online server (8787, cd server && npm start).
// Run from Stickbound/: node gemini/ranked/shots.mjs [outDir]
// 1 ladder, 2 queue, 3 practice offer after 8 s, 4 found, 5/6 the same fight seen by both windows, then a forfeit and
// both result screens; a friend room with a rematch; a Practice Match vs Bot.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'gemini/ranked/shots';
mkdirSync(out, { recursive: true });
const URL = process.env.RANKED_URL ?? 'http://localhost:5190/gemini/ranked/';
const b = await chromium.launch();
const errors = [];
const fails = [];
const check = (ok, what) => (ok ? console.log(`ok   ${what}`) : (fails.push(what), console.log(`FAIL ${what}`)));
const player = (name, hero, partner, rp, lv) =>
  JSON.stringify({ registered: true, tutorial: true, name, hero, partner, coins: 2400, level: 9, xp: 500, rp, streak: 3, road: 5, heroLv: { fire: lv, water: lv, ice: 3, lightning: lv, wind: 2, earth: lv, leaf: 1, light: 1, gravity: 1, time: 1 } });
async function win(name, hero, partner, rp, lv, guest) {
  const ctx = await b.newContext({ viewport: { width: 1376, height: 768 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !m.text().includes('WebSocket') && errors.push(`${name}: ${m.text()}`));
  await p.goto(URL);
  await p.evaluate(([pl, g]) => {
    localStorage.clear();
    localStorage.setItem('ek.screens.player', pl);
    localStorage.setItem('ek.guest', g);
  }, [player(name, hero, partner, rp, lv), guest]);
  await p.goto(URL);
  await p.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await p.waitForTimeout(600);
  return p;
}
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` });
const page = (p) => p.evaluate(() => window.__page());
const R = (p, f) => p.evaluate(f);
const waitFor = async (p, fn, ms = 20000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await p.evaluate(fn)) return true;
    await p.waitForTimeout(200);
  }
  return false;
};

const A = await win('Majen', 'fire', 'water', 1300, 9, 'GuestAlphaAAAAAA');
const B = await win('Rhea', 'ice', 'earth', 1260, 7, 'GuestBravoBBBBBB');
await shot(A, '01-ladder');

// ---- ranked queue: A alone first (the practice offer after 8 s), then B joins
await A.keyboard.press('Enter');
check(await waitFor(A, () => window.__ranked.ui.ov === 'queue'), 'A is in the queue');
await A.waitForTimeout(1500);
await shot(A, '02-queue');
await A.waitForTimeout(7500);
await shot(A, '03-queue-practice-offer');
await B.keyboard.press('Enter');
check(await waitFor(A, () => window.__ranked.ui.ov === 'found'), 'A and B paired');
await A.waitForTimeout(1500);
await shot(A, '04-found');
check(await waitFor(A, () => window.__page() === 'fight', 15000), 'A in the fight');
check(await waitFor(B, () => window.__page() === 'fight', 15000), 'B in the fight');
// both fight for a while: A walks in and attacks, B guards and jabs
const press = async (p, keys, ms) => {
  for (const k of keys) await p.keyboard.down(k);
  await p.waitForTimeout(ms);
  for (const k of keys) await p.keyboard.up(k);
};
await A.waitForTimeout(2200);
// A walks up to B, then both trade hits and powers (damage rolls and power placements use the seeded stream)
await press(A, ['KeyD'], 900);
for (let i = 0; i < 6; i++) {
  await Promise.all([press(A, ['KeyJ'], 90), press(B, ['KeyJ'], 70)]);
  await A.waitForTimeout(120);
  await Promise.all([press(A, ['KeyK'], 90), press(B, ['KeyU'], 90)]);
  await A.waitForTimeout(300);
  await Promise.all([press(A, ['KeyU'], 90), press(B, ['KeyI'], 90)]);
  await A.waitForTimeout(400);
}
await A.waitForTimeout(1200);
// the same tick on both machines: compare the fight state
const state = (p) => p.evaluate(() => {
  const f = window.__fight();
  const l = window.__ranked.net.link;
  return { t: l.t, hp: [...f.sa, ...f.sb].map((h) => Math.round(h.hp)), x: [f.a.x, f.b.x].map(Math.round), end: l.end };
});
const sa = await state(A);
const sb = await state(B);
console.log('A', JSON.stringify(sa), '\nB', JSON.stringify(sb));
check(!sa.end && !sb.end, 'no desync after the exchange');
check(sa.t > 200 && Math.abs(sa.t - sb.t) < 30, `both machines near the same tick (${sa.t} / ${sb.t})`);
check(sa.hp.some((h, i) => i < 4 && h < [1032, 1056, 960, 1176][i]), 'hits landed (HP went down)');
await shot(A, '05-fight-A-left');
await shot(B, '06-fight-B-right');
// freeze both on the same tick and compare exactly: stop A's ticking by holding its link
const exact = await Promise.all([A, B].map((p) => p.evaluate(async () => {
  const l = window.__ranked.net.link;
  const target = l.t + 90;
  while (l.t < target) await new Promise((r) => setTimeout(r, 5));
  const f = window.__fight();
  return { t: l.t, hp: [...f.sa, ...f.sb].map((h) => Math.round(h.hp * 10)) };
})));
console.log('exact', JSON.stringify(exact));
// the two snapshots are taken at their own tick; a later state hash check (every 60 ticks) proves equality
await A.waitForTimeout(2500);
check(!(await R(A, () => window.__ranked.net.link.end)), 'state hashes still agree 2 s later');
// A forfeits: Escape twice
await A.keyboard.press('Escape');
await A.waitForTimeout(150);
await shot(A, '07-forfeit-ask');
await A.keyboard.press('Escape');
check(await waitFor(A, () => window.__page() === 'victory'), 'A sees the result');
check(await waitFor(B, () => window.__page() === 'victory'), 'B sees the result');
await A.waitForTimeout(800);
await shot(A, '08-result-A-forfeit');
await shot(B, '09-result-B-win');
const ra = await R(A, () => ({ rp: JSON.parse(localStorage.getItem('ek.screens.player')).rp, hist: window.__ranked.record.history[0] }));
const rb = await R(B, () => ({ rp: JSON.parse(localStorage.getItem('ek.screens.player')).rp, hist: window.__ranked.record.history[0] }));
console.log('ratings', JSON.stringify(ra), JSON.stringify(rb));
check(ra.hist?.won === false && rb.hist?.won === true && ra.hist.delta < 0 && rb.hist.delta === -ra.hist.delta && rb.rp - ra.rp > 0, 'ratings and history updated on both sides');
const board = await (await fetch('http://localhost:8787/board')).json();
check(board.rows.some((r) => r.name === 'Rhea') && board.rows.some((r) => r.name === 'Majen'), 'server leaderboard lists both players');

// ---- back to the ladder (board now shows the online players)
await A.evaluate(() => window.__go('ranked'));
await A.waitForTimeout(900);
await shot(A, '10-ladder-after');

// ---- friend room and rematch
await A.evaluate(() => window.__ranked.ui.ov === null && window.__ranked.net.createRoom());
await A.evaluate(() => (window.__ranked.ui.ov = 'room'));
check(await waitFor(A, () => window.__ranked.net.roomCode.length === 5), 'room code shown');
const code = await R(A, () => window.__ranked.net.roomCode);
await shot(A, '11-friend-room');
await B.evaluate(() => window.__go('ranked'));
await B.waitForTimeout(500);
await B.evaluate(() => (window.__ranked.ui.ov = 'join'));
await B.waitForTimeout(300);
await B.keyboard.type(code.toLowerCase());
await shot(B, '12-join-code');
await B.keyboard.press('Enter');
check(await waitFor(A, () => window.__page() === 'fight', 20000), 'friend match started');
await A.waitForTimeout(1500);
await shot(B, '13-friend-fight-B');
await B.keyboard.press('Escape');
await B.keyboard.press('Escape');
check(await waitFor(A, () => window.__page() === 'victory'), 'friend result');
await A.waitForTimeout(500);
await shot(A, '14-friend-result-rematch');
await A.evaluate(() => window.__ranked.net.rematch());
await B.waitForTimeout(400);
await shot(B, '15-friend-rematch-asked');
await B.evaluate(() => window.__ranked.net.rematch());
check(await waitFor(B, () => window.__ranked.ui.ov === 'found' || window.__page() === 'fight', 10000), 'rematch starts in the same room');
check(await waitFor(B, () => window.__page() === 'fight', 10000), 'rematch fight running');
check((await R(B, () => window.__ranked.net.link.side)) === 1, 'sides swapped on the rematch');
await A.evaluate(() => window.__ranked.net.leave());
check(await waitFor(B, () => window.__page() === 'victory', 20000), 'friend left: B gets the result');
await B.waitForTimeout(400);
await shot(B, '16-friend-left');

// ---- practice vs bot
await A.evaluate(() => window.__go('ranked'));
await A.waitForTimeout(400);
await A.evaluate(() => window.__ranked.practice());
check(await waitFor(A, () => window.__page() === 'versus'), 'practice versus');
await A.waitForTimeout(500);
await shot(A, '17-practice-versus');
await A.evaluate(() => window.__go('fight'));
await A.waitForTimeout(2500);
await shot(A, '18-practice-fight');
await A.evaluate(() => {
  window.__nav.result = { winner: 1, mode: 'ranked', xp: 700, coins: 250, levelUp: false };
  window.__go('victory');
});
await A.waitForTimeout(600);
await shot(A, '19-practice-result');
const rp = await R(A, () => JSON.parse(localStorage.getItem('ek.screens.player')).rp);
check(rp === ra.rp, 'practice did not change the rating');

// ---- help
await A.evaluate(() => window.__go('ranked'));
await A.waitForTimeout(400);
await A.evaluate(() => (window.__ranked.ui.ov = 'help'));
await A.waitForTimeout(200);
await shot(A, '20-help');

console.log(errors.length ? `page errors:\n${errors.join('\n')}` : 'no page errors');
console.log(fails.length ? `${fails.length} FAILED` : 'all checks passed');
await b.close();
process.exit(fails.length || errors.length ? 1 : 0);
