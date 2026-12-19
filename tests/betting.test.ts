// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
import { describe, expect, it } from 'vitest';
import { applyAction, legalActions, potSize, startHand, seededRng, totalChips } from '../src/engine';
import { setupHand } from './helpers';

describe('blinds and preflop order', () => {
  it('6-max: SB/BB left of dealer, UTG acts first, BB acts last', () => {
    let s = setupHand([1000, 1000, 1000, 1000, 1000, 1000], 2);
    expect(s.dealer).toBe(2);
    expect(s.sb).toBe(3);
    expect(s.bb).toBe(4);
    expect(s.players[3].bet).toBe(5);
    expect(s.players[4].bet).toBe(10);
    expect(s.positions[5]).toBe('UTG');
    expect(s.positions[2]).toBe('BTN');
    expect(s.positions[1]).toBe('CO');
    expect(s.toAct).toBe(5);
    const order: number[] = [];
    while (s.street === 'preflop') {
      order.push(s.toAct);
      s = applyAction(s, legalActions(s).canCheck ? { type: 'check' } : { type: 'call' });
    }
    // UTG, MP, CO, BTN, SB, BB (BB gets the option and checks)
    expect(order).toEqual([5, 0, 1, 2, 3, 4]);
    // Postflop: first active left of the dealer (SB) acts first.
    expect(s.street).toBe('flop');
    expect(s.toAct).toBe(3);
  });

  it('BB gets the option to raise when everyone limps', () => {
    let s = setupHand([1000, 1000, 1000], 0);
    s = applyAction(s, { type: 'call' }); // BTN
    s = applyAction(s, { type: 'call' }); // SB
    expect(s.toAct).toBe(2);
    const l = legalActions(s);
    expect(l.canCheck).toBe(true);
    expect(l.canRaise).toBe(true);
    s = applyAction(s, { type: 'raise', to: 40 });
    expect(s.street).toBe('preflop');
    expect(s.toAct).toBe(0);
  });

  it('heads-up: dealer posts SB and acts first preflop, last postflop', () => {
    let s = setupHand([1000, 1000], 1);
    expect(s.dealer).toBe(1);
    expect(s.sb).toBe(1);
    expect(s.bb).toBe(0);
    expect(s.toAct).toBe(1);
    s = applyAction(s, { type: 'call' });
    expect(s.toAct).toBe(0); // BB option
    s = applyAction(s, { type: 'check' });
    expect(s.street).toBe('flop');
    expect(s.toAct).toBe(0); // BB acts first postflop
    s = applyAction(s, { type: 'check' });
    expect(s.toAct).toBe(1);
  });

  it('button rotates clockwise and skips busted players', () => {
    let s = setupHand([1000, 0, 1000, 1000], 0);
    expect(s.players[1].out).toBe(true);
    expect(s.sb).toBe(2);
    expect(s.bb).toBe(3);
    // Fold around to finish the hand.
    while (!s.handOver) s = applyAction(s, legalActions(s).canCheck ? { type: 'check' } : { type: 'fold' });
    s = startHand(s, seededRng(5));
    expect(s.dealer).toBe(2);
    expect(s.sb).toBe(3);
    expect(s.bb).toBe(0);
  });

  it('short big blind is all-in, others must still call the full big blind', () => {
    let s = setupHand([1000, 1000, 4], 0);
    expect(s.players[2].allIn).toBe(true);
    expect(s.players[2].bet).toBe(4);
    expect(s.currentBet).toBe(10);
    expect(legalActions(s).callAmount).toBe(10);
    s = applyAction(s, { type: 'call' });
    s = applyAction(s, { type: 'call' });
    expect(s.street).toBe('flop');
  });
});

describe('bet sizing rules', () => {
  it('min bet is the big blind; min raise equals the last raise size', () => {
    let s = setupHand([1000, 1000, 1000], 0);
    // Preflop: min raise to 20.
    expect(legalActions(s).minRaiseTo).toBe(20);
    expect(() => applyAction(s, { type: 'raise', to: 15 })).toThrow();
    s = applyAction(s, { type: 'raise', to: 35 }); // raise of 25
    expect(legalActions(s).minRaiseTo).toBe(60);
    s = applyAction(s, { type: 'raise', to: 100 }); // raise of 65
    expect(legalActions(s).minRaiseTo).toBe(165);
  });

  it('postflop min bet is one big blind', () => {
    let s = setupHand([1000, 1000], 0);
    s = applyAction(s, { type: 'call' });
    s = applyAction(s, { type: 'check' });
    const l = legalActions(s);
    expect(l.isBet).toBe(true);
    expect(l.minRaiseTo).toBe(10);
  });

  it('a player can always go all-in even if below a min raise', () => {
    // dealer 0, sb 1, bb 2, UTG 3 has only 15 chips.
    let s = setupHand([1000, 1000, 1000, 15], 0);
    expect(s.toAct).toBe(3);
    const l = legalActions(s);
    expect(l.canRaise).toBe(true);
    expect(l.minRaiseTo).toBe(15); // capped at the stack
    s = applyAction(s, { type: 'raise', to: 15 });
    expect(s.players[3].allIn).toBe(true);
    expect(s.currentBet).toBe(15);
    // Incomplete raise: the next min raise is still +10 over 15.
    expect(legalActions(s).minRaiseTo).toBe(25);
  });

  it('short all-in (incomplete raise) does not re-open betting', () => {
    // dealer 0, sb 1, bb 2, UTG 3 (short).
    let s = setupHand([1000, 1000, 1000, 150], 0);
    s = applyAction(s, { type: 'raise', to: 100 });
    // seat 3 is UTG: raised to 100 (full raise of 90). Now seat 0.
    expect(s.toAct).toBe(0);
    s = applyAction(s, { type: 'call' }); // seat 0 calls 100
    s = applyAction(s, { type: 'fold' }); // SB folds
    s = applyAction(s, { type: 'call' }); // BB calls 100
    expect(s.street).toBe('flop');
    // Flop: SB folded, BB (2) first, then UTG (3), then BTN (0)
    expect(s.toAct).toBe(2);
    s = applyAction(s, { type: 'raise', to: 40 }); // BB bets 40
    s = applyAction(s, { type: 'raise', to: 50 }); // seat 3 all-in for 50 (incomplete raise of 10)
    expect(s.players[3].allIn).toBe(true);
    // Seat 0 has not acted yet on this street: may raise.
    expect(s.toAct).toBe(0);
    expect(legalActions(s).canRaise).toBe(true);
    s = applyAction(s, { type: 'call' });
    // Back to the BB, who already acted and faces only an incomplete raise: call or fold only.
    expect(s.toAct).toBe(2);
    const l = legalActions(s);
    expect(l.canCall).toBe(true);
    expect(l.callAmount).toBe(10);
    expect(l.canRaise).toBe(false);
  });

  it('several short all-ins adding up to a full raise re-open betting', () => {
    // dealer 0, sb 1, bb 2, seat 3, seat 4 (short stacks), seat 5
    let s = setupHand([1000, 1000, 1000, 1000, 160, 1000, 175], 0);
    // Everyone calls preflop.
    while (s.street === 'preflop') s = applyAction(s, legalActions(s).canCheck ? { type: 'check' } : { type: 'call' });
    // Flop: SB (1) bets 100.
    expect(s.toAct).toBe(1);
    s = applyAction(s, { type: 'raise', to: 100 });
    s = applyAction(s, { type: 'call' }); // seat 2
    s = applyAction(s, { type: 'call' }); // seat 3
    s = applyAction(s, { type: 'raise', to: 150 }); // seat 4 all-in (stack 150 after BB call) -> +50 incomplete
    s = applyAction(s, { type: 'call' }); // seat 5 calls 150
    s = applyAction(s, { type: 'raise', to: 165 }); // seat 6 all-in 165 -> +15 incomplete; cumulative 65 since seat 1 acted
    s = applyAction(s, { type: 'call' }); // seat 0
    expect(s.toAct).toBe(1);
    // Seat 1 bet 100; now faces 165: increase 65 < 100 -> cannot raise.
    expect(legalActions(s).canRaise).toBe(false);
  });

  it('cumulative short all-ins reaching a full raise do re-open', () => {
    let s = setupHand([1000, 1000, 1000, 160, 220], 0);
    while (s.street === 'preflop') s = applyAction(s, legalActions(s).canCheck ? { type: 'check' } : { type: 'call' });
    // Flop order: 1, 2, 3, 4, 0
    expect(s.toAct).toBe(1);
    s = applyAction(s, { type: 'raise', to: 100 }); // seat 1 bets 100
    s = applyAction(s, { type: 'call' }); // seat 2
    s = applyAction(s, { type: 'raise', to: 150 }); // seat 3 all-in 150 (+50)
    s = applyAction(s, { type: 'raise', to: 210 }); // seat 4 all-in 210 (+60) -> cumulative 110 >= 100
    s = applyAction(s, { type: 'call' }); // seat 0
    expect(s.toAct).toBe(1);
    expect(legalActions(s).canRaise).toBe(true);
    expect(legalActions(s).minRaiseTo).toBe(310);
  });

  it('cannot fold when checking is free; cannot check facing a bet', () => {
    let s = setupHand([1000, 1000], 0);
    expect(() => applyAction(s, { type: 'check' })).toThrow();
    s = applyAction(s, { type: 'call' });
    expect(() => applyAction(s, { type: 'fold' })).toThrow();
  });
});

describe('hand endings', () => {
  it('everyone folds: last player wins, uncalled bet returned', () => {
    let s = setupHand([1000, 1000, 1000], 0);
    const chips = totalChips(s);
    s = applyAction(s, { type: 'raise', to: 300 }); // BTN
    s = applyAction(s, { type: 'fold' });
    s = applyAction(s, { type: 'fold' });
    expect(s.handOver).toBe(true);
    expect(s.result!.showdown).toBe(false);
    expect(s.players[0].stack).toBe(1015);
    expect(s.log.some((e) => e.t === 'uncalled' && e.amount === 290)).toBe(true);
    expect(totalChips(s)).toBe(chips);
  });

  it('all-in and call deals out the board automatically', () => {
    let s = setupHand([500, 1000], 0);
    s = applyAction(s, { type: 'raise', to: 500 });
    s = applyAction(s, { type: 'call' });
    expect(s.handOver).toBe(true);
    expect(s.board).toHaveLength(5);
    expect(s.result!.showdown).toBe(true);
    expect(s.players[0].stack + s.players[1].stack).toBe(1500);
  });

  it('a bigger all-in is refunded the uncalled part', () => {
    let s = setupHand([2000, 300], 0); // dealer 0 = SB heads-up
    s = applyAction(s, { type: 'raise', to: 2000 });
    s = applyAction(s, { type: 'call' }); // BB calls all-in 300
    expect(s.result!.contributed).toEqual([300, 300]);
    expect(potSize(s)).toBe(0);
    expect(s.players[0].stack + s.players[1].stack).toBe(2300);
  });
});
