/**
 * Ranked rules on the client (the server's copy is server/lib/rating.mjs; ranked.test.ts checks they agree):
 * Elo with K 32, tiers from save.ts (GDD: Bronze 0, Silver 1100, Gold 1250, Platinum 1400, Diamond 1550,
 * Champion 1700), monthly UTC seasons, a new season carries the rating halfway back to 1000 and pays a reward for
 * the tier reached, and 25 AI rivals that are always labelled AI.
 */
import { ELS, TIERS, TIER_MIN, tierOf, type El, type Tier } from '../screens/save';

export const K = 32;
export const START = 1000;
export { TIERS, TIER_MIN, tierOf };
export type { Tier };

export function eloDelta(mine: number, theirs: number, won: boolean): number {
  const expected = 1 / (1 + 10 ** ((theirs - mine) / 400));
  return Math.round(K * ((won ? 1 : 0) - expected));
}
export const seasonCarry = (r: number): number => Math.round((r + START) / 2);
/** season id 'YYYY-MM' (UTC) */
export function seasonId(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
/** Season 1 is November 2026, the month online Ranked was built */
export function seasonNumber(id: string): number {
  const [y, m] = id.split('-').map(Number);
  return Math.max(1, (y - 2026) * 12 + (m - 11) + 1);
}
/** when the season of `ms` ends (start of the next UTC month) */
export function seasonEnd(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
}
/** '14d 05h 22m' until the season ends */
export function timeLeft(ms: number): string {
  const s = Math.max(0, Math.floor((seasonEnd(ms) - ms) / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}
/** coins paid at a new season for the tier the old one ended in (same rule as the main game's Ranked Ladder) */
export const seasonReward = (rating: number, games: number): number => (games > 0 ? 100 + TIERS.indexOf(tierOf(rating).tier) * 120 : 0);
const ROMAN = ['', 'I', 'II', 'III'];
/** 'Gold II', 'Champion' */
export function tierLabel(r: number): string {
  const t = tierOf(r);
  const n = t.tier[0].toUpperCase() + t.tier.slice(1);
  return t.div ? `${n} ${ROMAN[t.div]}` : n;
}
/** progress through the current division (Champion: past 1700, out of 300) and the rating that ends it */
export function divisionProgress(r: number): { k: number; next: number | null } {
  const t = tierOf(r);
  const i = TIERS.indexOf(t.tier);
  if (i === 5) return { k: Math.min(1, (r - 1700) / 300), next: null };
  const from = i === 0 ? (t.div === 3 ? 0 : t.div === 2 ? 1000 : 1050) : TIER_MIN[i] + (3 - t.div) * 50;
  const to = i === 0 ? (t.div === 3 ? 1000 : t.div === 2 ? 1050 : 1100) : from + 50;
  return { k: Math.max(0, Math.min(1, (r - from) / (to - from))), next: to };
}

// ---------------------------------------------------------------- AI rivals (always labelled AI)
export interface Rival {
  name: string;
  rating: number;
  els: [El, El];
  ai: true;
}
const RIVAL_NAMES = ['Dex Volta', 'Tess Quickstep', 'Tova Swift', 'Kai Rook', 'Sena Hart', 'Rex Calder', 'Ivy Marsh', 'Otto Grim', 'Lena Frost', 'Zane Arc', 'Pia Lark', 'Cole Brand', 'Nia Storm', 'Hugo Drift', 'Yara Peak', 'Finn Vale', 'Rhea Stone', 'Max Pulse', 'Ada Flint', 'Leo Gale', 'Suki Reed', 'Omar Crest', 'Taro Bolt', 'Rina Sol', 'Ben Thorn'];
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}
/** the rivals of a day: each has a fixed base rating and drifts up to 30 points a day, so the board moves */
export function rivals(ms: number): Rival[] {
  const day = Math.floor(ms / 86_400_000);
  return RIVAL_NAMES.map((name) => {
    const h = hash(name);
    const drift = ((Math.imul(h ^ day, 2654435761) >>> 0) % 61) - 30;
    const a = ELS[h % 10];
    let b = ELS[(h >>> 4) % 10];
    if (b === a) b = ELS[(ELS.indexOf(a) + 3) % 10];
    return { name, rating: 900 + (h % 900) + drift, els: [a, b] as [El, El], ai: true as const };
  }).sort((x, y) => y.rating - x.rating);
}
/** the Practice Match bot: the rival nearest the player's rating */
export function practiceRival(ms: number, rating: number): Rival {
  return rivals(ms).reduce((best, r) => (Math.abs(r.rating - rating) < Math.abs(best.rating - rating) ? r : best));
}
