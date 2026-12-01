/** Screen registry and navigation (?page=<name> in the address bar, so every screen has its own link). */
import { ELS, profile, type El } from './save';
import type { Keys } from './fight';
import type { G } from './ui';

export type PageName =
  | 'gallery' | 'title' | 'lobby' | 'road' | 'customise' | 'roster' | 'versus' | 'fight' | 'victory' | 'levelup'
  | 'ranked' | 'pause' | 'settings' | 'zombie' | 'bestiary' | 'icons' | 'keyart' | 'poster' | 'register' | 'starter' | 'partner';
export interface Page {
  title: string;
  /** heroes the page needs loaded before it draws */
  heroes?: () => El[];
  /** pictures the page needs before it draws */
  load?(): Promise<void>;
  enter?(): void;
  /** called when another page takes over */
  leave?(next: PageName): void;
  step?(): void;
  draw(g: G, t: number): void;
  key?(e: KeyboardEvent): void;
}
export const pages = {} as Record<PageName, Page>;
export interface Match {
  p1: El;
  p2: El;
  p2Name: string;
  p2Lv: number;
  mode: 'road' | 'ranked' | 'local' | 'quick' | 'training' | 'tutorial';
  /** arena element (gemini/stages/<el>arena); default: the opponent's */
  arena?: El;
  /** an online match (gemini/ranked): the other side's keys come over the network */
  net?: NetLink;
  /** Ranked's Practice Match vs Bot: clearly a bot, reduced XP, no rating change */
  practice?: boolean;
}
/** one side of an online match: lead and partner, each with its level and class */
export interface NetSquad {
  lead: El;
  mate: El;
  lv: [number, number];
  cls: [string | null, string | null];
}
/**
 * An online match, lockstep: both machines run the same fight from the same seed and the same keys, so only keys
 * travel. The fight asks for each tick's keys and waits (does not step) while the other side's have not arrived.
 */
export interface NetLink {
  /** the side this machine plays: 1 on the left, 2 on the right */
  side: 1 | 2;
  ranked: boolean;
  seed: number;
  names: [string, string];
  squads: [NetSquad, NetSquad];
  /** this tick's keys of side 1 and side 2, or null to wait; `hash` is the fight state (desync check) */
  tick(local: Keys, hash: () => string): [Keys, Keys] | null;
  /** the match ended on this machine; returns the expected rating change shown until the server confirms */
  finish(winner: 1 | 2): number | undefined;
  /** Escape during the fight */
  escape(): void;
  /** drawn over the fight: connection state and the forfeit button */
  overlay(g: G, t: number): void;
}
/** first element after `from` in the element order (skipping `step - 1`) that is not in `avoid` */
export function pickEl(from: El, step: number, avoid: El[]): El {
  const i = ELS.indexOf(from);
  for (let k = 0; k < ELS.length; k++) {
    const e = ELS[(i + step + k) % ELS.length];
    if (!avoid.includes(e)) return e;
  }
  return from;
}
/**
 * The benched hero of each side (tag swap). The player brings their squad partner; the tutorial has none yet and
 * the sparring dummy fights alone. Opponents get a fixed partner from their element, so a fight is the same each time.
 */
export function matesOf(m: Match): [El | null, El | null] {
  if (m.net) return [m.net.squads[0].mate, m.net.squads[1].mate];
  const solo = m.mode === 'tutorial' || m.mode === 'training';
  let a: El | null = m.mode === 'tutorial' ? null : profile.partner;
  if (a === m.p1) a = null;
  if (a && a === m.p2 && m.mode === 'local') a = pickEl(m.p1, 1, [m.p1, m.p2]);
  if (!a && !solo) a = pickEl(m.p1, 1, [m.p1, m.p2]);
  const b: El | null = solo ? null : pickEl(m.p2, 3, [m.p1, m.p2, ...(a ? [a] : [])]);
  return [a, b];
}
/** the player's own heroes in a match (leader and tag partner): only these earn hero XP and level up */
export function myHeroes(m: Match): El[] {
  if (m.net) {
    const s = m.net.squads[m.net.side - 1];
    return [s.lead, s.mate].filter((e) => profile.heroes.includes(e));
  }
  const [a] = matesOf(m);
  return [m.p1, ...(a ? [a] : [])].filter((e) => profile.heroes.includes(e));
}
export interface Result {
  winner: 1 | 2;
  mode: Match['mode'];
  xp: number;
  coins: number;
  levelUp: boolean;
  rp?: number;
  score?: number;
  wave?: number;
}
export const nav = {
  name: 'title' as PageName,
  match: { p1: 'fire', p2: 'water', p2Name: 'Root', p2Lv: 22, mode: 'quick' } as Match,
  result: null as Result | null,
  /** the last game frame (pause backdrop) */
  snapshot: null as HTMLCanvasElement | null,
  /** page to return to from pause or settings */
  back: 'lobby' as PageName,
  /** page the Level Up page continues to (the page that was asked for when a level-up was waiting) */
  afterLevelUp: 'lobby' as PageName,
  go: (_name: PageName): void => undefined,
};
