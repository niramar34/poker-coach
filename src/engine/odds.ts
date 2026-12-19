// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Odds helpers for the coach and the bots:
 *  - outs counting on the flop / turn
 *  - "chance to improve" from outs (exact, not the rule of 2 and 4)
 *  - Monte Carlo equity against N random opponent hands
 *  - pot odds
 */

import type { Card } from './cards';
import { fullDeck, rankOf } from './cards';
import { evaluate, HandCategory } from './evaluator';
import type { Rng } from './rng';

export interface OutsInfo {
  outs: number;
  /** The cards that count as outs. */
  cards: Card[];
  /** Probability (0..1) to hit at least one out by the river. */
  chance: number;
  /** Categories you could improve to. */
  improvesTo: HandCategory[];
}

/**
 * Count outs: unseen cards that improve the player's hand to a better
 * category in a way that uses the player's hole cards. Not counted: cards
 * that only improve the board for everyone (e.g. pairing the board when you
 * hold a pair) and cards that only make an underpair to the board. Only meaningful on the flop (2 cards to come) and the
 * turn (1 card to come).
 */
export function countOuts(hole: readonly Card[], board: readonly Card[]): OutsInfo | null {
  if (board.length < 3 || board.length > 4) return null;
  const known = new Set([...hole, ...board]);
  const current = evaluate([...hole, ...board]);
  const boardRanks = new Set(board.map(rankOf));
  const maxBoardRank = Math.max(...board.map(rankOf));
  const outs: Card[] = [];
  const improves = new Set<HandCategory>();

  for (const c of fullDeck()) {
    if (known.has(c)) continue;
    const next = evaluate([...hole, ...board, c]);
    if (next.category <= current.category) continue;
    // The improvement must come from our hand, not just the board.
    const boardOnly = evaluate([...board, c]);
    if (boardOnly.category >= next.category) continue;
    // Pairing the board when we already have a pair gives everyone two pair:
    // don't count it as an out.
    if (boardRanks.has(rankOf(c)) && current.category >= HandCategory.Pair &&
        next.category <= HandCategory.TwoPair) continue;
    // Making a pair below the top board card (e.g. pairing a 5 on a K-9-8
    // board) rarely wins: only pairing an overcard counts as an out.
    if (next.category === HandCategory.Pair && current.category === HandCategory.HighCard &&
        rankOf(c) < maxBoardRank) continue;
    outs.push(c);
    improves.add(next.category);
  }

  const unseen = 52 - known.size;
  const n = outs.length;
  const chance = board.length === 3
    ? 1 - ((unseen - n) / unseen) * ((unseen - 1 - n) / (unseen - 1))
    : n / unseen;
  return { outs: n, cards: outs, chance, improvesTo: [...improves].sort((a, b) => b - a) };
}

/**
 * Estimate win probability (ties count half) against `opponents` random
 * hands by Monte Carlo simulation.
 */
export function equity(
  hole: readonly Card[],
  board: readonly Card[],
  opponents: number,
  rng: Rng,
  iterations = 400,
): number {
  if (opponents <= 0) return 1;
  const known = new Set([...hole, ...board]);
  const rest = fullDeck().filter((c) => !known.has(c));
  const need = 5 - board.length;
  let score = 0;
  const deck = rest.slice();

  for (let it = 0; it < iterations; it++) {
    // Partial Fisher-Yates: draw only the cards we need.
    const draw = need + opponents * 2;
    for (let k = 0; k < draw; k++) {
      const j = k + Math.floor(rng() * (deck.length - k));
      const t = deck[k]; deck[k] = deck[j]; deck[j] = t;
    }
    const fullBoard = [...board, ...deck.slice(0, need)];
    const mine = evaluate([...hole, ...fullBoard]).value;
    let best = 0;
    let ties = 0;
    let lost = false;
    for (let o = 0; o < opponents; o++) {
      const oh = [deck[need + o * 2], deck[need + o * 2 + 1]];
      const v = evaluate([...oh, ...fullBoard]).value;
      if (v > mine) { lost = true; break; }
      if (v === mine) ties++;
      if (v > best) best = v;
    }
    if (!lost) score += ties > 0 ? 1 / (ties + 1) : 1;
  }
  return score / iterations;
}

/** Pot odds: the fraction of the final pot you have to put in to call. */
export const potOdds = (toCall: number, pot: number): number => (toCall <= 0 ? 0 : toCall / (pot + toCall));

// ---------------------------------------------------------------------------
// Preflop strength
// ---------------------------------------------------------------------------

export type PreflopClass = 'premium' | 'strong' | 'playable' | 'weak';

/** Canonical hand name like "AKs", "QJo", "77". */
export function handCode(hole: readonly Card[]): string {
  const [a, b] = hole;
  const ra = rankOf(a), rb = rankOf(b);
  const hi = Math.max(ra, rb), lo = Math.min(ra, rb);
  const ch = (r: number) => '23456789TJQKA'[r - 2];
  if (hi === lo) return ch(hi) + ch(lo);
  return ch(hi) + ch(lo) + ((a & 3) === (b & 3) ? 's' : 'o');
}

/**
 * The Chen formula: a quick, well-known way to score starting hands
 * (roughly -1 .. 20). Used by bots for preflop thresholds.
 */
export function chenScore(hole: readonly Card[]): number {
  const [a, b] = hole;
  const ra = rankOf(a), rb = rankOf(b);
  const hi = Math.max(ra, rb), lo = Math.min(ra, rb);
  const base = (r: number) => (r === 14 ? 10 : r === 13 ? 8 : r === 12 ? 7 : r === 11 ? 6 : r / 2);
  let pts = base(hi);
  if (hi === lo) return Math.max(5, pts * 2);
  if ((a & 3) === (b & 3)) pts += 2;
  const gap = hi - lo - 1;
  pts -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (gap <= 1 && hi < 12) pts += 1;
  return Math.ceil(pts);
}

const PREMIUM = new Set(['AA', 'KK', 'QQ', 'JJ', 'AKs', 'AKo']);
const STRONG = new Set(['TT', '99', 'AQs', 'AQo', 'AJs', 'KQs', 'ATs', 'KJs']);
const PLAYABLE = new Set([
  '88', '77', '66', '55', '44', '33', '22',
  'A9s', 'A8s', 'A7s', 'A6s', 'A5s', 'A4s', 'A3s', 'A2s',
  'KTs', 'QJs', 'QTs', 'JTs', 'T9s', '98s', '87s', '76s', '65s',
  'AJo', 'ATo', 'KQo', 'KJo', 'QJo', 'K9s', 'J9s',
]);

/** Simple beginner-friendly label for a starting hand. */
export function preflopClass(hole: readonly Card[]): PreflopClass {
  const code = handCode(hole);
  if (PREMIUM.has(code)) return 'premium';
  if (STRONG.has(code)) return 'strong';
  if (PLAYABLE.has(code)) return 'playable';
  return 'weak';
}
