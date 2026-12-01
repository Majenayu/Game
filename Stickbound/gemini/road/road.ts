/**
 * Champion Road screens for gemini/screens: the map (pages.road), the champion card before a fight, the story
 * panels, and the result after a road fight (shown in place of the victory picture). Laid out after the owner's
 * mock-up gemini/extra/champion-road-map.png, drawn in code at the screens' 1376 x 768 design size.
 * Fights run on the screens' Versus and Fight pages (nav.match, mode 'road'); the result is read back from
 * nav.result. The design numbers (levels, AI, rewards, chests) are in data.ts, progress in state.ts.
 */
import { EL, backArrow, chest, check, coin, elementCoin, flame, gearIcon, lock, rankBadge, xpStar, capeIcon, itemIcon, swirlIcon, trailIcon, visorIcon } from '../screens/art';
import { NAMES, drawHero, heroShadow, loadHeroes, stillPose } from '../screens/heroes';
import { nav, pages, type Page } from '../screens/nav';
import { profile, tierOf, xpNeed, type El } from '../screens/save';
import { C, H, W, bar, chamfer, cyanButton, goldButton, glowDot, goldGrad, hexPath, input, neon, panel, pill, region, ring, text, type G } from '../screens/ui';
import { CHAMPIONS, CHEST_COLS, CHEST_NAMES, DISTRICTS, ENDINGS, NULL, PREMISE, SUMMIT, TOTAL, districtOf, districtsDone, elementOf, isCleared, isOpen, nullElement, rewardFor, type Champion, type Chest, type Cosmetic, type Ending } from './data';
import { background, bobOf, drawIsland, energy, islandPicture, traffic, type Island } from './mapart';
import { chooseEnding, cleared, repair, road, settle, startFight, type Outcome } from './state';

const TAU = Math.PI * 2;
const tier = () => tierOf(profile.rp).tier;
const lvOf = (el: El) => profile.heroLv[el] ?? 1;
const elName = (el: El) => EL[el].name;

// ---------------------------------------------------------------- layout: islands, road and stops
const ISLANDS: Island[] = [
  { kind: 'fire', x: 500, y: 568, rx: 88, col: EL.fire.line },
  { kind: 'water', x: 205, y: 420, rx: 86, col: EL.water.line },
  { kind: 'leaf', x: 435, y: 300, rx: 80, col: EL.leaf.line },
  { kind: 'ice', x: 720, y: 480, rx: 84, col: EL.ice.line },
  { kind: 'earth', x: 990, y: 640, rx: 86, col: EL.earth.line },
  { kind: 'wind', x: 1020, y: 362, rx: 80, col: EL.wind.line },
  { kind: 'lightning', x: 1228, y: 232, rx: 78, col: EL.lightning.line },
  { kind: 'observatory', x: 925, y: 168, rx: 72, col: EL.time.line },
  { kind: 'summit', x: 670, y: 270, rx: 84, col: '#b45cff' },
];
const START = { x: 790, y: 744 };
interface Pt {
  x: number;
  y: number;
}
/** where each champion's stop is on the map, and the road drawn between consecutive districts */
const STOPS: Pt[] = [];
const ROADS: Pt[][] = [];
/** boss stops sit on the front of their island's top face */
const bossStop = (is: Island): Pt => ({ x: is.x, y: is.y + is.rx * 0.2 });
/** inside an island's shape (top face and the buildings above it), with a margin */
const inside = (p: Pt, is: Island, m = 12) => {
  const dy = p.y - is.y;
  return ((p.x - is.x) / (is.rx + m)) ** 2 + (dy / (dy < 0 ? is.rx * 0.95 : is.rx * 0.5 + m)) ** 2 < 1;
};
const labelY = (is: Island) => is.y + is.rx * 0.46 + 30;
/** on the district's name plate (below the island's front corner), with a margin */
const onLabel = (p: Pt, is: Island) => Math.abs(p.x - is.x) < 120 && Math.abs(p.y - labelY(is)) < 34;
(function layout() {
  let from: Pt = START;
  ISLANDS.forEach((is, d) => {
    const to = bossStop(is);
    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2;
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    const bend = (d === 5 ? -0.8 : d === 4 ? 0.5 : d % 2 ? 0.5 : -0.5) * (len < 300 ? 1 : 0.44) * len;
    const cx = mx + (-(to.y - from.y) / len) * bend;
    const cy = my + ((to.x - from.x) / len) * bend;
    const pts: Pt[] = [];
    for (let i = 0; i <= 200; i++) {
      const t = i / 200;
      const u = 1 - t;
      pts.push({ x: u * u * from.x + 2 * u * t * cx + t * t * to.x, y: u * u * from.y + 2 * u * t * cy + t * t * to.y });
    }
    ROADS.push(pts);
    if (d < 8) {
      // the four champions before the boss: evenly along the free part of the road (outside both islands)
      const prev = d > 0 ? ISLANDS[d - 1] : null;
      const lengthOf = (q: Pt[]) => q.reduce((a, p, i) => (i ? a + Math.hypot(p.x - q[i - 1].x, p.y - q[i - 1].y) : 0), 0);
      let free = pts.filter((p) => !inside(p, is) && !onLabel(p, is) && !(prev && (inside(p, prev) || onLabel(p, prev))));
      if (lengthOf(free) < 230) {
        // a short gap: like the mock-up, let the stops sit on the island edges, clear of the boss badges and plates
        const near = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y) < 52;
        free = pts.filter((p) => !near(p, to) && !near(p, from) && !onLabel(p, is) && !(prev && onLabel(p, prev)));
      }
      const acc = [0];
      for (let i = 1; i < free.length; i++) acc.push(acc[i - 1] + Math.hypot(free[i].x - free[i - 1].x, free[i].y - free[i - 1].y));
      const total = acc[acc.length - 1];
      for (let k = 0; k < 4; k++) {
        const want = total * (0.08 + (0.84 * k) / 3);
        const j = Math.max(0, acc.findIndex((a) => a >= want));
        STOPS.push(free[j] ?? pts[Math.round(((k + 1) / 5) * 200)]);
      }
    }
    STOPS.push(to);
    from = to;
  });
})();

// ---------------------------------------------------------------- page state
const ui = {
  sel: 0,
  /** champion card before a fight */
  card: false,
  story: null as null | { title: string; lines: string[]; i: number; who?: Champion; done?: () => void },
  ending: false,
  hoverStop: -1,
};
const champ = (i: number): Champion => CHAMPIONS[Math.max(0, Math.min(TOTAL - 1, i))];
function select(i: number): void {
  ui.sel = Math.max(0, Math.min(TOTAL - 1, i));
  void loadHeroes([elementOf(champ(ui.sel), profile.hero)]);
}
function story(title: string, lines: string[], done?: () => void, who?: Champion): void {
  ui.story = { title, lines, i: 0, done, who };
  if (who) void loadHeroes([elementOf(who, profile.hero)]);
}
function battle(): void {
  const c = champ(ui.sel);
  if (!isOpen(c.index, cleared())) return;
  ui.card = true;
}
function fight(): void {
  const c = champ(ui.sel);
  ui.card = false;
  const m = startFight(c);
  nav.match = { ...m, mode: 'road' };
  nav.go('versus');
}

// ---------------------------------------------------------------- drawing helpers
function cosmeticIcon(g: G, c: Cosmetic, x: number, y: number, s: number, t: number): void {
  const col = EL[c.el].line;
  switch (c.kind) {
    case 'visor':
      return visorIcon(g, x, y, s, col, 1);
    case 'cape':
      return capeIcon(g, x, y, s, col, EL[c.el].deep);
    case 'trail':
      return trailIcon(g, x, y, s, col);
    case 'aura':
      return swirlIcon(g, x, y, s, col, t);
    default:
      return itemIcon(g, c.kind, x, y, s, col);
  }
}
function chestIcon(g: G, ch: Chest, x: number, y: number, s: number, open = 0): void {
  chest(g, x, y, s, open);
  g.save();
  g.beginPath();
  g.arc(x, y + s * 0.2, s * 1.25, 0, TAU);
  neon(g, CHEST_COLS[ch.tier], 1.5, 10);
  g.restore();
}
/** the rewards of a first win against a champion, as icon + number rows */
function rewardRow(g: G, c: Champion, x: number, y: number, t: number, big = false): number {
  const r = rewardFor(c, cleared());
  const sz = big ? 22 : 18;
  let cx = x;
  const item = (draw: () => void, label: string) => {
    draw();
    text(g, label, cx + sz + 6, y, { size: sz, weight: 800, col: '#ffe9a8' });
    cx += sz + 16 + g.measureText(label).width * (big ? 1.2 : 1.05) + 12;
  };
  g.font = `800 ${sz}px Bahnschrift, sans-serif`;
  item(() => coin(g, cx + sz / 2, y, sz / 2), `+${r.coins.toLocaleString('en-US')}`);
  item(() => xpStar(g, cx + sz / 2, y, sz / 2), `+${r.xp.toLocaleString('en-US')} XP`);
  if (r.chest) {
    chestIcon(g, r.chest, cx + sz / 2, y + 2, sz * 0.48);
    cx += sz + 10;
  }
  void t;
  return cx;
}

// ---------------------------------------------------------------- the map
function drawTop(g: G, t: number): void {
  // back
  chamfer(g, 24, 14, 62, 62, 10);
  g.fillStyle = 'rgba(10,24,52,0.9)';
  g.fill();
  neon(g, C.cyan, 2, 14);
  backArrow(g, 55, 45, 22);
  region(24, 14, 62, 62, () => nav.go('lobby'));
  // title plate
  chamfer(g, 100, 10, 380, 68, [6, 22, 6, 22]);
  const pg = g.createLinearGradient(0, 10, 0, 78);
  pg.addColorStop(0, '#5a2a10');
  pg.addColorStop(1, '#2a0e06');
  g.fillStyle = pg;
  g.fill();
  neon(g, '#ffb43a', 3, 16);
  text(g, 'CHAMPION ROAD', 290, 46, { size: 44, align: 'center', weight: 900, col: goldGrad(g, 22, 70), stroke: '#3a1404', sw: 6, spacing: 1 });
  // rank, streak, coins, settings
  pill(g, 770, 18, 150, 42, '#d8903e');
  rankBadge(g, tier(), 800, 39, 16);
  text(g, tier()[0].toUpperCase() + tier().slice(1), 826, 40, { size: 22, weight: 800 });
  pill(g, 932, 18, 186, 42, '#ff7a2a');
  flame(g, 960, 40, 13);
  text(g, `Win Streak ${profile.streak}`, 980, 40, { size: 21, weight: 800 });
  pill(g, 1130, 18, 168, 42, C.gold);
  coin(g, 1160, 39, 14);
  text(g, profile.coins.toLocaleString('en-US'), 1182, 40, { size: 24, weight: 800 });
  gearIcon(g, 1332, 39, 18);
  region(1310, 16, 46, 46, () => {
    nav.back = nav.name;
    nav.go('settings');
  });
  // progress: player level ring + champions beaten
  panel(g, 24, 88, 456, 66, { col: C.cyan, cut: 10 });
  ring(g, 62, 121, 24, profile.xp / xpNeed(profile.level), C.gold, 'rgba(255,255,255,0.14)', 5);
  text(g, 'XP', 62, 113, { size: 14, align: 'center', weight: 900, col: C.gold });
  text(g, `Lv ${profile.level}`, 62, 130, { size: 12, align: 'center', weight: 800 });
  const n = cleared();
  text(g, `${n} / ${TOTAL} CHAMPIONS`, 100, 108, { size: 21, weight: 800 });
  if (road.title) text(g, road.title, 470, 108, { size: 16, align: 'right', weight: 700, col: '#ffd24a', max: 150 });
  bar(g, 100, 128, 366, 14, n / TOTAL, ['#c87a12', '#ffd24a'], { skew: 5, back: '#0a1430' });
  void t;
}
function drawRoads(g: G, t: number): void {
  const n = cleared();
  ROADS.forEach((pts, d) => {
    const first = d * 5;
    const last = d < 8 ? d * 5 + 4 : TOTAL - 1;
    if (n > last) energy(g, pts, '#ffc23a', t, 1, d);
    else if (n >= first) {
      // gold up to the next fight, violet beyond it
      const sp = STOPS[n];
      let j = 0;
      let best = 1e9;
      pts.forEach((p, i) => {
        const dd = Math.hypot(p.x - sp.x, p.y - sp.y);
        if (dd < best) {
          best = dd;
          j = i;
        }
      });
      if (j > 0) energy(g, pts.slice(0, j + 1), '#ffc23a', t, 1, d);
      energy(g, pts.slice(j), '#b45cff', t, 0.7, d + 20);
    } else energy(g, pts, '#8a5cff', t, 0.38, d + 40);
  });
  // the start pad
  g.save();
  g.beginPath();
  g.ellipse(START.x, START.y, 44, 13, 0, 0, TAU);
  g.fillStyle = 'rgba(20,40,90,0.9)';
  g.fill();
  neon(g, C.cyan, 2, 14);
  g.restore();
}
function drawStartLabel(g: G): void {
  chamfer(g, START.x + 48, START.y - 13, 118, 24, 6);
  g.fillStyle = 'rgba(6,14,34,0.88)';
  g.fill();
  text(g, 'ROOFTOP GYM', START.x + 107, START.y - 1, { size: 14, align: 'center', weight: 800, col: '#9fd8ff' });
}
function districtLabel(g: G, is: Island, name: string, state: 'done' | 'open' | 'locked', bob: number): void {
  const y = labelY(is) + bob;
  const label = is.kind === 'summit' ? name.toUpperCase() : name;
  g.font = `800 18px Bahnschrift, sans-serif`;
  const w = g.measureText(label).width + (state === 'open' ? 28 : 50);
  chamfer(g, is.x - w / 2, y - 15, w, 30, 9);
  const gr = g.createLinearGradient(0, y - 15, 0, y + 15);
  gr.addColorStop(0, 'rgba(20,34,70,0.95)');
  gr.addColorStop(1, 'rgba(6,12,30,0.95)');
  g.fillStyle = gr;
  g.fill();
  neon(g, state === 'locked' ? '#4a5a8a' : is.col, 1.8, state === 'locked' ? 4 : 12);
  const tx = state === 'open' ? is.x : is.x - 11;
  text(g, label, tx, y + 1, { size: 18, align: 'center', weight: 800, col: state === 'locked' ? '#9aa6d0' : '#ffffff' });
  const ix = is.x + w / 2 - 19;
  if (state === 'done') check(g, ix, y, 10);
  else if (state === 'locked') lock(g, ix, y, 9, '#9aa6d0');
}
/** a champion's face in a round (or hex, for bosses) medallion, as on the mock-up */
function portrait(g: G, el: El, x: number, y: number, r: number, rim: string, boss: boolean, dim = false): void {
  const shape = () => (boss ? hexPath(g, x, y, r, 1.08) : (g.beginPath(), g.arc(x, y, r, 0, TAU)));
  // gold pedestal under the medallion
  g.beginPath();
  g.ellipse(x, y + r * 0.82, r * 1.05, r * 0.38, 0, 0, TAU);
  g.fillStyle = dim ? '#2a2440' : '#6a4210';
  g.fill();
  g.save();
  shape();
  const bgr = g.createRadialGradient(x, y - r * 0.3, 1, x, y, r);
  bgr.addColorStop(0, dim ? '#2a3050' : EL[el].line);
  bgr.addColorStop(0.55, dim ? '#161a30' : EL[el].deep);
  bgr.addColorStop(1, '#060814');
  g.fillStyle = bgr;
  g.fill();
  g.clip();
  // shoulders and head
  g.fillStyle = '#05060c';
  g.beginPath();
  g.ellipse(x, y + r * 0.98, r * 0.72, r * 0.5, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(x, y - r * 0.06, r * 0.46, 0, TAU);
  g.fill();
  g.strokeStyle = dim ? '#5a6488' : EL[el].line;
  g.lineWidth = 1.6;
  g.stroke();
  g.fillStyle = dim ? '#6a74a0' : EL[el].light;
  g.beginPath();
  g.moveTo(x - r * 0.42, y - r * 0.16);
  g.lineTo(x + r * 0.42, y - r * 0.2);
  g.lineTo(x + r * 0.38, y - r * 0.02);
  g.lineTo(x - r * 0.4, y + r * 0.02);
  g.closePath();
  g.fill();
  g.restore();
  g.save();
  shape();
  neon(g, rim, boss ? 3 : 2.6, dim ? 4 : 12);
  g.restore();
}
function crown(g: G, x: number, y: number): void {
  g.save();
  g.fillStyle = '#ffd24a';
  g.shadowColor = '#ffb43a';
  g.shadowBlur = 8;
  g.beginPath();
  g.moveTo(x - 10, y);
  g.lineTo(x - 10, y - 9);
  g.lineTo(x - 5, y - 4);
  g.lineTo(x, y - 11);
  g.lineTo(x + 5, y - 4);
  g.lineTo(x + 10, y - 9);
  g.lineTo(x + 10, y);
  g.closePath();
  g.fill();
  g.restore();
}
function drawStop(g: G, i: number, t: number): void {
  const c = CHAMPIONS[i];
  const p = STOPS[i];
  const n = cleared();
  const el = elementOf(c, profile.hero);
  const done = isCleared(i, n);
  const next = i === n;
  const r = c.boss ? 22 : 16;
  const y = p.y + (c.boss ? bobOf(ISLANDS[Math.min(8, Math.floor(i / 5))], t) : 0);
  region(p.x - r - 4, y - r - 4, (r + 4) * 2, (r + 4) * 2, () => select(i));
  if (Math.hypot(p.x - inputX(), y - inputY()) < r + 4) ui.hoverStop = i;
  if (next) {
    // the next champion stands on a glowing gold pedestal, NEXT above, the name below
    const pulse = 0.5 + 0.5 * Math.sin(t / 12);
    glowDot(g, p.x, y, 60, 'rgb(255,170,40)', 0.35 + 0.15 * pulse);
    g.save();
    g.beginPath();
    g.ellipse(p.x, y + 6, 34, 12, 0, 0, TAU);
    g.fillStyle = '#7a4a10';
    g.fill();
    g.beginPath();
    g.ellipse(p.x, y, 34, 12, 0, 0, TAU);
    const pg = g.createRadialGradient(p.x, y, 2, p.x, y, 34);
    pg.addColorStop(0, '#fff2b0');
    pg.addColorStop(0.5, '#ffb43a');
    pg.addColorStop(1, '#c86a10');
    g.fillStyle = pg;
    g.fill();
    neon(g, '#ffe08a', 2, 18);
    g.beginPath();
    g.ellipse(p.x, y, 40 + pulse * 6, 15 + pulse * 2, 0, 0, TAU);
    g.strokeStyle = `rgba(255,210,90,${0.7 - pulse * 0.5})`;
    g.lineWidth = 2;
    g.stroke();
    g.restore();
    const { pose, face } = stillPose(el, 'fight', t);
    drawHero(g, el, { pose, face, x: p.x, feet: y + 2, scale: 0.3, facing: -1, t, aura: 0.35 });
    const top = y - 120;
    chamfer(g, p.x - 34, top - 13, 68, 26, [4, 10, 4, 10]);
    g.fillStyle = '#ffc93a';
    g.fill();
    neon(g, '#fff0b0', 1.5, 12);
    text(g, 'NEXT', p.x, top + 1, { size: 17, align: 'center', weight: 900, col: '#3a1a04' });
    if (!c.boss) {
      // the name on a plate beside the pedestal (bosses have the district plate under them)
      g.font = '800 16px Bahnschrift, sans-serif';
      const nm = c.name;
      const w = Math.min(190, g.measureText(nm).width + 26);
      // beside the pedestal, on whichever side is clear of the screen edge and the district plates
      const hits = (x0: number, y0: number) => x0 + w > W - 260 || ISLANDS.some((is) => Math.abs(x0 + w / 2 - is.x) < w / 2 + 90 && Math.abs(y0 - labelY(is)) < 30) || (x0 < 960 && x0 + w > 836 && Math.abs(y0 - (START.y - 2)) < 30);
      let px = p.x + 44;
      let py = y;
      if (hits(px, py)) px = p.x - 44 - w;
      if (hits(px, py)) (px = p.x - w / 2), (py = y + 44);
      chamfer(g, px, py - 13, w, 26, 7);
      g.fillStyle = 'rgba(30,16,4,0.92)';
      g.fill();
      neon(g, '#ffb43a', 1.5, 10);
      text(g, nm, px + w / 2, py + 1, { size: 16, align: 'center', weight: 800, col: '#ffe9a8', max: w - 12 });
    }
  } else if (done) {
    g.save();
    if (c.boss) hexPath(g, p.x, y, r - 2, 1.08);
    else {
      g.beginPath();
      g.arc(p.x, y, r - 3, 0, TAU);
    }
    const dg = g.createRadialGradient(p.x, y - 4, 1, p.x, y, r);
    dg.addColorStop(0, '#1e5a3a');
    dg.addColorStop(1, '#08180f');
    g.fillStyle = dg;
    g.fill();
    neon(g, '#5dff7a', 2.2, 10);
    g.restore();
    check(g, p.x, y, (r - 3) * 0.6);
    if (c.boss) crown(g, p.x, y - r - 2);
  } else if (i <= n + 4) {
    // the next few fights show who waits there
    portrait(g, el, p.x, y, r, c.index === 40 ? '#d9a6ff' : '#ffc23a', c.boss);
  } else {
    g.save();
    if (c.boss) hexPath(g, p.x, y, r - 2, 1.08);
    else {
      g.beginPath();
      g.arc(p.x, y, r - 3, 0, TAU);
    }
    g.fillStyle = 'rgba(16,14,40,0.95)';
    g.fill();
    neon(g, '#7a5ac8', 2, 6);
    g.restore();
    lock(g, p.x, y, (r - 3) * 0.55, '#c8b8ff');
  }
  if (i === ui.sel && !next) {
    g.save();
    g.beginPath();
    g.arc(p.x, y, r + 6, 0, TAU);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.setLineDash([4, 4]);
    g.lineDashOffset = t * 0.4;
    g.stroke();
    g.restore();
  }
}
const inputX = () => input.mx;
const inputY = () => input.my;
/** a square reward tile with an icon and a label under it */
function tile(g: G, x: number, y: number, w: number, h: number, col: string, icon: () => void, label: string): void {
  chamfer(g, x, y, w, h, 7);
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, 'rgba(40,70,140,0.75)');
  gr.addColorStop(1, 'rgba(8,16,40,0.9)');
  g.fillStyle = gr;
  g.fill();
  neon(g, col, 1.5, 8);
  icon();
  text(g, label, x + w / 2, y + h - 11, { size: 14, align: 'center', weight: 800, col: '#ffe9a8', max: w - 6 });
}
function drawInfo(g: G, t: number): void {
  const c = champ(ui.sel);
  const n = cleared();
  const d = districtOf(c.index);
  const el = elementOf(c, profile.hero);
  const x = 1110;
  const y = 462;
  const w = 246;
  const h = 176;
  const col = c.index === 40 ? '#b45cff' : C.cyan;
  panel(g, x, y, w, h, { col, cut: 12 });
  const head = d ? `DISTRICT ${d.n} - ${d.name.toUpperCase()}` : 'THE SUMMIT - FINAL';
  text(g, head, x + w / 2, y + 22, { size: 17, align: 'center', weight: 900, max: w - 20 });
  text(g, `${c.boss ? 'Boss' : 'Active'}: ${c.name} - Lv ${c.level}`, x + w / 2, y + 48, { size: 16, align: 'center', weight: 800, col: '#ffd24a', max: w - 20 });
  const done = isCleared(c.index, n);
  const open = isOpen(c.index, n);
  if (!open) {
    lock(g, x + w / 2, y + 88, 14, '#9aa6d0');
    text(g, 'LOCKED', x + w / 2, y + 122, { size: 18, align: 'center', weight: 900, col: '#9aa6d0' });
    text(g, `Beat ${champ(c.index - 1).name} first`, x + w / 2, y + 148, { size: 14, align: 'center', col: '#c0c8e8', max: w - 20 });
    return;
  }
  if (done) {
    check(g, x + w / 2, y + 88, 14);
    text(g, 'BEATEN', x + w / 2, y + 122, { size: 18, align: 'center', weight: 900, col: C.green });
    text(g, 'Rematch: normal match reward', x + w / 2, y + 148, { size: 14, align: 'center', col: '#c0c8e8', max: w - 20 });
    return;
  }
  text(g, c.el === null ? `Fights as ${elName(el)} - Reward:` : 'Reward:', x + w / 2, y + 72, { size: 15, align: 'center', weight: 700, col: '#cfe4ff', max: w - 20 });
  const r = rewardFor(c, n);
  const tw = 68;
  const th = 80;
  const ty = y + 86;
  const gap = (w - 3 * tw) / 4;
  const tx = (k: number) => x + gap + k * (tw + gap);
  if (r.chest) tile(g, tx(0), ty, tw, th, CHEST_COLS[r.chest.tier], () => chestIcon(g, r.chest!, tx(0) + tw / 2, ty + 30, 15), CHEST_NAMES[r.chest.tier].split(' ')[0]);
  else tile(g, tx(0), ty, tw, th, EL[el].line, () => portrait(g, el, tx(0) + tw / 2, ty + 30, 20, EL[el].line, false), elName(el));
  tile(g, tx(1), ty, tw, th, '#9ad8ff', () => text(g, 'XP', tx(1) + tw / 2, ty + 32, { size: 30, align: 'center', weight: 900, col: '#ffffff', glow: '#3fe6ff', blur: 10 }), `+${r.xp.toLocaleString('en-US')}`);
  tile(g, tx(2), ty, tw, th, C.gold, () => coin(g, tx(2) + tw / 2, ty + 30, 17), `+${r.coins.toLocaleString('en-US')}`);
  void t;
}
function drawBattle(g: G, t: number): void {
  const c = champ(ui.sel);
  const x = 1110;
  const w = 246;
  if (isOpen(c.index, cleared())) goldButton(g, x, 652, w, 96, 'BATTLE', { size: 52, t, act: battle });
  else {
    chamfer(g, x, 652, w, 96, 14);
    g.fillStyle = 'rgba(40,46,70,0.9)';
    g.fill();
    neon(g, '#5a6a9a', 2, 6);
    text(g, 'LOCKED', x + w / 2, 700, { size: 40, align: 'center', weight: 900, col: '#8a96c0' });
  }
}
function drawDistricts(g: G, t: number): void {
  const x = 24;
  const y = 584;
  panel(g, x, y, 300, 168, { col: C.cyan, cut: 10 });
  text(g, 'DISTRICTS', x + 16, y + 22, { size: 20, weight: 900 });
  const n = cleared();
  text(g, `${districtsDone(n)}/8 Complete`, x + 286, y + 22, { size: 16, align: 'right', weight: 800, col: '#cfe4ff' });
  DISTRICTS.forEach((d, i) => {
    const tx = x + 12 + (i % 4) * 70;
    const ty = y + 40 + Math.floor(i / 4) * 62;
    const tw = 64;
    const th = 56;
    const done = n >= d.n * 5;
    const open = n >= (d.n - 1) * 5;
    const here = open && !done;
    const is = ISLANDS[i];
    g.save();
    chamfer(g, tx, ty, tw, th, 6);
    g.fillStyle = '#0a1230';
    g.fill();
    g.clip();
    const pic = islandPicture(is, open);
    const sc = (tw * 0.92) / (is.rx * 2);
    g.drawImage(pic.img, tx + tw / 2 - pic.ox * sc, ty + th * 0.62 - pic.oy * sc, pic.img.width * sc, pic.img.height * sc);
    if (!open) {
      g.fillStyle = 'rgba(6,8,24,0.45)';
      g.fillRect(tx, ty, tw, th);
    }
    g.restore();
    g.save();
    chamfer(g, tx, ty, tw, th, 6);
    neon(g, here ? C.gold : open ? d.n === 8 ? EL.time.line : EL[d.el].line : '#3a4466', here ? 2.5 : 1.5, here ? 14 : 6);
    g.restore();
    if (done) check(g, tx + tw / 2, ty + th / 2, 15);
    else if (!open) lock(g, tx + tw - 13, ty + th - 13, 8, '#c0c8e8');
    else {
      chamfer(g, tx + tw / 2 - 18, ty + th - 20, 36, 17, 4);
      g.fillStyle = 'rgba(4,8,20,0.85)';
      g.fill();
      text(g, `${Math.max(0, n - (d.n - 1) * 5)}/5`, tx + tw / 2, ty + th - 11, { size: 13, align: 'center', weight: 800, col: '#ffe9a8' });
    }
    region(tx, ty, tw, th, () => select(Math.min((d.n - 1) * 5 + Math.max(0, Math.min(4, n - (d.n - 1) * 5)), d.n * 5 - 1)));
  });
  void t;
}
function drawCard(g: G, t: number): void {
  const c = champ(ui.sel);
  const el = elementOf(c, profile.hero);
  const d = districtOf(c.index);
  g.fillStyle = 'rgba(2,4,14,0.72)';
  g.fillRect(0, 0, W, H);
  region(0, 0, W, H, () => undefined);
  const x = 238;
  const y = 120;
  const w = 900;
  const h = 520;
  panel(g, x, y, w, h, { col: c.index === 40 ? '#b45cff' : EL[el].line, cut: 18, brackets: true });
  // left: the champion
  const feet = y + 430;
  const { pose, face } = stillPose(el, 'taunt', t);
  g.save();
  g.beginPath();
  g.rect(x + 4, y + 4, 372, h - 8);
  g.clip();
  heroShadow(g, x + 180, feet, 0.9, 0.45);
  drawHero(g, el, { pose, face, x: x + 180, feet, scale: 1.15, facing: 1, t, aura: c.boss ? 1 : 0.6 });
  g.restore();
  text(g, d ? `${d.name.toUpperCase()}  ·  CHAMPION ${(c.index % 5) + 1} OF 5` : 'THE SUMMIT  ·  FINAL FIGHT', x + 380, y + 44, { size: 18, weight: 800, col: '#9fd8ff' });
  text(g, c.name, x + 380, y + 88, { size: 48, weight: 900, col: c.boss ? goldGrad(g, y + 66, y + 110) : C.white, max: 490 });
  text(g, c.role, x + 380, y + 126, { size: 22, weight: 700, col: '#cfe4ff' });
  elementCoin(g, el, x + 394, y + 166, 15);
  text(g, `${elName(el)}  ·  Lv ${c.level}${c.boss ? '  ·  BOSS' : ''}`, x + 418, y + 167, { size: 22, weight: 800, col: '#ffe9a8' });
  if (c.el === null) text(g, `Null fights as ${elName(el)}, an element that beats your ${elName(profile.hero)}.`, x + 380, y + 198, { size: 17, col: '#d9a6ff', max: 500 });
  text(g, `"${c.intro[0]}"`, x + 380, y + 228, { size: 21, italic: true, max: 500 });
  text(g, `"${c.intro[1]}"`, x + 380, y + 256, { size: 21, italic: true, max: 500 });
  // rewards
  const r = rewardFor(c, cleared());
  text(g, r.xp ? 'FIRST WIN REWARD' : 'REMATCH: MATCH REWARD ONLY', x + 380, y + 298, { size: 17, weight: 800, col: '#9fd8ff' });
  if (r.xp) {
    rewardRow(g, c, x + 384, y + 330, t, true);
    if (r.chest) {
      chestIcon(g, r.chest, x + 404, y + 376, 16);
      text(g, `${CHEST_NAMES[r.chest.tier]}`, x + 432, y + 366, { size: 19, weight: 800, col: CHEST_COLS[r.chest.tier] });
      const title = c.index === 40 ? 'the title of the ending you choose' : `the title "${r.chest.title}"`;
      text(g, `${r.chest.coins.toLocaleString('en-US')} coins, ${r.chest.cosmetic.name} and ${title} (fixed, shown before you fight)`, x + 432, y + 390, { size: 14, col: '#cfe4ff', max: 440 });
    }
  }
  text(g, `Your hero: ${NAMES[profile.hero]} (${elName(profile.hero)}) - Lv ${lvOf(profile.hero)}`, x + 380, y + 424, { size: 17, weight: 700, col: '#ffe9a8' });
  cyanButton(g, x + 380, y + h - 64, 170, 50, 'BACK', { size: 24, act: () => (ui.card = false) });
  goldButton(g, x + 570, y + h - 72, 300, 64, 'FIGHT!', { size: 38, t, act: fight });
}
function drawStory(g: G, t: number): void {
  const s = ui.story!;
  g.fillStyle = 'rgba(2,4,14,0.78)';
  g.fillRect(0, 0, W, H);
  region(0, 0, W, H, () => undefined);
  panel(g, 288, 170, 800, 420, { col: C.gold, cut: 18, brackets: true });
  text(g, s.title.toUpperCase(), W / 2, 220, { size: 34, align: 'center', weight: 900, col: goldGrad(g, 200, 240) });
  let tx = 340;
  {
    const el = s.who ? elementOf(s.who, profile.hero) : profile.hero;
    const { pose, face } = stillPose(el, 'victory', t);
    drawHero(g, el, { pose, face, x: 395, feet: 500, scale: 0.55, facing: 1, t, aura: 0.15 });
    tx = 500;
  }
  for (let k = 0; k <= s.i && k < s.lines.length; k++) text(g, s.lines[k], tx, 280 + k * 44, { size: 21, max: 1040 - tx, col: k === s.i ? C.white : '#9fb8d8' });
  const last = s.i >= s.lines.length - 1;
  const next = () => {
    if (!last) s.i++;
    else {
      ui.story = null;
      s.done?.();
    }
  };
  cyanButton(g, 330, 520, 150, 48, 'SKIP', { size: 22, act: () => ((ui.story = null), s.done?.()) });
  goldButton(g, 788, 512, 260, 62, last ? 'CONTINUE' : 'NEXT', { size: 30, t, act: next });
}
function drawEnding(g: G, t: number): void {
  g.fillStyle = 'rgba(2,4,14,0.8)';
  g.fillRect(0, 0, W, H);
  region(0, 0, W, H, () => undefined);
  panel(g, 288, 180, 800, 400, { col: '#b45cff', cut: 18, brackets: true });
  text(g, 'NULL IS BEATEN', W / 2, 236, { size: 44, align: 'center', weight: 900, col: goldGrad(g, 212, 260) });
  text(g, 'The crowd goes silent. Null holds out the crown.', W / 2, 296, { size: 22, align: 'center' });
  text(g, 'What do you do?', W / 2, 336, { size: 22, align: 'center', col: '#cfe4ff' });
  const pick = (e: Ending) => () => {
    chooseEnding(e);
    ui.ending = false;
    story(e === 'crown' ? 'The crown' : 'The rematch', [...ENDINGS[e].lines, `New title: ${ENDINGS[e].title}`]);
  };
  goldButton(g, 340, 420, 330, 80, ENDINGS.crown.button.toUpperCase(), { size: 28, t, sub: ENDINGS.crown.title, act: pick('crown') });
  goldButton(g, 706, 420, 330, 80, ENDINGS.rival.button.toUpperCase(), { size: 28, t: t + 40, sub: ENDINGS.rival.title, act: pick('rival') });
}

const mapPage: Page = {
  title: 'Champion Road',
  heroes: () => {
    const n = Math.min(cleared(), TOTAL - 1);
    return [profile.hero, elementOf(champ(n), profile.hero), elementOf(champ(ui.sel), profile.hero)];
  },
  enter() {
    repair();
    ui.card = false;
    ui.ending = false;
    select(Math.min(cleared(), TOTAL - 1));
    if (!road.seen.includes('premise')) {
      road.seen.push('premise');
      localStorage.setItem('ek.road', JSON.stringify(road));
      story('The Grand Circuit', PREMISE);
    }
    if (afterResult) {
      const o = afterResult;
      afterResult = null;
      if (o.district) story(`${o.district.name} cleared`, [o.district.cleared, `New title: ${o.district.champions[4].chest!.title}`]);
      if (o.final && !road.ending) ui.ending = true;
    }
  },
  key(e) {
    if (e.code === 'Escape') {
      if (ui.story) ui.story = null;
      else if (ui.card) ui.card = false;
      else if (!ui.ending) nav.go('lobby');
      return;
    }
    if (ui.story || ui.ending) return;
    if (e.code === 'Enter' || e.code === 'Space') ui.card ? fight() : battle();
    else if (!ui.card && (e.code === 'ArrowRight' || e.code === 'ArrowUp' || e.code === 'KeyD')) select(ui.sel + 1);
    else if (!ui.card && (e.code === 'ArrowLeft' || e.code === 'ArrowDown' || e.code === 'KeyA')) select(ui.sel - 1);
  },
  draw(g, t) {
    g.drawImage(background(), 0, 0);
    traffic(g, t);
    drawRoads(g, t);
    const n = cleared();
    ISLANDS.forEach((is, d) => {
      const open = n >= d * 5;
      drawIsland(g, is, open, t);
    });
    ISLANDS.forEach((is, d) => {
      const done = d < 8 ? n >= (d + 1) * 5 : n >= TOTAL;
      const open = n >= d * 5;
      districtLabel(g, is, d < 8 ? DISTRICTS[d].name : SUMMIT.name, done ? 'done' : open ? 'open' : 'locked', bobOf(is, t));
    });
    drawStartLabel(g);
    ui.hoverStop = -1;
    for (let i = 0; i < TOTAL; i++) if (i !== n) drawStop(g, i, t);
    if (n < TOTAL) drawStop(g, n, t);
    if (ui.hoverStop >= 0 && !ui.card) {
      const c = champ(ui.hoverStop);
      const p = STOPS[ui.hoverStop];
      const label = `${c.name} - Lv ${c.level}`;
      g.font = '800 15px Bahnschrift, sans-serif';
      const w = g.measureText(label).width + 20;
      chamfer(g, p.x - w / 2, p.y + 22, w, 24, 6);
      g.fillStyle = 'rgba(4,10,26,0.92)';
      g.fill();
      text(g, label, p.x, p.y + 35, { size: 15, align: 'center', weight: 800 });
    }
    drawTop(g, t);
    drawDistricts(g, t);
    drawInfo(g, t);
    drawBattle(g, t);
    if (ui.card) drawCard(g, t);
    if (ui.ending) drawEnding(g, t);
    if (ui.story) drawStory(g, t);
  },
};

// ---------------------------------------------------------------- result after a road fight (in place of the victory picture)
let outcome: Outcome | null = null;
let afterResult: Outcome | null = null;
let resT = 0;
const resultPage: Page = {
  title: 'Champion Road result',
  heroes: () => [nav.match.p1, nav.match.p2],
  enter() {
    resT = 0;
    outcome = settle(nav.result?.winner ?? 2);
  },
  step() {
    resT++;
  },
  key(e) {
    if (e.code === 'Escape' || e.code === 'Enter') toMap();
  },
  draw(g, t) {
    g.drawImage(background(), 0, 0);
    g.fillStyle = 'rgba(2,4,14,0.55)';
    g.fillRect(0, 0, W, H);
    const o = outcome;
    if (!o) {
      text(g, 'No road fight to report.', W / 2, H / 2, { size: 28, align: 'center' });
      goldButton(g, W / 2 - 150, H / 2 + 40, 300, 70, 'MAP', { size: 32, t, act: toMap });
      return;
    }
    const c = o.champion;
    const el = elementOf(c, nav.match.p1);
    const res = nav.result;
    panel(g, 150, 70, 1076, 630, { col: o.won ? C.gold : C.red, cut: 18, brackets: true });
    // the two heroes
    const { pose: pp, face: pf } = stillPose(nav.match.p1, o.won ? 'victory' : 'idle', t);
    heroShadow(g, 300, 560, 1, 0.45);
    drawHero(g, nav.match.p1, { pose: pp, face: pf, x: 300, feet: 560, scale: 1.2, facing: 1, t, aura: o.won ? 0.25 : 0.1 });
    const { pose: cp, face: cf } = stillPose(el, o.won ? 'idle' : 'taunt', t + 30);
    heroShadow(g, 1080, 560, 0.8, 0.45);
    drawHero(g, el, { pose: cp, face: cf, x: 1080, feet: 560, scale: 0.95, facing: -1, t, aura: o.won ? 0.1 : 0.9 });
    const head = o.won ? (o.final ? 'NULL IS BEATEN!' : o.district ? 'DISTRICT CLEARED!' : 'CHAMPION BEATEN!') : 'DEFEATED';
    text(g, head, W / 2, 128, { size: 54, align: 'center', weight: 900, col: o.won ? goldGrad(g, 100, 156) : '#ff7a8a', stroke: '#1a0a04', sw: 6 });
    text(g, `${c.name}, ${c.role}`, W / 2, 178, { size: 24, align: 'center', weight: 800, col: '#cfe4ff' });
    text(g, `"${o.won ? c.outro : c.taunt}"`, W / 2, 216, { size: 22, align: 'center', italic: true, max: 600 });
    // rewards
    let y = 270;
    const row = (icon: (x: number, y: number) => void, label: string, col = '#ffe9a8') => {
      icon(W / 2 - 220, y);
      text(g, label, W / 2 - 190, y + 1, { size: 22, weight: 800, col, max: 440 });
      y += 40;
    };
    if (res) {
      text(g, 'MATCH REWARD', W / 2 - 240, y, { size: 16, weight: 800, col: '#9fd8ff' });
      y += 30;
      row((x, yy) => coin(g, x, yy, 13), `+${res.coins.toLocaleString('en-US')} coins   +${res.xp.toLocaleString('en-US')} XP`);
    }
    if (o.won && o.bonus.xp) {
      text(g, 'FIRST WIN BONUS', W / 2 - 240, y, { size: 16, weight: 800, col: '#9fd8ff' });
      y += 30;
      row((x, yy) => xpStar(g, x, yy, 13), `+${(o.bonus.coins - (o.bonus.chest?.coins ?? 0)).toLocaleString('en-US')} coins   +${o.bonus.xp.toLocaleString('en-US')} XP`);
      if (o.bonus.chest) {
        const ch = o.bonus.chest;
        const open = Math.min(1, Math.max(0, (resT - 40) / 30));
        chestIcon(g, ch, W / 2 - 205, y + 22, 22, open);
        text(g, CHEST_NAMES[ch.tier].toUpperCase(), W / 2 - 165, y + 6, { size: 22, weight: 900, col: CHEST_COLS[ch.tier] });
        if (open >= 1) {
          coin(g, W / 2 - 155, y + 40, 11);
          text(g, `+${ch.coins.toLocaleString('en-US')}`, W / 2 - 138, y + 41, { size: 18, weight: 800, col: '#ffe9a8' });
          cosmeticIcon(g, ch.cosmetic, W / 2 - 40, y + 40, 14, t);
          text(g, ch.cosmetic.name, W / 2 - 18, y + 41, { size: 18, weight: 800, col: '#ffe9a8' });
          if (c.index < 40) text(g, `Title: ${ch.title}`, W / 2 + 140, y + 41, { size: 18, weight: 800, col: C.gold, max: 200 });
        } else text(g, 'opening...', W / 2 - 155, y + 40, { size: 18, col: '#cfe4ff' });
        y += 80;
      }
    } else if (o.won) text(g, 'Rematch win: no first-win bonus.', W / 2, y + 10, { size: 18, align: 'center', col: '#9fb8d8' });
    else {
      text(g, `${c.name} is Lv ${c.level}. Your ${NAMES[nav.match.p1]} is Lv ${lvOf(nav.match.p1)}.`, W / 2, y + 10, { size: 19, align: 'center', col: '#cfe4ff' });
      text(g, 'Every fight gives XP, so try again, or level up in other modes first.', W / 2, y + 40, { size: 18, align: 'center', col: '#9fb8d8' });
    }
    if (res?.levelUp || o.levelUp) text(g, `LEVEL UP!  Player level ${profile.level}`, W / 2, 610, { size: 24, align: 'center', weight: 900, col: C.green, glow: C.green, blur: 10 });
    if (!o.won) cyanButton(g, W / 2 - 250, 630, 220, 58, 'RETRY', { size: 28, act: retry });
    goldButton(g, o.won ? W / 2 - 150 : W / 2 + 10, 624, 300, 70, o.won ? 'CONTINUE' : 'MAP', { size: 32, t, act: toMap });
  },
};
function toMap(): void {
  if (outcome?.won) afterResult = outcome;
  outcome = null;
  nav.go('road');
}
function retry(): void {
  const c = outcome?.champion;
  outcome = null;
  if (!c) return nav.go('road');
  ui.sel = c.index;
  fight();
}

// ---------------------------------------------------------------- install into the screens
/** registers the map as pages.road and shows the road result instead of the victory picture after road fights */
export function installRoad(): void {
  pages.road = mapPage;
  const victory = pages.victory;
  const mine = () => !!road.pending && nav.result?.mode === 'road';
  pages.victory = {
    title: victory.title,
    heroes: () => (mine() ? resultPage.heroes!() : victory.heroes?.() ?? []),
    load: () => (mine() ? Promise.resolve() : victory.load?.() ?? Promise.resolve()),
    enter: () => (mine() ? resultPage.enter!() : victory.enter?.()),
    leave: (n) => victory.leave?.(n),
    step: () => (outcome ? resultPage.step!() : victory.step?.()),
    draw: (g, t) => (outcome || mine() ? resultPage.draw(g, t) : victory.draw(g, t)),
    key: (e) => (outcome ? resultPage.key!(e) : victory.key ? victory.key(e) : e.code === 'Escape' && nav.go('lobby')),
  };
  // a road fight left without a result (page reloaded mid-fight) gives the beaten count back
  repair();
  const w = window as unknown as Record<string, unknown>;
  w.__road = { ui, road, STOPS, select, nullElement, NULL };
}
