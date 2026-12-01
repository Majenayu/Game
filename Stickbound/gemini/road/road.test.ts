// Champion Road design rules. Run from Stickbound/: npx vitest run gemini/road
import { describe, expect, it } from 'vitest';
import { BEATS } from '../../src/content/elements';
import { hits } from '../../tests/words.test';
import { CHAMPIONS, DISTRICTS, ENDINGS, NULL, PREMISE, SUMMIT, TOTAL, districtsDone, isCleared, isOpen, nullElement, rewardFor, totals } from './data';

describe('champion road design', () => {
  it('has 8 districts of 5 champions, each ending with its boss, then Null', () => {
    expect(DISTRICTS).toHaveLength(8);
    expect(TOTAL).toBe(41);
    for (const d of DISTRICTS) {
      expect(d.champions).toHaveLength(5);
      expect(d.champions.map((c) => c.boss)).toEqual([false, false, false, false, true]);
    }
    expect(CHAMPIONS[40]).toBe(NULL);
    CHAMPIONS.forEach((c, i) => expect(c.index).toBe(i));
  });
  it('every champion has its own name', () => {
    expect(new Set(CHAMPIONS.map((c) => c.name)).size).toBe(41);
  });
  it('levels and AI strength rise along the road, bosses above their district', () => {
    for (let i = 1; i < TOTAL; i++) expect(CHAMPIONS[i].level).toBeGreaterThan(CHAMPIONS[i - 1].level);
    for (let i = 1; i < 40; i++) if (!CHAMPIONS[i].boss && !CHAMPIONS[i - 1].boss) expect(CHAMPIONS[i].ai).toBeGreaterThanOrEqual(CHAMPIONS[i - 1].ai);
    for (const c of CHAMPIONS) {
      expect(c.ai).toBeGreaterThanOrEqual(0.7);
      expect(c.ai).toBeLessThanOrEqual(1.15);
    }
    expect(CHAMPIONS[0].level).toBe(1);
    expect(NULL.level).toBe(45);
  });
  it('first-win rewards grow, bosses and Null give a fixed chest, rematches give no bonus', () => {
    for (let i = 1; i < 40; i++) if (!CHAMPIONS[i].boss && !CHAMPIONS[i - 1].boss) expect(CHAMPIONS[i].coins).toBeGreaterThanOrEqual(CHAMPIONS[i - 1].coins);
    for (const c of CHAMPIONS) {
      expect(!!c.chest).toBe(c.boss);
      expect(rewardFor(c, c.index).xp).toBe(c.xp);
      expect(rewardFor(c, c.index + 1)).toEqual({ coins: 0, xp: 0 });
    }
    const ids = CHAMPIONS.filter((c) => c.chest).map((c) => c.chest!.cosmetic.id);
    expect(new Set(ids).size).toBe(9);
    const t = totals();
    expect(t.coins).toBeGreaterThan(20000);
    expect(t.cosmetics).toBe(9);
  });
  it('a champion opens once every champion before it is beaten', () => {
    expect(isOpen(0, 0)).toBe(true);
    expect(isOpen(1, 0)).toBe(false);
    expect(isOpen(5, 5)).toBe(true);
    expect(isCleared(4, 5)).toBe(true);
    expect(districtsDone(4)).toBe(0);
    expect(districtsDone(5)).toBe(1);
    expect(districtsDone(41)).toBe(8);
  });
  it('Null fights with an element that beats the player', () => {
    for (const el of Object.keys(BEATS) as Array<keyof typeof BEATS>) expect(BEATS[nullElement(el)]).toContain(el);
  });
  it('no banned or borrowed words in any player-facing line', () => {
    const lines = [
      ...PREMISE,
      SUMMIT.name,
      SUMMIT.blurb,
      ...Object.values(ENDINGS).flatMap((e) => [e.button, e.title, ...e.lines]),
      ...DISTRICTS.flatMap((d) => [d.name, d.blurb, d.cleared]),
      ...CHAMPIONS.flatMap((c) => [c.name, c.role, ...c.intro, c.outro, c.taunt, c.chest?.title ?? '', c.chest?.cosmetic.name ?? '']),
    ];
    for (const l of lines) expect(hits(l), l).toEqual([]);
  });
});
