// Screenshots of the Champion Road (map at several progress points, the champion card, story, results, ending).
// Run from Stickbound/ with the dev server on 5190: node gemini/road/shots.mjs [outDir]
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
const out = process.argv[2] ?? 'gemini/road/shots';
mkdirSync(out, { recursive: true });
const URL = 'http://localhost:5190/gemini/road/';
const b = await chromium.launch();
const errors = [];
const page = await b.newPage({ viewport: { width: 1376, height: 768 } });
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const player = (road, extra = {}) =>
  JSON.stringify({ registered: true, tutorial: true, name: 'Majen', hero: 'fire', partner: 'water', coins: 2400, level: 9, xp: 500, rp: 1100, streak: 3, road, heroLv: { fire: 9, water: 4, ice: 1, lightning: 1, wind: 1, earth: 1, leaf: 1, light: 1, gravity: 1, time: 1 }, ...extra });
async function open(road, roadState = { seen: ['premise'] }, extra = {}) {
  await page.goto(URL + '?page=road');
  await page.evaluate(([p, r]) => {
    localStorage.setItem('ek.screens.player', p);
    localStorage.setItem('ek.road', r);
  }, [player(road, extra), JSON.stringify(roadState)]);
  await page.goto(URL + '?page=road');
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await page.waitForTimeout(700);
}
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
// first visit: the premise
await open(0, { seen: [] });
await shot('01-premise');
await open(0);
await shot('02-map-start');
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
await shot('03-card-first');
await open(14);
await shot('04-map-d3-boss-next');
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
await shot('05-card-boss');
await open(27);
await page.evaluate(() => window.__road.select(3));
await page.waitForTimeout(300);
await shot('06-map-mid-rematch-selected');
await open(40);
await shot('07-map-null-next');
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
await shot('08-card-null');
// a won boss fight: result page with the chest
await open(4);
await page.evaluate(() => {
  const r = window.__road;
  r.road.pending = { index: 4, before: 4 };
  window.__nav.match = { p1: 'fire', p2: 'fire', p2Name: 'Forgemaster Hale', p2Lv: 5, mode: 'road', arena: 'fire' };
  window.__nav.result = { winner: 1, mode: 'road', xp: 1500, coins: 500, levelUp: false };
  window.__go('victory');
});
await page.waitForTimeout(2200);
await shot('09-result-boss-win');
await page.keyboard.press('Enter');
await page.waitForTimeout(900);
await shot('10-map-district-cleared-story');
// a lost fight
await open(9);
await page.evaluate(() => {
  window.__road.road.pending = { index: 9, before: 9 };
  window.__nav.match = { p1: 'fire', p2: 'water', p2Name: 'Admiral Marina Vex', p2Lv: 10, mode: 'road', arena: 'water' };
  window.__nav.result = { winner: 2, mode: 'road', xp: 400, coins: 100, levelUp: false };
  window.__go('victory');
});
await page.waitForTimeout(1200);
await shot('11-result-loss');
// Null beaten: result, then the ending choice
await open(40);
await page.evaluate(() => {
  window.__road.road.pending = { index: 40, before: 40 };
  window.__nav.match = { p1: 'fire', p2: 'water', p2Name: 'Null', p2Lv: 45, mode: 'road', arena: 'shadow' };
  window.__nav.result = { winner: 1, mode: 'road', xp: 1500, coins: 500, levelUp: true };
  window.__go('victory');
});
await page.waitForTimeout(2200);
await shot('12-result-null');
await page.keyboard.press('Enter');
await page.waitForTimeout(900);
await shot('13-ending-choice');
await open(41, { seen: ['premise'], titles: ['Foundry Breaker', 'Champion of Brightvale'], title: 'Champion of Brightvale', ending: 'crown' });
await shot('14-map-complete');
const state = await page.evaluate(() => [localStorage.getItem('ek.screens.player'), localStorage.getItem('ek.road')]);
console.log(state[1]);
await b.close();
console.log(errors.length ? errors.join('\n') : 'no page errors');
