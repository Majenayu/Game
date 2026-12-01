/**
 * Victory, Level Up, Pause and Settings on the owner's pictures (gemini/extra/victory-screen.png,
 * level-up-popup.png, pause-menu.png), with the real values painted over them: the player's own hero, name, levels,
 * XP, coins, rank and streak, the real stat gains of the hero that levelled up, and settings that show their state.
 * The level-up picture's "new skill" panel is covered (skills are not unlocked by level).
 * Replaces the plain picture pages of refs.ts; road and ranked results wrap pages.victory on top of this.
 */
import { elementCoin } from './art';
import { CLASSES, NAMES, heroStats } from './heroes';
import { icon, loadIcons } from './icons';
import { inpaint, label, stand, topBar, veil } from './lobby';
import { myHeroes, nav, pages, type Page } from './nav';
import { S, drawPicture, drawSpots, drawToast, go, loadRef, resumeFlags, say, topRight, type Spot } from './refs';
import { heroXpFrac, heroXpText, lastLevelUp, profile, questsToClaim, save, tierOf, todaysQuests, xpNeed } from './save';
import { C, H, W, bar, chamfer, input, neon, text, type G } from './ui';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const heroLv = () => profile.heroLv[profile.hero] ?? 1;

// ---------------------------------------------------------------- Victory (victory-screen.png)
function rewardTile(g: G, x: number, y: number, name: Parameters<typeof icon>[1], cap: string, col: string, dim = false): void {
  chamfer(g, x + 5, y + 5, 72, 72, 8);
  g.fillStyle = 'rgba(8,16,36,0.96)';
  g.fill();
  icon(g, name, x + 41, y + 34, 44, dim ? 0.4 : 1);
  text(g, cap, x + 41, y + 68, { size: 14, align: 'center', weight: 800, col, max: 70, stroke: '#02060f', sw: 3 });
}
const victorySpots = (): Spot[] => [
  S(748, 619, 340, 104, () => nav.go(nav.result?.score !== undefined ? 'zombie' : 'versus')),
  S(1111, 619, 225, 104, () => nav.go(nav.result?.levelUp ? 'levelup' : 'lobby')),
  ...(nav.result?.levelUp ? [S(1190, 196, 128, 100, go('levelup'))] : []),
  ...topRight(),
];
pages.victory = {
  title: 'Result',
  heroes: () => [profile.hero],
  load: () => Promise.all([loadRef('victory-screen'), loadIcons()]).then(() => undefined),
  key: (e) => (e.code === 'Escape' || e.code === 'Enter' ? nav.go(nav.result?.levelUp ? 'levelup' : 'lobby') : undefined),
  draw(g, t) {
    const P = 'victory-screen';
    const r = nav.result ?? { winner: 1, mode: 'quick', xp: 0, coins: 0, levelUp: false };
    const won = r.winner === (nav.match.net?.side ?? 1);
    drawPicture(g, P);
    // banner
    if (!won || r.score !== undefined) {
      inpaint(g, P, 212, 108, 348, 86);
      text(g, r.score !== undefined ? `WAVE ${r.wave ?? 1}` : 'DEFEAT', 384, 152, { size: 76, align: 'center', weight: 900, col: '#ff8a7a', stroke: '#3a0a08', sw: 6, glow: '#ff3b2a', blur: 18, spacing: 2 });
    }
    // the player's hero on the podium, in place of the painted one
    if (profile.hero !== 'fire') veil(g, P, 360, 372, 185, 228);
    stand(g, profile.hero, 362, 584, 0.92, t, won ? 'victory' : 'idle');
    label(g, P, 300, 613, 166, 31, 306, 642, `${profile.name || NAMES[profile.hero]} - Lv ${heroLv()}`, { size: 22, max: 160 });
    elementCoin(g, profile.hero, 272, 628, 19);
    // hero XP of the heroes that fought (they are the only ones that earn it)
    if (r.score === undefined) {
      myHeroes(nav.match).forEach((el, i) => {
        const y = 660 + i * 26;
        elementCoin(g, el, 262, y + 4, 10);
        bar(g, 278, y, 150, 9, heroXpFrac(el), ['#1aa86a', '#7affb0'], { back: '#0a1430' });
        text(g, `Lv ${profile.heroLv[el] ?? 1}`, 436, y + 5, { size: 15, weight: 800, col: '#ffe08a', stroke: '#02060f', sw: 3 });
      });
    }
    // XP, level up, coins
    inpaint(g, P, 1040, 204, 142, 34);
    text(g, `+${fmt(r.xp)} XP`, 1178, 221, { size: 26, align: 'right', col: '#ffe9a8', weight: 800, stroke: '#2a1400', sw: 3 });
    bar(g, 858, 251, 316, 28, profile.xp / xpNeed(profile.level), ['#ff7a1a', '#ffd24a'], { back: '#120a18', skew: 6 });
    text(g, `Lv ${profile.level} · ${fmt(profile.xp)} / ${fmt(xpNeed(profile.level))}`, 1016, 266, { size: 16, align: 'center', weight: 800, col: '#ffffff', stroke: '#3a1a00', sw: 3 });
    if (!r.levelUp) {
      // no level up: the badge shows the current level instead
      inpaint(g, P, 1196, 200, 116, 90);
      text(g, 'LEVEL', 1254, 226, { size: 30, align: 'center', weight: 900, col: '#ffe27a', stroke: '#5a2a00', sw: 4 });
      text(g, String(profile.level), 1254, 266, { size: 44, align: 'center', weight: 900, col: '#ffe27a', stroke: '#5a2a00', sw: 5 });
    }
    label(g, P, 1062, 344, 116, 40, 1058, 364, `+${fmt(r.coins)}`, { size: 34, align: 'right', col: '#ffe9a8', weight: 800 });
    // rewards: what this fight really gave
    rewardTile(g, 795, 463, 'xp', `+${fmt(r.xp)}`, '#7fe9ff');
    rewardTile(g, 893, 463, 'coin', `+${fmt(r.coins)}`, '#ffe08a');
    if (r.rp !== undefined) rewardTile(g, 991, 463, tierOf(profile.rp).tier, `${r.rp >= 0 ? '+' : ''}${r.rp} RP`, r.rp >= 0 ? '#aaffbb' : '#ffb0a0');
    else if (r.score !== undefined) rewardTile(g, 991, 463, 'fireball', `Wave ${r.wave ?? 1}`, '#ffd0a0');
    else rewardTile(g, 991, 463, 'fireball', `Streak ${profile.streak}`, '#ffd0a0', profile.streak === 0);
    const qs = todaysQuests();
    const done = qs.filter((q) => profile.qDone.includes(q.id)).length + questsToClaim();
    rewardTile(g, 1089, 463, 'chest', `Quests ${done}/${qs.length}`, '#e8c8ff', done === 0);
    topBar(g, P, { xp: [104, 29, 170, 24], rank: [345, 27, 100, 26], streak: [958, 22, 134, 28], coins: [1168, 22, 100, 28] });
    drawSpots(g, victorySpots());
    drawToast(g);
  },
};

// ---------------------------------------------------------------- Level Up (level-up-popup.png)
/** the picture's three stat rows show the hero's real gains: Might (sword), Vitality (heart), Spirit (energy) */
const LV_STATS: Array<[number, string]> = [
  [1, 'MIGHT'],
  [0, 'VITALITY'],
  [2, 'SPIRIT'],
];
/** which hero of the last level-up is shown (CONTINUE steps through them) */
let luAt = 0;
function luNext(): void {
  if (luAt < lastLevelUp.heroes.length - 1) luAt++;
  else nav.go(nav.afterLevelUp);
}
pages.levelup = {
  title: 'Level Up',
  heroes: () => [profile.hero, ...lastLevelUp.heroes.map((h) => h.hero)],
  load: () => Promise.all([loadRef('level-up-popup'), loadIcons()]).then(() => undefined),
  enter() {
    luAt = 0;
    lastLevelUp.pending = false;
  },
  key: (e) => (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space' ? luNext() : undefined),
  draw(g, t) {
    const P = 'level-up-popup';
    const list = lastLevelUp.heroes;
    const cur = list[Math.min(luAt, list.length - 1)];
    const el = cur?.hero ?? profile.hero;
    const playerUp = lastLevelUp.to > lastLevelUp.from;
    drawPicture(g, P);
    // the hero that grew, in place of the painted one
    if (el !== 'fire') veil(g, P, 335, 360, 215, 250);
    stand(g, el, 335, 578, 1.18, t, 'victory');
    // the badge: the hero's new level (or the player's, when only the player levelled up)
    inpaint(g, P, 793, 480, 72, 46);
    text(g, String(cur ? cur.to : profile.level), 829, 504, { size: 46, align: 'center', weight: 900, col: '#ffe9a8', stroke: '#3a2a10', sw: 5 });
    if (playerUp) text(g, `PLAYER LEVEL ${lastLevelUp.from} → ${lastLevelUp.to}`, 829, 600, { size: 20, align: 'center', weight: 800, col: '#ffe08a', stroke: '#02060f', sw: 4 });
    // no skill is unlocked by levelling up: the panel is covered
    inpaint(g, P, 1052, 100, 298, 340);
    if (cur) {
      // real stat gains of that hero (class included)
      const cls = profile.cls?.[el] ?? CLASSES[el];
      const before = heroStats(el, cur.from, cls);
      const after = heroStats(el, cur.to, cls);
      LV_STATS.forEach(([i, name], row) => {
        const y = 527 + row * 57.5;
        label(g, P, 1108, y - 13, 128, 26, 1240, y, `${name} ${after[i]}`, { size: 18, weight: 800, col: '#dff4ff' });
        label(g, P, 1238, y - 13, 56, 26, 1236, y - 16, `+${after[i] - before[i]}`, { size: 20, align: 'right', weight: 800, col: '#aaff7a' });
        bar(g, 1111, y + 17, 182, 12, Math.min(1, after[i] / 150), row === 0 ? ['#d8901a', '#ffd24a'] : ['#1a9fd0', '#3fe6ff'], { back: '#0a1430' });
      });
      text(g, `${NAMES[el]}  Lv ${cur.from} → ${cur.to}`, 1200, 412, { size: 22, align: 'center', weight: 800, col: '#9fd8ff', stroke: '#02060f', sw: 3 });
      // the hero's XP toward the next level, after this match
      bar(g, 1110, 427, 180, 10, heroXpFrac(el), ['#1aa86a', '#7affb0'], { back: '#0a1430' });
      text(g, `HERO XP  ${heroXpText(el)}`, 1200, 447, { size: 14, align: 'center', weight: 800, col: '#bff5d8', stroke: '#02060f', sw: 3 });
      if (list.length > 1) text(g, `HERO ${luAt + 1} OF ${list.length}`, 1200, 388, { size: 16, align: 'center', weight: 800, col: '#ffd24a', stroke: '#02060f', sw: 3 });
    } else {
      // only the player levelled up (a quest or the Daily Streak): no hero fought, so no hero stats changed
      inpaint(g, P, 1056, 456, 292, 246);
      text(g, 'HEROES GROW', 1200, 540, { size: 26, align: 'center', weight: 900, col: '#9fd8ff', stroke: '#02060f', sw: 3 });
      text(g, 'when they fight in a match', 1200, 576, { size: 18, align: 'center', weight: 700, col: '#cfe4ff' });
    }
    topBar(g, P, { xp: [104, 29, 170, 24], streak: [958, 22, 134, 28], coins: [1168, 22, 100, 28] });
    drawSpots(g, [S(694, 629, 269, 66, luNext), S(0, 0, W, H, luNext)]);
    drawToast(g);
  },
};

// ---------------------------------------------------------------- Pause and Settings (pause-menu.png)
let view: 'settings' | 'controls' = 'settings';
const KEYS: Array<[string, string, string]> = [
  ['Move', 'A  D', '← →'],
  ['Jump', 'W / Space', '↑'],
  ['Guard', 'S', '↓'],
  ['Attack', 'J', 'Num1 / ,'],
  ['Heavy', 'K', 'Num2 / .'],
  ['Dash', 'L', 'Num3 / /'],
  ['Powers', 'U  I  O', 'Num4 5 6'],
  ['Ultimate', 'P', 'Num0'],
  ['Tag swap', 'Q', "Num7 / '"],
  ['Pause', 'Esc', 'Esc'],
];
const inFight = (menu: boolean) => !menu && (nav.back === 'fight' || nav.back === 'zombie') && !!nav.snapshot;
function resume(menu: boolean): void {
  const back = menu || nav.back === 'pause' || nav.back === 'settings' ? (menu ? nav.back : 'lobby') : nav.back;
  if (back === 'fight') resumeFlags.fight = true;
  if (back === 'zombie') resumeFlags.zombie = true;
  view = 'settings';
  nav.go(back === 'settings' || back === 'pause' ? 'lobby' : back);
}
/** starts the paused match again from round 1 (nothing is paid or counted for the match that was left) */
function restart(): void {
  if (nav.match.net) return say('An online match cannot be restarted');
  view = 'settings';
  resumeFlags.fight = false;
  resumeFlags.zombie = false;
  nav.go(nav.back === 'zombie' ? 'zombie' : 'fight');
}
function quit(): void {
  view = 'settings';
  nav.go('lobby');
}
const setVol = (k: 'music' | 'sfx', x: number) => {
  profile[k] = Math.round(Math.max(0, Math.min(1, (x - 906) / 334)) * 20) / 20;
  save();
};
const pauseSpots = (menu: boolean): Spot[] => [
  S(213, 288, 306, 81, () => resume(menu)),
  // CONTROLS opens the key table and closes it again (the settings stay on the right otherwise)
  S(215, 390, 304, 70, () => (view = view === 'controls' ? 'settings' : 'controls'), { on: () => view === 'controls' }),
  // in a match the third button restarts it; from the lobby gear it is SETTINGS
  inFight(menu) ? S(215, 485, 304, 72, restart) : S(215, 485, 304, 72, () => (view = 'settings'), { on: () => view === 'settings' }),
  S(215, 582, 304, 71, quit),
  ...(view === 'settings'
    ? [
        S(900, 316, 346, 34, () => setVol('music', input.mx)),
        S(900, 364, 346, 34, () => setVol('sfx', input.mx)),
        ...(['high', 'medium', 'low'] as const).map((q, i) => S(903 + i * 117, 468, 108, 39, () => ((profile.graphics = q), save()))),
        S(1142, 582, 100, 31, () => ((profile.reduced = !profile.reduced), save())),
        S(1142, 629, 100, 30, () => ((profile.shake = !profile.shake), save())),
        S(1142, 673, 100, 32, () => ((profile.colorblind = !profile.colorblind), save())),
      ]
    : []),
];
function slider(g: G, y: number, v: number): void {
  chamfer(g, 905, y, 336, 24, 6);
  g.fillStyle = '#0a1028';
  g.fill();
  neon(g, 'rgba(90,200,240,0.85)', 1.5, 6);
  const n = 14;
  const sw = (326 - (n - 1) * 3) / n;
  for (let i = 0; i < n; i++) {
    const x = 910 + i * (sw + 3);
    const on = (i + 0.5) / n <= v;
    const k = i / (n - 1);
    g.fillStyle = on ? `rgb(${Math.round(230 - k * 150)},${Math.round(70 + k * 120)},${Math.round(220 + k * 20)})` : 'rgba(60,80,120,0.35)';
    g.fillRect(x, y + 5, sw, 14);
  }
  const kx = 910 + v * 326;
  chamfer(g, kx - 7, y - 4, 14, 32, 4);
  g.fillStyle = '#c8fbff';
  g.fill();
  neon(g, C.cyan, 2, 10);
}
function option(g: G, x: number, y: number, w: number, h: number, s: string, on: boolean): void {
  chamfer(g, x, y, w, h, 7);
  if (on) {
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#ffe27a');
    gr.addColorStop(1, '#d89a1a');
    g.fillStyle = gr;
  } else g.fillStyle = 'rgba(10,30,52,0.96)';
  g.fill();
  neon(g, on ? '#ffd24a' : 'rgba(90,200,240,0.8)', 1.5, on ? 12 : 4);
  text(g, s, x + w / 2, y + h / 2 + 1, { size: 20, align: 'center', weight: 800, col: on ? '#2a1400' : '#cfefff' });
}
function toggle(g: G, x: number, y: number, on: boolean): void {
  chamfer(g, x, y, 100, 30, 8);
  g.fillStyle = on ? 'rgba(20,120,150,0.95)' : 'rgba(70,16,24,0.95)';
  g.fill();
  neon(g, on ? C.cyan : '#ff6a6a', 1.5, 6);
  chamfer(g, on ? x + 54 : x + 6, y + 5, 40, 20, 5);
  g.fillStyle = on ? '#6ff4ff' : '#9a6a70';
  g.fill();
  text(g, on ? 'ON' : 'OFF', on ? x + 28 : x + 72, y + 16, { size: 14, align: 'center', weight: 800, col: on ? '#dffbff' : '#ffc0c0' });
}
function pausePage(menu: boolean): Page {
  return {
    title: menu ? 'Settings' : 'Paused',
    load: () => loadRef('pause-menu').then(() => undefined),
    enter: () => (view = 'settings'),
    key: (e) => {
      if (e.code === 'Escape') resume(menu);
    },
    draw(g) {
      const P = 'pause-menu';
      drawPicture(g, P);
      const fight = inFight(menu);
      // the top bar: the real paused fight's HUD, or nothing outside a fight
      if (fight && nav.snapshot) g.drawImage(nav.snapshot, 0, 0, nav.snapshot.width, (nav.snapshot.height * 64) / H, 0, 0, W, 64);
      else {
        const gr = g.createLinearGradient(0, 0, 0, 72);
        gr.addColorStop(0, 'rgba(6,10,28,1)');
        gr.addColorStop(0.75, 'rgba(6,10,28,0.92)');
        gr.addColorStop(1, 'rgba(6,10,28,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, W, 72);
      }
      if (!fight) {
        inpaint(g, P, 412, 60, 552, 82);
        text(g, 'SETTINGS', 688, 100, { size: 70, align: 'center', weight: 900, col: '#c8fbff', glow: C.cyan, blur: 18, spacing: 2 });
        inpaint(g, P, 262, 306, 210, 48);
        text(g, 'BACK', 367, 331, { size: 40, align: 'center', weight: 900, col: '#ffe08a', stroke: '#3a2400', sw: 4 });
        inpaint(g, P, 244, 596, 246, 50);
        text(g, 'LOBBY', 367, 622, { size: 40, align: 'center', weight: 900, col: '#ffb0a8', stroke: '#3a0a08', sw: 4 });
      }
      if (fight) {
        inpaint(g, P, 262, 498, 210, 48);
        text(g, 'RESTART', 367, 523, { size: 40, align: 'center', weight: 900, col: '#c8fbff', stroke: '#02202a', sw: 4 });
      }
      if (view === 'settings') {
        // cover the painted knobs and the painted selected option before drawing the live ones
        inpaint(g, P, 898, 310, 352, 88);
        inpaint(g, P, 898, 460, 352, 56);
        slider(g, 322, profile.music);
        slider(g, 370, profile.sfx);
        (['high', 'medium', 'low'] as const).forEach((q, i) => option(g, 903 + i * 117, 468, 108, 39, q.toUpperCase(), profile.graphics === q));
        toggle(g, 1142, 583, profile.reduced);
        toggle(g, 1142, 629, profile.shake);
        toggle(g, 1142, 674, profile.colorblind);
      } else {
        // the controls, over the settings panel
        chamfer(g, 738, 196, 532, 520, 12);
        g.fillStyle = 'rgba(6,16,34,0.97)';
        g.fill();
        text(g, 'CONTROLS', 1004, 232, { size: 44, align: 'center', weight: 900, col: '#c8fbff', glow: C.cyan, blur: 12 });
        text(g, 'PLAYER 1', 1010, 280, { size: 18, align: 'center', weight: 800, col: '#ffd24a' });
        text(g, 'PLAYER 2', 1170, 280, { size: 18, align: 'center', weight: 800, col: '#ff8ad8' });
        KEYS.forEach(([what, a, b], i) => {
          const y = 318 + i * 38;
          g.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(63,230,255,0.06)';
          g.fillRect(758, y - 17, 492, 34);
          text(g, what.toUpperCase(), 772, y, { size: 19, weight: 800, col: '#dff4ff' });
          text(g, a, 1010, y, { size: 19, align: 'center', weight: 700, col: '#ffe9a8' });
          text(g, b, 1170, y, { size: 19, align: 'center', weight: 700, col: '#ffd0f0' });
        });
        text(g, 'Phones: tap the swap chip to tag in your partner', 1004, 702, { size: 15, align: 'center', col: '#9fb8d8' });
      }
      drawSpots(g, pauseSpots(menu));
      drawToast(g);
    },
  };
}
pages.pause = pausePage(false);
pages.settings = pausePage(true);
