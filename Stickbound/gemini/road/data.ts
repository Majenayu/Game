/**
 * Champion Road: the whole design as data. 8 districts with 5 champions each (4 champions and a district boss),
 * then Null at the Summit: 41 fights. Levels, AI strength, arenas, story lines and every reward are set here, and
 * the rules below (unlocks, first-clear rewards, chests) are pure functions, so the screens and the tests read the
 * same numbers. Nothing random: every chest shows its fixed contents before the fight (no loot boxes).
 * Element ids and hero bodies are the screens' (gemini/screens/save.ts El); the matchup wheel is the game's
 * (src/content/elements.ts BEATS), used to pick Null's element.
 */
import { BEATS } from '../../src/content/elements';
import type { El } from '../screens/save';

/** arena folder element in gemini/stages (<arena>arena); 'shadow' is the Summit's glitch city */
export type ArenaKey = El | 'shadow';
export type ChestTier = 'bronze' | 'silver' | 'gold' | 'crystal' | 'legendary';
/** a cosmetic kind the screens can draw an icon for (gemini/screens/art.ts) */
export type CosmeticKind = 'visor' | 'bandana' | 'scarf' | 'goggles' | 'pads' | 'cape' | 'trail' | 'halo' | 'aura';
export interface Cosmetic {
  /** stored in the profile's owned list */
  id: string;
  name: string;
  kind: CosmeticKind;
  el: El;
}
export interface Chest {
  tier: ChestTier;
  coins: number;
  cosmetic: Cosmetic;
  /** player title earned with the chest */
  title: string;
}
export interface Champion {
  /** 0..40, the order on the road */
  index: number;
  name: string;
  /** shown under the name */
  role: string;
  /** hero the champion fights with; null = Null (copies an element that beats yours) */
  el: El | null;
  level: number;
  /** AI strength for gemini/screens heroAI (1 = full) */
  ai: number;
  arena: ArenaKey;
  boss: boolean;
  intro: [string, string];
  /** said after the player wins */
  outro: string;
  /** said when the player loses */
  taunt: string;
  /** first-clear bonus on top of the normal match reward */
  coins: number;
  xp: number;
  /** district bosses and Null */
  chest?: Chest;
}
export interface District {
  /** 1..8 */
  n: number;
  name: string;
  /** main element (colour, island look) */
  el: El;
  blurb: string;
  /** said when the district's boss falls */
  cleared: string;
  champions: Champion[];
}

export const PREMISE: string[] = [
  'Every summer the eight districts of Brightvale hold the Grand Circuit, a tournament for elemental stick fighters.',
  'Each district has five champions. Beat all five and the district gets its power core back.',
  'This year a masked fighter called Null took every core and waits at the Summit. Null has never been hit.',
  'You start at the Rooftop Gym with one hero, one partner and a lot of nerve. The road starts at the Molten Foundry.',
];
/** after Null falls: the player picks one ending, each gives its own title */
export const ENDINGS = {
  crown: {
    button: 'Take the crown',
    title: 'Champion of Brightvale',
    lines: [
      'You win the Grand Circuit. The eight power cores light up the moment Null falls.',
      'Null takes off the mask. Under it is a tired old champion who never lost a match in sixty years.',
      'He bows, hands you the crown and walks into the crowd. The districts cheer all night.',
    ],
  },
  rival: {
    button: 'Offer a rematch',
    title: "Null's Rival",
    lines: [
      'You win, but you hold out your hand instead of taking the crown.',
      'Null takes off the mask. "Nobody ever offered me a rematch," he says.',
      'Now Brightvale has two champions, a weekly rematch and a very happy crowd.',
    ],
  },
} as const;
export type Ending = keyof typeof ENDINGS;

// ---------------------------------------------------------------- numbers
/** champion level: one more per champion (Lv 1 to 40, bosses on 5, 10, ... 40), Null Lv 45 */
export const levelOf = (index: number, _boss: boolean): number => (index >= 40 ? 45 : 1 + index);
/** AI strength: 0.70 at the start, 1.00 at the last district, bosses +0.05, Null 1.15 */
export const aiOf = (index: number, boss: boolean): number => (index >= 40 ? 1.15 : Math.round((0.7 + (0.3 * index) / 39 + (boss ? 0.05 : 0)) * 100) / 100);
/** first-clear coins and XP on top of the match reward (win 500 coins and 1500 XP in gemini/screens) */
export const coinsOf = (index: number, boss: boolean): number => (index >= 40 ? 1500 : boss ? 300 + 25 * index : 100 + 10 * Math.round(2 * index));
export const xpOf = (index: number, boss: boolean): number => (index >= 40 ? 3000 : boss ? 800 + 40 * index : 200 + 10 * Math.round(1.5 * index));

const CHESTS: Record<number, Omit<Chest, 'cosmetic'> & { item: [string, CosmeticKind] }> = {
  1: { tier: 'bronze', coins: 500, item: ['Foundry Visor', 'visor'], title: 'Foundry Breaker' },
  2: { tier: 'bronze', coins: 600, item: ['Harbor Bandana', 'bandana'], title: 'Dock Boss' },
  3: { tier: 'silver', coins: 800, item: ['Bloom Scarf', 'scarf'], title: 'Garden Guardian' },
  4: { tier: 'silver', coins: 900, item: ['Frost Goggles', 'goggles'], title: 'Frost Breaker' },
  5: { tier: 'gold', coins: 1100, item: ['Rune Pads', 'pads'], title: 'Stone Mover' },
  6: { tier: 'gold', coins: 1200, item: ['Gale Cape', 'cape'], title: 'Sky Rider' },
  7: { tier: 'crystal', coins: 1500, item: ['Volt Trail', 'trail'], title: 'Spire Climber' },
  8: { tier: 'crystal', coins: 1700, item: ['Starfall Halo', 'halo'], title: 'Star Reader' },
};
export const CHEST_NAMES: Record<ChestTier, string> = { bronze: 'Bronze Chest', silver: 'Silver Chest', gold: 'Gold Chest', crystal: 'Crystal Chest', legendary: 'Legendary Chest' };
export const CHEST_COLS: Record<ChestTier, string> = { bronze: '#d8903e', silver: '#cfe0f0', gold: '#ffc93a', crystal: '#7fe8ff', legendary: '#c77dff' };

// ---------------------------------------------------------------- the road
type Row = [name: string, role: string, el: El, intro1: string, intro2: string, outro: string, taunt: string];
interface DistrictRow {
  name: string;
  el: El;
  /** arena of every fight here; null = each champion's own element */
  arena: ArenaKey | null;
  blurb: string;
  cleared: string;
  rows: [Row, Row, Row, Row, Row];
}
const ROAD: DistrictRow[] = [
  {
    name: 'Molten Foundry',
    el: 'fire',
    arena: 'fire',
    blurb: 'Furnaces, robot arms and rivers of lava. The Circuit starts hot.',
    cleared: 'The Foundry furnaces roar back to life. Next stop: the docks.',
    rows: [
      ['Cinder Cass', 'Furnace Apprentice', 'fire', 'First fight? Stand back from the lava.', 'And from me.', 'Okay, you can come closer now.', 'Too hot for you? Try again.'],
      ['Rivet Rosa', 'Crane Crew Chief', 'earth', 'I rivet steel beams all day.', 'You look easier than steel.', 'You were not easier.', 'Steel wins again. Get up.'],
      ['Smelt Sami', 'Slag Runner', 'fire', 'I run on hot slag. Barefoot.', 'Keep up if you can!', 'My feet need a break.', 'Too slow! The slag is faster.'],
      ['Pip and Pyra', 'Spark Twins', 'fire', 'There are two of us.', 'That means double sparks.', 'Double sparks, double loss.', 'Two of us, zero of you.'],
      ['Forgemaster Hale', 'Lord of the Foundry', 'fire', 'This furnace has burned for forty years.', 'Null tried to put it out. Try harder than Null.', 'The fire is yours to carry. Go.', 'The furnace stays mine.'],
    ],
  },
  {
    name: 'Hydro Dock',
    el: 'water',
    arena: 'water',
    blurb: 'Rainy docks, stacked containers and searchlights over black water.',
    cleared: 'The harbor lights come back on. The glass Dome is next.',
    rows: [
      ['Dock Dory', 'Deckhand', 'water', 'Mind the puddles.', 'They bite.', 'Okay, the puddles like you.', 'Splash! Mind your step next time.'],
      ['Captain Brine', 'Tugboat Captain', 'water', 'I pull ships for a living.', 'You are lighter than a ship.', 'Lighter, but much stronger.', 'Back to the harbor, rookie.'],
      ['Volta Marsh', 'Searchlight Tech', 'lightning', 'Water and wires. What could go wrong?', 'Everything. On you.', 'That went wrong. On me.', 'Shocking, right?'],
      ['Splash Kade', 'Harbor Diver', 'water', 'I can hold my breath for four minutes.', 'This fight will take one.', 'That took more than one.', 'One minute. Told you.'],
      ['Admiral Marina Vex', 'Queen of the Docks', 'water', 'Every ship in this harbor answers to me.', 'Null sank my flagship. You will not.', 'Sail on, rookie. The Dome is waiting.', 'The harbor keeps its queen.'],
    ],
  },
  {
    name: 'Verdant Dome',
    el: 'leaf',
    arena: 'leaf',
    blurb: 'A glass garden where the plants fight back.',
    cleared: 'The Dome glows green again. Cold air blows from the Cryo Lab.',
    rows: [
      ['Fern Odell', 'Gardener', 'leaf', 'Watch your step.', 'I planted traps everywhere.', 'I forgot where my own traps were.', 'Rooted! Better luck next season.'],
      ['Sola Reyes', 'Grow-Light Tech', 'light', 'My lamps grow plants overnight.', 'They can grow a loss for you too.', 'My lamps need new bulbs.', 'Lights out for you.'],
      ['Moss Mabel', 'Root Doctor', 'leaf', 'Roots drink rivers.', 'I drink tea. Then I win.', 'The tea was cold anyway.', 'More tea for me.'],
      ['Thistle', 'Thorn Sprinter', 'leaf', 'Thorns are fast if you are fast.', 'I am very fast.', 'You were faster.', 'Thorns everywhere. Ouch, right?'],
      ['Elder Bramble', 'Warden of the Dome', 'leaf', 'This garden remembers every fighter.', 'It will remember you falling.', 'The garden will remember you winning.', 'The roots hold. Try again.'],
    ],
  },
  {
    name: 'Cryo Lab',
    el: 'ice',
    arena: 'ice',
    blurb: 'A freezing lab full of steam, fog and frosted glass.',
    cleared: 'The lab tanks hum again. Down below, the Quarry runes are waking up.',
    rows: [
      ['Frost Fizz', 'Lab Intern', 'ice', 'Do not touch the tanks.', 'Or me.', 'I touched the tank. Ouch.', 'Frozen. Like I said.'],
      ['Zephyr Lin', 'Cooling Fan Tech', 'wind', 'My fans keep this lab cold.', 'Feel the breeze.', 'Fans off. You win.', 'Blown away!'],
      ['Doctor Rimesley', 'Cold Scientist', 'ice', 'I study the coldest fighters.', 'You are my next sample.', 'Sample result: you win.', 'Sample result: you need practice.'],
      ['Glacia Moon', 'Snow Skater', 'ice', 'I skate faster than you run.', 'Ice is my floor.', 'I slipped. You saw nothing.', 'Slip, slide, lose.'],
      ['Professor Frostmere', 'Head of the Cryo Lab', 'ice', 'I froze this whole lab in one second.', 'Null did not even shiver.', 'You made me shiver. Thank you.', 'Cool down and come back.'],
    ],
  },
  {
    name: 'Rune Quarry',
    el: 'earth',
    arena: 'earth',
    blurb: 'Old stone pits where glowing runes float in the air.',
    cleared: 'The Quarry runes shine again. Rails climb into the clouds above.',
    rows: [
      ['Pebble Pax', 'Rock Thrower', 'earth', 'I throw rocks. Big ones.', 'Bigger than you.', 'The rocks were heavy. I am tired.', 'Rocks beat rookies.'],
      ['Hux Heavy', 'Boulder Lifter', 'gravity', 'I lift boulders without touching them.', 'Watch this.', 'I dropped them. Sorry.', 'Heavy, right?'],
      ['Sandy Rourke', 'Dust Runner', 'earth', 'Sand in your eyes, sand in your shoes.', 'That is the Quarry welcome.', 'Shake out your shoes. You earned it.', 'More sand for you.'],
      ['Rune Sisters', 'Rune Carvers', 'earth', 'We carve runes into the stone.', 'Today we carve your name.', 'We carved it. Under "winner".', 'Your name is in the stone. Under "try again".'],
      ['Stone Warden Gorran', 'Keeper of the Quarry', 'earth', 'Nothing moves me.', 'Not even Null moved me.', 'You moved me. A little.', 'I am standing. Your turn to fall.'],
    ],
  },
  {
    name: 'Skyrail Heights',
    el: 'wind',
    arena: 'wind',
    blurb: 'Floating rails and islands high above the clouds.',
    cleared: 'The rails run again. On the horizon the Lightning Spire is flashing.',
    rows: [
      ['Kit Tallow', 'Rail Runner', 'wind', 'I jump twice. You jump once.', 'Math!', 'You caught me. Rude.', 'Double jump, double win.'],
      ['Tick Tamsin', 'Rail Timekeeper', 'time', 'Every train here leaves on time.', 'So will you. Off the rail.', 'Running late. Very late.', 'Right on time. Your loss, I mean.'],
      ['Gusty Mae', 'Cloud Surfer', 'wind', 'I surf the clouds.', 'You will fall through them.', 'The clouds dropped me.', 'Nice fall!'],
      ['Captain Vela', 'Sky Pilot', 'wind', 'I fly these rails at night.', 'Bad weather is my weather.', 'Clear skies for you.', 'Storm warning: you.'],
      ['Stormqueen Aira', 'Ruler of the Heights', 'wind', 'The wind answers to me.', 'Today it says no to you.', 'The wind changed its mind.', 'The wind says no again.'],
    ],
  },
  {
    name: 'Lightning Spire',
    el: 'lightning',
    arena: 'lightning',
    blurb: 'A neon city tower that pulls lightning out of the sky.',
    cleared: 'The Spire lights the whole city. Only the Observatory stands before the Summit.',
    rows: [
      ['Volt Kid', 'Spark Rookie', 'lightning', 'Zap! That was the warning.', 'The next one is not.', 'I am out of zaps.', 'Zap! Told you.'],
      ['Dyno Ray', 'Power Plant Boss', 'lightning', 'I power the whole district.', 'Try not to trip the breaker.', 'Breaker tripped. Lights out.', 'Full power. You never stood a chance.'],
      ['Rainy Rhea', 'Storm Chaser', 'water', 'Rain makes the bolts brighter.', 'Let it pour.', 'The rain stopped. So did I.', 'Soaked and shocked!'],
      ['Arc Duo', 'Blink Brothers', 'lightning', 'We hop behind you. Every time.', 'Look behind you. Too late.', 'You looked behind us first.', 'Behind you! Again!'],
      ['Highlord Tesca', 'Master of the Spire', 'lightning', 'Thunder bows to nobody.', 'Not to Null. Not to you.', 'Fine. One small bow.', 'The Spire does not bow.'],
    ],
  },
  {
    name: 'Starfall Observatory',
    el: 'time',
    arena: null,
    blurb: 'The last stop before the Summit, where light, gravity and time bend.',
    cleared: 'The Observatory opens its dome. The road to the Summit is open.',
    rows: [
      ['Lumen Ada', 'Star Watcher', 'light', 'I have counted every star.', 'Now I count your mistakes.', 'I lost count.', 'Mistake number one: fighting me.'],
      ['Spin Sasha', 'Moon Spinner', 'gravity', 'I spin around you like a moon.', 'You get dizzy, I win.', 'I got dizzy first.', 'Dizzy? I am not.'],
      ['Professor Hourne', 'Clock Keeper', 'time', 'I studied every fighter in the Circuit.', 'You are chapter thirty-nine.', 'I need to write a new chapter.', 'Chapter thirty-nine: the rookie falls.'],
      ['Duchess Vantor', 'Lady of the Well', 'gravity', 'I have watched a hundred Circuits.', 'Null is the only one who scared me.', 'Now you scare me too. Good.', 'Not scary yet. Come back.'],
      ['Grand Marshal Oda', 'Keeper of the Circuit', 'time', 'I run the Circuit. I let Null in.', 'Prove I was wrong to.', 'Go. Null is waiting at the Summit.', 'I was right about Null. And about you.'],
    ],
  },
];

const cosmeticFor = (d: number, el: El): Cosmetic => {
  const [name, kind] = CHESTS[d].item;
  return { id: `road:${name.toLowerCase().replace(/[^a-z]+/g, '-')}`, name, kind, el };
};

export const DISTRICTS: District[] = ROAD.map((d, di) => ({
  n: di + 1,
  name: d.name,
  el: d.el,
  blurb: d.blurb,
  cleared: d.cleared,
  champions: d.rows.map(([name, role, el, i1, i2, outro, taunt], s): Champion => {
    const index = di * 5 + s;
    const boss = s === 4;
    const c = CHESTS[di + 1];
    return {
      index,
      name,
      role,
      el,
      level: levelOf(index, boss),
      ai: aiOf(index, boss),
      arena: d.arena ?? el,
      boss,
      intro: [i1, i2],
      outro,
      taunt,
      coins: coinsOf(index, boss),
      xp: xpOf(index, boss),
      chest: boss ? { tier: c.tier, coins: c.coins, title: c.title, cosmetic: cosmeticFor(di + 1, d.el) } : undefined,
    };
  }),
}));

export const SUMMIT = {
  name: 'The Summit',
  blurb: 'A glitching tower above the city. Null waits at the top.',
};
export const NULL: Champion = {
  index: 40,
  name: 'Null',
  role: 'The Unbeaten',
  el: null,
  level: levelOf(40, true),
  ai: aiOf(40, true),
  arena: 'shadow',
  boss: true,
  intro: ['You are the first fighter to reach the Summit.', 'Hit me once. Just once. I want to feel it.'],
  outro: 'You hit me. I finally felt something.',
  taunt: 'Unbeaten. Climb again.',
  coins: coinsOf(40, true),
  xp: xpOf(40, true),
  chest: { tier: 'legendary', coins: 3000, title: 'the ending you choose', cosmetic: { id: 'road:null-aura', name: 'Null Aura', kind: 'aura', el: 'gravity' } },
};
export const CHAMPIONS: Champion[] = [...DISTRICTS.flatMap((d) => d.champions), NULL];
export const TOTAL = CHAMPIONS.length;

// ---------------------------------------------------------------- rules
/** district of a champion (null for Null) */
export const districtOf = (index: number): District | null => (index >= 40 ? null : DISTRICTS[Math.floor(index / 5)]);
/** a champion can be fought once every champion before it is beaten (cleared = champions beaten so far) */
export const isOpen = (index: number, cleared: number): boolean => index <= cleared;
export const isCleared = (index: number, cleared: number): boolean => index < cleared;
export const districtsDone = (cleared: number): number => Math.min(8, Math.floor(cleared / 5));
/** Null fights with the first element on the wheel that beats the player's leader */
export function nullElement(leader: El): El {
  const ids = Object.keys(BEATS) as El[];
  return ids.find((e) => (BEATS[e] as readonly string[]).includes(leader)) ?? 'gravity';
}
export const elementOf = (c: Champion, leader: El): El => c.el ?? nullElement(leader);
export interface Reward {
  coins: number;
  xp: number;
  chest?: Chest;
}
/** what a win against the champion adds on top of the match reward: everything the first time, nothing on a rematch */
export function rewardFor(c: Champion, cleared: number): Reward {
  if (isCleared(c.index, cleared)) return { coins: 0, xp: 0 };
  return { coins: c.coins + (c.chest?.coins ?? 0), xp: c.xp, chest: c.chest };
}
/** sum of every first-clear reward on the road (for the docs and tests) */
export function totals(): { coins: number; xp: number; cosmetics: number; titles: number } {
  let coins = 0;
  let xp = 0;
  for (const c of CHAMPIONS) {
    const r = rewardFor(c, 0);
    coins += r.coins;
    xp += r.xp;
  }
  return { coins, xp, cosmetics: CHAMPIONS.filter((c) => c.chest).length, titles: CHAMPIONS.filter((c) => c.chest).length };
}
