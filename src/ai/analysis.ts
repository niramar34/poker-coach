// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Situation analysis shared by the bots, the hint system and the post-hand
 * review. Turns a GameState + seat into plain numbers (equity, pot odds,
 * position, outs...) that decision rules can reason about.
 */

import {
  type GameState, type LegalActions, type PositionName, type PositionGroup, type PreflopClass,
  type HandValue, type OutsInfo, type Rng,
  legalActions, potSize, positionGroup, evaluate, countOuts, equity, potOdds,
  chenScore, preflopClass, handCode, inHand,
} from '../engine';

export interface Analysis {
  seat: number;
  street: GameState['street'];
  legal: LegalActions;
  toCall: number;
  pot: number;
  /** Fraction of the final pot needed to call (0 when checking is free). */
  potOdds: number;
  /** Estimated chance to win vs. the live opponents (0..1). */
  equity: number;
  opponents: number;
  position: PositionName;
  posGroup: PositionGroup;
  /** Preflop data */
  chen: number;
  pfClass: PreflopClass;
  code: string;
  /** Someone has raised preflop (bet above the big blind). */
  facingRaise: boolean;
  /** Limpers / callers before us preflop. */
  limpers: number;
  /** Made hand (postflop) */
  hand?: HandValue;
  outs?: OutsInfo | null;
  /** Stack in big blinds. */
  stackBB: number;
  /** Effective stack-to-pot ratio. */
  spr: number;
  bb: number;
  /** Size of the bet we face relative to the pot before it (0 if none). */
  betFraction: number;
}

export function analyze(s: GameState, seat: number, rng: Rng, iterations = 400): Analysis {
  const p = s.players[seat];
  const legal = legalActions(s, seat);
  const toCall = legal.callAmount;
  const pot = potSize(s);
  const opponents = s.players.filter((q, i) => i !== seat && inHand(q)).length;
  const position = s.positions[seat] ?? 'BTN';
  const bb = s.blinds.bb;

  let limpers = 0;
  for (const e of s.log) {
    if (e.t === 'action' && e.street === 'preflop' && e.p !== seat && e.kind === 'call') limpers++;
  }

  const eq = s.board.length === 0 && iterations <= 0
    ? 0
    : equity(p.hole, s.board, opponents, rng, Math.max(1, iterations));

  const othersMaxStack = Math.max(0, ...s.players.filter((q, i) => i !== seat && inHand(q)).map((q) => q.stack + q.bet));
  const effective = Math.min(p.stack + p.bet, othersMaxStack);
  const potBeforeBet = pot - (s.currentBet - p.bet);

  return {
    seat,
    street: s.street,
    legal,
    toCall,
    pot,
    potOdds: potOdds(toCall, pot),
    equity: eq,
    opponents,
    position,
    posGroup: positionGroup(position),
    chen: chenScore(p.hole),
    pfClass: preflopClass(p.hole),
    code: handCode(p.hole),
    facingRaise: s.street === 'preflop' && s.currentBet > bb,
    limpers,
    hand: s.board.length >= 3 ? evaluate([...p.hole, ...s.board]) : undefined,
    outs: s.board.length >= 3 && s.board.length <= 4 ? countOuts(p.hole, s.board) : null,
    stackBB: (p.stack + p.bet) / bb,
    spr: pot > 0 ? effective / pot : 99,
    bb,
    betFraction: toCall > 0 && potBeforeBet > 0 ? toCall / potBeforeBet : 0,
  };
}

/** Clamp a desired raise-to amount into the legal range; snap to all-in when close. */
export function clampRaise(legal: LegalActions, desired: number): number {
  let to = Math.round(Math.max(legal.minRaiseTo, Math.min(desired, legal.maxRaiseTo)));
  if (to > legal.maxRaiseTo * 0.85) to = legal.maxRaiseTo;
  return to;
}

/** Raise-to amount for a pot-fraction bet/raise (the standard "pot-size raise" formula). */
export function potFractionTo(s: GameState, seat: number, fraction: number): number {
  const p = s.players[seat];
  const toCall = Math.max(0, s.currentBet - p.bet);
  const pot = potSize(s);
  // After calling, the pot is pot + toCall; raise by fraction of that.
  return s.currentBet + Math.round(fraction * (pot + toCall));
}
