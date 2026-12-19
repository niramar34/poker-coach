// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
import { describe, expect, it } from 'vitest';
import { applyAction, computePots, splitPot, totalChips } from '../src/engine';
import { setupHand } from './helpers';

describe('computePots', () => {
  it('single pot when everyone contributes equally', () => {
    const pots = computePots([
      { total: 100, folded: false }, { total: 100, folded: false }, { total: 100, folded: true },
    ]);
    expect(pots).toEqual([{ amount: 300, eligible: [0, 1] }]);
  });

  it('builds side pots for multiple all-ins', () => {
    // A all-in 50, B all-in 150, C and D 300 each.
    const pots = computePots([
      { total: 50, folded: false }, { total: 150, folded: false },
      { total: 300, folded: false }, { total: 300, folded: false },
    ]);
    expect(pots).toEqual([
      { amount: 200, eligible: [0, 1, 2, 3] },
      { amount: 300, eligible: [1, 2, 3] },
      { amount: 300, eligible: [2, 3] },
    ]);
    expect(pots.reduce((a, p) => a + p.amount, 0)).toBe(800);
  });

  it('folded chips go into the pots but folded players are not eligible', () => {
    const pots = computePots([
      { total: 200, folded: true }, { total: 100, folded: false }, { total: 300, folded: false },
    ]);
    // Level 100: 100+100+100 = 300 (eligible 1,2). Level 300: 100 (folded) + 200 = 300 (eligible 2).
    expect(pots).toEqual([
      { amount: 300, eligible: [1, 2] },
      { amount: 300, eligible: [2] },
    ]);
  });
});

describe('splitPot', () => {
  it('splits evenly', () => {
    const m = splitPot(200, [1, 3], 0, 4);
    expect(m.get(1)).toBe(100);
    expect(m.get(3)).toBe(100);
  });
  it('odd chip goes to first winner left of the dealer', () => {
    // Dealer seat 2, winners 1 and 3 -> seat 3 is first left of dealer.
    const m = splitPot(101, [1, 3], 2, 4);
    expect(m.get(3)).toBe(51);
    expect(m.get(1)).toBe(50);
    // Dealer seat 0 -> seat 1 first.
    const m2 = splitPot(101, [1, 3], 0, 4);
    expect(m2.get(1)).toBe(51);
  });
  it('three-way split with two odd chips', () => {
    const m = splitPot(302, [0, 1, 2], 1, 3); // order: 2, 0, 1
    expect(m.get(2)).toBe(101);
    expect(m.get(0)).toBe(101);
    expect(m.get(1)).toBe(100);
  });
});

describe('side pots in a real hand', () => {
  it('awards main and side pots to the right players', () => {
    // Seats: 0 (short, best hand), 1 (medium, second best), 2 (big), 3 (big, worst)
    let s = setupHand([100, 300, 1000, 1000], 0, {
      hole: ['As Ah', 'Ks Kh', '7c 2d', 'Qc Qd'],
      board: '3c 8d 9h Js 4s',
    });
    const before = totalChips(s);
    // Dealer 0, SB 1, BB 2, UTG = 3 first to act.
    expect(s.toAct).toBe(3);
    s = applyAction(s, { type: 'raise', to: 1000 }); // seat 3 all-in
    s = applyAction(s, { type: 'call' }); // seat 0 all-in 100
    s = applyAction(s, { type: 'call' }); // seat 1 all-in 300
    s = applyAction(s, { type: 'call' }); // seat 2 calls 1000
    expect(s.handOver).toBe(true);
    expect(totalChips(s)).toBe(before);
    const r = s.result!;
    // Main 400 -> seat 0 (aces). Side 1: 600 -> seat 1 (kings). Side 2: 1400 -> seat 3 (queens beat 7-2).
    expect(r.pots.map((p) => p.amount)).toEqual([400, 600, 1400]);
    expect(r.pots.map((p) => p.winners)).toEqual([[0], [1], [3]]);
    expect(s.players.map((p) => p.stack)).toEqual([400, 600, 0, 1400]);
  });

  it('splits a tied pot with odd chip left of the dealer', () => {
    // Board plays a straight for everyone.
    let s = setupHand([1000, 1000, 1000], 0, {
      hole: ['2c 3d', '2h 3s', '2d 4c'],
      board: 'Tc Jd Qh Ks Ah',
      bb: 10,
    });
    // dealer 0, sb 1, bb 2. Seat 0 calls, seat 1 folds 5 -> pot 25.
    s = applyAction(s, { type: 'call' });
    s = applyAction(s, { type: 'fold' });
    s = applyAction(s, { type: 'check' });
    for (let k = 0; k < 6; k++) s = applyAction(s, { type: 'check' });
    expect(s.handOver).toBe(true);
    // Pot 25 split between seats 2 and 0; seat 2 (first left of dealer among winners... seat 1 folded) gets 13.
    expect(s.result!.pots[0].shares).toEqual({ 0: 12, 2: 13 });
  });
});
