// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Position names (UTG, MP, HJ, CO, BTN, SB, BB) for a table of 2–9 active players.
 *
 * Positions are assigned clockwise starting from the small blind.
 * Heads-up the dealer is also the small blind; we label that seat "SB" and
 * the dealer button (D) marker shows it is the button as well.
 */

export type PositionName =
  | 'BTN' | 'SB' | 'BB' | 'UTG' | 'UTG+1' | 'UTG+2' | 'MP' | 'MP+1' | 'HJ' | 'CO';

/** Position names in order starting from SB, for n active players. */
const ORDER: Record<number, PositionName[]> = {
  2: ['SB', 'BB'],
  3: ['SB', 'BB', 'BTN'],
  4: ['SB', 'BB', 'UTG', 'BTN'],
  5: ['SB', 'BB', 'UTG', 'CO', 'BTN'],
  6: ['SB', 'BB', 'UTG', 'MP', 'CO', 'BTN'],
  7: ['SB', 'BB', 'UTG', 'MP', 'HJ', 'CO', 'BTN'],
  8: ['SB', 'BB', 'UTG', 'UTG+1', 'MP', 'HJ', 'CO', 'BTN'],
  9: ['SB', 'BB', 'UTG', 'UTG+1', 'MP', 'MP+1', 'HJ', 'CO', 'BTN'],
};

/**
 * @param activeSeats seat indices of players dealt into the hand, in clockwise order
 * @param sbSeat the small-blind seat
 * @returns map seat -> position name
 */
export function assignPositions(activeSeats: readonly number[], sbSeat: number): Map<number, PositionName> {
  const n = activeSeats.length;
  const names = ORDER[n] ?? ORDER[9];
  const start = activeSeats.indexOf(sbSeat);
  const map = new Map<number, PositionName>();
  for (let i = 0; i < n; i++) map.set(activeSeats[(start + i) % n], names[i]);
  return map;
}

/** Rough position category used by the coach and bots. */
export type PositionGroup = 'early' | 'middle' | 'late' | 'blinds';

export function positionGroup(p: PositionName): PositionGroup {
  switch (p) {
    case 'UTG': case 'UTG+1': case 'UTG+2': return 'early';
    case 'MP': case 'MP+1': case 'HJ': return 'middle';
    case 'CO': case 'BTN': return 'late';
    default: return 'blinds';
  }
}
