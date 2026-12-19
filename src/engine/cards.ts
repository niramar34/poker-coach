// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Card primitives.
 *
 * A card is encoded as a single integer 0..51:
 *   rank = Math.floor(card / 4) + 2   (2..14, where 11=J, 12=Q, 13=K, 14=A)
 *   suit = card % 4                   (0=clubs, 1=diamonds, 2=hearts, 3=spades)
 *
 * Plain numbers keep game state trivially JSON-serialisable (for localStorage)
 * and make the evaluator fast enough to simulate thousands of hands.
 */

export type Card = number;
export type Suit = 0 | 1 | 2 | 3;

export const SUIT_CHARS = ['c', 'd', 'h', 's'] as const;
export const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'] as const;
export const RANK_CHARS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;

export const rankOf = (c: Card): number => (c >> 2) + 2;
export const suitOf = (c: Card): Suit => (c & 3) as Suit;
export const makeCard = (rank: number, suit: number): Card => ((rank - 2) << 2) | suit;

/** "As" -> card, "Td" -> card. Throws on bad input (used mainly by tests and lessons). */
export function parseCard(s: string): Card {
  const r = RANK_CHARS.indexOf(s[0].toUpperCase() as (typeof RANK_CHARS)[number]);
  const su = SUIT_CHARS.indexOf(s[1].toLowerCase() as (typeof SUIT_CHARS)[number]);
  if (r < 0 || su < 0 || s.length !== 2) throw new Error(`Bad card: ${s}`);
  return makeCard(r + 2, su);
}

/** "As Kd 7h" -> cards */
export const parseCards = (s: string): Card[] => s.trim().split(/\s+/).filter(Boolean).map(parseCard);

export const cardToString = (c: Card): string => RANK_CHARS[rankOf(c) - 2] + SUIT_CHARS[suitOf(c)];
export const rankChar = (rank: number): string => RANK_CHARS[rank - 2];

/** All 52 cards in order. */
export const fullDeck = (): Card[] => Array.from({ length: 52 }, (_, i) => i);
