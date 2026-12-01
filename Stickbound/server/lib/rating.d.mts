// Types for rating.mjs (the client test checks both sides agree).
export const K: number;
export const START: number;
export const TIER_MIN: number[];
export function eloDelta(a: number, b: number, score: number): number;
export function seasonId(ms: number): string;
export function seasonCarry(r: number): number;
export function cleanName(raw: unknown, fallback: string): string;
