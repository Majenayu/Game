/**
 * The player profile for the screens (local only, in localStorage): coins, XP and level, rank points, the picked
 * hero, owned and equipped cosmetics, Champion Road progress and the settings. No real money anywhere.
 */
export type El = 'fire' | 'water' | 'ice' | 'lightning' | 'wind' | 'earth' | 'leaf' | 'light' | 'gravity' | 'time';
export const ELS: El[] = ['fire', 'water', 'ice', 'lightning', 'wind', 'earth', 'leaf', 'light', 'gravity', 'time'];
export interface Profile {
  /** set once the player has typed a name and picked a starting hero */
  registered: boolean;
  /** the first tutorial is finished */
  tutorial: boolean;
  name: string;
  /** squad leader (the hero the player fights with) */
  hero: El;
  /** second hero in the squad, picked after the tutorial */
  partner: El | null;
  /** day of the daily counters below (yyyy-mm-dd) */
  day: string;
  /** today's Daily Quest counters (QuestId to count) and the quests already claimed today */
  qc: Partial<Record<QuestId, number>>;
  qDone: QuestId[];
  /** last day the Daily Streak reward was claimed */
  claimed: string;
  /** days claimed in the current 7-day Daily Streak chain */
  daily: number;
  coins: number;
  embers: number;
  xp: number;
  level: number;
  rp: number;
  streak: number;
  wins: number;
  road: number;
  owned: string[];
  equipped: Record<string, string>;
  squad: El[];
  heroLv: Record<El, number>;
  /** hero XP toward each hero's next level: only heroes that fought in a match earn it */
  heroXp: Record<El, number>;
  /** heroes the player owns: the starter and the partner are free, the others are unlocked with coins */
  heroes: El[];
  /** class the player chose for each hero on the roster (unset: the hero's own class) */
  cls: Partial<Record<El, string>>;
  music: number;
  sfx: number;
  graphics: 'high' | 'medium' | 'low';
  reduced: boolean;
  shake: boolean;
  colorblind: boolean;
  best: number;
}
const KEY = 'ek.screens.player';
const fresh = (): Profile => ({
  registered: false,
  tutorial: false,
  name: '',
  hero: 'fire',
  partner: null,
  day: '',
  qc: {},
  qDone: [],
  claimed: '',
  daily: 0,
  coins: 1000,
  embers: 0,
  xp: 0,
  level: 1,
  rp: 1000,
  streak: 0,
  wins: 0,
  road: 0,
  owned: [],
  equipped: {},
  squad: [],
  heroLv: { fire: 1, water: 1, ice: 1, lightning: 1, wind: 1, earth: 1, leaf: 1, light: 1, gravity: 1, time: 1 },
  heroXp: { fire: 0, water: 0, ice: 0, lightning: 0, wind: 0, earth: 0, leaf: 0, light: 0, gravity: 0, time: 0 },
  heroes: [],
  cls: {},
  music: 0.8,
  sfx: 0.9,
  graphics: 'high',
  reduced: false,
  shake: true,
  colorblind: false,
  best: 0,
});
export const profile: Profile = (() => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = { ...fresh(), ...(JSON.parse(raw) as Partial<Profile>) };
      p.heroXp = { ...fresh().heroXp, ...p.heroXp };
      // older saves: the heroes already in the squad are owned
      if (!p.heroes.length && p.registered) p.heroes = [...new Set([p.hero, ...(p.partner ? [p.partner] : []), ...p.squad])];
      return p;
    }
  } catch {
    /* fresh profile */
  }
  return fresh();
})();
export function save(): void {
  localStorage.setItem(KEY, JSON.stringify(profile));
}
/** today's date, local time */
export const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** the day before `day` (yyyy-mm-dd), local time */
export function dayBefore(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const p = new Date(y, m - 1, d - 1);
  return `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, '0')}-${String(p.getDate()).padStart(2, '0')}`;
}
/** starts the daily counters again on a new day */
export function rollDay(): void {
  const t = today();
  if (profile.day === t) return;
  profile.day = t;
  profile.qc = {};
  profile.qDone = [];
  save();
}

// ---------------------------------------------------------------- Daily Quests
/** a quest kind: what it counts (a daily counter in profile.qc), the goal and its reward */
export interface QuestDef {
  id: QuestId;
  text: string;
  goal: number;
  coins: number;
  xp: number;
}
export type QuestId = 'win' | 'hits' | 'zombie' | 'powers' | 'ult' | 'swap' | 'road' | 'ko' | 'combo' | 'train';
export const QUEST_POOL: QuestDef[] = [
  { id: 'win', text: 'Win 3 fights', goal: 3, coins: 300, xp: 400 },
  { id: 'hits', text: 'Land 50 hits', goal: 50, coins: 200, xp: 250 },
  { id: 'zombie', text: 'Play a Zombie Survival run', goal: 1, coins: 150, xp: 200 },
  { id: 'powers', text: 'Use 15 powers', goal: 15, coins: 200, xp: 250 },
  { id: 'ult', text: 'Fire 2 ultimates', goal: 2, coins: 250, xp: 300 },
  { id: 'swap', text: 'Tag swap 5 times in fights', goal: 5, coins: 150, xp: 200 },
  { id: 'road', text: 'Beat a Champion Road champion', goal: 1, coins: 300, xp: 350 },
  { id: 'ko', text: 'Knock out 4 heroes', goal: 4, coins: 250, xp: 300 },
  { id: 'combo', text: 'Land a 5-hit combo', goal: 1, coins: 200, xp: 250 },
  { id: 'train', text: 'Land 30 hits in Training', goal: 30, coins: 100, xp: 150 },
];
/** today's three quests: picked from the pool by the date, so they are the same all day and change each day */
export function todaysQuests(): QuestDef[] {
  rollDay();
  let h = 2166136261;
  for (const c of profile.day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const pool = [...QUEST_POOL];
  const out: QuestDef[] = [];
  for (let i = 0; i < 3; i++) {
    h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out;
}
/** counts something the quests track (today only) */
export function questCount(id: QuestId, n = 1): void {
  rollDay();
  profile.qc[id] = (profile.qc[id] ?? 0) + n;
}
/** a quest's counter for a value that only needs to be reached once (combo length) */
export function questBest(id: QuestId, v: number, goal: number): void {
  rollDay();
  if (v >= goal) profile.qc[id] = Math.max(profile.qc[id] ?? 0, 1);
}
export const questProgress = (q: QuestDef): number => Math.min(q.goal, profile.qc[q.id] ?? 0);
export const questReady = (q: QuestDef): boolean => questProgress(q) >= q.goal && !profile.qDone.includes(q.id);
/** quests finished but not yet claimed (the red dot on the lobby tile) */
export const questsToClaim = (): number => todaysQuests().filter(questReady).length;
/** pays a finished quest once; returns whether the player levelled up, or null if it cannot be claimed */
export function claimQuest(q: QuestDef): { levelUp: boolean } | null {
  if (!questReady(q)) return null;
  profile.qDone.push(q.id);
  profile.coins += q.coins;
  return { levelUp: addXp(q.xp) };
}

// ---------------------------------------------------------------- Daily Streak
/** the 7-day reward chain; day 7 is the chest */
export const STREAK_REWARDS: Array<{ coins: number; xp: number }> = [
  { coins: 100, xp: 0 },
  { coins: 150, xp: 100 },
  { coins: 200, xp: 0 },
  { coins: 250, xp: 200 },
  { coins: 300, xp: 0 },
  { coins: 400, xp: 300 },
  { coins: 1000, xp: 600 },
];
/**
 * The streak state today: `done` days of the current 7-day chain are claimed. Missing a day breaks the chain
 * (back to day 1); after day 7 a new chain starts.
 */
export function streakState(): { done: number; today: number; canClaim: boolean; broken: boolean } {
  const t = today();
  if (profile.claimed === t) {
    const done = ((profile.daily - 1) % 7) + 1;
    return { done, today: done, canClaim: false, broken: false };
  }
  const kept = profile.claimed !== '' && profile.claimed === dayBefore(t);
  const broken = profile.claimed !== '' && !kept;
  const done = kept ? profile.daily % 7 : 0;
  return { done, today: done + 1, canClaim: true, broken };
}
/** claims today's Daily Streak reward */
export function dailyClaim(): { ok: boolean; coins: number; xp: number; day: number; levelUp: boolean } {
  const s = streakState();
  if (!s.canClaim) return { ok: false, coins: 0, xp: 0, day: s.today, levelUp: false };
  const r = STREAK_REWARDS[s.today - 1];
  profile.daily = s.done + 1;
  profile.claimed = today();
  profile.coins += r.coins;
  const levelUp = r.xp > 0 ? addXp(r.xp) : (save(), false);
  return { ok: true, coins: r.coins, xp: r.xp, day: s.today, levelUp };
}
/** XP needed for the next player level */
export const xpNeed = (lv: number) => 800 + lv * 40;
/** hero XP needed for a hero's next level; heroes stop at HERO_MAX */
export const heroNeed = (lv: number) => 1000 + lv * 80;
export const HERO_MAX = 50;
/** one hero that grew in the last level-up */
export interface HeroGrowth {
  hero: El;
  from: number;
  to: number;
}
/** the last level-up, for the Level Up page: the player level and each hero from the match that levelled up */
/** `pending` stays true until the Level Up page has been shown (main.ts shows it before the next page) */
export const lastLevelUp: { from: number; to: number; heroes: HeroGrowth[]; pending: boolean } = { from: 1, to: 1, heroes: [], pending: false };
/** a hero's XP toward the next level as 0..1 (1 at HERO_MAX) and as "x / y XP" */
export const heroXpFrac = (el: El): number => ((profile.heroLv[el] ?? 1) >= HERO_MAX ? 1 : (profile.heroXp[el] ?? 0) / heroNeed(profile.heroLv[el] ?? 1));
export const heroXpText = (el: El): string =>
  (profile.heroLv[el] ?? 1) >= HERO_MAX ? 'MAX' : `${Math.floor(profile.heroXp[el] ?? 0).toLocaleString('en-US')} / ${heroNeed(profile.heroLv[el] ?? 1).toLocaleString('en-US')} XP`;
/**
 * Adds XP. The player always gets it; each hero in `heroes` (the ones that fought in the match) gets the same as
 * hero XP, and only those heroes level up. Quests and the Daily Streak pass no heroes. Returns true when the player
 * or one of those heroes levelled up.
 */
export function addXp(n: number, heroes: El[] = []): boolean {
  const from = profile.level;
  profile.xp += n;
  while (profile.xp >= xpNeed(profile.level)) {
    profile.xp -= xpNeed(profile.level);
    profile.level++;
  }
  const grown: HeroGrowth[] = [];
  for (const el of [...new Set(heroes)]) {
    const lv0 = profile.heroLv[el] ?? 1;
    let lv = lv0;
    let xp = (profile.heroXp[el] ?? 0) + n;
    while (lv < HERO_MAX && xp >= heroNeed(lv)) {
      xp -= heroNeed(lv);
      lv++;
    }
    profile.heroLv[el] = lv;
    profile.heroXp[el] = lv >= HERO_MAX ? 0 : xp;
    if (lv > lv0) grown.push({ hero: el, from: lv0, to: lv });
  }
  const up = profile.level > from || grown.length > 0;
  if (up && lastLevelUp.pending) {
    // not shown yet (two rewards in a row): add this one to it
    lastLevelUp.to = profile.level;
    for (const gr of grown) {
      const had = lastLevelUp.heroes.find((h) => h.hero === gr.hero);
      if (had) had.to = gr.to;
      else lastLevelUp.heroes.push(gr);
    }
  } else if (up) Object.assign(lastLevelUp, { from, to: profile.level, heroes: grown, pending: true });
  save();
  return up;
}

// ---------------------------------------------------------------- hero unlocks (coins only, no real money)
/** coins to unlock a hero; the first hero and the partner are picked free during the first steps */
export const HERO_PRICE: Record<El, number> = {
  fire: 1500, water: 1500, ice: 1500, earth: 1500, wind: 1500, leaf: 1500, lightning: 2000, light: 2500, gravity: 2500, time: 2500,
};
export const ownsHero = (el: El): boolean => profile.heroes.includes(el);
/** gives a hero for free (the starter and partner picks) */
export function grantHero(el: El): void {
  if (!ownsHero(el)) profile.heroes.push(el);
  save();
}
/** spends coins on a hero; returns false when the player cannot afford it or already owns it */
export function buyHero(el: El): boolean {
  if (ownsHero(el) || profile.coins < HERO_PRICE[el]) return false;
  profile.coins -= HERO_PRICE[el];
  profile.heroes.push(el);
  save();
  return true;
}
export const TIERS = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion'] as const;
export type Tier = (typeof TIERS)[number];
/** lowest rating of each tier (GDD: Elo, Bronze 0, Silver 1100, Gold 1250, Platinum 1400, Diamond 1550, Champion 1700) */
export const TIER_MIN = [0, 1100, 1250, 1400, 1550, 1700];
/**
 * The tier and division (3 lowest, 1 highest; Champion has none: 0) of a rating. Silver to Diamond split their 150
 * points into three divisions of 50; Bronze is III below 1000, II from 1000, I from 1050.
 */
export function tierOf(rp: number): { tier: Tier; div: number } {
  let i = 0;
  while (i < 5 && rp >= TIER_MIN[i + 1]) i++;
  if (i === 5) return { tier: TIERS[5], div: 0 };
  const from = i === 0 ? 950 : TIER_MIN[i];
  const div = 3 - Math.max(0, Math.min(2, Math.floor((rp - from) / 50)));
  return { tier: TIERS[i], div };
}
