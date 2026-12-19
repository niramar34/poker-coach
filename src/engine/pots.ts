// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Pot construction (main pot + side pots) and pot distribution.
 *
 * Side pots are built from each player's total contribution for the hand.
 * For every distinct contribution level of a player still in the hand, a
 * pot layer is created containing min(contribution, level) - min(contribution,
 * previous level) from *every* player (folded players' chips count, but they
 * are never eligible to win). Only non-folded players who contributed at
 * least that level are eligible for the layer.
 */

export interface Contribution {
  /** Chips this player put in during the whole hand. */
  total: number;
  folded: boolean;
}

export interface Pot {
  amount: number;
  /** Player indices (into the contributions array) who can win this pot. */
  eligible: number[];
}

export function computePots(contribs: readonly Contribution[]): Pot[] {
  const levels = Array.from(
    new Set(contribs.filter((c) => !c.folded && c.total > 0).map((c) => c.total)),
  ).sort((a, b) => a - b);

  const pots: Pot[] = [];
  let prev = 0;
  for (const level of levels) {
    let amount = 0;
    const eligible: number[] = [];
    contribs.forEach((c, i) => {
      amount += Math.max(0, Math.min(c.total, level) - prev);
      if (!c.folded && c.total >= level) eligible.push(i);
    });
    if (amount > 0) {
      // Merge with previous pot when the eligible set is identical
      // (happens when folded players' chips create a level of their own).
      const last = pots[pots.length - 1];
      if (last && last.eligible.join(',') === eligible.join(',')) last.amount += amount;
      else pots.push({ amount, eligible });
    }
    prev = level;
  }

  // Defensive: chips from folded players above the highest live level (should
  // not happen after uncalled bets are returned) go into the last pot.
  const leftover = contribs.reduce((s, c) => s + Math.max(0, c.total - prev), 0);
  if (leftover > 0 && pots.length) pots[pots.length - 1].amount += leftover;

  return pots;
}

/**
 * Split a pot between the given winners. Odd chips that cannot be split
 * evenly go one at a time to the winners closest to the left of the dealer
 * (clockwise), as per standard rules.
 *
 * @returns map of player index -> chips won from this pot
 */
export function splitPot(
  amount: number,
  winners: readonly number[],
  dealer: number,
  numSeats: number,
): Map<number, number> {
  const result = new Map<number, number>();
  if (winners.length === 0) return result;
  const share = Math.floor(amount / winners.length);
  let odd = amount - share * winners.length;
  // Order winners by seat distance clockwise from the dealer (dealer+1 first).
  const ordered = [...winners].sort(
    (a, b) => ((a - dealer - 1 + numSeats) % numSeats) - ((b - dealer - 1 + numSeats) % numSeats),
  );
  for (const w of ordered) {
    let won = share;
    if (odd > 0) { won++; odd--; }
    result.set(w, won);
  }
  return result;
}
