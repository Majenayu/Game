// Ranked rules on the client, and that they match the server's. Run from Stickbound/: npx vitest run gemini/ranked
import { describe, expect, it } from 'vitest';
import { hits } from '../../tests/words.test';
import * as server from '../../server/lib/rating.mjs';
import { divisionProgress, eloDelta, practiceRival, rivals, seasonCarry, seasonEnd, seasonId, seasonNumber, seasonReward, tierLabel, tierOf, timeLeft } from './rating';

describe('ranked rules', () => {
  it('tiers follow the GDD thresholds', () => {
    expect(tierOf(0).tier).toBe('bronze');
    expect(tierOf(1099).tier).toBe('bronze');
    expect(tierOf(1100).tier).toBe('silver');
    expect(tierOf(1250).tier).toBe('gold');
    expect(tierOf(1400).tier).toBe('platinum');
    expect(tierOf(1550).tier).toBe('diamond');
    expect(tierOf(1700)).toEqual({ tier: 'champion', div: 0 });
    expect(server.TIER_MIN).toEqual([0, 1100, 1250, 1400, 1550, 1700]);
  });
  it('divisions: III, II, I inside each tier', () => {
    expect(tierLabel(1000)).toBe('Bronze II');
    expect(tierLabel(900)).toBe('Bronze III');
    expect(tierLabel(1060)).toBe('Bronze I');
    expect(tierLabel(1260)).toBe('Gold III');
    expect(tierLabel(1300)).toBe('Gold II');
    expect(tierLabel(1399)).toBe('Gold I');
    expect(tierLabel(1800)).toBe('Champion');
    expect(divisionProgress(1325)).toEqual({ k: 0.5, next: 1350 });
    expect(divisionProgress(1100).next).toBe(1150);
  });
  it('client and server agree on Elo and seasons', () => {
    for (const [a, b] of [[1000, 1000], [1400, 1000], [900, 1600], [1700, 1690]])
      for (const w of [true, false]) expect(eloDelta(a, b, w)).toBe(server.eloDelta(a, b, w ? 1 : 0));
    const t = Date.UTC(2026, 10, 17, 9, 38);
    expect(seasonId(t)).toBe(server.seasonId(t));
    expect(seasonCarry(1600)).toBe(server.seasonCarry(1600));
  });
  it('season numbers, end and countdown', () => {
    expect(seasonNumber('2026-11')).toBe(1);
    expect(seasonNumber('2027-02')).toBe(4);
    const t = Date.UTC(2026, 10, 16, 18, 38);
    expect(seasonEnd(t)).toBe(Date.UTC(2026, 11, 1));
    expect(timeLeft(t)).toBe('14d 05h 22m');
  });
  it('season reward only after playing', () => {
    expect(seasonReward(1300, 0)).toBe(0);
    expect(seasonReward(1300, 3)).toBe(340);
    expect(seasonReward(1800, 1)).toBe(700);
  });
  it('25 AI rivals, sorted, two different elements, ratings move at most 30 a day', () => {
    const d1 = rivals(Date.UTC(2026, 10, 24));
    const d2 = rivals(Date.UTC(2026, 10, 25));
    expect(d1).toHaveLength(25);
    for (let i = 1; i < 25; i++) expect(d1[i].rating).toBeLessThanOrEqual(d1[i - 1].rating);
    for (const r of d1) {
      expect(r.els[0]).not.toBe(r.els[1]);
      expect(r.ai).toBe(true);
      const o = d2.find((x) => x.name === r.name)!;
      expect(Math.abs(o.rating - r.rating)).toBeLessThanOrEqual(60);
    }
    expect(Math.abs(practiceRival(Date.UTC(2026, 10, 24), 1000).rating - 1000)).toBeLessThan(150);
  });
  it('no banned words in rival names', () => {
    expect(rivals(0).flatMap((r) => hits(r.name))).toEqual([]);
  });
});
