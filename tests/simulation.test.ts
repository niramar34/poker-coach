// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Large randomized simulations. These check invariants that must hold in
 * every hand, no matter what players do:
 *  - total chips at the table never change (except explicit rebuys),
 *  - no stack ever goes negative,
 *  - every hand terminates, the board has 5 cards at showdown,
 *  - no card is ever dealt twice,
 *  - pots paid out equal chips put in.
 */
import { describe, expect, it } from 'vitest';
import {
  applyAction, createTable, legalActions, startHand, seededRng, totalChips,
  type GameState, type PlayerAction, type Rng, type TableConfig,
} from '../src/engine';
import { decideBot, makeBotSeats, type Difficulty } from '../src/ai/bots';

/** Random legal action, biased so hands don't end too quickly. */
function randomAction(s: GameState, rng: Rng): PlayerAction {
  const l = legalActions(s);
  const r = rng();
  if (l.canRaise && r < 0.25) {
    const kind = rng();
    const to = kind < 0.2 ? l.maxRaiseTo
      : kind < 0.4 ? l.minRaiseTo
      : l.minRaiseTo + Math.floor(rng() * (l.maxRaiseTo - l.minRaiseTo + 1));
    return { type: 'raise', to };
  }
  if (l.canCheck) return { type: 'check' };
  if (r < 0.75) return { type: 'call' };
  return { type: 'fold' };
}

function checkHandInvariants(s: GameState, expectedChips: number) {
  expect(totalChips(s)).toBe(expectedChips);
  for (const p of s.players) {
    expect(p.stack).toBeGreaterThanOrEqual(0);
    expect(p.bet).toBeGreaterThanOrEqual(0);
  }
  // Unique cards across hole cards, board and the remaining deck.
  const seen = new Set<number>();
  const all = [...s.board, ...s.deck, ...s.players.flatMap((p) => p.hole)];
  for (const c of all) {
    expect(seen.has(c)).toBe(false);
    seen.add(c);
  }
}

function runHands(
  hands: number,
  numPlayers: number,
  seed: number,
  chooser: (s: GameState, rng: Rng) => PlayerAction,
  config: TableConfig,
) {
  const rng = seededRng(seed);
  const seats = Array.from({ length: numPlayers }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isHuman: false }));
  let s = createTable(config, seats);
  let chips = totalChips(s);
  let played = 0;
  for (let h = 0; h < hands; h++) {
    if (s.gameOver) break;
    // Cash: rebuy anyone busted (the engine does this for bots when botsRebuy is set).
    const before = s.players.reduce((a, p) => a + p.buyIns, 0);
    s = startHand(s, rng);
    if (s.gameOver) break;
    chips += s.players.reduce((a, p) => a + p.buyIns, 0) - before;
    played++;
    checkHandInvariants(s, chips);
    let steps = 0;
    while (!s.handOver) {
      s = applyAction(s, chooser(s, rng));
      checkHandInvariants(s, chips);
      if (++steps > 500) throw new Error('Hand did not terminate');
    }
    if (s.result!.showdown) expect(s.board).toHaveLength(5);
    // Paid out = put in
    const paid = s.result!.pots.reduce((a, p) => a + p.amount, 0);
    expect(paid).toBe(s.result!.contributed.reduce((a, b) => a + b, 0));
    const shares = s.result!.pots.reduce((a, p) => a + Object.values(p.shares).reduce((x, y) => x + y, 0), 0);
    expect(shares).toBe(paid);
  }
  return { s, played };
}

const cash: TableConfig = { mode: 'cash', blinds: { sb: 5, bb: 10 }, startingStack: 1000, botsRebuy: true };
const tourney = (handsPerLevel = 5): TableConfig => ({
  mode: 'tournament',
  blinds: { sb: 10, bb: 20 },
  startingStack: 1500,
  handsPerLevel,
  blindLevels: [
    { sb: 10, bb: 20 }, { sb: 25, bb: 50 }, { sb: 50, bb: 100 }, { sb: 100, bb: 200 },
    { sb: 200, bb: 400 }, { sb: 400, bb: 800 }, { sb: 800, bb: 1600 },
  ],
});

describe('random-action fuzzing', () => {
  for (const n of [2, 3, 6, 9]) {
    it(`conserves chips over 2000 random hands with ${n} players`, () => {
      const { played } = runHands(2000, n, 1000 + n, randomAction, cash);
      expect(played).toBe(2000);
    });
  }

  it('conserves chips with uneven, tiny stacks (many side pots)', () => {
    const rng = seededRng(77);
    for (let game = 0; game < 300; game++) {
      const n = 2 + Math.floor(rng() * 8);
      const seats = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, isHuman: false }));
      let s = createTable({ mode: 'cash', blinds: { sb: 5, bb: 10 }, startingStack: 100 }, seats);
      s.players.forEach((p) => { p.stack = 1 + Math.floor(rng() * 300); p.buyIns = p.stack; });
      const chips = totalChips(s);
      for (let h = 0; h < 20 && !s.gameOver; h++) {
        s = startHand(s, rng);
        if (s.gameOver) break;
        while (!s.handOver) {
          s = applyAction(s, randomAction(s, rng));
          expect(totalChips(s)).toBe(chips);
        }
      }
    }
  });
});

describe('bot vs bot', () => {
  const diffs: Difficulty[] = ['beginner', 'intermediate', 'advanced'];
  it('cash game: 1500 hands of mixed-difficulty bots, chips conserved', () => {
    const rng0 = seededRng(4242);
    const seats = makeBotSeats(6, rng0);
    const config = cash;
    const rng = seededRng(99);
    let s = createTable(config, seats);
    let chips = totalChips(s);
    for (let h = 0; h < 1500; h++) {
      const before = s.players.reduce((a, p) => a + p.buyIns, 0);
      s = startHand(s, rng);
      chips += s.players.reduce((a, p) => a + p.buyIns, 0) - before;
      let steps = 0;
      while (!s.handOver) {
        const d = decideBot(s, rng, { difficulty: diffs[s.toAct % 3], iterations: 20 });
        s = applyAction(s, d.action, d.reason);
        if (++steps > 300) throw new Error('loop');
      }
      expect(totalChips(s)).toBe(chips);
    }
  });

  it('tournaments always finish with one winner holding all chips, places 1..N', () => {
    for (let t = 0; t < 30; t++) {
      const rng = seededRng(500 + t);
      const n = 2 + (t % 8);
      let s = createTable(tourney(), makeBotSeats(n, rng));
      const chips = totalChips(s);
      let hands = 0;
      while (!s.gameOver) {
        s = startHand(s, rng);
        if (s.gameOver) break;
        while (!s.handOver) {
          const d = decideBot(s, rng, { difficulty: diffs[(s.toAct + t) % 3], iterations: 15 });
          s = applyAction(s, d.action);
        }
        expect(totalChips(s)).toBe(chips);
        if (++hands > 3000) throw new Error('tournament did not finish');
      }
      const winners = s.players.filter((p) => p.stack > 0);
      expect(winners).toHaveLength(1);
      expect(winners[0].stack).toBe(chips);
      const places = s.players.map((p) => p.place).sort((a, b) => a! - b!);
      expect(places).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    }
  });

  it('blind levels rise every N hands', () => {
    const rng = seededRng(3);
    let s = createTable(tourney(3), makeBotSeats(3, rng));
    const seen: number[] = [];
    for (let h = 0; h < 7; h++) {
      s = startHand(s, rng);
      seen.push(s.blinds.bb);
      while (!s.handOver) s = applyAction(s, legalActions(s).canCheck ? { type: 'check' } : { type: 'fold' });
    }
    expect(seen).toEqual([20, 20, 20, 50, 50, 50, 100]);
  });
});
