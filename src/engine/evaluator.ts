// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Hand evaluator for Texas Hold'em.
 *
 * `evaluate(cards)` takes 5, 6 or 7 cards (fewer is allowed for partial hands) and returns the best 5-card hand:
 *   - category: 0 = High card ... 8 = Straight flush (a Royal flush is an
 *     ace-high straight flush; `isRoyal` flags it for display)
 *   - ranks: tie-break ranks, most significant first (e.g. Full house K-K-K-7-7
 *     -> [13, 7]; Two pair -> [high pair, low pair, kicker])
 *   - value: a single comparable integer. Higher value = better hand; equal
 *     value = exact tie (split pot).
 *
 * The algorithm works directly on rank counts and suit groups (no lookup
 * tables), which is easy to read and verify, and fast enough for Monte Carlo.
 */

import type { Card } from './cards';
import { rankOf, suitOf } from './cards';

export enum HandCategory {
  HighCard = 0,
  Pair = 1,
  TwoPair = 2,
  Trips = 3,
  Straight = 4,
  Flush = 5,
  FullHouse = 6,
  Quads = 7,
  StraightFlush = 8,
}

export interface HandValue {
  category: HandCategory;
  /** Tie-break ranks, most significant first. */
  ranks: number[];
  /** Comparable score: category in the top bits, then up to 5 ranks of 4 bits each. */
  value: number;
  isRoyal: boolean;
}

function score(category: HandCategory, ranks: number[]): HandValue {
  let v = category;
  for (let i = 0; i < 5; i++) v = v * 16 + (ranks[i] ?? 0);
  return { category, ranks, value: v, isRoyal: category === HandCategory.StraightFlush && ranks[0] === 14 };
}

/**
 * Given a bitmask of present ranks (bit r set for rank r, 2..14), return the
 * high card of the best straight, or 0. Handles the wheel A-2-3-4-5 (high = 5).
 */
function straightHigh(mask: number): number {
  for (let hi = 14; hi >= 6; hi--) {
    const need = 0b11111 << (hi - 4);
    if ((mask & need) === need) return hi;
  }
  // Wheel: A,2,3,4,5 (ace counts low)
  const wheel = (1 << 14) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5);
  return (mask & wheel) === wheel ? 5 : 0;
}

export function evaluate(cards: readonly Card[]): HandValue {
  // Fewer than 5 cards is allowed (a "partial" hand: pairs/trips/quads only),
  // which the outs counter uses to see what the board alone makes.
  if (cards.length < 1 || cards.length > 7) throw new Error('evaluate() needs 1-7 cards');

  const counts = new Array<number>(15).fill(0);
  const bySuit: number[][] = [[], [], [], []];
  let mask = 0;
  for (const c of cards) {
    const r = rankOf(c);
    counts[r]++;
    bySuit[suitOf(c)].push(r);
    mask |= 1 << r;
  }

  // --- Flush / straight flush -------------------------------------------
  const flushSuit = bySuit.find((s) => s.length >= 5);
  if (flushSuit) {
    let fmask = 0;
    for (const r of flushSuit) fmask |= 1 << r;
    const sf = straightHigh(fmask);
    if (sf) return score(HandCategory.StraightFlush, [sf]);
  }

  // Group ranks by multiplicity, highest rank first.
  const quads: number[] = [];
  const trips: number[] = [];
  const pairs: number[] = [];
  const singles: number[] = [];
  for (let r = 14; r >= 2; r--) {
    const n = counts[r];
    if (n === 4) quads.push(r);
    else if (n === 3) trips.push(r);
    else if (n === 2) pairs.push(r);
    else if (n === 1) singles.push(r);
  }

  // --- Four of a kind -----------------------------------------------------
  if (quads.length) {
    const q = quads[0];
    // Kicker: highest other rank of any multiplicity.
    let kicker = 0;
    for (let r = 14; r >= 2; r--) if (r !== q && counts[r] > 0) { kicker = r; break; }
    return score(HandCategory.Quads, [q, kicker]);
  }

  // --- Full house (trips + pair, or two sets of trips) ---------------------
  if (trips.length && (trips.length > 1 || pairs.length)) {
    const t = trips[0];
    const p = Math.max(trips[1] ?? 0, pairs[0] ?? 0);
    return score(HandCategory.FullHouse, [t, p]);
  }

  // --- Flush ---------------------------------------------------------------
  if (flushSuit) {
    const top = [...flushSuit].sort((a, b) => b - a).slice(0, 5);
    return score(HandCategory.Flush, top);
  }

  // --- Straight ------------------------------------------------------------
  const st = straightHigh(mask);
  if (st) return score(HandCategory.Straight, [st]);

  // --- Three of a kind -----------------------------------------------------
  if (trips.length) {
    const kick = [...pairs, ...singles].sort((a, b) => b - a).slice(0, 2);
    return score(HandCategory.Trips, [trips[0], ...kick]);
  }

  // --- Two pair (with 7 cards there may be three pairs) ---------------------
  if (pairs.length >= 2) {
    const [p1, p2] = pairs;
    const rest = [...pairs.slice(2), ...singles].sort((a, b) => b - a);
    return score(HandCategory.TwoPair, [p1, p2, rest[0]]);
  }

  // --- One pair --------------------------------------------------------------
  if (pairs.length === 1) {
    return score(HandCategory.Pair, [pairs[0], ...singles.slice(0, 3)]);
  }

  // --- High card ---------------------------------------------------------------
  return score(HandCategory.HighCard, singles.slice(0, 5));
}

/** Compare two hands: >0 if a wins, <0 if b wins, 0 for a tie. */
export const compareHands = (a: HandValue, b: HandValue): number => a.value - b.value;

/**
 * Pick the actual 5 cards that make the best hand (for highlighting at
 * showdown). Brute-forces the 21 combinations of 7 cards — only used for UI.
 */
export function bestFiveCards(cards: readonly Card[]): Card[] {
  const best = evaluate(cards).value;
  const n = cards.length;
  if (n === 5) return [...cards];
  const idx = [0, 1, 2, 3, 4];
  const combos: number[][] = [];
  const rec = (start: number, chosen: number[]) => {
    if (chosen.length === 5) { combos.push([...chosen]); return; }
    for (let i = start; i < n; i++) { chosen.push(i); rec(i + 1, chosen); chosen.pop(); }
  };
  rec(0, []);
  for (const c of combos) {
    const five = c.map((i) => cards[i]);
    if (evaluate(five).value === best) return five;
  }
  return idx.map((i) => cards[i]);
}
