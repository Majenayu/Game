/**
 * Champion Road progress. The number of champions beaten is the screens profile's `road` field (so the lobby and
 * the fight screens read the same value); the rest (titles, the chosen ending, story already seen, the fight in
 * progress) is kept under its own key until this is merged into gemini/screens/save.ts.
 */
import { myHeroes, nav } from '../screens/nav';
import { addXp, profile, save, type El } from '../screens/save';
import { CHAMPIONS, ENDINGS, TOTAL, districtOf, elementOf, rewardFor, type Champion, type District, type Ending, type Reward } from './data';

export interface RoadState {
  titles: string[];
  /** title shown under the player's name */
  title: string | null;
  ending: Ending | null;
  /** story parts already shown: 'premise', 'd<n>' (district cleared), 'end' */
  seen: string[];
  /** the road fight in progress: which champion, and how many were beaten before it */
  pending: { index: number; before: number } | null;
}
const KEY = 'ek.road';
export const road: RoadState = (() => {
  const fresh: RoadState = { titles: [], title: null, ending: null, seen: [], pending: null };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh, ...(JSON.parse(raw) as Partial<RoadState>) };
  } catch {
    /* fresh state */
  }
  return fresh;
})();
export function saveRoad(): void {
  localStorage.setItem(KEY, JSON.stringify(road));
}
/** champions beaten so far, 0..41 */
export const cleared = (): number => Math.max(0, Math.min(TOTAL, profile.road | 0));
/**
 * If a road fight was left without a result (page closed, quit from pause), put the beaten count back.
 * Call this when the road screen opens.
 */
export function repair(): void {
  if (!road.pending) return;
  profile.road = Math.max(profile.road, road.pending.before);
  road.pending = null;
  save();
  saveRoad();
}
/** the match for a champion; the fight AI in gemini/screens/play.ts reads profile.road, so it is set to the champion's index during the fight */
export function startFight(c: Champion): { p1: El; p2: El; p2Name: string; p2Lv: number; arena: El } {
  road.pending = { index: c.index, before: cleared() };
  saveRoad();
  profile.road = c.index;
  return { p1: profile.hero, p2: elementOf(c, profile.hero), p2Name: c.name, p2Lv: c.level, arena: c.arena as El };
}
export interface Outcome {
  champion: Champion;
  won: boolean;
  /** first-clear reward added on top of the match reward (empty on a rematch or a loss) */
  bonus: Reward;
  levelUp: boolean;
  /** the district this win finished (its boss fell for the first time) */
  district: District | null;
  /** Null beaten for the first time: the player picks an ending next */
  final: boolean;
}
/** settles the fight in progress after the match screen reported its winner; returns null if there was none */
export function settle(winner: 1 | 2): Outcome | null {
  const p = road.pending;
  if (!p) return null;
  const c = CHAMPIONS[p.index];
  const won = winner === 1;
  const bonus: Reward = won ? rewardFor(c, p.before) : { coins: 0, xp: 0 };
  const first = won && c.index === p.before;
  profile.road = first ? p.before + 1 : p.before;
  let levelUp = false;
  if (bonus.coins) profile.coins += bonus.coins;
  if (bonus.xp) levelUp = addXp(bonus.xp, myHeroes(nav.match));
  if (bonus.chest) {
    if (!profile.owned.includes(bonus.chest.cosmetic.id)) profile.owned.push(bonus.chest.cosmetic.id);
    if (c.index < 40 && !road.titles.includes(bonus.chest.title)) {
      road.titles.push(bonus.chest.title);
      road.title = bonus.chest.title;
    }
  }
  road.pending = null;
  save();
  saveRoad();
  return { champion: c, won, bonus, levelUp, district: first && c.boss && c.index < 40 ? districtOf(c.index) : null, final: first && c.index === 40 };
}
/** the player's choice after Null: gives that ending's title */
export function chooseEnding(e: Ending): void {
  road.ending = e;
  const t = ENDINGS[e].title;
  if (!road.titles.includes(t)) road.titles.push(t);
  road.title = t;
  saveRoad();
}
