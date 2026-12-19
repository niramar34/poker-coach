// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
import {
  createTable, startHand, seededRng, parseCards, type GameState, type TableConfig, type Card,
} from '../src/engine';

export const cashConfig = (bb = 10, stack = 1000): TableConfig => ({
  mode: 'cash', blinds: { sb: bb / 2, bb }, startingStack: stack,
});

/**
 * Build a table with the given stacks and start a hand with the button on `dealer`.
 * Optionally rig the hole cards (by seat) and board.
 */
export function setupHand(
  stacks: number[],
  dealer: number,
  opts: { hole?: string[]; board?: string; seed?: number; bb?: number } = {},
): GameState {
  const seats = stacks.map((_, i) => ({ id: `p${i}`, name: `P${i}`, isHuman: i === 0 }));
  let s = createTable(cashConfig(opts.bb ?? 10), seats);
  s.players.forEach((p, i) => { p.stack = stacks[i]; p.buyIns = stacks[i]; });
  // startHand moves the button to the next seat with chips, so start one seat earlier.
  const n = stacks.length;
  let prev = (dealer - 1 + n) % n;
  while (stacks[prev] <= 0) prev = (prev - 1 + n) % n;
  s.dealer = prev;
  s = startHand(s, seededRng(opts.seed ?? 1));
  if (opts.hole || opts.board) rig(s, opts.hole, opts.board);
  return s;
}

/** Replace hole cards and the remaining deck so the board comes out as given. */
export function rig(s: GameState, hole?: string[], board?: string): void {
  const used = new Set<Card>();
  if (hole) hole.forEach((h, i) => { if (h) { s.players[i].hole = parseCards(h); s.players[i].hole.forEach((c) => used.add(c)); } });
  s.players.forEach((p) => p.hole.forEach((c) => used.add(c)));
  const boardCards = board ? parseCards(board) : [];
  boardCards.forEach((c) => used.add(c));
  const rest = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c));
  // Deck pops from the end: burn, flop x3, burn, turn, burn, river.
  const seq: Card[] = [];
  const take = () => rest.pop()!;
  const b = [...boardCards];
  while (b.length < 5) b.push(take());
  seq.push(take(), b[0], b[1], b[2], take(), b[3], take(), b[4]);
  s.deck = [...rest, ...seq.reverse()];
}
