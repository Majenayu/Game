/**
 * The player's own season record (localStorage 'ek.ranked'): games, wins, peak and the last matches. The rating
 * itself is profile.rp (save.ts), which the online server confirms on every connect. A new season carries the
 * rating halfway back to 1000 and pays the tier reward once.
 */
import { profile, save } from '../screens/save';
import { seasonCarry, seasonId, seasonReward, START } from './rating';

export interface MatchLine {
  opp: string;
  won: boolean;
  /** rating change; 0 for friend rooms, practice and no contests */
  delta: number;
  kind: 'ranked' | 'friend' | 'practice';
  at: number;
}
export interface SeasonRecord {
  season: string;
  games: number;
  wins: number;
  peak: number;
  history: MatchLine[];
  /** coins paid at the last season change, shown once on the ladder */
  paid: { season: string; coins: number } | null;
}
const KEY = 'ek.ranked';
function load(): SeasonRecord {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<SeasonRecord>;
    if (r && typeof r.season === 'string') return { games: 0, wins: 0, peak: profile.rp, history: [], paid: null, ...r } as SeasonRecord;
  } catch {
    /* new record */
  }
  return { season: seasonId(Date.now()), games: 0, wins: 0, peak: Math.max(START, profile.rp), history: [], paid: null };
}
export const record: SeasonRecord = load();
export function saveRecord(): void {
  localStorage.setItem(KEY, JSON.stringify(record));
}
/** call on opening the ladder: rolls the season over when the month changed */
export function checkSeason(now: number): void {
  const s = seasonId(now);
  if (record.season === s) return;
  const coins = seasonReward(profile.rp, record.games);
  profile.coins += coins;
  profile.rp = seasonCarry(profile.rp);
  record.paid = { season: record.season, coins };
  record.season = s;
  record.games = 0;
  record.wins = 0;
  record.peak = profile.rp;
  record.history = [];
  save();
  saveRecord();
}
export function addLine(l: MatchLine): void {
  record.history.unshift(l);
  record.history = record.history.slice(0, 20);
  if (l.kind === 'ranked') {
    record.games++;
    if (l.won) record.wins++;
  }
  record.peak = Math.max(record.peak, profile.rp);
  saveRecord();
}
