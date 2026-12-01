// Rating rules shared with the client (gemini/ranked/rating.ts keeps the same numbers; a test checks both agree).
// GDD: Elo with K = 32, tiers Bronze 0, Silver 1100, Gold 1250, Platinum 1400, Diamond 1550, Champion 1700,
// monthly seasons (UTC), at a new season the rating moves halfway back to 1000.

export const K = 32;
export const START = 1000;
export const TIER_MIN = [0, 1100, 1250, 1400, 1550, 1700];

/** rating change for a player rated `a` against `b`; `score` 1 win, 0 loss */
export function eloDelta(a, b, score) {
  const expected = 1 / (1 + 10 ** ((b - a) / 400));
  return Math.round(K * (score - expected));
}

/** season id 'YYYY-MM' (UTC) for a time in ms */
export function seasonId(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** the rating carried into a new season */
export const seasonCarry = (r) => Math.round((r + START) / 2);

/** a name other players may see: 3 to 20 of letters, digits, space . _ - and no blocked words */
const BLOCK = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'rape', 'nazi', 'hitler', 'porn', 'dick', 'cock', 'pussy', 'whore', 'slut', 'retard'];
export function cleanName(raw, fallback) {
  const s = String(raw ?? '').replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  const flat = s.toLowerCase().replace(/0/g, 'o').replace(/[1!]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/[^a-z]/g, '');
  if (s.length < 3 || BLOCK.some((w) => flat.includes(w))) return fallback;
  return s;
}
