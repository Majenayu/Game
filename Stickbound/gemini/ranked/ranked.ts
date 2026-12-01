/**
 * The Rank Ladder, drawn in code after the owner's picture (gemini/extra/rank-ladder.png): the six tiers on a
 * glowing rail with the player's tier, rating and division progress; the season leaderboard (online players, the
 * player, and AI rivals that are always labelled AI); FIND MATCH, a friend room and a Practice Match vs Bot.
 * Online flow: connect -> queue -> opponent found -> fight (lockstep, net.ts) -> result with the server's rating.
 * After 8 seconds in the queue a Practice Match vs Bot is offered (reduced XP, no rating change) while the search
 * goes on. Friend rooms are the CrazyGames Join/Invite rooms: unranked, with rematches in the same room.
 * installRanked() replaces pages.ranked and wraps pages.victory for these fights; gemini/screens stays as it is.
 */
import { backArrow, check, coin, elementIcon, flame, gearIcon, lock, rankBadge, xpStar } from '../screens/art';
import { fmt } from '../screens/common';
import { NAMES, drawHero, heroShadow, loadHeroes, stillPose } from '../screens/heroes';
import { myHeroes, nav, pages, type Page } from '../screens/nav';
import { addXp, grantHero, profile, questCount, rollDay, save, xpNeed, type El } from '../screens/save';
import { C, H, W, bar, chamfer, cyanButton, goldButton, goldGrad, input, neon, panel, pill, region, ring, text, type G } from '../screens/ui';
import { background, traffic } from '../road/mapart';
import { cgInstant, cgInviteCode, cgOnJoin, cgPlay, cgStart, cgUser, inviteLink } from './cg';
import { net, type EndMsg, type Link, type StartMsg } from './net';
import { divisionProgress, practiceRival, rivals, seasonId, seasonNumber, tierLabel, tierOf, timeLeft, TIERS, TIER_MIN, type Rival, type Tier } from './rating';
import { addLine, checkSeason, record, saveRecord } from './record';

const partner = (): El => (profile.partner && profile.partner !== profile.hero ? profile.partner : profile.hero === 'water' ? 'fire' : 'water');
const TIER_LINE: Record<Tier, string> = { bronze: '#e0905a', silver: '#cfe0f0', gold: '#ffd24a', platinum: '#7ff0e0', diamond: '#7ab8ff', champion: '#d88aff' };
const myName = (): string => net.me?.name ?? cgUser()?.username ?? profile.name;

// ---------------------------------------------------------------- page state
type Overlay = null | 'connect' | 'queue' | 'found' | 'room' | 'join' | 'error' | 'season' | 'help';
const ui = {
  ov: null as Overlay,
  /** what the connect overlay leads to */
  then: 'queue' as 'queue' | 'room' | 'join',
  code: '',
  scroll: 0,
  foundT: 0,
  /** the room code a CrazyGames invite or ?room= brought, joined once the page opens */
  intent: null as null | { kind: 'create' } | { kind: 'join'; code: string },
};
/** the fight this module started, for its result screen */
let fight: null | { kind: 'ranked' | 'friend' | 'practice'; link: Link | null; opp: string; oppRating: number; before: number; rival?: Rival; logged: boolean } = null;

// ---------------------------------------------------------------- actions
async function goOnline(then: 'queue' | 'room' | 'join'): Promise<void> {
  ui.then = then;
  ui.ov = 'connect';
  net.error = '';
  const ok = await net.connect();
  if (ui.ov !== 'connect') return; // cancelled meanwhile
  if (!ok) {
    ui.ov = 'error';
    return;
  }
  if (then === 'queue') {
    net.queue();
    ui.ov = 'queue';
  } else if (then === 'room') {
    net.createRoom();
    ui.ov = 'room';
  } else {
    net.joinRoom(ui.code);
    // stays on 'connect' until the match starts or the server says no
  }
}
function findMatch(): void {
  if (!profile.registered) return;
  void goOnline('queue');
}
function practice(): void {
  if (net.state === 'queue') net.cancel();
  if (net.state === 'room') net.cancel();
  const r = practiceRival(Date.now(), profile.rp);
  fight = { kind: 'practice', link: null, opp: r.name, oppRating: r.rating, before: profile.rp, rival: r, logged: false };
  ui.ov = null;
  nav.match = { p1: profile.hero, p2: r.els[0], p2Name: `${r.name} (AI)`, p2Lv: Math.max(1, profile.heroLv[profile.hero] ?? 1), mode: 'ranked', arena: r.els[0], practice: true };
  cgPlay(true);
  nav.go('versus');
}
function startOnline(l: Link): void {
  const [a, b] = l.squads;
  fight = { kind: l.ranked ? 'ranked' : 'friend', link: l, opp: l.opp.name, oppRating: l.opp.rating, before: profile.rp, logged: false };
  ui.ov = null;
  nav.match = { p1: a.lead, p2: b.lead, p2Name: l.names[1], p2Lv: b.lv[0], mode: l.ranked ? 'ranked' : 'quick', arena: l.start.arena, net: l };
  nav.go('fight');
}
function onStart(s: StartMsg): void {
  void loadHeroes([s.players[0].squad.lead, s.players[0].squad.mate, s.players[1].squad.lead, s.players[1].squad.mate]);
  ui.foundT = 0;
  ui.ov = 'found';
  if (nav.name !== 'ranked') nav.go('ranked');
}
/** the server ended the match: confirm the rating, or end a fight still running (left, forfeit, split) */
function onEnd(e: EndMsg, l: Link): void {
  const me = l.side;
  const i = me - 1;
  const won = e.winner === me;
  const kind = l.ranked ? 'ranked' : 'friend';
  if (e.ranked && e.reason !== 'lost') profile.rp = e.ratings[i];
  if (!l.done) {
    // the fight had not finished here
    l.done = true;
    cgPlay(false);
    const nc = e.winner === 0;
    let xp = 0;
    let coins = 0;
    if (won) {
      xp = kind === 'ranked' ? 1500 : 300;
      coins = kind === 'ranked' ? 500 : 100;
      profile.streak++;
      profile.wins++;
      rollDay();
      questCount('win');
    } else if (!nc) profile.streak = 0;
    profile.coins += coins;
    const levelUp = xp > 0 ? addXp(xp, myHeroes(nav.match)) : (save(), false);
    nav.result = { winner: (nc || won ? me : 3 - me) as 1 | 2, mode: nav.match.mode, xp, coins, levelUp, rp: e.ranked && e.reason !== 'lost' ? e.delta[i] : undefined };
    if (nav.name === 'fight' || nav.name === 'ranked' || nav.name === 'victory') nav.go('victory');
  }
  save();
  if (fight && fight.link === l && !fight.logged) {
    fight.logged = true;
    addLine({ opp: l.opp.name, won, delta: e.ranked ? e.delta[i] : 0, kind, at: Date.now() });
  }
}

// ---------------------------------------------------------------- drawing: frame, top bar
function backdrop(g: G, t: number): void {
  g.drawImage(background(), 0, 0, W, H);
  traffic(g, t);
  // the rooftop the ladder stands on
  const fl = g.createLinearGradient(0, 560, 0, H);
  fl.addColorStop(0, 'rgba(10,8,40,0)');
  fl.addColorStop(0.3, 'rgba(12,10,44,0.78)');
  fl.addColorStop(1, 'rgba(6,6,24,0.96)');
  g.fillStyle = fl;
  g.fillRect(0, 560, W, H - 560);
  g.save();
  g.strokeStyle = 'rgba(120,200,255,0.35)';
  g.shadowColor = '#3fe6ff';
  g.shadowBlur = 8;
  g.lineWidth = 2;
  for (const y of [596, 612]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(W, y);
    g.stroke();
  }
  g.lineWidth = 1.2;
  for (let x = 20; x < W; x += 48) {
    g.beginPath();
    g.moveTo(x, 596);
    g.lineTo(x, 640);
    g.stroke();
  }
  g.restore();
  // the hologram platform under the player's hero
  const px = 575;
  const py = 648;
  g.save();
  const pg = g.createRadialGradient(px, py, 10, px, py, 120);
  pg.addColorStop(0, 'rgba(90,220,255,0.35)');
  pg.addColorStop(1, 'rgba(90,220,255,0)');
  g.fillStyle = pg;
  g.beginPath();
  g.ellipse(px, py, 120, 30, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(140,230,255,0.85)';
  g.shadowColor = '#3fe6ff';
  g.shadowBlur = 14;
  g.lineWidth = 2.5;
  g.beginPath();
  g.ellipse(px, py, 92, 22, 0, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 1.2;
  g.beginPath();
  g.ellipse(px, py, 66 + Math.sin(t / 20) * 5, 15, 0, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}
function topBar(g: G, t: number): void {
  chamfer(g, 24, 14, 62, 62, 10);
  g.fillStyle = 'rgba(10,24,52,0.9)';
  g.fill();
  neon(g, C.cyan, 2, 14);
  backArrow(g, 55, 45, 22);
  region(24, 14, 62, 62, () => nav.go('lobby'));
  // level ring and XP bar
  const need = xpNeed(profile.level);
  ring(g, 128, 45, 27, profile.xp / need, C.cyan, 'rgba(255,255,255,0.14)', 5);
  text(g, 'XP', 128, 39, { size: 15, align: 'center', weight: 900, col: '#7fe9ff' });
  text(g, `Lv ${profile.level}`, 128, 56, { size: 12, align: 'center', weight: 800 });
  bar(g, 166, 30, 170, 16, profile.xp / need, ['#1a9fd0', '#3fe6ff'], { skew: 6, back: '#06122a' });
  text(g, `${fmt(profile.xp)} / ${fmt(need)} XP`, 168, 60, { size: 13, weight: 700, col: '#bfe8ff' });
  // tier pill
  const tr = tierOf(profile.rp);
  pill(g, 350, 22, 176, 44, TIER_LINE[tr.tier]);
  rankBadge(g, tr.tier, 380, 44, 15);
  text(g, tierLabel(profile.rp), 404, 45, { size: 22, weight: 800, col: TIER_LINE[tr.tier] });
  // streak, coins, settings
  pill(g, 930, 18, 186, 42, '#ff7a2a');
  flame(g, 958, 40, 13);
  text(g, `Win Streak ${profile.streak}`, 978, 40, { size: 21, weight: 800 });
  pill(g, 1130, 18, 168, 42, C.gold);
  coin(g, 1160, 39, 14);
  text(g, fmt(profile.coins), 1182, 40, { size: 24, weight: 800 });
  gearIcon(g, 1332, 39, 18);
  region(1310, 16, 46, 46, () => {
    nav.back = nav.name;
    nav.go('settings');
  });
  void t;
}

// ---------------------------------------------------------------- the ladder
const RAIL_X = 262;
const rowY = (i: number) => 168 + i * 106;
function drawLadder(g: G, t: number): void {
  const cur = TIERS.indexOf(tierOf(profile.rp).tier);
  // frame and the vertical title
  g.save();
  chamfer(g, 34, 120, 456, 630, [6, 22, 6, 22]);
  g.fillStyle = 'rgba(6,12,32,0.86)';
  g.fill();
  neon(g, 'rgba(90,200,255,0.55)', 1.5, 8);
  g.restore();
  g.save();
  g.translate(82, 435);
  g.rotate(-Math.PI / 2);
  text(g, 'RANK LADDER', 0, 0, { size: 44, align: 'center', weight: 900, col: '#dff6ff', glow: C.cyan, blur: 16, spacing: 3 });
  g.restore();
  // the rail: lit from the top down to the player's tier
  const top = rowY(0) - 30;
  const bot = rowY(5) + 30;
  g.save();
  g.lineCap = 'round';
  g.lineWidth = 12;
  g.strokeStyle = 'rgba(20,30,60,0.9)';
  g.beginPath();
  g.moveTo(RAIL_X, top);
  g.lineTo(RAIL_X, bot);
  g.stroke();
  const gr = g.createLinearGradient(0, top, 0, bot);
  TIERS.forEach((tt, i) => gr.addColorStop(i / 5, TIER_LINE[tt]));
  g.strokeStyle = gr;
  g.shadowColor = TIER_LINE[TIERS[cur]];
  g.shadowBlur = 18;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(RAIL_X, top);
  g.lineTo(RAIL_X, rowY(cur));
  g.stroke();
  g.globalAlpha = 0.25;
  g.beginPath();
  g.moveTo(RAIL_X, rowY(cur));
  g.lineTo(RAIL_X, bot);
  g.stroke();
  g.restore();
  TIERS.forEach((tier, i) => {
    const y = rowY(i);
    const now = i === cur;
    const reached = i <= cur;
    const col = TIER_LINE[tier];
    if (now) {
      // sparks round the player's badge
      for (let k = 0; k < 10; k++) {
        const a = t / 30 + (k / 10) * Math.PI * 2;
        const rr = 48 + Math.sin(t / 9 + k) * 5;
        g.fillStyle = `rgba(255,220,120,${0.35 + 0.35 * Math.sin(t / 7 + k)})`;
        g.fillRect(RAIL_X + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8, 2.5, 2.5);
      }
    }
    g.save();
    if (!reached) g.globalAlpha = 0.5;
    rankBadge(g, tier, RAIL_X, y, now ? 34 : 24, true);
    g.restore();
    // name plate
    const px = 302;
    const pw = now ? 180 : 160;
    const ph = now ? 46 : 38;
    g.save();
    chamfer(g, px, y - ph / 2, pw, ph, [4, 14, 4, 14]);
    const pg = g.createLinearGradient(px, 0, px + pw, 0);
    pg.addColorStop(0, now ? 'rgba(80,56,10,0.95)' : 'rgba(10,22,48,0.9)');
    pg.addColorStop(1, now ? 'rgba(40,24,4,0.95)' : 'rgba(6,12,30,0.9)');
    g.fillStyle = pg;
    g.fill();
    neon(g, reached ? col : 'rgba(120,140,180,0.5)', now ? 2.5 : 1.5, now ? 16 + Math.sin(t / 8) * 5 : 6);
    g.restore();
    const name = now ? tierLabel(profile.rp).toUpperCase().replace(' ', ' - ') : tier.toUpperCase();
    text(g, name, px + pw / 2, y - (now ? 4 : 3), { size: now ? 24 : 20, align: 'center', weight: 900, col: now ? goldGrad(g, y - 18, y + 8) : reached ? col : '#8a98b8', stroke: now ? '#3a1404' : undefined, sw: now ? 4 : 0, max: pw - 16 });
    text(g, i === 5 ? `${TIER_MIN[i]}+` : `${TIER_MIN[i]} - ${TIER_MIN[i + 1] - 1}`, px + pw / 2, y + (now ? 15 : 12), { size: 12, align: 'center', weight: 700, col: reached ? '#cfe4ff' : '#6a7898' });
    if (!reached) lock(g, px + pw - 14, y - 3, 0.5, 'rgba(200,215,240,0.6)');
  });
  // the player's rating and division progress, left of the current tier
  const y = rowY(cur);
  const dp = divisionProgress(profile.rp);
  text(g, `Rating: ${fmt(profile.rp)} RP`, 232, y + 42, { size: 16, align: 'right', weight: 800, col: '#ffe9a8', stroke: '#02060f', sw: 3 });
  bar(g, 130, y + 56, 102, 10, dp.k, ['#a64dff', '#ff4fd8'], { back: '#0a1430' });
  text(g, dp.next ? `${dp.next - profile.rp} to go` : 'Top tier', 232, y + 78, { size: 12, align: 'right', col: '#cfe4ff' });
}

// ---------------------------------------------------------------- the player's hero on the platform
function drawSquad(g: G, t: number): void {
  const lead = profile.hero;
  const { pose, face } = stillPose(lead, 'idle', t);
  heroShadow(g, 575, 648, 0.62, 0.3);
  drawHero(g, lead, { pose, face, x: 575, feet: 648, scale: 0.62, facing: 1, t, aura: 0.5 });
  chamfer(g, 495, 664, 160, 28, 8);
  g.fillStyle = 'rgba(8,16,38,0.9)';
  g.fill();
  neon(g, C.cyan, 1.2, 6);
  text(g, myName(), 575, 679, { size: 17, align: 'center', weight: 800, max: 170 });
  elementIcon(g, lead, 520, 710, 11);
  elementIcon(g, partner(), 546, 710, 11);
  text(g, `${NAMES[lead]} + ${NAMES[partner()]}`, 563, 711, { size: 14, weight: 700, col: '#bfe8ff', max: 100 });
  const last = record.history[0];
  if (last) text(g, `Last: ${last.won ? 'Win' : 'Loss'} vs ${last.opp}${last.delta ? ` (${last.delta > 0 ? '+' : ''}${last.delta})` : ''}`, 575, 736, { size: 13, align: 'center', col: last.won ? '#aaffbb' : '#ffb0a0', max: 160 });
}

// ---------------------------------------------------------------- the leaderboard
interface Row {
  name: string;
  rating: number;
  els: [El, El] | null;
  kind: 'ai' | 'player' | 'you';
  verified?: boolean;
}
function boardRows(): Row[] {
  const me = myName();
  const rows: Row[] = rivals(Date.now()).map((r) => ({ name: r.name, rating: r.rating, els: r.els, kind: 'ai' as const }));
  for (const b of net.board ?? []) if (b.name !== me) rows.push({ name: b.name, rating: b.rating, els: b.els, kind: 'player', verified: b.verified });
  rows.push({ name: me, rating: profile.rp, els: [profile.hero, partner()], kind: 'you' });
  return rows.sort((a, b) => b.rating - a.rating || (a.kind === 'you' ? -1 : 1));
}
const BX = 668;
const BY = 150;
const BW = 612;
const ROW_H = 46;
const VISIBLE = 8;
function drawBoard(g: G, t: number): void {
  const now = Date.now();
  // season tab
  chamfer(g, BX + 150, BY - 34, 312, 40, [12, 12, 0, 0]);
  g.fillStyle = 'rgba(8,20,44,0.94)';
  g.fill();
  neon(g, C.cyan, 1.5, 8);
  text(g, `Season Ends: ${timeLeft(now)}`, BX + BW / 2, BY - 13, { size: 19, align: 'center', weight: 800, col: '#bfe8ff' });
  panel(g, BX, BY, BW, 500, { col: C.cyan, cut: 16, brackets: true });
  const season = seasonId(now);
  text(g, `SEASON ${seasonNumber(season)} LEADERBOARD`, BX + BW / 2, BY + 36, { size: 30, align: 'center', weight: 900, col: '#dff6ff', glow: C.cyan, blur: 12 });
  const st = net.online ? `Online · ${net.board ? net.board.length : 0} ranked players this season` : 'Offline · AI rivals shown · FIND MATCH goes online';
  text(g, st, BX + BW / 2, BY + 62, { size: 14, align: 'center', col: net.online ? '#aaffbb' : '#9fb8d8' });
  const rows = boardRows();
  const maxScroll = Math.max(0, rows.length - VISIBLE);
  ui.scroll = Math.max(0, Math.min(maxScroll, ui.scroll));
  const mine = rows.findIndex((r) => r.kind === 'you');
  const y0 = BY + 80;
  const showMine = mine < ui.scroll || mine >= ui.scroll + VISIBLE;
  const n = showMine ? VISIBLE - 1 : VISIBLE;
  for (let k = 0; k < n; k++) {
    const i = ui.scroll + k;
    if (rows[i]) drawRow(g, rows[i], i, y0 + k * ROW_H, t);
  }
  if (showMine) {
    text(g, '· · ·', BX + BW / 2 - 12, y0 + n * ROW_H - 4, { size: 14, align: 'center', col: '#6a88b0' });
    drawRow(g, rows[mine], mine, y0 + n * ROW_H + 6, t);
  }
  // scroll bar and arrows
  const sx = BX + BW - 22;
  g.fillStyle = 'rgba(60,120,180,0.3)';
  g.fillRect(sx, y0, 5, VISIBLE * ROW_H - 6);
  const kh = ((VISIBLE * ROW_H - 6) * VISIBLE) / rows.length;
  g.fillStyle = C.cyan;
  g.fillRect(sx, y0 + ((VISIBLE * ROW_H - 6 - kh) * ui.scroll) / Math.max(1, maxScroll), 5, kh);
  region(sx - 8, y0, 22, (VISIBLE * ROW_H) / 2, () => (ui.scroll -= VISIBLE - 1));
  region(sx - 8, y0 + (VISIBLE * ROW_H) / 2, 22, (VISIBLE * ROW_H) / 2, () => (ui.scroll += VISIBLE - 1));
  text(g, `1v1 · squad of 2 · best of 3   |   Your season: ${record.wins} W · ${record.games - record.wins} L · Peak ${fmt(Math.max(record.peak, profile.rp))}`, BX + BW / 2, BY + 478, { size: 15, align: 'center', weight: 700, col: '#ffe9a8' });
}
function drawRow(g: G, r: Row, i: number, y: number, t: number): void {
  const x = BX + 22;
  const w = BW - 56;
  const you = r.kind === 'you';
  g.save();
  chamfer(g, x, y, w, ROW_H - 6, 8);
  g.fillStyle = you ? 'rgba(70,46,8,0.92)' : 'rgba(10,26,56,0.88)';
  g.fill();
  neon(g, you ? '#ffd24a' : 'rgba(90,190,255,0.55)', you ? 2.5 : 1.2, you ? 12 + Math.sin(t / 8) * 4 : 4);
  g.restore();
  const cy = y + (ROW_H - 6) / 2 + 1;
  const rankCol = i === 0 ? '#ffd24a' : i === 1 ? '#dfe8f4' : i === 2 ? '#e0905a' : '#9fd8ff';
  text(g, `#${i + 1}`, x + 16, cy, { size: 22, weight: 900, col: rankCol });
  text(g, r.name, x + 84, cy, { size: 21, weight: 800, col: you ? '#ffe9a8' : '#eaf6ff', max: 230 });
  g.font = `800 21px Bahnschrift, sans-serif`;
  const nx = x + 84 + Math.min(230, g.measureText(r.name).width) + 10;
  const tag = (s: string, col: string) => {
    chamfer(g, nx, cy - 10, s.length * 9 + 12, 20, 4);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fill();
    neon(g, col, 1, 4);
    text(g, s, nx + (s.length * 9 + 12) / 2, cy + 1, { size: 12, align: 'center', weight: 900, col });
  };
  if (r.kind === 'ai') tag('AI', '#ff9ad8');
  else if (you) tag('YOU', '#ffd24a');
  else if (r.verified) check(g, nx + 8, cy, 7, '#7fe9ff');
  if (r.els) {
    elementIcon(g, r.els[0], x + w - 168, cy, 11);
    elementIcon(g, r.els[1], x + w - 140, cy, 11);
  }
  text(g, `${fmt(r.rating)} RP`, x + w - 14, cy, { size: 21, align: 'right', weight: 900, col: you ? '#ffe08a' : '#ffffff' });
}

// ---------------------------------------------------------------- buttons
function drawButtons(g: G, t: number): void {
  const busy = ui.ov !== null;
  goldButton(g, 826, 662, 303, 84, 'FIND MATCH', { size: 40, t, act: busy ? undefined : findMatch });
  cyanButton(g, 668, 676, 146, 56, 'FRIEND ROOM', { size: 17, act: busy ? undefined : () => void goOnline('room') });
  cyanButton(g, 1141, 676, 139, 56, 'PRACTICE', { size: 17, col: '#ff9ad8', act: busy ? undefined : practice });
  // how it works
  chamfer(g, 62, 680, 36, 30, 6);
  g.fillStyle = 'rgba(10,24,52,0.9)';
  g.fill();
  neon(g, C.cyan, 1.2, 6);
  text(g, '?', 80, 696, { size: 20, align: 'center', weight: 900 });
  if (!busy) region(62, 680, 36, 30, () => (ui.ov = 'help'));
}

// ---------------------------------------------------------------- overlays
function modal(g: G, title: string, col: string, h = 380): { x: number; y: number; w: number; h: number } {
  g.fillStyle = 'rgba(2,4,14,0.72)';
  g.fillRect(0, 0, W, H);
  region(0, 0, W, H, () => undefined);
  const w = 640;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  panel(g, x, y, w, h, { col, cut: 16, brackets: true });
  text(g, title, W / 2, y + 48, { size: 36, align: 'center', weight: 900, col, glow: col, blur: 14 });
  return { x, y, w, h };
}
function spinner(g: G, x: number, y: number, t: number): void {
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + t / 8;
    g.fillStyle = `rgba(63,230,255,${((k + 1) / 12) * 0.9})`;
    g.beginPath();
    g.arc(x + Math.cos(a) * 26, y + Math.sin(a) * 26, 4, 0, Math.PI * 2);
    g.fill();
  }
}
const secs = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
function drawOverlay(g: G, t: number): void {
  const ov = ui.ov;
  if (!ov) return;
  if (ov === 'connect') {
    if (net.state === 'error' || (ui.then === 'join' && net.error && net.state !== 'match')) ui.ov = 'error';
    const m = modal(g, ui.then === 'join' ? `JOINING ROOM ${ui.code}` : 'CONNECTING', C.cyan, 320);
    spinner(g, W / 2, m.y + 130, t);
    const s = Math.floor((performance.now() - net.connectAt) / 1000);
    text(g, net.state === 'connecting' ? `Reaching the online server… ${s} s` : 'Waiting for the room…', W / 2, m.y + 190, { size: 22, align: 'center', weight: 700 });
    if (net.state === 'connecting' && s > 4) text(g, 'A sleeping server can take up to a minute to wake up.', W / 2, m.y + 222, { size: 16, align: 'center', col: '#9fb8d8' });
    cyanButton(g, W / 2 - 90, m.y + m.h - 78, 180, 54, 'CANCEL', { size: 24, act: () => ((ui.ov = null), net.state === 'idle' || net.state === 'room' ? net.cancel() : undefined) });
    return;
  }
  if (ov === 'error') {
    const m = modal(g, 'ONLINE NOT AVAILABLE', '#ff8a8a', 330);
    text(g, net.error || 'The online server could not be reached.', W / 2, m.y + 112, { size: 20, align: 'center', max: m.w - 60 });
    text(g, 'You can still play a Practice Match vs Bot:', W / 2, m.y + 160, { size: 18, align: 'center', col: '#cfe4ff' });
    text(g, 'about half the XP and no rating change.', W / 2, m.y + 186, { size: 18, align: 'center', col: '#cfe4ff' });
    goldButton(g, m.x + 60, m.y + m.h - 92, 300, 66, 'PRACTICE VS BOT', { size: 24, t, act: practice });
    cyanButton(g, m.x + m.w - 230, m.y + m.h - 86, 170, 54, 'CLOSE', { size: 24, act: () => (ui.ov = null) });
    return;
  }
  if (ov === 'queue') {
    if (net.state !== 'queue' && net.state !== 'match') {
      ui.ov = net.state === 'error' || net.state === 'off' ? 'error' : null;
      if (net.state === 'off' && !net.error) net.error = 'The connection to the online server dropped.';
      return;
    }
    const m = modal(g, 'FINDING OPPONENT', '#ffd24a', 400);
    const ms = performance.now() - net.queueAt;
    spinner(g, W / 2, m.y + 122, t);
    text(g, secs(ms), W / 2, m.y + 123, { size: 18, align: 'center', weight: 900, col: '#ffe08a' });
    text(g, `${tierLabel(profile.rp)} · ${fmt(profile.rp)} RP · ${net.queuePlayers || 1} in queue${net.rtt ? ` · ping ${net.rtt} ms` : ''}`, W / 2, m.y + 182, { size: 18, align: 'center', col: '#cfe4ff' });
    text(g, 'Opponents near your rating first; the range widens while you wait.', W / 2, m.y + 210, { size: 15, align: 'center', col: '#9fb8d8' });
    if (ms > 8000) {
      text(g, 'Nobody free right now. Keep searching, or play a', W / 2, m.y + 250, { size: 18, align: 'center' });
      text(g, 'Practice Match vs Bot (about half the XP, no rating change).', W / 2, m.y + 274, { size: 18, align: 'center' });
      goldButton(g, m.x + 50, m.y + m.h - 90, 320, 66, 'PRACTICE VS BOT', { size: 24, t, act: practice });
      cyanButton(g, m.x + m.w - 230, m.y + m.h - 84, 180, 54, 'CANCEL', { size: 24, act: () => ((ui.ov = null), net.cancel()) });
    } else cyanButton(g, W / 2 - 90, m.y + m.h - 84, 180, 54, 'CANCEL', { size: 24, act: () => ((ui.ov = null), net.cancel()) });
    return;
  }
  if (ov === 'found') {
    const l = net.link;
    if (!l) return void (ui.ov = null);
    const m = modal(g, l.ranked ? 'OPPONENT FOUND' : 'FRIEND JOINED', '#ffd24a', 440);
    const card = (p: typeof l.me, x: number, you: boolean) => {
      chamfer(g, x, m.y + 84, 250, 260, 12);
      g.fillStyle = you ? 'rgba(60,40,8,0.9)' : 'rgba(10,26,56,0.9)';
      g.fill();
      neon(g, you ? '#ffd24a' : C.cyan, 2, 10);
      const { pose, face } = stillPose(p.squad.lead, 'fight', t);
      g.save();
      chamfer(g, x, m.y + 84, 250, 260, 12);
      g.clip();
      drawHero(g, p.squad.lead, { pose, face, x: x + 125, feet: m.y + 244, scale: 0.4, facing: you ? 1 : -1, t, aura: 0.4 });
      g.restore();
      text(g, p.name, x + 125, m.y + 272, { size: 21, align: 'center', weight: 900, col: you ? '#ffe9a8' : '#eaf6ff', max: 230 });
      rankBadge(g, tierOf(p.rating).tier, x + 50, m.y + 306, 13);
      text(g, l.ranked ? `${tierLabel(p.rating)} · ${fmt(p.rating)}` : `${NAMES[p.squad.lead]} + ${NAMES[p.squad.mate]}`, x + 70, m.y + 307, { size: 16, weight: 700, col: '#cfe4ff', max: 170 });
      elementIcon(g, p.squad.lead, x + 104, m.y + 332, 10);
      elementIcon(g, p.squad.mate, x + 128, m.y + 332, 10);
      text(g, `Lv ${p.squad.lv[0]} / ${p.squad.lv[1]}`, x + 146, m.y + 333, { size: 13, col: '#9fb8d8' });
    };
    card(l.me, m.x + 40, true);
    card(l.opp, m.x + m.w - 290, false);
    text(g, 'VS', W / 2, m.y + 210, { size: 46, align: 'center', weight: 900, italic: true, col: '#ff8a3a', glow: '#ff5a1a', blur: 18 });
    const left = Math.max(1, 3 - Math.floor(ui.foundT / 60));
    text(g, `Fight starts in ${left}…  You play on the ${l.side === 1 ? 'left' : 'right'}.`, W / 2, m.y + m.h - 34, { size: 19, align: 'center', weight: 700 });
    return;
  }
  if (ov === 'room') {
    if (net.state === 'error' || net.state === 'off') return void (ui.ov = 'error');
    const m = modal(g, 'FRIEND ROOM', C.cyan, 430);
    const code = net.roomCode;
    text(g, code ? 'Room code' : 'Opening a room…', W / 2, m.y + 96, { size: 18, align: 'center', col: '#9fb8d8' });
    if (code) text(g, code.split('').join(' '), W / 2, m.y + 146, { size: 58, align: 'center', weight: 900, col: '#ffe08a', glow: '#ffb43a', blur: 16 });
    text(g, 'Send the code or the invite link to a friend. On CrazyGames, friends', W / 2, m.y + 200, { size: 16, align: 'center' });
    text(g, 'can also join you from the Friends list. Friend matches are unranked.', W / 2, m.y + 222, { size: 16, align: 'center' });
    spinner(g, W / 2, m.y + 272, t);
    text(g, 'Waiting for your friend…', W / 2, m.y + 318, { size: 18, align: 'center', weight: 700, col: '#cfe4ff' });
    if (code)
      goldButton(g, m.x + 40, m.y + m.h - 86, 260, 60, 'COPY INVITE LINK', { size: 21, t, act: () => {
        void navigator.clipboard?.writeText(inviteLink(code)).then(() => (copied = 120), () => undefined);
        copied = 120;
      } });
    if (copied > 0) text(g, 'Copied!', m.x + 170, m.y + m.h - 98, { size: 15, align: 'center', col: '#aaffbb' });
    cyanButton(g, m.x + 318, m.y + m.h - 80, 130, 50, 'JOIN ONE', { size: 18, act: () => ((ui.ov = 'join'), net.cancel()) });
    cyanButton(g, m.x + m.w - 172, m.y + m.h - 80, 130, 50, 'CLOSE', { size: 18, act: () => ((ui.ov = null), net.cancel()) });
    return;
  }
  if (ov === 'join') {
    const m = modal(g, 'JOIN A ROOM', C.cyan, 330);
    text(g, "Type your friend's 5-letter room code", W / 2, m.y + 100, { size: 19, align: 'center', col: '#cfe4ff' });
    chamfer(g, W / 2 - 140, m.y + 124, 280, 64, 10);
    g.fillStyle = 'rgba(4,10,24,0.95)';
    g.fill();
    neon(g, '#ffd24a', 2, 10);
    const ok = /^[A-Z2-9]{5}$/.test(ui.code);
    goldButton(g, m.x + 120, m.y + m.h - 90, 200, 62, 'JOIN', { size: 28, t, act: ok ? () => void goOnline('join') : undefined });
    cyanButton(g, m.x + m.w - 300, m.y + m.h - 84, 170, 52, 'BACK', { size: 22, act: () => (ui.ov = null) });
    return;
  }
  if (ov === 'season') {
    const p = record.paid;
    const m = modal(g, 'NEW SEASON', '#ffd24a', 320);
    text(g, p ? `Season ${seasonNumber(p.season)} is over.` : 'A new season has started.', W / 2, m.y + 104, { size: 22, align: 'center', weight: 800 });
    if (p && p.coins > 0) {
      coin(g, W / 2 - 80, m.y + 150, 16);
      text(g, `+${fmt(p.coins)} coins for your tier`, W / 2 - 56, m.y + 151, { size: 22, weight: 800, col: '#ffe08a' });
    }
    text(g, `Your rating moved halfway back to 1000: ${fmt(profile.rp)} RP (${tierLabel(profile.rp)}).`, W / 2, m.y + 196, { size: 17, align: 'center', col: '#cfe4ff' });
    goldButton(g, W / 2 - 110, m.y + m.h - 88, 220, 62, 'OK', { size: 28, t, act: () => ((record.paid = null), saveRecord(), (ui.ov = null)) });
    return;
  }
  if (ov === 'help') {
    const m = modal(g, 'HOW RANKED WORKS', C.cyan, 480);
    const lines = [
      'Online 1v1 against real players: your squad of two, best of 3 rounds.',
      'Rating (RP): Elo. Beat a higher-rated player for more, lose to a lower one for more.',
      'Tiers: Bronze, Silver 1100, Gold 1250, Platinum 1400, Diamond 1550, Champion 1700.',
      'Levels are evened out online: level 50 is at most about 15% stronger than level 1.',
      'Leaving or forfeiting a match counts as a loss.',
      'Seasons last a calendar month (UTC). At the end your tier pays coins and',
      'your rating moves halfway back to 1000.',
      'Rows marked AI on the leaderboard are computer rivals, not players.',
      'Practice vs Bot: an AI opponent, about half the XP, no rating change.',
    ];
    lines.forEach((s, i) => text(g, s, m.x + 34, m.y + 100 + i * 32, { size: 16, col: i % 2 ? '#cfe4ff' : '#eaf6ff', max: m.w - 60 }));
    goldButton(g, W / 2 - 100, m.y + m.h - 78, 200, 56, 'GOT IT', { size: 26, t, act: () => (ui.ov = null) });
  }
}
let copied = 0;

// ---------------------------------------------------------------- the room code box (a real text field, for phones too)
let codeBox: HTMLInputElement | null = null;
function placeCodeBox(show: boolean): void {
  if (!show) {
    if (codeBox) codeBox.style.display = 'none';
    return;
  }
  if (!codeBox) {
    const el = document.createElement('input');
    el.type = 'text';
    el.maxLength = 5;
    el.autocomplete = 'off';
    el.spellcheck = false;
    Object.assign(el.style, { position: 'fixed', background: 'transparent', border: 'none', outline: 'none', color: '#ffe08a', textAlign: 'center', letterSpacing: '0.4em', fontWeight: '900', fontFamily: 'Bahnschrift, sans-serif', zIndex: '5' });
    el.addEventListener('input', () => {
      el.value = el.value.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 5);
      ui.code = el.value;
    });
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && /^[A-Z2-9]{5}$/.test(ui.code)) void goOnline('join');
      if (e.key === 'Escape') ui.ov = null;
    });
    document.body.appendChild(el);
    codeBox = el;
  }
  const c = document.querySelector<HTMLCanvasElement>('#c');
  if (!c) return;
  const r = c.getBoundingClientRect();
  const k = Math.min(r.width / W, r.height / H);
  const ox = r.left + (r.width - W * k) / 2;
  const oy = r.top + (r.height - H * k) / 2;
  const y = (H - 330) / 2 + 124;
  Object.assign(codeBox.style, { display: 'block', left: `${ox + (W / 2 - 136) * k}px`, top: `${oy + (y + 4) * k}px`, width: `${272 * k}px`, height: `${56 * k}px`, fontSize: `${40 * k}px` });
  if (document.activeElement !== codeBox) {
    codeBox.value = ui.code;
    codeBox.focus();
  }
}

// ---------------------------------------------------------------- the page
const rankedPage: Page = {
  title: 'Rank Ladder',
  heroes: () => [profile.hero, partner()],
  enter() {
    checkSeason(Date.now());
    if (record.paid && !ui.ov) ui.ov = 'season';
    // finished ranked match: back to idle; a friend room's match stays for its rematch
    if (net.online && !ui.ov) net.send({ type: 'board' });
    const it = ui.intent;
    if (it && profile.registered) {
      ui.intent = null;
      if (it.kind === 'create') void goOnline('room');
      else {
        ui.code = it.code;
        void goOnline('join');
      }
    }
  },
  leave() {
    placeCodeBox(false);
  },
  step() {
    if (copied > 0) copied--;
    if (ui.ov === 'found' && net.link && ++ui.foundT > 180) startOnline(net.link);
  },
  key(e) {
    if (e.code === 'Escape') {
      if (ui.ov === 'queue' || ui.ov === 'room') net.cancel();
      if (ui.ov && ui.ov !== 'found') ui.ov = null;
      else if (!ui.ov) nav.go('lobby');
    } else if (e.code === 'Enter' && !ui.ov) findMatch();
  },
  draw(g, t) {
    backdrop(g, t);
    drawLadder(g, t);
    drawSquad(g, t);
    drawBoard(g, t);
    drawButtons(g, t);
    topBar(g, t);
    drawOverlay(g, t);
    placeCodeBox(ui.ov === 'join');
  },
};

// ---------------------------------------------------------------- the result screen of these fights
function drawResult(g: G, t: number): void {
  const r = nav.result;
  const f = fight;
  if (!r || !f) return;
  const l = f.link;
  const e = l?.end ?? null;
  const me = l?.side ?? 1;
  const won = r.winner === me && !(e && e.winner === 0);
  const nc = !!e && e.winner === 0;
  if (f.kind === 'practice' && !f.logged) {
    f.logged = true;
    addLine({ opp: `${f.opp} (AI)`, won, delta: 0, kind: 'practice', at: Date.now() });
    cgPlay(false);
  }
  backdrop(g, t);
  g.fillStyle = 'rgba(2,4,14,0.55)';
  g.fillRect(0, 0, W, H);
  const col = nc ? '#9fd8ff' : won ? '#ffd24a' : '#ff6a5a';
  panel(g, 268, 70, 840, 640, { col, cut: 18, brackets: true });
  text(g, nc ? 'NO CONTEST' : won ? 'VICTORY' : 'DEFEAT', W / 2, 150, { size: 92, align: 'center', weight: 900, italic: true, col: nc ? '#cfeeff' : won ? goldGrad(g, 100, 190) : '#ff8a7a', stroke: '#1a0800', sw: 6, glow: col, blur: 26 });
  const sub = f.kind === 'ranked' ? `Online Ranked · vs ${f.opp}` : f.kind === 'friend' ? `Friend room · vs ${f.opp} · unranked` : `Practice Match vs Bot · ${f.opp} (AI) · no rating change`;
  text(g, sub, W / 2, 212, { size: 22, align: 'center', weight: 700, col: '#eaf6ff', max: 780 });
  // rounds, oriented to the player
  const F = (window as unknown as { __fight?: () => { wins: [number, number] } | null }).__fight?.();
  if (F) {
    const [a, b] = me === 1 ? F.wins : [F.wins[1], F.wins[0]];
    text(g, `Rounds ${a} - ${b}`, W / 2, 252, { size: 24, align: 'center', weight: 800, col: '#ffe9a8' });
  }
  const why: Record<string, string> = {
    left: won ? `${f.opp} left the match.` : 'You left the match. It counts as a loss.',
    forfeit: won ? `${f.opp} forfeited.` : 'You forfeited. It counts as a loss.',
    lost: 'Connection lost. A dropped match counts as a loss; your rating updates when you reconnect.',
    desync: 'The two games went out of step. No contest: ratings stay the same.',
    disagree: 'The two games saw different winners. No contest: ratings stay the same.',
  };
  if (e && why[e.reason]) text(g, why[e.reason], W / 2, 284, { size: 17, align: 'center', col: '#cfe4ff', max: 780 });
  // rating
  if (f.kind === 'ranked') {
    const after = e ? (e.reason === 'lost' ? f.before : e.ratings[me - 1]) : f.before + (r.rp ?? 0);
    const d = after - f.before;
    chamfer(g, 388, 310, 600, 150, 14);
    g.fillStyle = 'rgba(6,14,34,0.9)';
    g.fill();
    neon(g, TIER_LINE[tierOf(after).tier], 2, 12);
    rankBadge(g, tierOf(f.before).tier, 448, 384, 28, true);
    rankBadge(g, tierOf(after).tier, 928, 384, 28, true);
    text(g, `${fmt(f.before)}`, 580, 372, { size: 36, align: 'center', weight: 900 });
    text(g, '→', W / 2, 372, { size: 38, align: 'center', weight: 900, col: '#9fd8ff' });
    text(g, `${fmt(after)} RP`, 790, 372, { size: 36, align: 'center', weight: 900, col: '#ffe08a' });
    text(g, `${d >= 0 ? '+' : ''}${d}`, W / 2, 418, { size: 30, align: 'center', weight: 900, col: d > 0 ? '#7dff8a' : d < 0 ? '#ff8a7a' : '#cfe4ff' });
    text(g, e ? tierLabel(after) : 'Waiting for the server to confirm…', W / 2, 446, { size: 16, align: 'center', col: '#cfe4ff' });
  } else {
    text(g, f.kind === 'friend' ? 'Friend matches do not change your rating.' : 'Practice matches do not change your rating.', W / 2, 360, { size: 20, align: 'center', col: '#cfe4ff' });
    text(g, `Your rating: ${fmt(profile.rp)} RP · ${tierLabel(profile.rp)}`, W / 2, 396, { size: 22, align: 'center', weight: 800, col: '#ffe9a8' });
  }
  // rewards
  coin(g, 520, 500, 18);
  text(g, `+${fmt(r.coins)}`, 546, 501, { size: 28, weight: 900, col: '#ffe08a' });
  xpStar(g, 720, 500, 18);
  text(g, `+${fmt(r.xp)} XP`, 746, 501, { size: 28, weight: 900, col: '#7fe9ff' });
  if (r.levelUp) text(g, `LEVEL UP! You are level ${profile.level}.`, W / 2, 546, { size: 22, align: 'center', weight: 900, col: '#ffe08a', glow: '#ffb43a', blur: 12 });
  text(g, `Win Streak ${profile.streak}`, W / 2, 576, { size: 17, align: 'center', col: '#ffb08a' });
  // buttons
  const toLadder = () => {
    if (f.kind === 'friend') net.leave();
    nav.go('ranked');
  };
  if (f.kind === 'ranked') {
    goldButton(g, 420, 600, 300, 82, 'FIND MATCH', { size: 34, t, act: () => (nav.go('ranked'), findMatch()) });
    cyanButton(g, 744, 612, 210, 60, 'LADDER', { size: 26, act: toLadder });
  } else if (f.kind === 'practice') {
    goldButton(g, 420, 600, 300, 82, 'PLAY AGAIN', { size: 34, t, act: practice });
    cyanButton(g, 744, 612, 210, 60, 'LADDER', { size: 26, act: toLadder });
  } else if (l) {
    if (l.rematchGone || net.state !== 'match') text(g, 'Your friend left the room.', 570, 642, { size: 20, align: 'center', col: '#ffb0a0' });
    else {
      const label = l.rematchSent ? (l.rematchAsked ? 'STARTING…' : 'WAITING…') : l.rematchAsked ? 'ACCEPT REMATCH' : 'REMATCH';
      goldButton(g, 420, 600, 300, 82, label, { size: label.length > 10 ? 26 : 34, t, act: l.rematchSent || !e ? undefined : () => net.rematch() });
      if (l.rematchAsked && !l.rematchSent) text(g, `${f.opp} wants a rematch`, 570, 590, { size: 16, align: 'center', col: '#aaffbb' });
    }
    cyanButton(g, 744, 612, 210, 60, 'LEAVE', { size: 26, act: toLadder });
  }
}
function installResult(): void {
  const prev = pages.victory;
  const mine = () => !!fight && (nav.match.net === fight.link || (!!nav.match.practice && fight.kind === 'practice'));
  pages.victory = {
    ...prev,
    title: 'Result',
    load: () => (mine() ? Promise.resolve() : (prev.load?.() ?? Promise.resolve())),
    enter() {
      if (!mine()) prev.enter?.();
    },
    draw(g, t) {
      if (mine()) drawResult(g, t);
      else prev.draw(g, t);
    },
    key(e) {
      if (!mine()) return prev.key?.(e);
      if (e.code === 'Escape') nav.go('ranked');
    },
  };
}

// ---------------------------------------------------------------- install
/** invited (or started from the CrazyGames Multiplayer page) before ever playing: a quick squad, no onboarding */
function quickStart(): void {
  if (profile.registered) return;
  profile.name = profile.name || cgUser()?.username || 'Player';
  profile.hero = profile.hero || 'fire';
  profile.partner = profile.partner && profile.partner !== profile.hero ? profile.partner : profile.hero === 'water' ? 'fire' : 'water';
  profile.squad = [profile.hero, profile.partner];
  grantHero(profile.hero);
  grantHero(profile.partner);
  profile.registered = true;
  save();
}
export function installRanked(): void {
  pages.ranked = rankedPage;
  installResult();
  net.onStart = onStart;
  net.onEnd = onEnd;
  window.addEventListener('wheel', (e) => {
    if (nav.name !== 'ranked' || ui.ov) return;
    if (input.mx >= BX && input.mx <= BX + BW && input.my >= BY && input.my <= BY + 500) ui.scroll += Math.sign(e.deltaY);
  });
  // a room code from a plain link (?room=) or from CrazyGames (invite link, Join from the friends list)
  const q = new URLSearchParams(location.search).get('room');
  if (q && /^[A-Za-z2-9]{5}$/.test(q)) ui.intent = { kind: 'join', code: q.toUpperCase() };
  void cgStart().then((on) => {
    if (!on) return;
    const code = cgInviteCode();
    if (code) ui.intent = { kind: 'join', code: code.toUpperCase() };
    else if (cgInstant()) ui.intent = { kind: 'create' };
    cgOnJoin((c) => {
      ui.intent = { kind: 'join', code: c.toUpperCase() };
      if (nav.name === 'fight' && nav.match.net) return; // finish the current fight first
      if (net.state === 'queue' || net.state === 'room') net.cancel();
      quickStart();
      nav.go('ranked');
      rankedPage.enter?.();
    });
    if (ui.intent) {
      quickStart();
      nav.go('ranked');
    }
  });
  if (ui.intent) quickStart();
  // the dev test hook: window.__ranked
  (window as unknown as Record<string, unknown>).__ranked = { ui, net, record, practice, findMatch };
}
